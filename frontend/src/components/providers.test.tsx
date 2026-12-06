import { useQueryClient } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { describe, expect, it } from "vitest";

import { Providers } from "@/components/providers";

function ToastButton() {
  return <button onClick={() => toast("PDF deleted")}>Delete</button>;
}

function QueryClientProbe() {
  const queryClient = useQueryClient();
  return <p>{queryClient ? "query client ready" : "missing"}</p>;
}

describe("Providers", () => {
  it("shows a toast fired from inside the app", async () => {
    render(
      <Providers>
        <ToastButton />
      </Providers>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Delete" }));

    expect(await screen.findByText("PDF deleted")).toBeInTheDocument();
  });

  it("gives children a TanStack Query client", () => {
    render(
      <Providers>
        <QueryClientProbe />
      </Providers>,
    );

    expect(screen.getByText("query client ready")).toBeInTheDocument();
  });
});
