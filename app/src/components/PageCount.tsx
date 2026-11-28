// Where a carousel is: "2 / 4", in one pill at the bottom right of the
// pictures it floats over.
//
// ── a count, not dots ──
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
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Glyph, ICON } from './ui/glyph';
import { font, onPhoto, radius } from '../theme';

/** The pill's height: 16pt of line and 6 above and below. */
export const PAGE_COUNT_H = 28;

export default function PageCount({ count, page, right = 12, bottom = 12, onOpen, openLabel, testID }: {
  count: number;
  /** The page on screen, zero-based. */
  page: number;
  /** The corner's inset. 12 on a card, whose picture already sits inside
   *  a padded page; the hero passes the page margin, since its picture
   *  runs to the screen's edge. */
  right?: number;
  bottom?: number;
  /**
   * The photographs open to the whole screen from here (the place's
   * page, 29 Nov 2026). Then the pill leads with the mark for that and
   * is a press — and is drawn for one photograph too, as the mark alone:
   * there is nowhere to swipe to, but there is still a picture to open.
   *
   * A press on the picture opens it as well; nobody finds that out by
   * themselves (owner: "nobody knows"), and a second control on the
   * photograph for it would be a fourth mark on a picture that has
   * three. The count was already there, saying "there is more of this".
   */
  onOpen?: () => void;
  /** What the press is called, for VoiceOver. With `onOpen`. */
  openLabel?: string;
  testID?: string;
}) {
  if (!onOpen) {
    if (count < 2) return null;
    return (
      <View style={[s.pill, { right, bottom }]} aria-hidden testID={testID}>
        <Text style={s.text}>{`${page + 1} / ${count}`}</Text>
      </View>
    );
  }
  if (count < 1) return null;
  return (
    <Pressable
      onPress={onOpen}
      hitSlop={OPEN_SLOP}
      accessibilityRole="button"
      accessibilityLabel={openLabel}
      style={[s.pill, s.open, { right, bottom }]}
      testID={testID}
    >
      <Glyph name="expand-outline" size={ICON.meta} color={onPhoto.text} />
      {count > 1 ? <Text style={s.text}>{`${page + 1} / ${count}`}</Text> : null}
    </Pressable>
  );
}

/** The pill is 28 tall; 8 above and below make a thumb's 44. */
const OPEN_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

const s = StyleSheet.create({
  pill: {
    position: 'absolute', height: PAGE_COUNT_H, justifyContent: 'center',
    backgroundColor: 'rgba(10,11,10,0.58)', borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth, borderColor: onPhoto.line,
    paddingHorizontal: 11,
  },
  // With the mark for opening before the count.
  open: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  text: {
    color: onPhoto.text, fontSize: 13, lineHeight: 16, fontWeight: font.semibold,
    fontVariant: ['tabular-nums'],
  },
});
