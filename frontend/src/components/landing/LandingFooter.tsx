import { GITHUB_URL } from "@/lib/site";

// FRD §3.1 footer.
export function LandingFooter() {
  return (
    <footer className="mt-auto flex flex-col items-center gap-1 border-t px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center text-sm text-muted-foreground sm:flex-row sm:justify-center sm:gap-3">
      <p>Built with Next.js, FastAPI, LangChain and open models.</p>
      <a
        href={GITHUB_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center text-foreground underline-offset-4 hover:underline"
      >
        GitHub
      </a>
    </footer>
  );
}
