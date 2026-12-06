import type { Metadata } from "next";
import Link from "next/link";

import { LandingFooter } from "@/components/landing/LandingFooter";
import { PrivacyPolicy } from "@/components/legal/PrivacyPolicy";
import { LANDING_PATH } from "@/lib/auth/routes";

export const metadata: Metadata = {
  title: "Privacy · DocuChat",
};

// FRD §3.1a: public and static.
export default function PrivacyPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center border-b px-4 py-2">
        <Link
          href={LANDING_PATH}
          className="flex min-h-11 items-center text-lg font-semibold tracking-tight"
        >
          DocuChat
        </Link>
      </header>
      <main className="flex flex-1 flex-col">
        <PrivacyPolicy />
      </main>
      <LandingFooter />
    </div>
  );
}
