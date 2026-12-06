import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { updatePassword } from "@/lib/auth/actions";
import { AUTH_MESSAGES } from "@/lib/auth/errors";

const router = { replace: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/auth/actions", () => ({ updatePassword: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));

async function submit(password: string) {
  render(<ResetPasswordForm />);
  await userEvent.type(screen.getByLabelText("New password"), password);
  await userEvent.type(screen.getByLabelText("Confirm password"), password);
  await userEvent.click(
    screen.getByRole("button", { name: "Update password" }),
  );
}

describe("ResetPasswordForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("updates the password, shows the toast and goes to /documents", async () => {
    vi.mocked(updatePassword).mockResolvedValue(null);

    await submit("new-password-1");

    expect(updatePassword).toHaveBeenCalledWith("new-password-1");
    expect(toast.success).toHaveBeenCalledWith("Password updated");
    expect(router.replace).toHaveBeenCalledWith("/documents");
  });

  it("explains an expired link when there is no recovery session", async () => {
    vi.mocked(updatePassword).mockResolvedValue(AUTH_MESSAGES.linkExpired);

    await submit("new-password-1");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      AUTH_MESSAGES.linkExpired,
    );
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("posts if sent before the page's JavaScript runs, so fields never go in the URL", () => {
    // A tap before hydration makes the browser submit the form itself; a GET would put the
    // password in the URL, the history and the server log.
    render(<ResetPasswordForm />);

    const form = screen
      .getByRole("button", { name: "Update password" })
      .closest("form");
    expect(form).toHaveAttribute("method", "post");
  });
});
