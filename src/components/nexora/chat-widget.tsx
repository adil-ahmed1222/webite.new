import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Copy, LoaderCircle, RotateCcw, Send, X } from "lucide-react";
import { whatsappUrl } from "@/lib/nexora";
import { ChatMarkdown } from "./chat-markdown";

type ChatMessage = {
  id: number;
  role: "user" | "assistant";
  content: string;
  createdAt?: number;
  suggestions?: string[];
  failed?: boolean;
};

const storageKey = "nexora-chat-session";
const welcome =
  "Hello! Welcome to NEXORA Institute. I'm your AI admissions assistant. How can I help you today?";
const quickQuestions = [
  "Explore Courses",
  "Course Fees",
  "Course Duration",
  "Course Curriculum",
  "Career Opportunities",
  "Talk to an Advisor",
];
const connectionError =
  "I’m having trouble connecting right now. Please use WhatsApp to speak with the Nexora team.";

function cleanSuggestions(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is string =>
        typeof item === "string" && item.trim().length > 0 && item.length < 120,
    )
    .slice(0, 3);
}

function restoreChat(raw: string | null) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { sessionId?: unknown; messages?: unknown };
    if (!Array.isArray(parsed.messages)) return null;
    const messages = parsed.messages.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const record = item as {
        id?: unknown;
        role?: unknown;
        content?: unknown;
        createdAt?: unknown;
        suggestions?: unknown;
        failed?: unknown;
      };
      if (
        (record.role !== "user" && record.role !== "assistant") ||
        typeof record.content !== "string"
      )
        return [];
      const message: ChatMessage = {
        id: typeof record.id === "number" ? record.id : 0,
        role: record.role,
        content: record.content.slice(0, 4000),
      };
      if (typeof record.createdAt === "number") message.createdAt = record.createdAt;
      if (record.failed === true) message.failed = true;
      const suggestions = cleanSuggestions(record.suggestions);
      if (suggestions.length > 0) message.suggestions = suggestions;
      return [message];
    });
    if (messages.length === 0) return null;
    return {
      sessionId: typeof parsed.sessionId === "string" ? parsed.sessionId : crypto.randomUUID(),
      messages: messages.slice(-16),
    };
  } catch {
    return null;
  }
}

async function readEventStream(response: Response, onDelta: (text: string) => void) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Missing chat stream");
  const decoder = new TextDecoder();
  let buffer = "";
  let reply = "";
  let failed = false;
  let suggestions: string[] = [];
  const consume = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) return;
    const payload = JSON.parse(trimmed.slice(5).trim()) as {
      type?: string;
      text?: string;
      reply?: string;
      suggestions?: unknown;
    };
    if (payload.type === "delta" && payload.text) {
      reply += payload.text;
      onDelta(reply);
    }
    if (payload.type === "done") suggestions = cleanSuggestions(payload.suggestions);
    if (payload.type === "error") {
      failed = true;
      if (!reply && payload.reply) reply = payload.reply;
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
        consume(line);
      } catch {
        // Ignore a partial event.
      }
    }
  }
  return { reply, suggestions, failed };
}

function AssistantMark({ className = "size-7" }: { className?: string }) {
  const rawId = useId().replace(/:/g, "");
  const glow = `nexora-core-${rawId}`;
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={glow} cx="50%" cy="45%" r="50%">
          <stop offset="0%" stopColor="#f4fbff" />
          <stop offset="42%" stopColor="var(--cyan)" />
          <stop offset="100%" stopColor="var(--electric)" stopOpacity="0.15" />
        </radialGradient>
      </defs>
      <circle
        cx="24"
        cy="24"
        r="16.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
        opacity="0.28"
      />
      <ellipse
        cx="24"
        cy="24"
        rx="15.5"
        ry="6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.35"
        transform="rotate(-34 24 24)"
      />
      <ellipse
        cx="24"
        cy="24"
        rx="15.5"
        ry="6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.35"
        opacity="0.72"
        transform="rotate(30 24 24)"
      />
      <circle cx="24" cy="24" r="3.15" fill={`url(#${glow})`} />
    </svg>
  );
}

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex size-8 items-center justify-center rounded-full text-foreground/80 transition hover:bg-white/8 hover:text-foreground"
    >
      {children}
    </button>
  );
}

function MessageMeta({
  message,
  mounted,
  onRetry,
}: {
  message: ChatMessage;
  mounted: boolean;
  onRetry: () => void;
}) {
  const [copied, setCopied] = useState(false);
  if (message.role !== "assistant") {
    return mounted && message.createdAt ? (
      <time
        className="mt-1 block text-right text-[0.65rem] text-muted-foreground"
        dateTime={new Date(message.createdAt).toISOString()}
      >
        {new Date(message.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
      </time>
    ) : null;
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="mt-1 flex items-center gap-2 text-[0.65rem] text-muted-foreground">
      {mounted && message.createdAt ? (
        <time dateTime={new Date(message.createdAt).toISOString()}>
          {new Date(message.createdAt).toLocaleTimeString([], {
            hour: "numeric",
            minute: "2-digit",
          })}
        </time>
      ) : null}
      <button
        type="button"
        onClick={() => void copy()}
        className="inline-flex items-center gap-1 hover:text-cyan"
      >
        {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
        {copied ? "Copied" : "Copy"}
      </button>
      {message.failed ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1 hover:text-cyan"
        >
          <RotateCcw className="size-3" /> Retry
        </button>
      ) : null}
    </div>
  );
}

export function ChatWidget() {
  const reduced = useReducedMotion();
  const calm = Boolean(reduced);
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [sessionId, setSessionId] = useState("");
  const [ready, setReady] = useState(false);
  const nextId = useRef(1);
  const requestSeq = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 0, role: "assistant", content: welcome },
  ]);

  useEffect(() => {
    const restored = restoreChat(window.sessionStorage.getItem(storageKey));
    if (restored) {
      setSessionId(restored.sessionId);
      setMessages(restored.messages);
      nextId.current = Math.max(...restored.messages.map((message) => message.id)) + 1;
    } else {
      setSessionId(crypto.randomUUID());
    }
    setMounted(true);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    window.sessionStorage.setItem(
      storageKey,
      JSON.stringify({ sessionId, messages: messages.slice(-16) }),
    );
  }, [ready, sessionId, messages]);

  useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [messages, pending, open]);

  useEffect(() => () => abortRef.current?.abort(), []);

  function closePanel() {
    setOpen(false);
    setMinimized(false);
  }

  function clearConversation() {
    abortRef.current?.abort();
    requestSeq.current += 1;
    const nextSession = crypto.randomUUID();
    nextId.current = 1;
    setSessionId(nextSession);
    setMessages([{ id: 0, role: "assistant", content: welcome }]);
    setPending(false);
    setInput("");
  }

  async function sendMessage(text: string, retrying = false) {
    const content = text.trim();
    if (!content || pending) return;
    const requestId = requestSeq.current + 1;
    requestSeq.current = requestId;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const userMessage: ChatMessage = {
      id: nextId.current++,
      role: "user",
      content,
      createdAt: Date.now(),
    };
    const base = messages.filter((message) => message.content.trim() && !message.failed);
    const transcript = retrying ? base : [...base, userMessage];
    if (!retrying) setMessages((current) => [...current, userMessage]);
    else setMessages(base);
    setInput("");
    setPending(true);
    const assistantId = nextId.current++;
    const showAssistant = (next: string, suggestions: string[] = [], failed = false) => {
      setMessages((current) => {
        const existing = current.find((item) => item.id === assistantId);
        const message: ChatMessage = {
          id: assistantId,
          role: "assistant",
          content: next,
          createdAt: existing?.createdAt ?? Date.now(),
          ...(suggestions.length > 0 ? { suggestions } : {}),
          ...(failed ? { failed: true } : {}),
        };
        if (!existing) return [...current, message];
        return current.map((item) => (item.id === assistantId ? message : item));
      });
    };

    try {
      const activeSession = sessionId || crypto.randomUUID();
      if (!sessionId) setSessionId(activeSession);
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          stream: true,
          sessionId: activeSession,
          messages: transcript.slice(-16).map(({ role, content: message }) => ({
            role,
            content: message.slice(0, 4000),
          })),
        }),
      });
      if (requestSeq.current !== requestId) return;
      const type = response.headers.get("content-type") ?? "";
      if (type.includes("text/event-stream") && response.ok) {
        const result = await readEventStream(response, (reply) => {
          if (requestSeq.current === requestId) showAssistant(reply);
        });
        if (requestSeq.current !== requestId) return;
        showAssistant(
          result.reply || connectionError,
          result.suggestions,
          result.failed || !result.reply,
        );
        return;
      }
      const data = (await response.json().catch(() => null)) as {
        reply?: string;
        suggestions?: unknown;
      } | null;
      const reply = data?.reply || connectionError;
      showAssistant(reply, cleanSuggestions(data?.suggestions), !response.ok && !data?.reply);
    } catch (error) {
      if (requestSeq.current !== requestId) return;
      if (error instanceof Error && error.name === "AbortError") return;
      showAssistant(connectionError, [], true);
    } finally {
      if (requestSeq.current === requestId) setPending(false);
    }
  }

  function retryLast() {
    const lastUser = [...messages].reverse().find((message) => message.role === "user");
    if (!lastUser) return;
    void sendMessage(lastUser.content, true);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void sendMessage(input);
  }

  const panelMotion = calm
    ? {
        initial: false as const,
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0.01 },
      }
    : {
        initial: { opacity: 0, y: 18, scale: 0.96 },
        animate: { opacity: 1, y: 0, scale: 1 },
        exit: { opacity: 0, y: 12, scale: 0.98 },
        transition: { duration: 0.38, ease: [0.22, 1, 0.36, 1] as const },
      };
  const lastMessage = messages.at(-1);
  const showThinking = pending && lastMessage?.role !== "assistant";

  return (
    <div className="fixed right-4 bottom-[max(1.15rem,env(safe-area-inset-bottom))] z-[60] flex flex-col items-end sm:right-5 sm:bottom-5">
      <AnimatePresence>
        {open && !minimized && (
          <motion.section
            {...panelMotion}
            role="dialog"
            aria-label="Nexora AI Assistant"
            aria-busy={pending}
            className="mb-4 flex h-[min(36rem,calc(100dvh-13.5rem))] w-[min(392px,calc(100vw-2rem))] origin-bottom-right flex-col overflow-hidden rounded-[28px] border border-white/10 bg-background shadow-[0_28px_80px_oklch(0.04_0.04_270/0.62)]"
          >
            <header className="relative flex items-center justify-between border-b border-white/10 px-4 py-3.5 sm:px-5">
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_0%_0%,color-mix(in_oklab,var(--electric)_28%,transparent),transparent_58%)]"
              />
              <div className="relative flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-2xl border border-cyan/25 bg-[oklch(0.16_0.04_268)] text-cyan shadow-[0_0_24px_color-mix(in_oklab,var(--cyan)_22%,transparent)]">
                  <AssistantMark className="size-7" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold tracking-tight">Nexora</h2>
                  <p className="mt-0.5 flex items-center gap-1.5 text-[0.65rem] text-muted-foreground">
                    <span className="relative flex size-1.5">
                      {!calm && (
                        <motion.span
                          aria-hidden
                          className="absolute inset-0 rounded-full bg-cyan"
                          animate={{ opacity: [0.45, 0, 0.45], scale: [1, 2.1, 1] }}
                          transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
                        />
                      )}
                      <span className="relative size-1.5 rounded-full bg-cyan" />
                    </span>
                    Online · Learning assistant
                  </p>
                </div>
              </div>
              <div className="relative flex items-center gap-1">
                <button
                  type="button"
                  onClick={clearConversation}
                  className="px-2 text-[0.65rem] text-muted-foreground transition hover:text-foreground"
                >
                  Clear
                </button>
                <IconButton label="Minimize assistant" onClick={() => setMinimized(true)}>
                  <span className="block h-px w-3.5 bg-current" />
                </IconButton>
                <IconButton label="Close AI assistant" onClick={closePanel}>
                  <X className="size-4" />
                </IconButton>
              </div>
            </header>

            <div
              ref={scroller}
              className="min-h-0 flex-1 space-y-3 overflow-x-hidden overflow-y-auto px-4 py-4"
              aria-live="polite"
            >
              {messages.map((message) => (
                <div key={message.id}>
                  <div
                    className={
                      message.role === "user"
                        ? "ml-10 max-w-full rounded-2xl rounded-br-md bg-linear-to-br from-primary to-[color-mix(in_oklab,var(--primary)_72%,var(--neon))] px-4 py-3 text-sm leading-6 break-words whitespace-pre-wrap text-primary-foreground shadow-[0_10px_28px_color-mix(in_oklab,var(--primary)_28%,transparent)]"
                        : "mr-8 max-w-full rounded-2xl rounded-bl-md border border-cyan/20 bg-accent px-4 py-3 text-sm leading-6 text-secondary-foreground"
                    }
                  >
                    {message.role === "assistant" ? (
                      <ChatMarkdown text={message.content} />
                    ) : (
                      message.content
                    )}
                  </div>
                  <MessageMeta message={message} mounted={mounted} onRetry={retryLast} />
                  {message.role === "assistant" &&
                  message.id === lastMessage?.id &&
                  message.suggestions?.length ? (
                    <div className="mt-2 mr-8 flex flex-wrap gap-2">
                      {message.suggestions.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          disabled={pending}
                          onClick={() => void sendMessage(suggestion)}
                          className="rounded-full border border-cyan/20 bg-cyan/5 px-3 py-1.5 text-left text-xs text-cyan transition hover:border-cyan/40 hover:bg-cyan/10 disabled:opacity-40"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
              {messages.length === 1 && (
                <p className="text-xs leading-5 text-muted-foreground">
                  Ask about a programme, or choose a suggestion below.
                </p>
              )}
              {showThinking && (
                <div className="mr-8 flex items-center gap-2 rounded-2xl border border-white/10 bg-secondary px-4 py-3 text-xs text-muted-foreground">
                  <LoaderCircle className="size-3.5 animate-spin text-cyan" />
                  Thinking through your question…
                </div>
              )}
            </div>

            <div className="border-t border-white/10 bg-card p-3">
              <div className="mb-2 flex flex-wrap gap-2">
                {quickQuestions.map((question) => (
                  <button
                    key={question}
                    type="button"
                    disabled={pending}
                    onClick={() => void sendMessage(question)}
                    className="rounded-full border border-cyan/20 bg-cyan/5 px-3 py-1.5 text-xs text-cyan transition hover:border-cyan/40 hover:bg-cyan/10 disabled:opacity-40"
                  >
                    {question}
                  </button>
                ))}
              </div>
              <form onSubmit={handleSubmit} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <label className="sr-only" htmlFor="nexora-chat-input">
                  Ask about Nexora programmes
                </label>
                <input
                  id="nexora-chat-input"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  maxLength={2000}
                  placeholder="Ask about a programme…"
                  className="form-field min-w-0 rounded-full border-white/10 bg-background/70 px-4 py-2.5 text-sm"
                />
                <button
                  type="submit"
                  disabled={pending || !input.trim()}
                  aria-label="Send message"
                  className="flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_8px_24px_color-mix(in_oklab,var(--primary)_32%,transparent)] transition hover:bg-primary/90 disabled:opacity-40"
                >
                  <Send className="size-4" />
                </button>
              </form>
              <a
                href={whatsappUrl()}
                target="_blank"
                rel="noreferrer"
                className="mt-2 flex items-center justify-center py-1 text-[0.65rem] text-muted-foreground transition hover:text-cyan"
              >
                Continue on WhatsApp
              </a>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && minimized && (
          <motion.div
            {...panelMotion}
            className="mb-3 flex items-center gap-3 rounded-full border border-white/10 bg-background py-2 pr-2 pl-2.5 shadow-[0_16px_40px_oklch(0.05_0.04_270/0.45)]"
          >
            <span className="flex size-9 items-center justify-center rounded-full border border-cyan/25 text-cyan">
              <AssistantMark className="size-6" />
            </span>
            <button type="button" onClick={() => setMinimized(false)} className="pr-2 text-left">
              <span className="block text-xs font-semibold">Nexora</span>
              <span className="block text-[0.65rem] text-muted-foreground">Learning assistant</span>
            </button>
            <IconButton label="Close AI assistant" onClick={closePanel}>
              <X className="size-3.5" />
            </IconButton>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div
        animate={calm || open ? { y: 0 } : { y: [0, -7, 0] }}
        transition={calm ? { duration: 0 } : { duration: 4.8, repeat: Infinity, ease: "easeInOut" }}
      >
        <motion.button
          type="button"
          onClick={() => {
            if (!open) setOpen(true);
            else if (minimized) setMinimized(false);
            else closePanel();
          }}
          aria-label={!open || minimized ? "Open Nexora AI Assistant" : "Close Nexora AI Assistant"}
          aria-expanded={open && !minimized}
          {...(calm ? {} : { whileHover: { scale: 1.06 }, whileTap: { scale: 0.96 } })}
          className="group relative flex size-16 items-center justify-center rounded-full border border-cyan/30 text-cyan outline-none focus-visible:ring-2 focus-visible:ring-ring"
          style={{
            background:
              "radial-gradient(circle at 32% 28%, color-mix(in oklab, var(--cyan) 26%, transparent), transparent 36%), linear-gradient(165deg, oklch(0.24 0.05 262), oklch(0.12 0.045 272))",
            boxShadow:
              "0 12px 36px oklch(0.07 0.04 270 / 55%), inset 0 1px 0 oklch(1 0 0 / 18%), 0 0 0 1px oklch(0.2 0.04 260 / 40%)",
          }}
        >
          <motion.span
            aria-hidden
            className="pointer-events-none absolute -inset-2 rounded-full"
            animate={
              calm ? { opacity: 0.35 } : { opacity: [0.28, 0.72, 0.28], scale: [0.94, 1.08, 0.94] }
            }
            transition={
              calm ? { duration: 0 } : { duration: 3.6, repeat: Infinity, ease: "easeInOut" }
            }
            style={{
              background:
                "radial-gradient(circle, color-mix(in oklab, var(--cyan) 42%, transparent), transparent 68%)",
            }}
          />
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 overflow-hidden rounded-full"
          >
            <span className="absolute -left-1/2 top-0 h-full w-1/2 -skew-x-12 bg-linear-to-r from-transparent via-white/30 to-transparent opacity-0 transition-all duration-700 group-hover:left-[130%] group-hover:opacity-100" />
          </span>
          <motion.span
            className="relative"
            animate={calm || (open && !minimized) ? { rotate: 0 } : { rotate: 360 }}
            transition={
              calm || (open && !minimized)
                ? { duration: 0 }
                : { duration: 22, repeat: Infinity, ease: "linear" }
            }
          >
            {open && !minimized ? <X className="size-5" /> : <AssistantMark className="size-8" />}
          </motion.span>
          {(!open || minimized) && (
            <span className="absolute top-1.5 right-1.5 flex size-2.5">
              {!calm && (
                <motion.span
                  aria-hidden
                  className="absolute inset-0 rounded-full bg-cyan"
                  animate={{ opacity: [0.55, 0, 0.55], scale: [1, 1.85, 1] }}
                  transition={{ duration: 2.3, repeat: Infinity, ease: "easeInOut" }}
                />
              )}
              <span className="relative size-2.5 rounded-full bg-cyan ring-2 ring-[oklch(0.13_0.04_270)]" />
            </span>
          )}
        </motion.button>
      </motion.div>
    </div>
  );
}
