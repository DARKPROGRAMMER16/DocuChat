import Link from "next/link";

import { ExampleChat } from "@/components/landing/ExampleChat";
import { buttonVariants } from "@/components/ui/button";
import { SIGNUP_PATH } from "@/lib/auth/routes";
import { cn } from "cn";

// FRD §3.1 hero. Mobile: the button is full width.
export function Hero() {
  return (
    <section className="flex flex-col items-center gap-5 px-4 pt-12 pb-16 text-center sm:pt-24">
      <h1 className="max-w-2xl text-4xl font-semibold tracking-tight text-balance sm:text-6xl">
        Chat with any PDF.
      </h1>
      <p className="max-w-xl text-lg text-balance text-muted-foreground">
        Upload a document, ask questions, get answers with page references.
      </p>
      <Link
        href={SIGNUP_PATH}
        className={cn(
          buttonVariants({ size: "lg" }),
          "h-11 w-full px-6 text-base sm:w-auto",
        )}
      >
        Get started free
      </Link>
      <div className="mt-8 w-full">
        <ExampleChat />
      </div>
    </section>
  );
}
