"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";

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
};

// FRD §3.3.
export function LoginForm({ next, initialError }: LoginFormProps) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(initialError);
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
              className="text-sm underline-offset-4 hover:underline"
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
