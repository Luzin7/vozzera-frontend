const DOT_DELAYS = ["0ms", "160ms", "320ms"];

export function TypingIndicator({ text }: Readonly<{ text: string | null }>) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex h-6 shrink-0 items-center gap-1.5 px-4 text-xs text-muted-foreground"
    >
      {text && (
        <>
          <span aria-hidden="true" className="flex shrink-0 items-center gap-0.5">
            {DOT_DELAYS.map((delay) => (
              <span
                key={delay}
                data-typing-dot=""
                style={{ animationDelay: delay }}
                className="h-1 w-1 animate-pulse rounded-full bg-primary [animation-duration:1.2s] motion-reduce:animate-none"
              />
            ))}
          </span>
          <span className="min-w-0 truncate">{text}</span>
        </>
      )}
    </div>
  );
}
