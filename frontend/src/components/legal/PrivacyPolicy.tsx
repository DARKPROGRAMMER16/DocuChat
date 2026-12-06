import type { ReactNode } from "react";

import { GITHUB_ISSUES_URL } from "@/lib/site";

const LAST_UPDATED = "6 December 2026";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

// FRD §3.1a. Plain language; keep it true to what the app does (TRD §12, §16).
export function PrivacyPolicy() {
  return (
    <article className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10 text-sm leading-relaxed sm:text-base">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Privacy policy
        </h1>
        <p className="text-muted-foreground">Last updated {LAST_UPDATED}</p>
      </header>

      <p>
        DocuChat is a personal portfolio project: you upload a PDF and ask
        questions about it. This page explains what it keeps and why. Please
        don&apos;t upload documents with sensitive personal, financial or
        medical information.
      </p>

      <Section title="What DocuChat stores">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Your account: your email address and, if you sign in with Google,
            the name and email Google shares.
          </li>
          <li>The PDFs you upload and the text extracted from them.</li>
          <li>
            Your questions and the answers, so you can see your chat history.
          </li>
          <li>
            How many PDFs and questions you use each day, to apply the free
            limits.
          </li>
        </ul>
      </Section>

      <Section title="Who can see it">
        <p>
          Only you. Every request checks that a document belongs to the
          signed-in user, and your PDFs are stored in a private bucket. The
          developer can reach the database to keep the service running, but does
          not browse your documents.
        </p>
      </Section>

      <Section title="Services that process your data">
        <ul className="list-disc space-y-1 pl-5">
          <li>Supabase: sign-in, the database and file storage.</li>
          <li>Render runs the server and Vercel serves the website.</li>
          <li>
            Groq, with OpenRouter as a backup, writes the answers: your question
            and the most relevant passages of your PDF are sent to them for
            that, under their own privacy policies.
          </li>
          <li>
            LangSmith and Sentry, when enabled, record requests and errors so
            problems can be fixed; these records can include questions and
            answers.
          </li>
        </ul>
      </Section>

      <Section title="What DocuChat doesn't do">
        <p>
          No ads, no tracking cookies, no selling or sharing of your data, and
          your documents are not used to train any model by DocuChat.
        </p>
      </Section>

      <Section title="Deleting your data">
        <p>
          Deleting a PDF removes the file, its extracted text and its chat
          straight away. To delete your whole account, open an issue on the{" "}
          <a
            href={GITHUB_ISSUES_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-4"
          >
            GitHub repository
          </a>{" "}
          with the email you signed up with (no other details needed), and it
          will be deleted along with everything in it.
        </p>
      </Section>
    </article>
  );
}
