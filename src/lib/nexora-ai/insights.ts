type Gap = { question: string; at: string };

type InsightStore = {
  startedAt: string;
  sessions: Set<string>;
  conversations: number;
  messages: number;
  enquiries: number;
  escalations: number;
  failures: number;
  retrievals: number;
  programmes: Map<string, number>;
  unanswered: Gap[];
};

const globalStore = globalThis as typeof globalThis & { __nexoraAssistantInsights?: InsightStore };

function store(): InsightStore {
  if (!globalStore.__nexoraAssistantInsights) {
    globalStore.__nexoraAssistantInsights = {
      startedAt: new Date().toISOString(),
      sessions: new Set(),
      conversations: 0,
      messages: 0,
      enquiries: 0,
      escalations: 0,
      failures: 0,
      retrievals: 0,
      programmes: new Map(),
      unanswered: [],
    };
  }
  return globalStore.__nexoraAssistantInsights;
}

export function redactStudentText(value: string) {
  return value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/\+?\d[\d\s-]{7,}\d/g, "[phone]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
}

export function recordAssistantTurn(input: {
  sessionId?: string;
  question: string;
  toolsUsed: string[];
  programmes: string[];
  unanswered: boolean;
  failed: boolean;
  savedEnquiry: boolean;
}) {
  const current = store();
  current.messages += 1;
  current.retrievals += 1;
  if (input.failed) current.failures += 1;
  if (input.savedEnquiry) current.enquiries += 1;
  if (input.toolsUsed.includes("escalate_to_human")) current.escalations += 1;
  if (input.sessionId && !current.sessions.has(input.sessionId)) {
    current.sessions.add(input.sessionId);
    current.conversations += 1;
    if (current.sessions.size > 1000) current.sessions.clear();
  }
  for (const programme of input.programmes) {
    current.programmes.set(programme, (current.programmes.get(programme) ?? 0) + 1);
  }
  const question = redactStudentText(input.question);
  if (input.unanswered && question.length > 2) {
    const exists = current.unanswered.some((item) => item.question === question);
    if (!exists) current.unanswered.unshift({ question, at: new Date().toISOString() });
    current.unanswered = current.unanswered.slice(0, 40);
  }
}

export function assistantInsightSnapshot() {
  const current = store();
  return {
    startedAt: current.startedAt,
    conversations: current.conversations,
    messages: current.messages,
    enquiries: current.enquiries,
    escalations: current.escalations,
    failures: current.failures,
    retrievals: current.retrievals,
    programmes: [...current.programmes.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    unanswered: current.unanswered.slice(0, 12),
    note: "These figures come from the current server process. They reset when the server restarts and are not a permanent archive.",
  };
}
