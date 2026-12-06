import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LoginForm } from "@/components/auth/LoginForm";
import { signInWithPassword } from "@/lib/auth/actions";
import { AUTH_MESSAGES } from "@/lib/auth/errors";

const router = { replace: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/auth/actions", () => ({ signInWithPassword: vi.fn() }));

const signIn = vi.mocked(signInWithPassword);

async function fillAndSubmit(email: string, password: string) {
  await userEvent.type(screen.getByLabelText("Email"), email);
  await userEvent.type(screen.getByLabelText("Password"), password);
  await userEvent.click(screen.getByRole("button", { name: "Log in" }));
}

describe("LoginForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("goes to the next page after a successful log in", async () => {
    signIn.mockResolvedValue(null);
    render(<LoginForm next="/documents/abc" initialError={null} />);

    await fillAndSubmit("ana@example.com", "secret-password");

    expect(signIn).toHaveBeenCalledWith({
      email: "ana@example.com",
      password: "secret-password",
    });
    expect(router.replace).toHaveBeenCalledWith("/documents/abc");
  });

  it("shows the error inline and stays on the page when log in fails", async () => {
    signIn.mockResolvedValue("Invalid email or password.");
    render(<LoginForm next="/documents" initialError={null} />);

    await fillAndSubmit("ana@example.com", "wrong-password");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid email or password.",
    );
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("does not call Supabase when the email is invalid", async () => {
    render(<LoginForm next="/documents" initialError={null} />);

    await fillAndSubmit("not-an-email", "secret-password");

    expect(
      await screen.findByText("Enter a valid email address."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(signIn).not.toHaveBeenCalled();
  });

  it("shows an expired-link message passed in by the page", () => {
    render(
      <LoginForm next="/documents" initialError={AUTH_MESSAGES.linkExpired} />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      AUTH_MESSAGES.linkExpired,
    );
  });

  it("posts if sent before the page's JavaScript runs, so fields never go in the URL", () => {
    // A tap before hydration makes the browser submit the form itself; a GET would put the
    // password in the URL, the history and the server log.
    render(<LoginForm next="/documents" initialError={null} />);

    const form = screen.getByRole("button", { name: "Log in" }).closest("form");
    expect(form).toHaveAttribute("method", "post");
  });
});
