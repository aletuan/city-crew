// A carousel's page dots (`components/PageCount`), read the way a test
// wants them: "2 / 4" — the dot in hand, counted from one, of the dots
// drawn. That is the page and the total for a carousel of five or
// fewer; past five the dots are a window, and a test that means the
// window says so (`PageCount.ui.test`).
//
// By what is drawn and not by test id: a carousel with no id draws dots
// with none, and the dot in hand is the one a point larger.

/** The dots under `root`, the capsule's children. */
export function dotsIn(root: Element): HTMLElement[] {
  return [...(root.firstElementChild?.children ?? [])] as HTMLElement[];
}

/** "2 / 4": which dot is lit, of how many. */
export function dotsOf(root: Element): string {
  const dots = dotsIn(root);
  return `${dots.findIndex((d) => getComputedStyle(d).width === '7px') + 1} / ${dots.length}`;
}
