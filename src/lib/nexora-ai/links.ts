export function safeHref(value: string) {
  const candidate = value.trim();
  if (/^\/courses\/[a-z0-9-]+$/.test(candidate)) return candidate;
  try {
    const url = new URL(candidate);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.href;
  } catch {
    return null;
  }
}
