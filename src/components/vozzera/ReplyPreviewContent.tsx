import { replyPreviewParts } from "@/lib/vozzera/reply-preview";

export function ReplyPreviewContent({
  content,
}: Readonly<{
  content: string | null | undefined;
}>) {
  const parts = replyPreviewParts(content);
  if (parts.length === 0) return null;

  return (
    <>
      {parts.map((part, index) => {
        if (part.kind === "text") {
          return <span key={index}>{part.text}</span>;
        }

        return (
          <a
            key={index}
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
