import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AuthCard } from "@/components/auth/AuthCard";
import { LoginForm } from "@/components/auth/LoginForm";
import { Skeleton } from "@/components/ui/skeleton";
import { AUTH_MESSAGES } from "@/lib/auth/errors";
import {
  LINK_ERROR_PARAM,
  LINK_ERROR_VALUE,
  SESSION_EXPIRED_PARAM,
  SESSION_EXPIRED_VALUE,
  safeNextPath,
} from "@/lib/auth/routes";

export const metadata: Metadata = { title: "Log in · DocuChat" };

type SearchParams = PageProps<"/login">["searchParams"];

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

// Reads searchParams inside Suspense so the card shell can prerender (cacheComponents).
async function LoginFormFromParams({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const next = safeNextPath(firstValue(params.next));
  const linkExpired = firstValue(params[LINK_ERROR_PARAM]) === LINK_ERROR_VALUE;
  const sessionExpired =
    firstValue(params[SESSION_EXPIRED_PARAM]) === SESSION_EXPIRED_VALUE;

  return (
    <LoginForm
      next={next}
      initialError={linkExpired ? AUTH_MESSAGES.linkExpired : null}
      notice={sessionExpired ? AUTH_MESSAGES.sessionExpired : null}
    />
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthCard
      title="Log in"
      footer={
        <>
          New here?{" "}
          <Link
            href="/signup"
            className="text-foreground underline-offset-4 hover:underline"
          >
            Create an account
          </Link>
        </>
      }
    >
      <Suspense fallback={<Skeleton className="h-72 w-full" />}>
        <LoginFormFromParams searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}
