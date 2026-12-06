import { FileUpIcon, MessageSquareTextIcon, QuoteIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { publicEnv } from "@/lib/env";

type Step = { title: string; text: string; Icon: LucideIcon };

// FRD §3.1: three cards, 1 Upload, 2 Ask, 3 Get cited answers.
const STEPS: readonly Step[] = [
  {
    title: "Upload",
    text: `Add a PDF of up to ${publicEnv.maxUploadMb} MB and ${publicEnv.maxPages} pages. It's ready in a moment.`,
    Icon: FileUpIcon,
  },
  {
    title: "Ask",
    text: "Ask in plain language. Follow-up questions keep the context of the chat.",
    Icon: MessageSquareTextIcon,
  },
  {
    title: "Get cited answers",
    text: "Answers stream in with the page numbers they come from, so you can check them.",
    Icon: QuoteIcon,
  },
];

export function HowItWorks() {
  return (
    <section
      aria-labelledby="how-it-works"
      className="mx-auto w-full max-w-5xl px-4 pb-16 sm:px-6"
    >
      <h2
        id="how-it-works"
        className="mb-6 text-center text-2xl font-semibold tracking-tight"
      >
        How it works
      </h2>
      <ol className="grid gap-4 sm:grid-cols-3">
        {STEPS.map(({ title, text, Icon }, index) => (
          <li
            key={title}
            className="flex flex-col gap-3 rounded-xl border bg-card p-5 text-card-foreground"
          >
            <div className="flex items-center gap-3">
              <span
                aria-hidden
                className="flex size-9 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold"
              >
                {index + 1}
              </span>
              <Icon aria-hidden className="size-5 text-muted-foreground" />
            </div>
            <h3 className="font-semibold">{title}</h3>
            <p className="text-sm text-muted-foreground">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
