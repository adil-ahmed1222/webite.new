import type { ReactNode } from "react";
import { safeHref } from "@/lib/nexora-ai/links";

function linkLabel(href: string, label: string) {
  if (href.startsWith("/courses/") && label.startsWith("/courses/")) return "View programme";
  try {
    const host = new URL(href).hostname;
    if (host === "wa.me" && (/^https?:/i.test(label) || label === href))
      return "WhatsApp the admissions team";
  } catch {
    return label;
  }
  return label;
}

function inline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern =
    /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|`([^`]+)`|https?:\/\/[^\s)]+|\/courses\/[a-z0-9-]+/g;
  let last = 0;
  let index = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > last) nodes.push(text.slice(last, start));
    const key = `${keyPrefix}-${index}`;
    index += 1;
    if (match[1] && match[2]) {
      const href = safeHref(match[2]);
      nodes.push(
        href ? (
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-cyan underline underline-offset-2"
          >
            {linkLabel(href, match[1])}
          </a>
        ) : (
          match[0]
        ),
      );
    } else if (match[3]) {
      nodes.push(
        <strong key={key} className="font-semibold">
          {match[3]}
        </strong>,
      );
    } else if (match[4]) {
      nodes.push(
        <code key={key} className="rounded bg-background/70 px-1 py-0.5 text-[0.85em]">
          {match[4]}
        </code>,
      );
    } else {
      const bare = match[0].replace(/[.,;:]+$/, "");
      const href = safeHref(bare);
      nodes.push(
        href ? (
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-cyan underline underline-offset-2"
          >
            {linkLabel(href, bare)}
          </a>
        ) : (
          match[0]
        ),
      );
    }
    last = start + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function textBlocks(text: string, keyPrefix: string) {
  const lines = text.split("\n");
  const blocks: ReactNode[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  function flushParagraph() {
    if (paragraph.length === 0) return;
    const value = paragraph.join("\n");
    blocks.push(
      <p key={`${keyPrefix}-p-${blocks.length}`} className="whitespace-pre-wrap">
        {inline(value, `${keyPrefix}-p-${blocks.length}`)}
      </p>,
    );
    paragraph = [];
  }

  function flushList() {
    if (!list) return;
    const ListTag = list.ordered ? "ol" : "ul";
    const items = list.items;
    blocks.push(
      <ListTag
        key={`${keyPrefix}-l-${blocks.length}`}
        className={`my-1 space-y-1 pl-4 ${list.ordered ? "list-decimal" : "list-disc"}`}
      >
        {items.map((item, itemIndex) => (
          <li key={`${keyPrefix}-li-${blocks.length}-${itemIndex}`}>
            {inline(item, `${keyPrefix}-li-${itemIndex}`)}
          </li>
        ))}
      </ListTag>,
    );
    list = null;
  }

  lines.forEach((line) => {
    const bullet = /^(?:[-*]|\d+\.)\s+(.+)$/.exec(line.trim());
    if (bullet?.[1]) {
      flushParagraph();
      const ordered = /^\d+\./.test(line.trim());
      if (!list || list.ordered !== ordered) {
        flushList();
        list = { ordered, items: [] };
      }
      list.items.push(bullet[1]);
      return;
    }
    if (!line.trim()) {
      flushParagraph();
      flushList();
      return;
    }
    flushList();
    paragraph.push(line);
  });
  flushParagraph();
  flushList();
  return blocks;
}

function softenTables(value: string) {
  return value
    .replace(/[\u200b\u200c\u200d\ufeff]/g, "")
    .split("\n")
    .filter((line) => !/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(line))
    .map((line) => {
      if (!line.includes("|")) return line;
      const cells = line
        .split("|")
        .map((cell) => cell.trim())
        .filter(Boolean);
      return cells.length > 1 ? cells.join(" — ") : line;
    })
    .join("\n");
}

export function ChatMarkdown({ text }: { text: string }) {
  const source = softenTables(text);
  const blocks: ReactNode[] = [];
  const pattern = /```[a-z0-9]*\n?([\s\S]*?)```/gi;
  let last = 0;
  let index = 0;
  for (const match of source.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > last) blocks.push(...textBlocks(source.slice(last, start), `t-${index}`));
    blocks.push(
      <pre
        key={`code-${index}`}
        className="my-2 max-w-full overflow-x-auto rounded-xl bg-background/80 p-3 text-xs leading-5"
      >
        <code>{match[1]?.replace(/\n$/, "")}</code>
      </pre>,
    );
    last = start + match[0].length;
    index += 1;
  }
  if (last < source.length) blocks.push(...textBlocks(source.slice(last), `t-${index}`));
  return <div className="space-y-2 break-words">{blocks}</div>;
}
