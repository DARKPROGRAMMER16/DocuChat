// FRD §3.7: shown before the first token arrives.
export function ThinkingDots() {
  return (
    <span
      role="status"
      aria-label="Thinking"
      className="flex h-5 items-center gap-1"
    >
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          aria-hidden
          className="size-1.5 animate-bounce rounded-full bg-muted-foreground"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  );
}
