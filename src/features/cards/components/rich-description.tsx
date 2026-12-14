"use client";

import type { ReactNode } from "react";
import { Link2 } from "lucide-react";

import { cn } from "@/lib/utils";

type DescriptionBlock =
  | { type: "text"; text: string }
  | { type: "link"; url: string; label: string };

const MARKDOWN_LINK =
  /^\[([^\]]+)\]\(\s*(https?:\/\/[^\s)]+)(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)$/;
const BARE_LINK = /^(https?:\/\/[^\s<>()]+)$/;
const INLINE_LINK =
  /\[([^\]]+)\]\(\s*(https?:\/\/[^\s)]+)(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)|(https?:\/\/[^\s<>()]+)/g;

function safeUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

function trimBareUrl(value: string) {
  return value.replace(/[.,;:!?]+$/, "");
}

/** Split a description into text blocks and standalone link previews. */
export function descriptionBlocks(text: string): DescriptionBlock[] {
  const blocks: DescriptionBlock[] = [];
  let buffer = "";

  const flush = () => {
    const text = buffer.replace(/\n+$/, "");
    if (!text) {
      buffer = "";
      return;
    }
    blocks.push({ type: "text", text });
    buffer = "";
  };

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    const markdown = trimmed.match(MARKDOWN_LINK);
    if (markdown && safeUrl(markdown[2])) {
      flush();
      blocks.push({ type: "link", url: markdown[2], label: markdown[1] });
      continue;
    }
    const bare = trimmed.match(BARE_LINK);
    if (bare) {
      const url = trimBareUrl(bare[1]);
      if (safeUrl(url)) {
        flush();
        blocks.push({ type: "link", url, label: url });
        continue;
      }
      // Keep non-URL bare matches as text.
      buffer += `${buffer ? "\n" : ""}${line}`;
      continue;
    }
    buffer += `${buffer ? "\n" : ""}${line}`;
  }

  flush();
  return blocks;
}

function InlineText({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(INLINE_LINK)) {
    const index = match.index ?? 0;
    if (index > lastIndex) parts.push(text.slice(lastIndex, index));
    const label = match[1] ?? match[3];
    const rawUrl = match[2] ?? match[3];
    const url = trimBareUrl(rawUrl);
    if (safeUrl(url)) {
      parts.push(
        <a
          key={`${index}-${url}`}
          href={url}
          target="_blank"
          rel="noreferrer noopener"
          className="break-all rounded-sm font-medium text-brand underline decoration-brand/40 underline-offset-2 transition-colors hover:decoration-brand focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {label}
        </a>,
      );
    } else {
      parts.push(label);
    }
    lastIndex = index + match[0].length;
  }

  if (lastIndex < text.length) parts.push(text.slice(lastIndex));
  return <>{parts}</>;
}

function LinkPreview({ url, label }: { url: string; label: string }) {
  const parsed = safeUrl(url);
  if (!parsed) return null;
  const host = parsed.hostname.replace(/^www\./, "");
  const path = decodeURIComponent(parsed.pathname).replace(/\/$/, "");
  const labelIsUrl = /^https?:\/\//i.test(label.trim()) || !label.trim();
  const title = labelIsUrl ? `${host}${path}` : label.trim();
  const favicon = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`;

  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer noopener"
      className="group flex min-w-0 items-center gap-2.5 rounded-lg border border-border/70 bg-muted/20 px-3 py-2.5 transition-colors hover:border-foreground/20 hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <span className="relative grid size-7 shrink-0 place-items-center overflow-hidden rounded-md border border-border/60 bg-background">
        <Link2 className="size-3.5 text-muted-foreground" aria-hidden />
        <span
          aria-hidden
          className="absolute inset-0 bg-center bg-no-repeat"
          style={{
            backgroundImage: `url(${favicon})`,
            backgroundSize: "16px 16px",
          }}
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-medium text-foreground">
          {title}
        </span>
        {title !== host ? (
          <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
            {host}
          </span>
        ) : null}
      </span>
      <Link2
        className="size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
        aria-hidden
      />
    </a>
  );
}

export function RichDescription({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const blocks = descriptionBlocks(text);
  return (
    <div className={cn("space-y-2", className)}>
      {blocks.map((block, index) =>
        block.type === "text" ? (
          <p
            key={`text-${index}`}
            className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground"
          >
            <InlineText text={block.text} />
          </p>
        ) : (
          <LinkPreview
            key={`link-${index}-${block.url}`}
            url={block.url}
            label={block.label}
          />
        ),
      )}
      {!text.trim() && (
        <p className="text-sm text-muted-foreground">No description yet.</p>
      )}
    </div>
  );
}
