import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { RenameDialog } from "@/components/documents/RenameDialog";
import { api } from "@/lib/api";
import type { DocumentOut } from "@/types/api";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, api: { renameDocument: vi.fn() } };
});

const DOC = { id: "d1", title: "Contract" } as DocumentOut;

function renderDialog(onOpenChange = vi.fn()) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RenameDialog document={DOC} open onOpenChange={onOpenChange} />
    </QueryClientProvider>,
  );
  return {
    onOpenChange,
    input: screen.getByRole("textbox", { name: "Title" }),
  };
}

beforeEach(() => vi.clearAllMocks());

describe("RenameDialog", () => {
  it("starts with the current title and Save disabled", () => {
    const { input } = renderDialog();

    expect(input).toHaveValue("Contract");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("keeps Save disabled for a blank or too-long title", async () => {
    const { input } = renderDialog();

    await userEvent.clear(input);
    await userEvent.type(input, "   ");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();

    await userEvent.clear(input);
    await userEvent.click(input);
    await userEvent.paste("a".repeat(121));
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("saves the trimmed title on Enter, toasts and closes", async () => {
    vi.mocked(api.renameDocument).mockResolvedValue({ ...DOC, title: "Lease" });
    const { input, onOpenChange } = renderDialog();

    await userEvent.clear(input);
    await userEvent.type(input, "  Lease  {Enter}");

    expect(api.renameDocument).toHaveBeenCalledWith("d1", "Lease");
    await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(toast.success).toHaveBeenCalledWith("Renamed");
  });
});
