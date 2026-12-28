const modelPattern = /^[a-z0-9][a-z0-9._/-]{1,80}$/i;

export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";
export const FALLBACK_GROQ_MODEL = "openai/gpt-oss-20b";

export function configuredGroqModel() {
  const configured = process.env["GROQ_MODEL"]?.trim();
  if (configured && modelPattern.test(configured)) return configured;
  return DEFAULT_GROQ_MODEL;
}
