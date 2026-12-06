"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { authErrorMessage } from "@/lib/auth/errors";
import { authCallbackUrl } from "@/lib/auth/routes";
import { publicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";

type GoogleButtonProps = {
  next: string;
  onError: (message: string) => void;
};

// FRD §4.2: Google OAuth, back through /auth/callback to `next`.
export function GoogleButton({ next, onError }: GoogleButtonProps) {
  const [pending, setPending] = useState(false);

  async function signInWithGoogle() {
    setPending(true);
    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: authCallbackUrl(publicEnv.siteUrl, next) },
    });
    // On success the browser is already leaving for Google.
    if (error) {
      setPending(false);
      onError(authErrorMessage(error));
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      className="w-full"
      disabled={pending}
      onClick={signInWithGoogle}
    >
      Continue with Google
    </Button>
  );
}
