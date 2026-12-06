import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { CitationChips } from "@/components/chat/CitationChips";

const CITATIONS = [
  { page: 12, snippet: "Rent is due monthly.", score: 0.6, chunk_id: 2 },
  { page: 4, snippet: "Notice is 30 days.", score: 0.7, chunk_id: 1 },
  { page: 12, snippet: "Rent is due on the 1st.", score: 0.8, chunk_id: 3 },
];

describe("CitationChips", () => {
  it("shows one chip per page, sorted", () => {
    render(<CitationChips citations={CITATIONS} />);

    expect(
      screen.getAllByRole("button").map((chip) => chip.textContent),
    ).toEqual(["p. 4", "p. 12"]);
  });

  it("toggles one passage panel at a time", async () => {
    render(<CitationChips citations={CITATIONS} />);
    const page4 = screen.getByRole("button", { name: "Page 4 passage" });
    const page12 = screen.getByRole("button", { name: "Page 12 passage" });

    await userEvent.click(page4);
    expect(page4).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("“Notice is 30 days.”")).toBeInTheDocument();

    await userEvent.click(page12);
    expect(screen.queryByText("“Notice is 30 days.”")).not.toBeInTheDocument();
    expect(screen.getByText("“Rent is due on the 1st.”")).toBeInTheDocument();
    expect(screen.getByText("Page 12")).toBeInTheDocument();

    await userEvent.click(page12);
    expect(screen.queryByRole("figure")).not.toBeInTheDocument();
  });

  it("renders nothing without citations", () => {
    const { container } = render(<CitationChips citations={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
