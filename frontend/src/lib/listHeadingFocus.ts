// FR-62: after a delete, the control that had focus (the menu button) is gone with the PDF.
// The delete dialog asks for focus on the "My PDFs" heading instead. Below lg the list is
// hidden while a chat is open, so the request waits until the app is back on the list.
let requested = false;

export function requestListHeadingFocus(): void {
  requested = true;
}

/** Focuses the heading if focus was requested and the heading is shown; true if it did. */
export function focusListHeadingIfRequested(
  heading: HTMLElement | null,
): boolean {
  // jsdom has no checkVisibility; treat the heading as shown there.
  const shown = heading?.checkVisibility?.() ?? heading !== null;
  if (!requested || !heading || !shown) return false;
  requested = false;
  heading.focus();
  return true;
}
