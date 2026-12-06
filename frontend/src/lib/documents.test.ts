import { describe, expect, it, vi } from "vitest";

import {
  canSaveTitle,
  documentMeta,
  filterByTitle,
  newlyReady,
  POLL_FAST_MS,
  POLL_SLOW_MS,
  refetchInterval,
  titleFromFileName,
  uploadProblem,
  type DocumentListItem,
} from "@/lib/documents";
import type { DocumentOut } from "@/types/api";

const NOW = () => Date.parse("2026-12-05T12:00:00Z");

function doc(overrides: Partial<DocumentOut> = {}): DocumentOut {
  return {
    id: "d1",
    title: "Contract",
    original_filename: "Contract.pdf",
    status: "ready",
    page_count: 12,
    chunk_count: 30,
    file_size_bytes: 1000,
    error_code: null,
    error_message: null,
    created_at: "2026-12-05T11:59:00Z",
    updated_at: "2026-12-05T11:59:00Z",
    ...overrides,
  };
}

function file(name: string, size: number, type = "application/pdf"): File {
  const blob = new File(["x"], name, { type });
  Object.defineProperty(blob, "size", { value: size });
  return blob;
}

const LIMITS = { maxUploadMb: 20, documentsUsed: 3, documentsLimit: 10 };

describe("refetchInterval", () => {
  it("doesn't read the clock when nothing is processing", () => {
    const clock = vi.fn(() => 0);
    expect(refetchInterval([doc()], clock)).toBe(false);
    expect(clock).not.toHaveBeenCalled();
  });

  it("does not poll when nothing is processing", () => {
    expect(
      refetchInterval([doc(), doc({ id: "d2", status: "failed" })], NOW),
    ).toBe(false);
  });

  it("polls every 2 s while a recent upload is processing", () => {
    expect(refetchInterval([doc({ status: "processing" })], NOW)).toBe(
      POLL_FAST_MS,
    );
  });

  it("slows to every 10 s once processing has run for over 5 minutes", () => {
    const old = doc({
      status: "processing",
      created_at: "2026-12-05T11:54:00Z",
    });
    expect(refetchInterval([old], NOW)).toBe(POLL_SLOW_MS);
  });
});

describe("uploadProblem", () => {
  it("accepts a PDF under the limits", () => {
    expect(uploadProblem(file("a.pdf", 1024), LIMITS)).toBeNull();
  });

  it("accepts a .pdf name even when the browser gives no type", () => {
    expect(uploadProblem(file("a.PDF", 1024, ""), LIMITS)).toBeNull();
  });

  it("rejects other file types", () => {
    expect(
      uploadProblem(file("notes.docx", 1024, "application/msword"), LIMITS),
    ).toBe("Only PDF files are supported.");
  });

  it("rejects files over the size limit", () => {
    expect(uploadProblem(file("big.pdf", 20 * 1024 * 1024 + 1), LIMITS)).toBe(
      "This file is larger than 20 MB.",
    );
  });

  it("allows a file exactly at the size limit", () => {
    expect(
      uploadProblem(file("edge.pdf", 20 * 1024 * 1024), LIMITS),
    ).toBeNull();
  });

  it("rejects uploads once the user has reached the document limit", () => {
    expect(
      uploadProblem(file("a.pdf", 1024), { ...LIMITS, documentsUsed: 10 }),
    ).toBe("You've reached 10 PDFs. Delete one to upload more.");
  });
});

describe("titleFromFileName", () => {
  it.each([
    ["Contract.pdf", "Contract"],
    ["notes.PDF", "notes"],
    ["  spaced .pdf", "spaced"],
    [".pdf", "Untitled PDF"],
    ["a".repeat(200) + ".pdf", "a".repeat(120)],
  ])("%j → %j", (name, title) => {
    expect(titleFromFileName(name)).toBe(title);
  });
});

describe("filterByTitle", () => {
  const items = [
    doc({ title: "Rental Agreement" }),
    doc({ id: "d2", title: "Thesis" }),
  ];

  it("matches anywhere in the title, ignoring case", () => {
    expect(filterByTitle(items, "AGREE").map((item) => item.title)).toEqual([
      "Rental Agreement",
    ]);
  });

  it("returns everything for a blank query", () => {
    expect(filterByTitle(items, "  ")).toHaveLength(2);
  });
});

describe("documentMeta", () => {
  it.each<[DocumentListItem, string]>([
    [doc(), "12 pages · 5 Dec 2026"],
    [doc({ page_count: 1 }), "1 page · 5 Dec 2026"],
    [doc({ status: "processing" }), "Processing…"],
    [doc({ status: "failed" }), "Failed"],
    [
      {
        id: "tmp",
        title: "x",
        status: "uploading",
        progress: 45,
        created_at: "",
      },
      "Uploading…",
    ],
  ])("%#: %s", (item, text) => {
    expect(documentMeta(item)).toBe(text);
  });
});

describe("canSaveTitle", () => {
  it.each([
    ["New name", "Old", true],
    ["  Old  ", "Old", false],
    ["   ", "Old", false],
    ["a".repeat(121), "Old", false],
    ["a".repeat(120), "Old", true],
  ])("%j (current %j) → %s", (draft, current, expected) => {
    expect(canSaveTitle(draft, current)).toBe(expected);
  });
});

describe("newlyReady", () => {
  it("returns documents that went from processing to ready", () => {
    const previous = new Map<string, DocumentListItem["status"]>([
      ["d1", "processing"],
      ["d2", "ready"],
      ["d3", "processing"],
    ]);
    const items = [
      doc({ id: "d1" }),
      doc({ id: "d2" }),
      doc({ id: "d3", status: "failed" }),
      doc({ id: "d4" }),
    ];

    expect(newlyReady(previous, items).map((item) => item.id)).toEqual(["d1"]);
  });
});
