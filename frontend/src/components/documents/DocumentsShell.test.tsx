import { render, screen } from "@testing-library/react";
import { useSelectedLayoutSegment } from "next/navigation";
import { describe, expect, it, vi } from "vitest";

import { DocumentsShell } from "@/components/documents/DocumentsShell";

vi.mock("next/navigation", () => ({ useSelectedLayoutSegment: vi.fn() }));
// The list itself is tested in DocumentList.test.tsx.
vi.mock("@/components/documents/DocumentList", () => ({
  DocumentList: () => <h1>My PDFs</h1>,
}));

function renderShell(segment: string | null) {
  vi.mocked(useSelectedLayoutSegment).mockReturnValue(segment);
  render(
    <DocumentsShell>
      <p>Right pane</p>
    </DocumentsShell>,
  );
}

describe("DocumentsShell", () => {
  // Two copies of the list (one per breakpoint) hydrated at different times and broke
  // hydration when the first copy's data arrived before the second hydrated.
  it("mounts the document list exactly once on the list page", () => {
    renderShell(null);
    expect(screen.getAllByRole("heading", { name: "My PDFs" })).toHaveLength(1);
  });

  it("mounts the document list exactly once on a PDF page", () => {
    renderShell("d1");
    expect(screen.getAllByRole("heading", { name: "My PDFs" })).toHaveLength(1);
    expect(screen.getByText("Right pane")).toBeInTheDocument();
  });

  it("on small screens shows the list on /documents and the PDF on /documents/[id]", () => {
    renderShell(null);
    const listPane = screen.getByRole("complementary");
    expect(listPane).toHaveClass("flex");
    expect(screen.getByText("Right pane").parentElement).toHaveClass(
      "hidden",
      "lg:flex",
    );
  });
});
