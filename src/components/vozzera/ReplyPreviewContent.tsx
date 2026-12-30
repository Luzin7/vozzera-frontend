import { replyPreviewParts, type ReplyPreviewPart } from "@/lib/vozzera/reply-preview";

function withContentKeys(
  parts: ReplyPreviewPart[],
): Array<{ key: string; part: ReplyPreviewPart }> {
  let offset = 0;
  return parts.map((part) => {
    const start = offset;
    const text = part.kind === "text" ? part.text : part.label;
    offset += text.length;
    const key =
      part.kind === "link"
        ? `link-${start}-${part.url}`
        : `text-${start}-${part.text.slice(0, 12)}`;
    return { key, part };
  });
}

export function ReplyPreviewContent({
  content,
}: Readonly<{
  content: string | null | undefined;
}>) {
  const parts = withContentKeys(replyPreviewParts(content));
  if (parts.length === 0) return null;

  return (
    <>
      {parts.map(({ key, part }) => {
        if (part.kind === "text") {
          return <span key={key}>{part.text}</span>;
        }

        return (
          <a
            key={key}
            href={part.url}
            target="_blank"
            rel="noopener noreferrer"
            title={part.url}
            onClick={(event) => event.stopPropagation()}
            className="pointer-events-auto relative z-10 text-primary underline decoration-primary/50 underline-offset-2 hover:decoration-primary"
          >
            {part.label}
          </a>
        );
      })}
    </>
  );
}
