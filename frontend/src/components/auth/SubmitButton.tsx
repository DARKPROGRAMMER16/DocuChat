import { Loader2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";

// FRD §3.2: disabled while submitting, with a spinner.
export function SubmitButton({
  pending,
  label,
}: {
  pending: boolean;
  label: string;
}) {
  return (
    <Button type="submit" size="lg" className="w-full" disabled={pending}>
      {pending && <Loader2Icon className="animate-spin" aria-hidden />}
      {label}
    </Button>
  );
}
