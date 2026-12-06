import { Button } from "@/components/ui/button";
import { EXAMPLE_QUESTIONS } from "@/lib/chat";

type ChatEmptyStateProps = {
  title: string;
  onAsk: (question: string) => void;
  disabled: boolean;
};

// FRD §3.7 welcome state: tapping a chip sends it.
export function ChatEmptyState({
  title,
  onAsk,
  disabled,
}: ChatEmptyStateProps) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-lg">
        Ask anything about <strong className="break-words">{title}</strong>.
      </p>
      <ul
        aria-label="Example questions"
        className="flex flex-wrap justify-center gap-2"
      >
        {EXAMPLE_QUESTIONS.map((question) => (
          <li key={question}>
            <Button
              variant="outline"
              className="h-auto min-h-11 rounded-full whitespace-normal"
              disabled={disabled}
              onClick={() => onAsk(question)}
            >
              {question}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
