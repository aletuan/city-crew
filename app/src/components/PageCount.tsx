// Where a carousel is: a short row of dots in a capsule of glass, at the
// top of the pictures it floats over, centred.
//
// ── dots again (owner, 5 Dec 2026) ──
//
// The third turn of this, and the history is kept below because each
// turn had reasons that still hold. Dots for every carousel, then (10
// Oct 2026) "2 / 4" in a pill at the bottom right, from the owner's
// reference. Now dots, from the place page: its bar gained a way to the
// list's next place beside the way back, the zoom came down to the
// photograph's foot, and the owner wanted the mark with no number, at
// the top between the two — and the same mark on every carousel rather
// than a second kind on one screen.
//
// What the count did that these do not, written down: it said the
// total. Past five photographs the dots say only "more this way" (the
// end dot drawn small); the whole-screen view still counts ("3/8",
// `PhotoViewer`), which is where a reader goes to look at them all.
//
// What was wrong with the first dots, and what is different:
// - **Their width grew a dot a photograph**, 37pt for two to 91 for
//   seven. A window of five (`dotWindow`): never wider than 62.
// - **They were bare**, 0.45 of white on whatever the photograph was.
//   A capsule of the labelled pill's glass under them, so they read on
//   a white wall and a noon sky — which is what the top of a place's
//   photograph usually is.
//
// Kept through all three:
// - **Nothing for a single page.** There is nowhere to swipe to.
// - **One component.** Four carousels once drew four different marks,
//   each sure in a comment that it matched the hero.
// - **Not read aloud.** Each photograph names itself to VoiceOver
//   ("Photo 2 of 4").
//
// Top and centre, where the count was bottom and right: the foot of a
// photograph now holds the place's name, its credit and the zoom, and
// the top is a scrim under the bar already. Weighed for the owner and
// left: bare dots (lost on a bright photograph) and a story's bars (a
// reader waits for them to run, and taps the right edge for the next).
//
// ── the count's note, 10 Oct 2026, for whoever turns this again ──
//
// This drew a row of dots, the page in hand as a bar, for every carousel
// in the app, and before that a "1 / 6" counter sat in the hero's other
// corner; the counter went on 8 October 2026 because it said what the
// dots said. On 10 October the owner's reference put the count back and
// took the dots away instead, and the count is the one that does the
// job at a glance:
//
// - **It says the total.** Six dots 7pt across were six things to count;
//   "2 / 6" is read, not counted. The dots needed a window of seven
//   (`dotWindow`) for a long day, past which they stopped saying the
//   total at all.
// - **It is one size.** The strip grew a dot per photograph, from 37pt for
//   two to 91 for seven, and that width is what the kinds on the place's
//   cover had to be measured against. "2 / 4" and "12 / 12" differ by a
//   digit's width, and the digits are tabular so paging never moves the
//   slash.
// - **It is not read aloud.** Each photograph already names itself to
//   VoiceOver ("Photo 2 of 4"), as it did under the dots.
//
// Kept from the dots, with their reasons:
//
// - **Right, not centre.** The bottom edge of a photograph carries its
//   marks at one end, and the middle — where a photographer puts the
//   subject — is given back to the picture.
// - **Nothing for a single page.** There is nowhere to swipe to.
// - **One component.** Four carousels once drew four different marks,
//   each sure in a comment that it matched the hero.
//
// The pill is the labelled pill's glass (0.58, as the rating pill on a
// card and the kinds on the cover) rather than the dots' lighter 0.45:
// it holds type now. 13pt semibold, 16 to the line, 6 above and below:
// 28pt tall, which the hero's credit and the kinds are placed against
// (`PAGE_COUNT_H`).

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { onPhoto, radius } from '../theme';

/** The capsule's height: a 7pt dot and 6.5 above and below. */
export const PAGE_COUNT_H = 20;
/** The most dots drawn. Five: with the two ends able to say "more", a
 *  reader always sees one each side of where they are. */
export const PAGE_DOTS_MAX = 5;

/**
 * The dots for a carousel of `count` on `page`: which pages they stand
 * for, and which of the two ends is drawn small because there are pages
 * beyond it. The window keeps the page in hand in its middle and stops
 * at either end of the carousel.
 */
export function dotWindow(count: number, page: number): { page: number; on: boolean; more: boolean }[] {
  const n = Math.min(count, PAGE_DOTS_MAX);
  const at = Math.min(Math.max(page, 0), count - 1);
  const start = Math.min(Math.max(at - Math.floor(PAGE_DOTS_MAX / 2), 0), count - n);
  return Array.from({ length: n }, (_, k) => {
    const i = start + k;
    return { page: i, on: i === at, more: (k === 0 && i > 0) || (k === n - 1 && i < count - 1) };
  });
}

export default function PageCount({ count, page, top = 12, testID }: {
  count: number;
  /** The page on screen, zero-based. */
  page: number;
  /** How far under the pictures' top edge. 12 on a card; the place's
   *  hero passes the middle of the bar that floats over it. */
  top?: number;
  testID?: string;
}) {
  if (count < 2) return null;
  return (
    <View style={[s.row, { top }]} pointerEvents="none" aria-hidden testID={testID}>
      <View style={s.capsule}>
        {dotWindow(count, page).map((d) => (
          <View
            key={d.page}
            style={[s.dot, d.on && s.on, d.more && s.more]}
            testID={testID ? `${testID}-dot${d.on ? '-on' : ''}` : undefined}
          />
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  // The whole width, so the capsule is centred whatever it holds; it
  // takes no touch, so the photograph under it is still pressed.
  row: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  capsule: {
    flexDirection: 'row', alignItems: 'center', gap: 5, height: PAGE_COUNT_H,
    paddingHorizontal: 9, borderRadius: radius.pill,
    backgroundColor: 'rgba(10,11,10,0.58)',
    borderWidth: StyleSheet.hairlineWidth, borderColor: onPhoto.line,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.5)' },
  // The page in hand: the photograph's ink, and a point larger — size
  // as well as brightness, for a reader who does not see the difference
  // between two whites.
  on: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: onPhoto.text },
  more: { width: 4, height: 4, borderRadius: 2 },
});
