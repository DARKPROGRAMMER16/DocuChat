import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AssistantMarkdown } from "@/components/chat/AssistantMarkdown";

describe("AssistantMarkdown", () => {
  it("renders lists, bold and tables", () => {
    render(
      <AssistantMarkdown
        text={
          "**Key** points:\n\n- one\n- two\n\n| a | b |\n|---|---|\n| 1 | 2 |"
        }
      />,
    );

    expect(screen.getByText("Key").tagName).toBe("STRONG");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("table")).toBeInTheDocument();
  });

  it("shows gpt-oss full-width citation brackets as plain [p. N]", () => {
    render(
      <AssistantMarkdown text="Opens at 6:30 am【p. 6】 and won an award【p. 9】." />,
    );

    expect(
      screen.getByText("Opens at 6:30 am[p. 6] and won an award[p. 9]."),
    ).toBeInTheDocument();
  });

  it("shows links as plain text", () => {
    render(
      <AssistantMarkdown text="See [the site](https://evil.example) now" />,
    );

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText(/the site/)).toBeInTheDocument();
  });

  it("never loads an image (an injected image URL could leak data)", () => {
    const { container } = render(
      <AssistantMarkdown text="![secret](https://evil.example/?q=data)" />,
    );

    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("secret")).toBeInTheDocument();
  });

  it("doesn't render raw HTML", () => {
    const { container } = render(
      <AssistantMarkdown
        text={'<img src="x" onerror="alert(1)"><b>bold</b>'}
      />,
    );

    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("b")).toBeNull();
  });

  it("lets keyboard users reach wide tables and code blocks to scroll them", () => {
    render(
      <AssistantMarkdown
        text={"| A | B |\n|---|---|\n| 1 | 2 |\n\n```\nconst x = 1;\n```"}
      />,
    );

    for (const name of ["Table", "Code block"]) {
      expect(screen.getByRole("region", { name })).toHaveAttribute(
        "tabindex",
        "0",
      );
    }
  });
});
