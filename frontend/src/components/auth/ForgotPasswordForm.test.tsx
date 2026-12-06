import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { sendPasswordReset } from "@/lib/auth/actions";
import { AUTH_MESSAGES } from "@/lib/auth/errors";

vi.mock("@/lib/auth/actions", () => ({ sendPasswordReset: vi.fn() }));

async function submit(email: string) {
  render(<ForgotPasswordForm />);
  await userEvent.type(screen.getByLabelText("Email"), email);
  await userEvent.click(
    screen.getByRole("button", { name: "Send reset link" }),
  );
}

describe("ForgotPasswordForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(sendPasswordReset).mockResolvedValue(undefined);
  });

  it("shows the same message whether or not the account exists, and focuses it", async () => {
    await submit("ana@example.com");

    const message = await screen.findByText(AUTH_MESSAGES.resetLinkSent);
    expect(message).toHaveFocus();
    expect(sendPasswordReset).toHaveBeenCalledWith("ana@example.com");
  });

  it("does not send anything for an invalid email", async () => {
    await submit("nope");

    expect(
      await screen.findByText("Enter a valid email address."),
    ).toBeInTheDocument();
    expect(sendPasswordReset).not.toHaveBeenCalled();
  });
});
