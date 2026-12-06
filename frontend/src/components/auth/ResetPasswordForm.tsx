"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { FormError } from "@/components/auth/FormError";
import { FormField } from "@/components/auth/FormField";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { SubmitButton } from "@/components/auth/SubmitButton";
import { updatePassword } from "@/lib/auth/actions";
import { AUTH_MESSAGES } from "@/lib/auth/errors";
import { HOME_PATH } from "@/lib/auth/routes";
import {
  resetPasswordSchema,
  type ResetPasswordValues,
} from "@/lib/auth/schemas";

// FRD §3.4: reached from the recovery email link, which signs the user in first.
export function ResetPasswordForm() {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
  });

  async function onSubmit({ password }: ResetPasswordValues) {
    setFormError(null);
    const error = await updatePassword(password);
    if (error) {
      setFormError(error);
      return;
    }
    toast.success(AUTH_MESSAGES.passwordUpdated);
    router.replace(HOME_PATH);
    router.refresh();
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
      <FormField label="New password" error={errors.password?.message}>
        {(control) => (
          <PasswordInput
            autoComplete="new-password"
            {...control}
            {...register("password")}
          />
        )}
      </FormField>
      <FormField
        label="Confirm password"
        error={errors.confirmPassword?.message}
      >
        {(control) => (
          <PasswordInput
            autoComplete="new-password"
            {...control}
            {...register("confirmPassword")}
          />
        )}
      </FormField>
      <FormError message={formError} />
      <SubmitButton pending={isSubmitting} label="Update password" />
    </form>
  );
}
