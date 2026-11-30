// Profile's stylesheet and the line metrics its rows share. One sheet for
// the screen and its parts, as it was in one file: the cards share a
// dozen of these, and a copy per part would drift.

import { StyleSheet } from 'react-native';
import { ICON, SECONDARY_CONTROL_H } from '../../components/ui';
import { colors, font, onPhoto, quoteFace, radius, space, type } from '../../theme';

/**
 * Where the glyph sits on a two-line row: level with the first line, as
 * `PlaceDetailScreen` sets its own against a label. The owner caught the
 * difference the day the wells came off (6 Oct 2026): there the glyph
 * marks the label, here it had floated to the middle of label-plus-value,
 * so the same bare glyph read as two conventions one tab apart.
 *
 * The arithmetic is the detail screen's. The slot is `GLYPH_BOX` tall —
 * room for an 18pt glyph's whole line, where a box the height of the
 * label's line clipped it — and a margin of `(line − GLYPH_BOX) / 2`
 * puts the box's middle on the first line's middle, whatever the second
 * line does. The first lines are stated, not left to the platform: 15 for
 * the 12.5pt caption (the system face gives 14.9), 19 for the 16pt title
 * (19.1). A single-line row passes no line and lets the row centre it,
 * which lands in the same place.
 */
export const GLYPH_BOX = 26;

export const CAPTION_LINE = 15;

export const TITLE_LINE = 19;
/** The account name's line, which the role's mark after it is centred
 *  on (`HeroName`). */
export const NAME_LINE = 25;
/** The bio's line: the values' 21 and a point, for the one text on the
 *  card that runs to several lines. `RowGlyph` lifts the bio's mark to it. */
export const BIO_LINE = 22;

/** The About rows' glyph slot (`rowGlyph`) and the glyph in it: the
 *  column every glyph on the facts card and the interests stands on. */
export const GLYPH_SLOT = 44;
/** A control's step: 19 until the scale (`ICON`, 18 Nov 2026). */
export const ROW_GLYPH = ICON.action;

export const s = StyleSheet.create({
  // Three to a row, each a third of the card, its glyph over its name
  // and both centred (owner, 18 Nov 2026, from a reference he drew): the
  // shape the picker has one screen away, without its tiles. Thirds, so
  // a second row's interests stand under the first row's — which the
  // flow of 3 Nov did not do, and the two columns of that morning did at
  // the cost of looking like a table of facts.
  //
  // 8 between a glyph and its name, as the picker's tiles; 16 above and
  // below and between two rows. A name keeps to one line: a third of the
  // card is about 107pt on a 393pt phone and the longest name today,
  // "Thiên nhiên", some 85 at this type — computed, not measured. The
  // 4pt at each side keeps two long names from touching.
  //
  // The first glyph no longer stands on the About rows' column (3 Nov):
  // a centred third has no column to keep.
  tasteChips: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 16, paddingVertical: 16 },
  tasteItem: { width: `${100 / 3}%`, alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  tasteName: { flexShrink: 1, textAlign: 'center' },
  tasteEmpty: { paddingVertical: 14 },
  // The role badge and the Edit profile button, one row under the name.
  heroActions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' },
  // The ring with its two corners: the level's pill at bottom-right (the
  // ring's own), the role's disc at top-right (this screen's). Shrunk to
  // the ring, so "top-right" is the ring's corner and not the row's.
  avatarBox: { alignSelf: 'flex-start' },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 18, marginBottom: 4 },
  avatarBig: {
    width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surfaceGlass, borderWidth: 1.5, borderColor: colors.borderGlass,
  },
  heroTitle: { color: colors.text, fontSize: 19, fontWeight: font.bold, letterSpacing: 0.1 },
  heroBody: { color: colors.textSecondary, ...type.meta, lineHeight: 21 },

  guestLink: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 3, paddingVertical: 4,
  },
  guestLinkText: { color: colors.textSecondary, fontSize: 15, fontWeight: font.medium },

  featureCard: { paddingHorizontal: space.cardPadding },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  // A row of two lines: the glyph is lifted to the first (see `GLYPH_BOX`),
  // and the chevron at the far end keeps the middle through `rowEnd`.
  twoLineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingVertical: 14 },
  rowEnd: { alignSelf: 'center' },
  featureRowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderGlassSoft },
  // The old well's footprint without the well — see `RowGlyph`.
  rowGlyph: { width: GLYPH_SLOT, height: GLYPH_SLOT, alignItems: 'center', justifyContent: 'center' },
  featureTitle: { color: colors.text, fontSize: 16, fontWeight: font.semibold, lineHeight: TITLE_LINE },
  // Regular, not semibold: a settings label names a row, it does not head
  // a paragraph. The value takes the rest of the line and is pushed right
  // by its own flex rather than by a spacer view.
  // `flexShrink: 1` is what keeps the row's right-hand control on the
  // screen. Without it the label is rigid: on a 320pt window (an iPhone SE,
  // or an iPhone 15 with Display Zoom on) the switch row's label plus the
  // icon and the switch came to more than the card's 244pt, and the switch
  // was pushed past the card's edge and clipped. The value rows never
  // clipped, because their value has `flex: 1` and gives way first — the
  // label still takes the line ahead of it, and only shrinks once it is
  // the label alone that does not fit.
  settingLabel: { flexShrink: 1, color: colors.text, fontSize: 16, fontWeight: font.regular },
  // No margin of its own: the row's 14pt gap already separates it from
  // the label, and the 10 this used to add was a quarter of the value's
  // room on a narrow screen — "Automatic" truncated to "Automa…" with the
  // gap it did not need.
  settingValue: {
    flex: 1, textAlign: 'right',
    color: colors.textTertiary, fontSize: 15, fontWeight: font.regular,
  },
  featureSub: { color: colors.textTertiary, fontSize: 14, fontWeight: font.regular, lineHeight: 19 },

  // On the glyph's shoulder. It sat on the well's corner (−2, −2) while
  // there was a well; on a bare 19pt glyph centred in a 44pt slot the
  // glyph spans 12.5–31.5 (13–31 at the scale's 18), so a 10pt dot at 8 from the top and the right
  // (26–36) overlaps its top-right corner the way a badge sits on an
  // icon, rather than floating in the slot's empty corner 13pt away.
  reqDot: {
    position: 'absolute', top: 8, right: 8,
    width: 10, height: 10, borderRadius: 5,
    backgroundColor: colors.accent,
    // The ring is the card's own colour, cut round the dot. Resolved in
    // JS at the call site (`bgElevatedHex[scheme]`): a `dyn` pair on a
    // border follows the phone's appearance, not the app's — `bgHex`.
    borderWidth: 2,
  },
  // The pill: 22pt tall so it sits inside the 44pt row without touching
  // its edges, the radius half the height for a true capsule. `minWidth`
  // 32 is two digits of 13pt semibold plus the padding — so "6", "30"
  // and "99" are one width, and the pills down a card line up.
  // `type.group`, not `type.section`: see there.
  section: { color: colors.text, ...type.group, marginTop: 10 },

  // 2, not the 5 the column around it uses: a name and the handle under
  // it are one identity read top to bottom, and at the column's gap they
  // read as two separate facts that happen to be adjacent. Everything
  // below — the bio, the button — keeps the wider spacing.
  nameBlock: { gap: 2 },
  // No `flexShrink` on either any more: on their own lines neither is
  // competing for width with the other, and each wraps or truncates
  // against the column instead. (The name's box shrinks for the role's
  // disc after it, when there is one — `WithRole` — which is 26 of the
  // line, not a rival for it.)
  // 20 since 14 Nov 2026 (owner), from 23. The tab's own title, "Profile"
  // at 30 in the display face, stands just above it, so the name is the
  // page's second heading, not a rival first: the social apps that set a
  // name near 24 (Threads, Facebook) have no title over it, and X sets it
  // near 20 — figures from memory, not measured. A four-word Vietnamese
  // name ("Nguyễn Thị Phương Thảo") is also likelier to stay on one line
  // beside the avatar at 20; not yet looked at on a device. The system
  // face, not the display one: two lines in the display face, 30 and 20,
  // would read as two titles. The line keeps the 1.22 it had (28 at 23).
  accountName: {
    color: colors.text, fontSize: 20, fontWeight: font.bold, letterSpacing: 0.2,
    lineHeight: NAME_LINE,
  },
  handle: { color: colors.textTertiary, ...type.meta },
  // The card surface, not the glass tint: on paper the tint is a grey
  // smudge on a warm page, where the About-me card sitting inches below
  // it is white. Matching that card makes the button read as part of the
  // same set of objects rather than a hole in the background.
  // Under the hero, over a hairline: the width is split evenly and each
  // number centres in its share, with a short rule between.
  stats: {
    flexDirection: 'row', alignItems: 'center', marginTop: 14,
    paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderGlassSoft,
  },
  stat: { alignItems: 'center', gap: 2, paddingVertical: 6 },
  // 18, down from 22 (owner, 16 Nov 2026). At 22 bold a number stood the
  // size of the section headings under it (22 then; 18 since 1 Dec) and
  // heavier than the reader's own name beside the picture (19) — fine
  // for three of them, and with four in the row since that day the
  // numbers were the loudest thing on the page. 18 keeps the order the
  // page means: headings, then the figures, then their 13pt labels.
  // The headings are 18 semibold now and the figures 18 bold: level, the
  // figures a weight over, which the owner saw drawn before choosing it.
  statN: { color: colors.text, fontSize: 18, fontWeight: font.bold, fontVariant: ['tabular-nums'] },
  statLabel: { color: colors.textTertiary, fontSize: 13, fontWeight: font.medium },
  statDivider: { width: StyleSheet.hairlineWidth, height: 28, backgroundColor: colors.borderGlassSoft },
  // On a photograph (`Counts` › `light`): the photo's inks, no rule under
  // the row, and 12 to whatever the cover ends in.
  statsLight: { marginTop: 0, paddingBottom: 12, borderBottomWidth: 0 },
  statNLight: { color: onPhoto.text },
  statLabelLight: { color: onPhoto.textSecondary },
  statDividerLight: { backgroundColor: onPhoto.line },
  // The dash is a placeholder, so it takes the label's grey rather than
  // the ink a real count is drawn in.
  statPending: { color: colors.textTertiary },
  statsFailed: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 10 },
  statsFailedText: { color: colors.textSecondary, fontSize: 13 },
  statsRetry: { color: colors.accent, fontSize: 13, fontWeight: font.semibold },
  editBtn: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderGlassSoft,
    backgroundColor: colors.surfaceCard, paddingHorizontal: 16, paddingVertical: 8,
    // 44, not the 33 the padding alone made: it is a button.
    minHeight: SECONDARY_CONTROL_H, justifyContent: 'center',
  },
  editBtnText: { color: colors.text, fontSize: 14, fontWeight: font.semibold },

  aboutLabel: { color: colors.textTertiary, fontSize: 13, fontWeight: font.medium, lineHeight: CAPTION_LINE },
  aboutValue: { color: colors.text, fontSize: 16, fontWeight: font.regular, lineHeight: 21 },
  // The bio: the values' own type, so the paragraph and the answers under
  // it read as one card, with a line a point taller because it is the one
  // text here that runs to several.
  bioText: { flex: 1, color: colors.text, fontSize: 16, fontWeight: font.regular, lineHeight: BIO_LINE },
  // The door shown in its place — see `BioRow`.
  bioAdd: { flex: 1, color: colors.accent, fontSize: 16, fontWeight: font.medium },

  // Both on the button scale's 44 (owner, 28 Oct 2026), where padding
  // alone had made Sign out 46 and Delete 40 in the same footer.
  signOutBtn: {
    minHeight: SECONDARY_CONTROL_H, justifyContent: 'center',
    borderRadius: radius.input, paddingVertical: 10, alignItems: 'center', marginTop: 6,
    borderWidth: 1, borderColor: colors.borderGlassSoft, backgroundColor: colors.surfaceGlass,
  },
  signOutText: { color: colors.textSecondary, fontSize: 15, fontWeight: font.medium },
  // TripDetailScreen's `delete`, measure for measure. The top margin is
  // this screen's own: the buffer below the tagline, see the note above.
  deleteBtn: {
    alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8,
    borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderGlassSoft,
    minHeight: SECONDARY_CONTROL_H, paddingVertical: 10, paddingHorizontal: 20, marginTop: 22,
  },
  deleteText: { color: colors.bad, fontSize: 13, fontWeight: font.semibold },

  tagline: { alignItems: 'center', gap: 8, paddingVertical: 18 },
  // Lora's italic — see `quoteFace` in theme.ts. A face means no
  // fontWeight here, and a serif at this size wants a step more body
  // and air than the system meta type the two mottos used to wear.
  taglineText: { color: colors.textTertiary, fontFamily: quoteFace, fontSize: 16, textAlign: 'center', lineHeight: 25, letterSpacing: 0.2 },
  // Half a step under the quote, in the quote's own hand: the words
  // carry the weight, the name just signs them.
  taglineBy: { color: colors.textTertiary, fontFamily: quoteFace, fontSize: 13, letterSpacing: 0.4, marginTop: -2 },
});
