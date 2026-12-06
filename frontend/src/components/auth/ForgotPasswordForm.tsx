"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { FocusedStatus } from "@/components/auth/FocusedStatus";
import { FormField } from "@/components/auth/FormField";
import { SubmitButton } from "@/components/auth/SubmitButton";
import { Input } from "@/components/ui/input";
import { sendPasswordReset } from "@/lib/auth/actions";
import { AUTH_MESSAGES } from "@/lib/auth/errors";
import {
  forgotPasswordSchema,
  type ForgotPasswordValues,
} from "@/lib/auth/schemas";

// FRD §3.4: always the same success message, so it never reveals whether the email exists.
export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  async function onSubmit({ email }: ForgotPasswordValues) {
    // FRD §3.4: the same message whatever happens. Supabase only rate-limits resends for real
    // accounts, so even a rate-limit error would reveal that the email exists.
    await sendPasswordReset(email);
    setSent(true);
  }

  if (sent) {
    return (
      <FocusedStatus className="text-sm">
        {AUTH_MESSAGES.resetLinkSent}
      </FocusedStatus>
    );
  }

  return (
    <form
      // Before hydration the browser submits the form itself: POST keeps the fields
      // out of the URL, history and server logs (TRD §12).
      method="post"
      className="flex flex-col gap-4"
      onSubmit={handleSubmit(onSubmit)}
      noValidate
    >
      <FormField label="Email" error={errors.email?.message}>
        {(control) => (
          <Input
            type="email"
            autoComplete="email"
            {...control}
            {...register("email")}
          />
        )}
      </FormField>
      <SubmitButton pending={isSubmitting} label="Send reset link" />
    </form>
  );
}
