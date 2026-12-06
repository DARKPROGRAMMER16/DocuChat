import { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { queryKeys } from "@/hooks/queryKeys";
import { fetchDocuments } from "@/hooks/useDocuments";
import { api } from "@/lib/api";
import type { DocumentOut } from "@/types/api";

vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, api: { listDocuments: vi.fn() } };
});

const doc = (status: DocumentOut["status"]) =>
  ({
    id: "d1",
    title: "Thesis",
    status,
    created_at: "2026-12-05T12:00:00Z",
  }) as DocumentOut;

let queryClient: QueryClient;

beforeEach(() => {
  vi.clearAllMocks();
  queryClient = new QueryClient();
  queryClient.setQueryData(queryKeys.documents, [doc("processing")]);
  vi.mocked(api.listDocuments).mockResolvedValue({ items: [doc("ready")] });
});

describe("fetchDocuments", () => {
  it("passes the abort signal to the request", async () => {
    const controller = new AbortController();
    await fetchDocuments(queryClient, controller.signal);
    expect(api.listDocuments).toHaveBeenCalledWith(controller.signal);
  });

  it("doesn't toast from a poll that was cancelled while in flight", async () => {
    const controller = new AbortController();
    vi.mocked(api.listDocuments).mockImplementation(async () => {
      controller.abort(); // e.g. invalidateQueries after an upload
      return { items: [doc("ready")] };
    });

    await expect(
      fetchDocuments(queryClient, controller.signal),
    ).rejects.toThrow();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("gives the ready toast a per-document id so a repeat can't show twice", async () => {
    await fetchDocuments(queryClient, new AbortController().signal);
    expect(toast.success).toHaveBeenCalledWith("Thesis is ready to chat", {
      id: "ready-d1",
    });
  });
});
