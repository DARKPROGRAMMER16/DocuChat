import { z } from "zod";

// Only NEXT_PUBLIC_* vars, read one by one so Next.js can inline them into the browser bundle.
// An empty optional var (e.g. `NEXT_PUBLIC_MAX_PAGES=`) means "use the default", not 0.
const optionalPositiveInt = (fallback: number) =>
  z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.coerce.number().int().positive().default(fallback),
  );

const publicEnvSchema = z.object({
  supabaseUrl: z.url(),
  supabasePublishableKey: z.string().min(1),
  siteUrl: z.url(),
  // No trailing slash (TRD §10); paths are appended as "/api/v1/...".
  apiUrl: z.url().transform((url) => url.replace(/\/+$/, "")),
  // Client pre-check only; the server enforces MAX_UPLOAD_MB (FRD §6).
  maxUploadMb: optionalPositiveInt(20),
  // Display only (drop zone hint); the server enforces MAX_PAGES.
  maxPages: optionalPositiveInt(200),
  // Input counter and block (FRD §3.7); the server enforces MAX_QUESTION_CHARS.
  maxQuestionChars: optionalPositiveInt(1000),
  // Empty = Sentry off (TRD §13.1).
  sentryDsn: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.url().optional(),
  ),
});

export const publicEnv = publicEnvSchema.parse({
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  supabasePublishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
  apiUrl: process.env.NEXT_PUBLIC_API_URL,
  maxUploadMb: process.env.NEXT_PUBLIC_MAX_UPLOAD_MB,
  maxPages: process.env.NEXT_PUBLIC_MAX_PAGES,
  maxQuestionChars: process.env.NEXT_PUBLIC_MAX_QUESTION_CHARS,
  sentryDsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
});
