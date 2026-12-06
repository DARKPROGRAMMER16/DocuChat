import { beforeEach, describe, expect, it } from "vitest";

import {
  focusListHeadingIfRequested,
  requestListHeadingFocus,
} from "@/lib/listHeadingFocus";

function heading(shown: boolean): HTMLHeadingElement {
  const element = document.createElement("h1");
  element.tabIndex = -1;
  element.checkVisibility = () => shown;
  document.body.append(element);
  return element;
}

beforeEach(() => {
  document.body.innerHTML = "";
  // Drain a request left over from an earlier test.
  focusListHeadingIfRequested(heading(true));
  document.body.innerHTML = "";
});

describe("list heading focus after a delete", () => {
  it("does nothing without a request", () => {
    const element = heading(true);

    expect(focusListHeadingIfRequested(element)).toBe(false);
    expect(element).not.toHaveFocus();
  });

  it("focuses the heading when it is shown", () => {
    const element = heading(true);
    requestListHeadingFocus();

    expect(focusListHeadingIfRequested(element)).toBe(true);
    expect(element).toHaveFocus();
  });

  it("keeps the request while the heading is hidden (mobile chat screen)", () => {
    requestListHeadingFocus();

    expect(focusListHeadingIfRequested(heading(false))).toBe(false);
    const shown = heading(true);
    expect(focusListHeadingIfRequested(shown)).toBe(true);
    expect(shown).toHaveFocus();
  });

  it("uses a request only once", () => {
    const element = heading(true);
    requestListHeadingFocus();
    focusListHeadingIfRequested(element);
    element.blur();

    expect(focusListHeadingIfRequested(element)).toBe(false);
  });
});
