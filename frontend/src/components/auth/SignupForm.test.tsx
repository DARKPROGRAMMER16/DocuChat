import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SignupForm } from "@/components/auth/SignupForm";
import { signUp } from "@/lib/auth/actions";

const router = { replace: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/auth/actions", () => ({ signUp: vi.fn() }));

const signUpMock = vi.mocked(signUp);

async function fillAndSubmit(password: string, confirmPassword: string) {
  await userEvent.type(screen.getByLabelText("Email"), "ana@example.com");
  await userEvent.type(screen.getByLabelText("Password"), password);
  await userEvent.type(
    screen.getByLabelText("Confirm password"),
    confirmPassword,
  );
  await userEvent.click(screen.getByRole("button", { name: "Create account" }));
}

describe("SignupForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("asks the user to check their email when confirmation is required", async () => {
    signUpMock.mockResolvedValue({ status: "check_email" });
    render(<SignupForm />);

    await fillAndSubmit("long-enough", "long-enough");

    const heading = await screen.findByText("Check your email.");
    expect(heading.parentElement).toHaveFocus();
    expect(heading.parentElement).toHaveTextContent(
      "We sent a confirmation link to ana@example.com.",
    );
    expect(
      screen.queryByRole("button", { name: "Create account" }),
    ).not.toBeInTheDocument();
  });

  it("goes to /documents when Supabase signs the user in straight away", async () => {
    signUpMock.mockResolvedValue({ status: "signed_in" });
    render(<SignupForm />);

    await fillAndSubmit("long-enough", "long-enough");

    expect(router.replace).toHaveBeenCalledWith("/documents");
  });

  it("rejects passwords that don't match without calling Supabase", async () => {
    render(<SignupForm />);

    await fillAndSubmit("long-enough", "different1");

    expect(
      await screen.findByText("Passwords don't match."),
    ).toBeInTheDocument();
    expect(signUpMock).not.toHaveBeenCalled();
  });

  it("rejects passwords under 8 characters", async () => {
    render(<SignupForm />);

    await fillAndSubmit("short", "short");

    expect(
      await screen.findByText("Password must be at least 8 characters."),
    ).toBeInTheDocument();
    expect(signUpMock).not.toHaveBeenCalled();
  });

  it("shows the existing-account message inline", async () => {
    signUpMock.mockResolvedValue({
      status: "error",
      message: "An account with this email already exists. Try logging in.",
    });
    render(<SignupForm />);

    await fillAndSubmit("long-enough", "long-enough");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "An account with this email already exists. Try logging in.",
    );
  });

  it("posts if sent before the page's JavaScript runs, so fields never go in the URL", () => {
    // A tap before hydration makes the browser submit the form itself; a GET would put the
    // password in the URL, the history and the server log.
    render(<SignupForm />);

    const form = screen
      .getByRole("button", { name: "Create account" })
      .closest("form");
    expect(form).toHaveAttribute("method", "post");
  });
});
