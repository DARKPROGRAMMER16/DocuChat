import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ChatView } from "@/components/chat/ChatView";
import { api } from "@/lib/api";
import { streamChat } from "@/lib/sse";
import type { DocumentOut, MessageOut } from "@/types/api";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/documents/d1",
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/lib/sse", () => ({ streamChat: vi.fn() }));
vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, api: { listDocuments: vi.fn(), listMessages: vi.fn() } };
});

function doc(overrides: Partial<DocumentOut> = {}): DocumentOut {
  return {
    id: "d1",
    title: "Lease",
    original_filename: "Lease.pdf",
    status: "ready",
    page_count: 12,
    chunk_count: 30,
    file_size_bytes: 1000,
    error_code: null,
    error_message: null,
    created_at: "2026-12-05T11:00:00Z",
    updated_at: "2026-12-05T11:00:00Z",
    ...overrides,
  };
}

function msg(
  id: string,
  role: MessageOut["role"],
  overrides: Partial<MessageOut> = {},
): MessageOut {
  return {
    id,
    role,
    content: `${role} ${id}`,
    citations: [],
    status: "complete",
    created_at: "2026-12-05T14:32:00Z",
    ...overrides,
  };
}

function renderView(documents: DocumentOut[], messages: MessageOut[] = []) {
  vi.mocked(api.listDocuments).mockResolvedValue({ items: documents });
  vi.mocked(api.listMessages).mockResolvedValue({
    items: messages,
    has_more: false,
  });
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <ChatView documentId="d1" />
    </QueryClientProvider>,
  );
}

beforeEach(() => vi.clearAllMocks());

describe("ChatView", () => {
  it("shows the processing state with a disabled input", async () => {
    renderView([doc({ status: "processing" })]);

    expect(await screen.findByText(/Reading your PDF/)).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("Available when processing finishes"),
    ).toBeDisabled();
    expect(api.listMessages).not.toHaveBeenCalled();
  });

  it("shows the failure reason, a Delete PDF button and no input", async () => {
    renderView([
      doc({
        status: "failed",
        error_message: "This PDF has no selectable text.",
      }),
    ]);

    expect(
      await screen.findByText("We couldn't process this PDF."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("This PDF has no selectable text."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Delete PDF" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("textbox", { name: "Question" }),
    ).not.toBeInTheDocument();
  });

  it("says the PDF doesn't exist when it isn't in the user's list", async () => {
    renderView([doc({ id: "other" })]);

    expect(
      await screen.findByText("This PDF doesn't exist or was deleted."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Back to my PDFs" }),
    ).toHaveAttribute("href", "/documents");
  });

  it("shows the welcome state, and a chip sends its question", async () => {
    vi.mocked(streamChat).mockResolvedValue();
    renderView([doc()]);

    const chip = await screen.findByRole("button", {
      name: "Summarize this document",
    });
    expect(screen.getByText(/Ask anything about/)).toHaveTextContent(
      "Ask anything about Lease.",
    );
    await userEvent.click(chip);

    expect(streamChat).toHaveBeenCalledWith(
      "d1",
      { content: "Summarize this document", retry_of: null },
      expect.any(Function),
      expect.any(AbortSignal),
    );
  });

  it("shows history, with Retry on a failed answer that re-sends its question", async () => {
    vi.mocked(streamChat).mockResolvedValue();
    renderView(
      [doc()],
      [
        msg("q1", "user", { content: "First?" }),
        msg("a1", "assistant", {
          content: "**Answer**",
          citations: [{ page: 4, snippet: "s", score: 0.7, chunk_id: 1 }],
        }),
        msg("q2", "user", { content: "Second?" }),
        msg("a2", "assistant", { status: "error" }),
      ],
    );

    expect(await screen.findByText("First?")).toBeInTheDocument();
    expect(screen.getByText("Answer").tagName).toBe("STRONG");
    expect(
      screen.getByRole("button", { name: "Page 4 passage" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Something went wrong. Please try again.",
    );

    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(vi.mocked(streamChat).mock.calls[0]?.[1]).toEqual({
      content: "Second?",
      retry_of: "q2",
    });
  });

  it("has no Copy button for an answer stopped before any text", async () => {
    renderView(
      [doc()],
      [
        msg("q1", "user"),
        msg("a1", "assistant", { status: "stopped", content: "" }),
      ],
    );

    expect(await screen.findByText("(stopped)")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Copy answer" }),
    ).not.toBeInTheDocument();
  });

  it("marks a stopped answer", async () => {
    renderView(
      [doc()],
      [msg("q1", "user"), msg("a1", "assistant", { status: "stopped" })],
    );

    expect(await screen.findByText("(stopped)")).toBeInTheDocument();
  });
});
