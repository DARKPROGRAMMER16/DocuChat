import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { UserMenu } from "@/components/layout/UserMenu";
import { signOut } from "@/lib/auth/actions";

const router = { replace: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/auth/actions", () => ({ signOut: vi.fn() }));

function renderMenu(queryClient: QueryClient) {
  render(
    <QueryClientProvider client={queryClient}>
      <UserMenu email="ana@example.com" />
    </QueryClientProvider>,
  );
}

async function clickLogOut() {
  await userEvent.click(screen.getByRole("button", { name: "Account menu" }));
  await userEvent.click(
    await screen.findByRole("menuitem", { name: "Log out" }),
  );
}

describe("UserMenu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows the signed-in email in the menu", async () => {
    renderMenu(new QueryClient());

    await userEvent.click(screen.getByRole("button", { name: "Account menu" }));

    expect(await screen.findByText("ana@example.com")).toBeInTheDocument();
  });

  it("clears cached data and goes to the landing page on log out", async () => {
    vi.mocked(signOut).mockResolvedValue(null);
    const queryClient = new QueryClient();
    queryClient.setQueryData(["documents"], [{ id: "doc-1" }]);
    renderMenu(queryClient);

    await clickLogOut();

    expect(queryClient.getQueryData(["documents"])).toBeUndefined();
    // PRD AC4: logging out returns to the landing page.
    expect(router.replace).toHaveBeenCalledWith("/");
  });

  it("keeps the user signed in when log out fails", async () => {
    vi.mocked(signOut).mockResolvedValue(
      "Something went wrong. Please try again.",
    );
    const queryClient = new QueryClient();
    queryClient.setQueryData(["documents"], [{ id: "doc-1" }]);
    renderMenu(queryClient);

    await clickLogOut();

    expect(queryClient.getQueryData(["documents"])).toEqual([{ id: "doc-1" }]);
    expect(router.replace).not.toHaveBeenCalled();
  });
});
