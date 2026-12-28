export type ConversationTurn = { role: "user" | "assistant"; content: string };
export type ReplyLanguage = "english" | "hindi" | "urdu" | "hinglish";

const hinglish =
  /\b(kya|kitni|kitne|kitna|kaise|kaun|mujhe|chahiye|batao|bata|hai|hain|hoon|nahi|nahin|wala|wali|mein|main|ke|ki|ka|aur|yeh|ye)\b/i;

export function detectLanguage(text: string): ReplyLanguage {
  if (/\p{Script=Devanagari}/u.test(text)) return "hindi";
  if (/\p{Script=Arabic}/u.test(text)) return "urdu";
  if (hinglish.test(text)) return "hinglish";
  return "english";
}

export function summariseConversation(messages: ConversationTurn[]) {
  const questions = messages
    .filter((message) => message.role === "user")
    .map((message) => message.content);
  const latest = questions.at(-1) ?? "";
  const earlier = questions.slice(0, -1).slice(-4).join(" | ").slice(0, 420);
  return {
    language: detectLanguage(latest),
    summary: earlier
      ? `Earlier in this conversation the student asked: ${earlier}`
      : "This is the start of the conversation.",
  };
}
