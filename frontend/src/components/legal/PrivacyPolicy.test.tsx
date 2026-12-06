import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PrivacyPolicy } from "@/components/legal/PrivacyPolicy";

describe("privacy page (FRD §3.1a)", () => {
  it("covers what is stored, who processes it and how to delete it", () => {
    render(<PrivacyPolicy />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Privacy policy" }),
    ).toBeInTheDocument();
    for (const section of [
      "What DocuChat stores",
      "Who can see it",
      "Services that process your data",
      "What DocuChat doesn't do",
      "Deleting your data",
    ]) {
      expect(
        screen.getByRole("heading", { level: 2, name: section }),
      ).toBeInTheDocument();
    }
    expect(screen.getByText(/Groq/)).toBeInTheDocument();
    expect(screen.getByText(/Last updated/)).toBeInTheDocument();
  });

  it("points account deletion requests to the GitHub repository", () => {
    render(<PrivacyPolicy />);

    expect(
      screen.getByRole("link", { name: /GitHub repository/ }),
    ).toHaveAttribute(
      "href",
      "https://github.com/DARKPROGRAMMER16/DocuChat/issues",
    );
  });
});
