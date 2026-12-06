import { MailCheckIcon } from "lucide-react";

import { FocusedStatus } from "@/components/auth/FocusedStatus";

// FRD §3.2: replaces the sign-up form once the confirmation email is sent.
export function CheckEmail({ email }: { email: string }) {
  return (
    <FocusedStatus className="flex flex-col items-center gap-3 py-2 text-center">
      <MailCheckIcon className="size-8 text-muted-foreground" aria-hidden />
      <p className="text-lg font-medium">Check your email.</p>
      <p className="text-sm text-muted-foreground">
        We sent a confirmation link to{" "}
        <strong className="text-foreground">{email}</strong>.
      </p>
    </FocusedStatus>
  );
}
