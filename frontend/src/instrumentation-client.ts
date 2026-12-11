import * as Sentry from "@sentry/nextjs";

import { publicEnv } from "@/lib/env";
import { sentryOptions } from "@/lib/sentry";

// Browser error tracking (TRD §13.1); off unless NEXT_PUBLIC_SENTRY_DSN is set.
if (publicEnv.sentryDsn) {
  // Vercel sets NEXT_PUBLIC_VERCEL_ENV (production / preview); NODE_ENV is "production" on both.
  Sentry.init(
    sentryOptions(
      publicEnv.sentryDsn,
      process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
    ),
  );
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
