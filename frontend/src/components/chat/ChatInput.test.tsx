import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ChatInput } from "@/components/chat/ChatInput";

function setup(props: Partial<Parameters<typeof ChatInput>[0]> = {}) {
  const onSend = vi.fn().mockResolvedValue(true);
  const onStop = vi.fn();
  render(
    <ChatInput onSend={onSend} onStop={onStop} streaming={false} {...props} />,
  );
  return {
    onSend,
    onStop,
    input: screen.getByRole("textbox", { name: "Question" }),
  };
}

beforeEach(() => {
  vi.mocked(window.matchMedia).mockImplementation(
    (query: string) => ({ matches: false, media: query }) as MediaQueryList,
  );
});

describe("ChatInput", () => {
  it("sends on Enter and clears the box (desktop)", async () => {
    const { onSend, input } = setup();

    await userEvent.type(input, "What is the notice period?{Enter}");

    expect(onSend).toHaveBeenCalledWith("What is the notice period?");
    expect(input).toHaveValue("");
  });

  it("adds a new line on Shift+Enter", async () => {
    const { onSend, input } = setup();

    await userEvent.type(input, "line one{Shift>}{Enter}{/Shift}line two");

    expect(onSend).not.toHaveBeenCalled();
    expect(input).toHaveValue("line one\nline two");
  });

  it("adds a new line on Enter on a touch screen; only the button sends", async () => {
    vi.mocked(window.matchMedia).mockImplementation(
      (query: string) =>
        ({
          matches: query === "(pointer: coarse)",
          media: query,
        }) as MediaQueryList,
    );
    const { onSend, input } = setup();

    await userEvent.type(input, "Hi{Enter}");
    expect(onSend).not.toHaveBeenCalled();

    await userEvent.click(
      screen.getByRole("button", { name: "Send question" }),
    );
    expect(onSend).toHaveBeenCalledWith("Hi\n");
  });

  it("puts the text back when the question wasn't sent", async () => {
    const { onSend, input } = setup();
    onSend.mockResolvedValue(false);

    await userEvent.type(input, "Too fast{Enter}");

    expect(input).toHaveValue("Too fast");
  });

  it("shows the counter after 800 characters and blocks over 1,000", async () => {
    const { input } = setup();

    await userEvent.click(input);
    await userEvent.paste("a".repeat(850));
    expect(screen.getByText("850 / 1000")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send question" })).toBeEnabled();

    await userEvent.paste("a".repeat(151));
    expect(screen.getByText("1001 / 1000")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Send question" }),
    ).toBeDisabled();
  });

  it("turns Send into Stop while streaming", async () => {
    const { onStop, input } = setup({ streaming: true });

    expect(input).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Stop answer" }));
    expect(onStop).toHaveBeenCalled();
  });

  it("shows the processing placeholder when disabled", () => {
    setup({
      disabled: true,
      placeholder: "Available when processing finishes",
    });

    expect(
      screen.getByPlaceholderText("Available when processing finishes"),
    ).toBeDisabled();
  });
});
