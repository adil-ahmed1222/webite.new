import { createFileRoute } from "@tanstack/react-router";
import { defaultSiteContent, siteContentSchema, type SiteContent } from "@/lib/content";
import { whatsappUrl } from "@/lib/nexora";
import { recordAssistantTurn } from "@/lib/nexora-ai/insights";
import { runAssistant } from "@/lib/nexora-ai/orchestrator";
import { createRateLimiter } from "@/lib/nexora-ai/rate-limit";

type ChatTurn = { role: "user" | "assistant"; content: string };

const unavailable = `I’m unavailable at the moment. You can still explore the programmes on the website or contact Nexora on WhatsApp: ${whatsappUrl()}`;
const allowChat = createRateLimiter(20, 60_000);

export function prepareChatMessages(body: unknown): ChatTurn[] | null {
  if (!body || typeof body !== "object" || !("messages" in body)) return null;
  const incoming = (body as { messages?: unknown }).messages;
  if (!Array.isArray(incoming)) return null;

  const cleaned: ChatTurn[] = [];
  for (const item of incoming) {
    if (!item || typeof item !== "object") continue;
    const role = (item as { role?: unknown }).role;
    const content = (item as { content?: unknown }).content;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") continue;
    const text = content.replace(/\s+/g, " ").trim().slice(0, 4000);
    if (text) cleaned.push({ role, content: text });
  }

  const messages = cleaned.slice(-16);
  const latest = messages.at(-1);
  if (!latest || latest.role !== "user" || latest.content.length > 2000) return null;
  return messages;
}

async function loadSiteContent(): Promise<SiteContent> {
  if (process.env["VITEST"]) return defaultSiteContent;
  try {
    const { createPublicServerClient } = await import("@/lib/nexora.server");
    const { data, error } = await createPublicServerClient()
      .from("site_content")
      .select("key, value");
    if (error) throw error;
    const stored = Object.fromEntries((data ?? []).map((row) => [row.key, row.value]));
    const parsed = siteContentSchema.safeParse({ ...defaultSiteContent, ...stored });
    return parsed.success ? parsed.data : defaultSiteContent;
  } catch {
    return defaultSiteContent;
  }
}

function sessionIdFrom(body: unknown) {
  if (!body || typeof body !== "object") return undefined;
  const value = (body as { sessionId?: unknown }).sessionId;
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(value)
    ? value
    : undefined;
}

function remember(
  sessionId: string | undefined,
  question: string,
  result: Awaited<ReturnType<typeof runAssistant>>,
) {
  recordAssistantTurn({
    ...(sessionId ? { sessionId } : {}),
    question,
    toolsUsed: result.toolsUsed,
    programmes: result.programmes,
    unanswered: result.unanswered,
    failed: !result.available,
    savedEnquiry: result.savedEnquiry,
  });
}

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const origin = request.headers.get("origin");
        if (origin && new URL(origin).host !== new URL(request.url).host) {
          return Response.json({ reply: unavailable }, { status: 403 });
        }

        if (!process.env["VITEST"]) {
          const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
          if (!allowChat(ip)) {
            return Response.json(
              {
                reply: `I’m receiving a lot of questions at once. Please wait a minute, or continue on WhatsApp: ${whatsappUrl()}`,
              },
              { status: 429 },
            );
          }
        }

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json(
            {
              reply:
                "I didn’t catch that. Ask me about a programme, fees, or how to reach admissions.",
            },
            { status: 400 },
          );
        }

        const messages = prepareChatMessages(body);
        if (!messages) {
          return Response.json(
            { reply: "Please keep your question under 2,000 characters and try again." },
            { status: 400 },
          );
        }

        const stream = Boolean(
          body && typeof body === "object" && (body as { stream?: unknown }).stream === true,
        );
        const sessionId = sessionIdFrom(body);
        const question = messages.at(-1)?.content ?? "";
        const content = await loadSiteContent();
        const apiKey = process.env["GROQ_API_KEY"];
        if (!apiKey) {
          remember(sessionId, question, {
            reply: null,
            suggestions: [],
            available: false,
            unanswered: false,
            toolsUsed: [],
            programmes: [],
            savedEnquiry: false,
          });
          return Response.json({ reply: unavailable, available: false });
        }

        if (!stream) {
          const result = await runAssistant({ messages, content, apiKey, signal: request.signal });
          remember(sessionId, question, result);
          if (!result.available || !result.reply) {
            return Response.json({ reply: unavailable, available: false });
          }
          return Response.json({
            reply: result.reply,
            ...(result.suggestions.length > 0 ? { suggestions: result.suggestions } : {}),
          });
        }

        const encoder = new TextEncoder();
        const responseBody = new ReadableStream({
          async start(controller) {
            const send = (event: unknown) => {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
            };
            let started = false;
            try {
              const result = await runAssistant({
                messages,
                content,
                apiKey,
                signal: request.signal,
                onDelta: (text) => {
                  started = true;
                  send({ type: "delta", text });
                },
              });
              remember(sessionId, question, result);
              if (!started) send({ type: "delta", text: result.reply ?? unavailable });
              send({ type: "done", suggestions: result.available ? result.suggestions : [] });
            } catch {
              send({ type: "error", reply: unavailable });
            } finally {
              controller.close();
            }
          },
        });
        return new Response(responseBody, {
          headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
          },
        });
      },
    },
  },
});
