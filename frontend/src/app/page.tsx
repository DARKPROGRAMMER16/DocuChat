import type { Metadata } from "next";

import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { ServerWarmUp } from "@/components/layout/ServerWarmUp";

export const metadata: Metadata = {
  title: "DocuChat · Chat with any PDF",
};

// FRD §3.1 landing page.
export default function LandingPage() {
  return (
    <>
      <LandingHeader />
      <main className="flex flex-1 flex-col">
        <Hero />
        <HowItWorks />
      </main>
      <LandingFooter />
      <ServerWarmUp />
    </>
  );
}
