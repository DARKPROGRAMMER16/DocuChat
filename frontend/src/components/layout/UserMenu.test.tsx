import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { UserMenu } from "@/components/layout/UserMenu";
import { signOut } from "@/lib/auth/actions";

const router = { replace: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/auth/actions", () => ({ signOut: vi.fn() }));
const theme = vi.hoisted(() => ({ current: "system", setTheme: vi.fn() }));
vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: theme.current, setTheme: theme.setTheme }),
}));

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
    theme.current = "system";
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

  it("shows the current theme as selected", async () => {
    theme.current = "dark";
    renderMenu(new QueryClient());

    await userEvent.click(screen.getByRole("button", { name: "Account menu" }));

    expect(
      await screen.findByRole("menuitemradio", { name: "Dark" }),
    ).toHaveAttribute("aria-checked", "true");
    expect(
      screen.getByRole("menuitemradio", { name: "System" }),
    ).toHaveAttribute("aria-checked", "false");
  });

  it("switches the theme when another one is picked (FR-63)", async () => {
    renderMenu(new QueryClient());

    await userEvent.click(screen.getByRole("button", { name: "Account menu" }));
    await userEvent.click(
      await screen.findByRole("menuitemradio", { name: "Light" }),
    );

    expect(theme.setTheme).toHaveBeenCalledWith("light");
  });
});
