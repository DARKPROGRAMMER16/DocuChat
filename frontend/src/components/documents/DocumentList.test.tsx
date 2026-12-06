import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DocumentList } from "@/components/documents/DocumentList";
import { queryKeys } from "@/hooks/queryKeys";
import { api, ApiError } from "@/lib/api";
import { requestListHeadingFocus } from "@/lib/listHeadingFocus";
import type { DocumentOut } from "@/types/api";

const navigation = vi.hoisted(() => ({ pathname: "/documents/d2" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => navigation.pathname,
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    api: {
      listDocuments: vi.fn(),
      getUsage: vi.fn(),
      getDocumentFileUrl: vi.fn(),
      deleteDocument: vi.fn(),
    },
  };
});

function doc(overrides: Partial<DocumentOut>): DocumentOut {
  return {
    id: "d1",
    title: "Rental Agreement",
    original_filename: "Rental Agreement.pdf",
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

let queryClient: QueryClient;

function renderList() {
  render(
    <QueryClientProvider client={queryClient}>
      <DocumentList />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  navigation.pathname = "/documents/d2";
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  vi.mocked(api.getUsage).mockResolvedValue({
    documents_used: 2,
    documents_limit: 10,
    messages_today: 0,
    messages_limit: 50,
    resets_at: "2026-12-06T00:00:00Z",
  });
});

describe("DocumentList", () => {
  it("shows skeleton rows while loading", () => {
    vi.mocked(api.listDocuments).mockReturnValue(new Promise(() => {}));
    renderList();

    expect(
      screen.getByRole("list", { name: "Loading your PDFs" }),
    ).toBeInTheDocument();
  });

  it("shows the empty state when the user has no PDFs", async () => {
    vi.mocked(api.listDocuments).mockResolvedValue({ items: [] });
    renderList();

    expect(
      await screen.findByRole("heading", { name: "Upload your first PDF" }),
    ).toBeVisible();
  });

  it("shows the error with a retry button that refetches", async () => {
    vi.mocked(api.listDocuments)
      .mockRejectedValueOnce(
        new ApiError("NETWORK_ERROR", 0, "Can't reach the server."),
      )
      .mockResolvedValueOnce({ items: [doc({})] });
    renderList();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Can't reach the server.",
    );
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByRole("link", { name: /Rental Agreement/ }),
    ).toBeInTheDocument();
  });

  it("lists items with their status and highlights the open one", async () => {
    vi.mocked(api.listDocuments).mockResolvedValue({
      items: [doc({}), doc({ id: "d2", title: "Thesis", status: "failed" })],
    });
    renderList();

    const thesis = await screen.findByRole("link", { name: /Thesis/ });
    expect(thesis).toHaveAttribute("aria-current", "page");
    expect(thesis).toHaveAttribute("href", "/documents/d2");
    expect(within(thesis).getAllByText("Failed")).toHaveLength(2); // meta line + badge
    expect(
      screen.getByRole("link", { name: /Rental Agreement/ }),
    ).toHaveTextContent("12 pages · 5 Dec 2026");
  });

  it("filters by title as you type and says when nothing matches", async () => {
    vi.mocked(api.listDocuments).mockResolvedValue({
      items: [doc({}), doc({ id: "d2", title: "Thesis" })],
    });
    renderList();
    await screen.findByRole("link", { name: /Thesis/ });

    const search = screen.getByRole("searchbox", { name: "Search by name" });
    await userEvent.type(search, "rental");
    expect(
      screen.queryByRole("link", { name: /Thesis/ }),
    ).not.toBeInTheDocument();

    await userEvent.clear(search);
    await userEvent.type(search, "zzz");
    expect(screen.getByText('No PDFs match "zzz".')).toBeInTheDocument();
  });

  it("hides Open PDF in the menu of a failed PDF", async () => {
    vi.mocked(api.listDocuments).mockResolvedValue({
      items: [doc({ id: "d2", title: "Thesis", status: "failed" })],
    });
    renderList();

    await userEvent.click(
      await screen.findByRole("button", { name: "Actions for Thesis" }),
    );

    expect(
      await screen.findByRole("menuitem", { name: "Rename" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Open PDF" }),
    ).not.toBeInTheDocument();
  });

  it("toasts when a processing PDF becomes ready", async () => {
    vi.mocked(api.listDocuments)
      .mockResolvedValueOnce({ items: [doc({ status: "processing" })] })
      .mockResolvedValueOnce({ items: [doc({ status: "ready" })] });
    renderList();
    await screen.findByText("Processing…");

    await act(() =>
      queryClient.refetchQueries({ queryKey: queryKeys.documents }),
    );

    expect(toast.success).toHaveBeenCalledWith(
      "Rental Agreement is ready to chat",
      { id: "ready-d1" },
    );
    expect(toast.success).toHaveBeenCalledTimes(1);
  });
  it("moves focus to the list heading after deleting from an item's own menu", async () => {
    // The menu button that opened the dialog is gone, so focus must not fall to <body>.
    const user = userEvent.setup();
    vi.mocked(api.listDocuments).mockResolvedValue({
      items: [doc({ id: "d1" }), doc({ id: "d3", title: "Thesis" })],
    });
    vi.mocked(api.deleteDocument).mockResolvedValue(undefined);
    renderList();

    await user.click(
      await screen.findByRole("button", { name: "Actions for Thesis" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    await user.click(await screen.findByRole("button", { name: "Delete" }));

    await vi.waitFor(() =>
      expect(screen.getByRole("heading", { name: "My PDFs" })).toHaveFocus(),
    );
    expect(screen.queryByText("Thesis")).not.toBeInTheDocument();
  });

  it("focuses the heading once navigation shows the list after a delete from the chat", async () => {
    // Mobile: deleting from the chat header closes the dialog while the list is still hidden;
    // the request waits until the app is back on /documents.
    vi.mocked(api.listDocuments).mockResolvedValue({ items: [doc({})] });
    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <DocumentList />
      </QueryClientProvider>,
    );
    const heading = await screen.findByRole("heading", { name: "My PDFs" });
    requestListHeadingFocus();

    navigation.pathname = "/documents";
    rerender(
      <QueryClientProvider client={queryClient}>
        <DocumentList />
      </QueryClientProvider>,
    );

    await vi.waitFor(() => expect(heading).toHaveFocus());
  });
});

describe("DocumentList rendered more than once", () => {
  it("doesn't repeat element ids", async () => {
    vi.mocked(api.listDocuments).mockResolvedValue({ items: [] });
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <DocumentList />
        <DocumentList />
      </QueryClientProvider>,
    );
    await screen.findAllByRole("heading", { name: "Upload your first PDF" });

    const ids = [...container.querySelectorAll("[id]")].map(
      (element) => element.id,
    );
    expect(new Set(ids).size).toBe(ids.length);
  });
});
