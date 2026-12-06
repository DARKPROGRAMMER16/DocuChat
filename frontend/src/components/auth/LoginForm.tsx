"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { FormError } from "@/components/auth/FormError";
import { FormField } from "@/components/auth/FormField";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { OrDivider } from "@/components/auth/OrDivider";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { SubmitButton } from "@/components/auth/SubmitButton";
import { Input } from "@/components/ui/input";
import { signInWithPassword } from "@/lib/auth/actions";
import { loginSchema, type LoginValues } from "@/lib/auth/schemas";

type LoginFormProps = {
  /** Already checked with safeNextPath. */
  next: string;
  initialError: string | null;
  /** Shown once as a toast, e.g. "Your session expired" (FRD §4.6). */
  notice?: string | null;
};

// FRD §3.3.
export function LoginForm({
  next,
  initialError,
  notice = null,
}: LoginFormProps) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(initialError);

  useEffect(() => {
    // Fixed id: StrictMode runs effects twice in development.
    if (notice) toast.info(notice, { id: "login-notice" });
  }, [notice]);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });

  async function onSubmit(values: LoginValues) {
    setFormError(null);
    const error = await signInWithPassword(values);
    if (error) {
      setFormError(error);
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <GoogleButton next={next} onError={setFormError} />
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
        <FormField
          label="Password"
          error={errors.password?.message}
          labelAction={
            <Link
              href="/forgot-password"
              // FR-61: a 44 px target on mobile; links inside sentences stay inline.
              className="inline-flex items-center text-sm underline-offset-4 hover:underline max-lg:min-h-11"
            >
              Forgot password?
            </Link>
          }
        >
          {(control) => (
            <PasswordInput
              autoComplete="current-password"
              {...control}
              {...register("password")}
            />
          )}
        </FormField>
        <FormError message={formError} />
        <SubmitButton pending={isSubmitting} label="Log in" />
      </form>
    </div>
  );
}
