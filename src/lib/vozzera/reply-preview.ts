import {
  inlinePlainText,
  markdownPlainText,
  parseBlocks,
  type Block,
  type Inline,
} from "@/lib/vozzera/markdown";

export const REPLY_PREVIEW_MAX_LENGTH = 120;

export type ReplyPreviewPart =
  { kind: "text"; text: string } | { kind: "link"; label: string; url: string };

const SAFE_URL_PATTERN = /^https?:\/\//i;

function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, " ");
}

function appendText(parts: ReplyPreviewPart[], value: string): void {
  const text = collapseWhitespace(value);
  if (!text) return;

  const last = parts.at(-1);
  if (last?.kind === "text") {
    last.text += text;
    return;
  }

  parts.push({ kind: "text", text });
}

function collectInlineParts(nodes: Inline[], parts: ReplyPreviewPart[]): void {
  for (const node of nodes) {
    if (node.kind === "text" || node.kind === "code") {
      appendText(parts, node.text);
      continue;
    }

    if (node.kind === "room") {
      appendText(parts, `#${node.roomName}`);
      continue;
    }

    if (node.kind === "link" && SAFE_URL_PATTERN.test(node.url)) {
      const label = collapseWhitespace(inlinePlainText(node.children)).trim() || node.url;
      parts.push({ kind: "link", label, url: node.url });
      continue;
    }

    collectInlineParts(node.children, parts);
  }
}

function collectBlockParts(block: Block, parts: ReplyPreviewPart[]): void {
  if (block.kind === "code") {
    appendText(parts, block.text);
    return;
  }

  if (block.kind === "list") {
    for (const [index, item] of block.items.entries()) {
      if (index > 0) appendText(parts, " ");
      collectInlineParts(item, parts);
    }
    return;
  }

  collectInlineParts(block.children, parts);
}

function trimEdges(parts: ReplyPreviewPart[]): ReplyPreviewPart[] {
  const result = parts.map((part) => (part.kind === "text" ? { ...part } : part));

  const first = result[0];
  if (first?.kind === "text") {
    first.text = first.text.trimStart();
    if (!first.text) result.shift();
  }

  const last = result.at(-1);
  if (last?.kind === "text") {
    last.text = last.text.trimEnd();
    if (!last.text) result.pop();
  }

  return result;
}

function partText(part: ReplyPreviewPart): string {
  return part.kind === "text" ? part.text : part.label;
}

function appendEllipsis(
  truncated: ReplyPreviewPart[],
  part: ReplyPreviewPart,
  remaining: number,
): void {
  const sliced = partText(part).slice(0, remaining).trimEnd();
  if (part.kind === "link") {
    truncated.push({ kind: "link", label: `${sliced}…`, url: part.url });
    return;
  }

  if (sliced) {
    truncated.push({ kind: "text", text: `${sliced}…` });
    return;
  }

  const last = truncated.at(-1);
  if (last?.kind === "text") last.text = `${last.text.trimEnd()}…`;
  if (last?.kind === "link") last.label = `${last.label}…`;
}

function truncateParts(parts: ReplyPreviewPart[], maxLength: number): ReplyPreviewPart[] {
  const totalLength = parts.reduce((sum, part) => sum + partText(part).length, 0);
  if (totalLength <= maxLength) return parts;

  const truncated: ReplyPreviewPart[] = [];
  let remaining = maxLength;

  for (const part of parts) {
    if (remaining <= 0) break;

    const length = partText(part).length;
    if (length <= remaining) {
      truncated.push(part);
      remaining -= length;
      continue;
    }

    appendEllipsis(truncated, part, remaining);
    break;
  }

  return truncated;
}

export function replyPreviewParts(content: string | null | undefined): ReplyPreviewPart[] {
  if (!content) return [];

  const blocks = parseBlocks(content);
  const rawParts: ReplyPreviewPart[] = [];

  for (const [index, block] of blocks.entries()) {
    if (index > 0) appendText(rawParts, " ");
    collectBlockParts(block, rawParts);
  }

  return truncateParts(trimEdges(rawParts), REPLY_PREVIEW_MAX_LENGTH);
}

export function replyPreviewText(content: string | null | undefined): string {
  if (!content) return "";

  const text = markdownPlainText(content).replace(/\s+/g, " ").trim();
  if (text.length <= REPLY_PREVIEW_MAX_LENGTH) return text;

  return `${text.slice(0, REPLY_PREVIEW_MAX_LENGTH).trimEnd()}…`;
}
