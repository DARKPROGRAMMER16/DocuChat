import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { HeaderActions } from "@/components/landing/HeaderActions";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { LandingFooter } from "@/components/landing/LandingFooter";

describe("landing page (FRD §3.1)", () => {
  it("offers log in and sign up to guests", () => {
    render(<HeaderActions loggedIn={false} />);

    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(screen.getByRole("link", { name: "Get started" })).toHaveAttribute(
      "href",
      "/signup",
    );
    expect(
      screen.queryByRole("link", { name: "Go to my PDFs" }),
    ).not.toBeInTheDocument();
  });

  it("offers only a way back to the PDFs when logged in", () => {
    render(<HeaderActions loggedIn />);

    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Go to my PDFs" })).toHaveAttribute(
      "href",
      "/documents",
    );
  });

  it("leads from the hero to sign-up", () => {
    render(<Hero />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Chat with any PDF." }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Get started free" }),
    ).toHaveAttribute("href", "/signup");
  });

  it("explains the three steps in order", () => {
    render(<HowItWorks />);

    const steps = within(
      screen.getByRole("region", { name: "How it works" }),
    ).getAllByRole("listitem");
    expect(
      steps.map((step) => within(step).getByRole("heading").textContent),
    ).toEqual(["Upload", "Ask", "Get cited answers"]);
  });

  it("links to the source on GitHub in a new tab without an opener", () => {
    render(<LandingFooter />);

    const link = screen.getByRole("link", { name: "GitHub" });
    expect(link).toHaveAttribute(
      "href",
      "https://github.com/DARKPROGRAMMER16/DocuChat",
    );
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("links to the privacy page from the footer", () => {
    render(<LandingFooter />);

    expect(screen.getByRole("link", { name: "Privacy" })).toHaveAttribute(
      "href",
      "/privacy",
    );
  });
});
