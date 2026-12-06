"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { CheckEmail } from "@/components/auth/CheckEmail";
import { FormError } from "@/components/auth/FormError";
import { FormField } from "@/components/auth/FormField";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { OrDivider } from "@/components/auth/OrDivider";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { SubmitButton } from "@/components/auth/SubmitButton";
import { Input } from "@/components/ui/input";
import { signUp } from "@/lib/auth/actions";
import { HOME_PATH } from "@/lib/auth/routes";
import { signupSchema, type SignupValues } from "@/lib/auth/schemas";

// FRD §3.2 and §4.1.
export function SignupForm() {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupValues>({ resolver: zodResolver(signupSchema) });

  async function onSubmit({ email, password }: SignupValues) {
    setFormError(null);
    const result = await signUp({ email, password });
    if (result.status === "error") {
      setFormError(result.message);
    } else if (result.status === "check_email") {
      setSentTo(email);
    } else {
      router.replace(HOME_PATH);
      router.refresh();
    }
  }

  if (sentTo) {
    return <CheckEmail email={sentTo} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <GoogleButton next={HOME_PATH} onError={setFormError} />
      <OrDivider />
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
        <FormField label="Password" error={errors.password?.message}>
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
        <SubmitButton pending={isSubmitting} label="Create account" />
      </form>
    </div>
  );
}
