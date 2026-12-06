import { MessageTime } from "@/components/chat/MessageTime";

// FRD §3.7: right aligned, primary-tinted bubble, plain text (no Markdown).
export function UserMessage({
  content,
  createdAt,
}: {
  content: string;
  createdAt?: string;
}) {
  const bubble = (
    <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary/10 px-3.5 py-2 text-sm break-words whitespace-pre-wrap lg:max-w-[70%]">
      {content}
    </div>
  );
  return (
    <li className="flex justify-end">
      {createdAt ? <MessageTime iso={createdAt}>{bubble}</MessageTime> : bubble}
    </li>
  );
}
