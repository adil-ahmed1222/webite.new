import { retrieveKnowledge } from "@/lib/admissions-knowledge";
import type { SiteContent } from "@/lib/content";
import { NEXORA_PHONE, whatsappUrl } from "@/lib/nexora";
import { summariseConversation, type ConversationTurn } from "./memory";
import { FALLBACK_GROQ_MODEL, configuredGroqModel } from "./model";
import { buildSystemPrompt } from "./prompt";
import { suggestFollowUps } from "./suggestions";
import { assistantTools, executeTool } from "./tools";

type ToolCall = { id: string; name: string; arguments: string };

export type AssistantResult = {
  reply: string | null;
  suggestions: string[];
  available: boolean;
  unanswered: boolean;
  toolsUsed: string[];
  programmes: string[];
  savedEnquiry: boolean;
};

const endpoint = "https://api.groq.com/openai/v1/chat/completions";

function timedSignal(parent: AbortSignal | undefined, ms: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  const abort = () => controller.abort();
  parent?.addEventListener("abort", abort);
  return {
    signal: controller.signal,
    cancel() {
      clearTimeout(timer);
      parent?.removeEventListener("abort", abort);
    },
  };
}

function visibleAnswer(content: string) {
  return content
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/[\u200b\u200c\u200d\ufeff]/g, "")
    .trim();
}

function programmesIn(result: unknown) {
  if (!result || typeof result !== "object") return [];
  const record = result as {
    title?: unknown;
    course?: unknown;
    courses?: { title?: unknown }[];
    programmes?: { title?: unknown }[];
    relatedProgrammes?: { title?: unknown }[];
  };
  const titles = [record.title, record.course];
  for (const list of [record.courses, record.programmes, record.relatedProgrammes]) {
    if (!Array.isArray(list)) continue;
    for (const item of list) titles.push(item?.title);
  }
  return titles.filter((title): title is string => typeof title === "string" && title.length > 1);
}

function isGap(result: unknown) {
  if (!result || typeof result !== "object") return false;
  const record = result as { published?: unknown; found?: unknown };
  return record.published === false || record.found === false;
}

async function groqRequest(
  apiKey: string,
  model: string,
  body: Record<string, unknown>,
  parent: AbortSignal | undefined,
) {
  let activeModel = model;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const timed = timedSignal(parent, 25_000);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        signal: timed.signal,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ ...body, model: activeModel }),
      });
      if (response.ok) return response;
      if (response.status === 400 && activeModel !== FALLBACK_GROQ_MODEL) {
        const info = (await response
          .clone()
          .json()
          .catch(() => null)) as {
          error?: { message?: string };
        } | null;
        await response.body?.cancel();
        if (/model/i.test(info?.error?.message ?? "")) {
          activeModel = FALLBACK_GROQ_MODEL;
          continue;
        }
      }
      if ((response.status === 429 || response.status >= 500) && attempt < 2) {
        const retryAfter = Number(response.headers.get("retry-after"));
        await response.body?.cancel();
        const wait =
          Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.min(retryAfter * 1000, 8000)
            : 1500 * (attempt + 1);
        if (!process.env["VITEST"]) await new Promise((resolve) => setTimeout(resolve, wait));
        continue;
      }
      console.error("Groq request failed", response.status);
      return response;
    } finally {
      timed.cancel();
    }
  }
  return null;
}

type GroqDelta = {
  content?: string | null;
  reasoning?: string;
  tool_calls?: {
    index?: number;
    id?: string;
    function?: { name?: string; arguments?: string };
  }[];
};

async function readCompletion(
  response: Response,
  onDelta?: (text: string) => void,
): Promise<{ content: string; toolCalls: ToolCall[] }> {
  const type = response.headers.get("content-type") ?? "";
  if (!type.includes("text/event-stream")) {
    const payload = (await response.json()) as {
      choices?: { message?: { content?: string | null; tool_calls?: ToolCallPayload[] } }[];
    };
    const message = payload.choices?.[0]?.message;
    return {
      content: visibleAnswer(message?.content ?? ""),
      toolCalls: normaliseTools(message?.tool_calls ?? []),
    };
  }

  const reader = response.body?.getReader();
  if (!reader) return { content: "", toolCalls: [] };
  const decoder = new TextDecoder();
  let buffer = "";
  let content = "";
  let toolMode = false;
  const calls = new Map<number, ToolCall>();
  const flush = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) return;
    const data = trimmed.slice(5).trim();
    if (!data || data === "[DONE]") return;
    const parsed = JSON.parse(data) as { choices?: { delta?: GroqDelta }[] };
    const delta = parsed.choices?.[0]?.delta;
    if (!delta) return;
    if (delta.tool_calls?.length) toolMode = true;
    for (const call of delta.tool_calls ?? []) {
      const index = call.index ?? 0;
      const current = calls.get(index) ?? { id: "", name: "", arguments: "" };
      if (call.id) current.id = call.id;
      if (call.function?.name) current.name += call.function.name;
      if (call.function?.arguments) current.arguments += call.function.arguments;
      calls.set(index, current);
    }
    if (typeof delta.content === "string" && delta.content && !toolMode) {
      const piece = delta.content.replace(/[\u200b\u200c\u200d\ufeff]/g, "");
      content += piece;
      if (piece) onDelta?.(piece);
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      try {
        flush(line);
      } catch {
        // Ignore a malformed stream event and keep the text already produced.
      }
    }
  }
  if (buffer.trim()) {
    try {
      flush(buffer);
    } catch {
      // The trailing event was incomplete.
    }
  }
  return { content: visibleAnswer(content), toolCalls: toolMode ? [...calls.values()] : [] };
}

type ToolCallPayload = {
  id?: string;
  function?: { name?: string; arguments?: string };
};

function normaliseTools(calls: ToolCallPayload[]) {
  return calls
    .map((call, index) => ({
      id: call.id || `call_${index}`,
      name: call.function?.name || "",
      arguments: call.function?.arguments || "{}",
    }))
    .filter((call) => call.name);
}

export async function runAssistant(options: {
  messages: ConversationTurn[];
  content: SiteContent;
  apiKey: string;
  signal?: AbortSignal;
  onDelta?: (text: string) => void;
}): Promise<AssistantResult> {
  const question = options.messages.at(-1)?.content ?? "";
  const retrieved = retrieveKnowledge(question, options.content, 4);
  const memory = summariseConversation(options.messages);
  const context = retrieved.chunks
    .map((chunk) => `[${chunk.source}] ${chunk.title}\n${chunk.text.slice(0, 900)}`)
    .join("\n\n");
  const conversation: Record<string, unknown>[] = [
    {
      role: "system",
      content: buildSystemPrompt({
        memory: memory.summary,
        language: memory.language,
        context,
        phone: options.content.settings.phone || NEXORA_PHONE,
        whatsapp: whatsappUrl(),
      }),
    },
    ...options.messages.slice(-8).map((message) => ({
      role: message.role,
      content: message.content.slice(0, 1200),
    })),
  ];

  const toolsUsed: string[] = [];
  const programmes: string[] = [];
  let savedEnquiry = false;
  let unanswered = false;
  let reply = "";
  const model = configuredGroqModel();

  try {
    for (let round = 0; round < 3; round += 1) {
      const response = await groqRequest(
        options.apiKey,
        model,
        {
          temperature: 0.2,
          max_tokens: 700,
          stream: Boolean(options.onDelta),
          tools: assistantTools,
          messages: conversation,
        },
        options.signal,
      );
      if (!response?.ok) return emptyResult();
      const completion = await readCompletion(response, options.onDelta);
      if (completion.toolCalls.length === 0 || round === 2) {
        reply = completion.content;
        break;
      }
      conversation.push({
        role: "assistant",
        content: null,
        tool_calls: completion.toolCalls.map(toApiCall),
      });
      for (const call of completion.toolCalls.slice(0, 4)) {
        const result = await executeTool(call.name, call.arguments, options.content);
        toolsUsed.push(call.name);
        programmes.push(...programmesIn(result));
        if (isGap(result)) unanswered = true;
        if (savedFlag(result)) savedEnquiry = true;
        conversation.push({
          role: "tool",
          tool_call_id: call.id,
          content: JSON.stringify(result).slice(0, 4000),
        });
      }
    }

    if (!reply.trim()) {
      const response = await groqRequest(
        options.apiKey,
        model,
        {
          temperature: 0.2,
          max_tokens: 700,
          stream: Boolean(options.onDelta),
          tool_choice: "none",
          messages: conversation,
        },
        options.signal,
      );
      if (!response?.ok) return emptyResult();
      reply = (await readCompletion(response, options.onDelta)).content;
    }
  } catch (error) {
    if (options.signal?.aborted) return emptyResult();
    console.error("Groq request failed", error instanceof Error ? error.name : "error");
    return emptyResult();
  }

  const clean = visibleAnswer(reply);
  if (!clean) return emptyResult();
  if (/not published|cannot confirm|not on the website/i.test(clean)) unanswered = true;
  return {
    reply: clean,
    suggestions: suggestFollowUps(question, toolsUsed),
    available: true,
    unanswered,
    toolsUsed,
    programmes: [...new Set(programmes)],
    savedEnquiry,
  };
}

function toApiCall(call: ToolCall) {
  return {
    id: call.id,
    type: "function",
    function: { name: call.name, arguments: call.arguments },
  };
}

function savedFlag(result: unknown) {
  return Boolean(
    result && typeof result === "object" && (result as { saved?: unknown }).saved === true,
  );
}

function emptyResult(): AssistantResult {
  return {
    reply: null,
    suggestions: [],
    available: false,
    unanswered: false,
    toolsUsed: [],
    programmes: [],
    savedEnquiry: false,
  };
}
