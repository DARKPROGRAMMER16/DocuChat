// A static picture of a chat turn under the hero (FRD §3.1), drawn with the same shapes as the
// real chat (user bubble, answer, citation chip) so the page shows what the product does.
export function ExampleChat() {
  return (
    <figure className="mx-auto w-full max-w-xl rounded-2xl border bg-card p-4 text-left text-sm shadow-sm sm:p-5">
      <figcaption className="sr-only">
        An example question and answer
      </figcaption>
      <div className="flex justify-end">
        <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary/10 px-3.5 py-2">
          How long is the notice period if I want to move out?
        </p>
      </div>
      <div className="mt-4 flex flex-col items-start gap-2">
        <p className="leading-relaxed">
          You need to give{" "}
          <strong className="font-semibold">
            two months&apos; written notice
          </strong>{" "}
          before the end of a rental month [p. 4].
        </p>
        {/* A picture of a chip, not a button; the answer text already says [p. 4]. */}
        <span
          aria-hidden
          className="inline-flex h-8 cursor-default items-center rounded-full border px-3 text-xs font-medium select-none"
        >
          p. 4
        </span>
      </div>
    </figure>
  );
}
