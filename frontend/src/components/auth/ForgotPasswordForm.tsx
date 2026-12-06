"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { FormError } from "@/components/auth/FormError";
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
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  async function onSubmit({ email }: ForgotPasswordValues) {
    setFormError(null);
    const error = await sendPasswordReset(email);
    // Only a rate limit is worth showing; anything else would hint at whether the account exists.
    if (error === AUTH_MESSAGES.rateLimited) {
      setFormError(error);
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <p role="status" className="text-sm">
        {AUTH_MESSAGES.resetLinkSent}
      </p>
    );
  }

  return (
    <form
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
      <FormError message={formError} />
      <SubmitButton pending={isSubmitting} label="Send reset link" />
    </form>
  );
}
