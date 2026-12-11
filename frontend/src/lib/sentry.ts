import type { BrowserOptions } from "@sentry/nextjs";

export const TRACES_SAMPLE_RATE = 0.1;

// TRD §12: questions travel in fetch bodies and answers in the stream, so no HTTP bodies, user
// details or AI inputs/outputs are collected; errors still arrive with their stack and URL.
export function sentryOptions(
  dsn: string,
  environment: string,
): BrowserOptions {
  return {
    dsn,
    environment,
    tracesSampleRate: TRACES_SAMPLE_RATE,
    dataCollection: {
      userInfo: false,
      httpBodies: [],
      genAI: { inputs: false, outputs: false },
    },
  };
}
