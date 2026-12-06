import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { queryKeys } from "@/hooks/queryKeys";
import { useUpload } from "@/hooks/useUpload";
import { ApiError } from "@/lib/api";
import type { DocumentListItem } from "@/lib/documents";
import { uploadDocument } from "@/lib/upload";
import type { DocumentOut, UsageOut } from "@/types/api";

vi.mock("@/lib/upload", () => ({ uploadDocument: vi.fn() }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const SERVER_DOC: DocumentOut = {
  id: "d-new",
  title: "Contract",
  original_filename: "Contract.pdf",
  status: "processing",
  page_count: 12,
  chunk_count: 0,
  file_size_bytes: 1000,
  error_code: null,
  error_message: null,
  created_at: "2026-12-05T12:00:00Z",
  updated_at: "2026-12-05T12:00:00Z",
};

const USAGE: UsageOut = {
  documents_used: 0,
  documents_limit: 10,
  messages_today: 0,
  messages_limit: 50,
  resets_at: "2026-12-06T00:00:00Z",
};

let queryClient: QueryClient;

function setup() {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return renderHook(() => useUpload(), { wrapper }).result;
}

function listed(): DocumentListItem[] {
  return (
    queryClient.getQueryData<DocumentListItem[]>(queryKeys.documents) ?? []
  );
}

const pdf = () =>
  new File(["%PDF-1.7"], "Contract.pdf", { type: "application/pdf" });

beforeEach(() => {
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  queryClient.setQueryData(queryKeys.documents, []);
  queryClient.setQueryData(queryKeys.usage, USAGE);
  vi.mocked(uploadDocument).mockReset();
  vi.mocked(toast.error).mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useUpload", () => {
  it("shows a temporary item with progress, then replaces it with the server's document", async () => {
    let finish: (document: DocumentOut) => void = () => {};
    vi.mocked(uploadDocument).mockImplementation((_, options) => {
      options?.onProgress?.(45);
      return new Promise((resolve) => (finish = resolve));
    });
    const upload = setup();

    let result: Promise<DocumentOut | null> = Promise.resolve(null);
    act(() => {
      result = upload.current(pdf());
    });

    expect(listed()).toEqual([
      expect.objectContaining({
        status: "uploading",
        progress: 45,
        title: "Contract",
      }),
    ]);

    await act(async () => {
      finish(SERVER_DOC);
      await result;
    });

    expect(listed()).toEqual([SERVER_DOC]);
    await expect(result).resolves.toEqual(SERVER_DOC);
  });

  it("removes the temporary item and shows the server's message when the upload fails", async () => {
    vi.mocked(uploadDocument).mockRejectedValue(
      new ApiError("PDF_ENCRYPTED", 422, "This PDF is password-protected."),
    );
    const upload = setup();

    let result: DocumentOut | null = SERVER_DOC;
    await act(async () => {
      result = await upload.current(pdf());
    });

    expect(result).toBeNull();
    expect(listed()).toEqual([]);
    expect(toast.error).toHaveBeenCalledWith("This PDF is password-protected.");
  });

  it("refuses a non-PDF before sending anything", async () => {
    const upload = setup();

    await act(async () => {
      await upload.current(
        new File(["x"], "notes.docx", { type: "application/msword" }),
      );
    });

    expect(uploadDocument).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("Only PDF files are supported.");
    expect(listed()).toEqual([]);
  });

  it("refuses an upload once the document limit is reached", async () => {
    queryClient.setQueryData(queryKeys.usage, { ...USAGE, documents_used: 10 });
    const upload = setup();

    await act(async () => {
      await upload.current(pdf());
    });

    expect(uploadDocument).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      "You've reached 10 PDFs. Delete one to upload more.",
    );
  });

  it("works on plain http over the network, where crypto.randomUUID is missing", async () => {
    // Testing from a phone uses http://<LAN IP>, which isn't a secure context.
    vi.stubGlobal("crypto", {});
    vi.mocked(uploadDocument).mockResolvedValue(SERVER_DOC);
    const upload = setup();

    let result: DocumentOut | null = null;
    await act(async () => {
      result = await upload.current(pdf());
    });

    expect(result).toEqual(SERVER_DOC);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("gives two uploads in flight different temporary ids", async () => {
    vi.mocked(uploadDocument).mockReturnValue(new Promise(() => {}));
    const upload = setup();

    act(() => {
      void upload.current(pdf());
      void upload.current(pdf());
    });

    const [first, second] = listed();
    expect(first?.id).not.toEqual(second?.id);
  });
});
