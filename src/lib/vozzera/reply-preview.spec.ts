import { describe, expect, it } from "vitest";

import {
  REPLY_PREVIEW_MAX_LENGTH,
  replyPreviewParts,
  replyPreviewText,
} from "@/lib/vozzera/reply-preview";

describe("replyPreviewText", () => {
  it("returns an empty string without content", () => {
    expect(replyPreviewText(null)).toBe("");
    expect(replyPreviewText(undefined)).toBe("");
  });

  it("keeps the text when it fits the limit", () => {
    const text = "a".repeat(REPLY_PREVIEW_MAX_LENGTH);
    expect(replyPreviewText(text)).toBe(text);
  });

  it("truncates above the limit and marks the cut", () => {
    const text = "a".repeat(REPLY_PREVIEW_MAX_LENGTH + 1);
    expect(replyPreviewText(text)).toBe(`${"a".repeat(REPLY_PREVIEW_MAX_LENGTH)}…`);
  });

  it("collapses line breaks into a single line", () => {
    expect(replyPreviewText("oi\n  tudo bem")).toBe("oi tudo bem");
  });

  it("drops the markdown markers", () => {
    expect(replyPreviewText("**resenha** hoje")).toBe("resenha hoje");
  });

  it("keeps blocks on a single line", () => {
    expect(replyPreviewText("# Resenha\n- hoje\n- amanhã")).toBe("Resenha hoje amanhã");
  });

  it("counts the limit on the text without markers", () => {
    const text = "a".repeat(REPLY_PREVIEW_MAX_LENGTH);
    expect(replyPreviewText(`**${text}**`)).toBe(text);
  });
});

describe("replyPreviewParts", () => {
  it("returns empty array without content", () => {
    expect(replyPreviewParts(null)).toEqual([]);
    expect(replyPreviewParts("")).toEqual([]);
  });

  it("preserves bare http and https urls as links", () => {
    expect(replyPreviewParts("Veja https://vozzera.app/docs agora")).toEqual([
      { kind: "text", text: "Veja " },
      { kind: "link", label: "https://vozzera.app/docs", url: "https://vozzera.app/docs" },
      { kind: "text", text: " agora" },
    ]);
  });

  it("preserves markdown link labels and full urls", () => {
    expect(replyPreviewParts("Leia [a doc](https://vozzera.app/guia).")).toEqual([
      { kind: "text", text: "Leia " },
      { kind: "link", label: "a doc", url: "https://vozzera.app/guia" },
      { kind: "text", text: "." },
    ]);
  });

  it("does not turn unsafe schemes into links", () => {
    expect(replyPreviewParts("[clique](javascript:alert(1))")).toEqual([
      { kind: "text", text: "[clique](javascript:alert(1))" },
    ]);
  });

  it("truncates only the visible label while keeping the full url", () => {
    const url = `https://vozzera.app/${"x".repeat(REPLY_PREVIEW_MAX_LENGTH + 20)}`;
    const parts = replyPreviewParts(`Veja ${url}`);
    expect(parts).toHaveLength(2);
    expect(parts[1]).toMatchObject({ kind: "link", url });
    expect(parts[1]?.kind === "link" && parts[1].label.endsWith("…")).toBe(true);
    expect(parts[1]?.kind === "link" && parts[1].label.length).toBeLessThan(url.length);
  });
});
