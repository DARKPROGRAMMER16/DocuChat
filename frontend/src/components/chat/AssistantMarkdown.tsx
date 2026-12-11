import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

import { cn } from "cn";
import { normalizeCitationBrackets } from "@/lib/chat";

// FR-45 / TRD §11: Markdown without raw HTML (react-markdown skips it unless rehype-raw is
// added). Links render as plain text and images as their alt text: an answer can repeat
// text injected into the PDF, and a link or image URL could leak data or mislead.
// Wide tables and code scroll sideways inside their own box; a focusable, named region lets
// keyboard users scroll them too (FR-62; Safari doesn't make scroll boxes focusable).
const SCROLL_REGION =
  "my-2 overflow-x-auto rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

const COMPONENTS: Components = {
  a: ({ children }) => <span>{children}</span>,
  img: ({ alt }) => (alt ? <span>{alt}</span> : null),
  table: ({ children }) => (
    <div
      role="region"
      aria-label="Table"
      tabIndex={0}
      className={SCROLL_REGION}
    >
      <table>{children}</table>
    </div>
  ),
  pre: ({ children }) => (
    <pre
      role="region"
      aria-label="Code block"
      tabIndex={0}
      className={cn(SCROLL_REGION, "bg-muted p-3")}
    >
      {children}
    </pre>
  ),
};

const PROSE =
  "text-sm leading-relaxed break-words [&_p]:my-2 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0 " +
  "[&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 " +
  "[&_li]:my-0.5 [&_strong]:font-semibold [&_h1]:font-semibold [&_h2]:font-semibold " +
  "[&_h3]:font-semibold [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:text-[0.85em] " +
  "[&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_th]:border [&_th]:px-2 [&_th]:py-1 [&_th]:text-left " +
  "[&_td]:border [&_td]:px-2 [&_td]:py-1 [&_blockquote]:border-l-2 [&_blockquote]:pl-3";

// While streaming, a blinking cursor follows the last block (FRD §3.7).
const CURSOR =
  "[&>*:last-child]:after:ml-0.5 [&>*:last-child]:after:animate-pulse [&>*:last-child]:after:content-['▍']";

export function AssistantMarkdown({
  text,
  streaming = false,
}: {
  text: string;
  streaming?: boolean;
}) {
  return (
    <div className={cn(PROSE, streaming && CURSOR)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={COMPONENTS}>
        {normalizeCitationBrackets(text)}
      </ReactMarkdown>
    </div>
  );
}
