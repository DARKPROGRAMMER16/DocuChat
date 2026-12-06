import type { Metadata } from "next";
import Link from "next/link";

import { AuthCard } from "@/components/auth/AuthCard";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";

export const metadata: Metadata = { title: "Set a new password · DocuChat" };

export default function ResetPasswordPage() {
  return (
    <AuthCard
      title="Set a new password"
      footer={
        <>
          Link expired?{" "}
          <Link
            href="/forgot-password"
            className="text-foreground underline-offset-4 hover:underline"
          >
            Request a new one
          </Link>
        </>
      }
    >
      <ResetPasswordForm />
    </AuthCard>
  );
}
