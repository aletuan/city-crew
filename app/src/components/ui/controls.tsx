// The pressable controls: the press itself, chips, tiles, tabs, the
// round and gradient buttons, the switch.

import React, { useRef, useState } from 'react';
import { Animated, Pressable, PressableProps, ScrollView, StyleProp, StyleSheet, Switch, Text, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Glyph, ICON, type IconSize } from './glyph';
import { useI18n } from '../../lib/i18n';
import { moreToTheRight, peekGap, rowWidth, type PeekRow } from '../../lib/peek';
import { useScheme } from '../../lib/theme';
import { bgHex, type Color, colors, font, gradAI, labelScaleCap, onPhoto, radius, space } from '../../theme';
import { CHIP_H, CHIP_SLOP, CONTROL_H, SECONDARY_CONTROL_H, useNarrowWindow } from './layout';
import { type HapticKind, fireHaptic } from './haptics';
import { useReducedMotion, useLoop } from './motion';

/**
 * A round control over a photograph — the card's bookmark and its list ⊕,
 * the photo viewers' × and full-screen (owner, 4 Nov 2026: one size for
 * them, the card's).
 *
 * 36 drawn, and `PHOTO_SLOP` all round makes it the 44 a target needs: a disc
 * over a picture is chrome, and the smaller it is the more of the picture
 * the reader sees, but the thumb does not get smaller with it.
 *
 * The ground is 58% black under an `onPhoto.line` hairline, the rating
 * pill's: over a white wall a white glyph on it is 4.9:1, and 43% is the
 * least that keeps 3:1 (see `saveFab` in PlaceCard for the reference that
 * asked for 25–30%). The photo viewers' discs were `rgba(6,5,8,0.62)` with
 * no hairline — a second recipe for the same thing, retired here.
 *
 * Not every disc on a picture. Explore's search stays 44 (owner, same
 * day) — the screen's way in, and it should look like one. The place
 * screen's back, share and bookmark took this disc and went back to 44
 * the same day: on the phone the target felt too small (see `fab` in
 * PlaceDetailScreen). A round
 * control on the page's ground is `RoundIconButton`, 44, on the scale in
 * `layout.tsx`; this is the other family, and the two differ on purpose.
 */
export const PHOTO_DISC = 36;
export const PHOTO_SLOP = (SECONDARY_CONTROL_H - PHOTO_DISC) / 2;
/** A 36pt disc's glyph: a control's step, half the disc. It was 17, the
 *  bookmark's, and the × a point more because Ionicons draws its cross
 *  short of the box; on the scale (`ICON`, 18 Nov 2026) the two are one
 *  size, the ×'s. */
export const PHOTO_GLYPH = ICON.action;
/** The disc's ground. Also what the cover bar's disc and pill wear
 *  (`person/Bar`, `GlassDisc`), which were `rgba(0,0,0,0.42)` with no
 *  hairline until 5 Dec 2026: the owner's video of Threads beside this
 *  app showed the 42% disc all but gone over a dark photograph, where
 *  only the hairline draws the edge — and the cover's camera was a third
 *  recipe, 55% under a doubled 45% white line. One ground now. */
export const PHOTO_GROUND = 'rgba(10,11,10,0.58)';
export const photoDisc = {
  width: PHOTO_DISC, height: PHOTO_DISC, borderRadius: PHOTO_DISC / 2,
  alignItems: 'center', justifyContent: 'center',
  backgroundColor: PHOTO_GROUND,
  borderWidth: StyleSheet.hairlineWidth, borderColor: onPhoto.line,
} as const;
/**
 * A disc on a photograph under the finger: it sinks to this and its
 * ground lightens by `PHOTO_PRESS_TINT` (owner, 5 Dec 2026, from Threads'
 * back and forward). Before, the same family sank by four amounts —
 * 0.9, 0.92, 0.96, 0.97 — chosen apart, and nothing lit: on a dark
 * photograph a 6% shrink of a dark disc is close to invisible, which is
 * what the video showed. 0.94 is the middle of the four, and the
 * brightening carries the press where the shrink alone did not.
 *
 * Rejected the same day: a light glass disc with a shadow once the bar
 * leaves the photograph (Threads' other state) — the owner kept the
 * page's own ground there.
 */
export const PHOTO_PRESS_SCALE = 0.94;
/** White over the 58% ground: about 20 levels lighter (10 → 56 sRGB in
 *  the disc's centre over black, 18% of 255), visible on a dark photo
 *  and still a dark disc on a white wall, so the glyph keeps its 3:1. */
export const PHOTO_PRESS_TINT = 'rgba(255,255,255,0.18)';

/**
 * Pressable that sinks slightly under the finger (spring scale) and gives
 * a small haptic tap — the default press feedback for cards and buttons.
 *
 * ── a Pressable, prop for prop (19 Oct 2026) ──
 *
 * It takes `PressableProps`, so every prop must mean what it means on a
 * Pressable — and until this date `style` did not. It landed on the
 * animated view inside, the outer element took a `containerStyle`, and a
 * reader who trusted the type got it backwards: four buttons shipped with
 * their glyph stacked on their word, and a day row lost its text to a
 * `flex: 1` that had nothing to divide. The SOLID review of 18 Oct named
 * it (Liskov: a wrapper must stand in for what it wraps); every call site
 * was renamed by one codemod, `style` → `contentStyle` and
 * `containerStyle` → `style`, with no change on screen.
 */
export function PressableScale({ children, style, contentStyle, anchorRef, haptic = 'light', scaleTo = 0.97, pressTint = false, onPress, onPressIn, onPressOut, ...rest }: Omit<PressableProps, 'style' | 'children'> & {
  anchorRef?: React.Ref<React.ComponentRef<typeof View>>;
  haptic?: HapticKind;
  scaleTo?: number;
  /**
   * A round control on a photograph: while pressed its disc lightens
   * (`PHOTO_PRESS_TINT`), drawn round over the whole of `contentStyle`'s
   * box under the children. For a control whose disc is not its whole
   * box (`GlassDisc`), leave this off and take `pressed` from the
   * children's function form instead.
   */
  pressTint?: boolean;
  /**
   * The outer element, as on any Pressable — **anything that positions
   * this element within its parent**: `flex`, `alignSelf`, `width`,
   * absolute position. A plain style, not Pressable's function form: the
   * pressed state here is the spring, not a restyle.
   */
  style?: StyleProp<ViewStyle>;
  /**
   * The view the children live in, which is the one that scales —
   * **how this element lays out and paints its own contents**:
   * `flexDirection`, `gap`, `padding`, `backgroundColor`, `borderRadius`.
   * A row's `flexDirection: 'row'` belongs here; on `style` it lays out
   * the one animated child and leaves the icon and label stacked.
   */
  contentStyle?: StyleProp<ViewStyle>;
  /** Or a function of whether the finger is down, for a lit state drawn
   *  somewhere other than the whole box (`GlassDisc`). */
  children: React.ReactNode | ((pressed: boolean) => React.ReactNode);
}) {
  const scale = useRef(new Animated.Value(1)).current;
  // Tracked here rather than read from Pressable's own render function:
  // the children live inside the animated view, past that function's
  // reach, and only a control that draws the state pays the re-render.
  const [pressed, setPressed] = useState(false);
  const tracks = pressTint || typeof children === 'function';
  const springTo = (v: number) =>
    Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 5 }).start();
  return (
    <Pressable
      {...rest}
      ref={anchorRef}
      style={style}
      onPressIn={(e) => { springTo(scaleTo); if (tracks) setPressed(true); onPressIn?.(e); }}
      onPressOut={(e) => { springTo(1); if (tracks) setPressed(false); onPressOut?.(e); }}
      onPress={(e) => { fireHaptic(haptic); onPress?.(e); }}
    >
      <Animated.View style={[contentStyle, { transform: [{ scale }] }]}>
        {pressTint && pressed ? <View style={s.pressTint} pointerEvents="none" testID="press-tint" /> : null}
        {typeof children === 'function' ? children(pressed) : children}
      </Animated.View>
    </Pressable>
  );
}

/**
 * The 36pt disc behind a 44pt control that stands on a photograph and
 * stays once the photograph has gone (the cover bar's back, the list's
 * next place, a collection's camera): the glass fades with `glass` as
 * the page's ground comes in, and the glyph is left bare on the page.
 *
 * Inside the control's scaling view, so the disc sinks with the glyph
 * under the finger — drawn beside it, as it was, only the glyph moved
 * and the disc stood still. Lit while `pressed`, and the light fades
 * with the glass: on the page's ground a press is the shrink alone.
 */
export function GlassDisc({ glass, pressed, testID }: {
  glass: Animated.AnimatedInterpolation<number> | Animated.Value;
  pressed: boolean;
  testID?: string;
}) {
  return (
    <Animated.View style={[s.glassDisc, { opacity: glass }]} pointerEvents="none" testID={testID}>
      {pressed ? <View style={s.pressTint} testID={testID ? `${testID}-lit` : undefined} /> : null}
    </Animated.View>
  );
}

export function Chip({ label, count, active, onPress, icon, testID }: {
  label: string;
  /** How many the chip stands for, after its word in brackets and the
   *  tertiary ink, as a rating's review count is: "Hà Nội (6)". Search's
   *  city chips (owner, 22 Oct 2026): a figure set flush against a name,
   *  "Hà Nội 6", read as part of the name. */
  count?: number;
  /** For the iOS smoke flows; see `.maestro/README.md`. */
  testID?: string;
  active?: boolean;
  onPress?: () => void;
  /** Optional leading glyph, in its word's ink — see `Tile`. */
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  return (
    // A chip is read as a button, and says whether it is chosen, only when
    // it does something — a display-only chip is just its words. Without
    // this VoiceOver read "Cà phê" and nothing else: no hint it could be
    // tapped, and no way to tell the picked ones from the rest, which the
    // fill says to everyone who can see it. `aria-*` rather than
    // `accessibilityState`, which react-native-web drops, so the tests can
    // see what VoiceOver hears.
    <PressableScale
      onPress={onPress}
      haptic="selection"
      scaleTo={0.94}
      contentStyle={[s.chip, active && s.chipOn]}
      // Only a chip that does something is a target, and a target is 44pt.
      // It used to draw itself 44 tall to be one; it draws `CHIP_H`, the
      // display-only chip's height too, and reaches the rest with the
      // slop (owner, 28 Oct 2026: the button scale in `layout.tsx`).
      hitSlop={onPress ? CHIP_SLOP : undefined}
      accessibilityRole={onPress ? 'button' : undefined}
      aria-selected={onPress ? !!active : undefined}
      testID={testID}
    >
      {icon ? <Glyph name={icon} size={ICON.text} color={active ? colors.accent : colors.textSecondary} /> : null}
      <Text style={[s.chipText, active && s.chipTextOn]}>
        {label}
        {count !== undefined ? <Text style={s.chipCount}>{` (${count})`}</Text> : null}
      </Text>
    </PressableScale>
  );
}

/**
 * The platform switch, centred in its row.
 *
 * ── the bug this exists to stop repeating ──
 *
 * React Native's iOS `Switch` composes `{ alignSelf: 'flex-start' }` into
 * its own style before the caller's (`Switch.js`, the non-Android
 * branch). A row that sets `alignItems: 'center'` therefore centres every
 * child except this one, and the taller the row the further off it looks:
 * on the Profile settings card, where a 44pt round icon makes the row
 * 72pt tall and the switch is 31, it sat 8pt high — parked exactly on the
 * row's 14pt top padding, which is what `flex-start` means there.
 *
 * `StyleSheet.compose` gives the caller's style the last word, so the fix
 * is one line. It is here rather than at the two call sites because the
 * quirk is invisible in the markup: a reviewer reads `alignItems:
 * 'center'` on the row and has no reason to doubt it, and the third
 * switch somebody adds would be misaligned again.
 *
 * Everything else is the platform's, props and all.
 */
export function Toggle(props: React.ComponentProps<typeof Switch>) {
  return (
    <Switch
      // The app's colours, not the platform's green: the track takes the
      // look's accent and the thumb its ink, so a switch is coffee on
      // Coffee and rose on Rose like every other chosen thing. Here so
      // that the second switch (Profile's tips, 17 Oct 2026) could not
      // come out in different colours from the first.
      // (`switchOn` is that accent let down on the two neutral looks,
      // where it read as a dark block — see the token.)
      trackColor={{ false: colors.borderGlass, true: colors.switchOn }}
      thumbColor={colors.text}
      {...props}
      style={[{ alignSelf: 'center' }, props.style]}
    />
  );
}

/**
 * One cell of a chooser laid out as a grid: the glyph above its word.
 *
 * ── why this exists beside `Chip` ──
 *
 * A chip is sized by its label, which is right for a row of filters you
 * skim — the widths are the shape of the answers. It is wrong for a set
 * you *choose from*, where the labels have nothing to do with one another
 * and their widths are noise: "Cà phê" beside "Thiên nhiên" beside "Về
 * đêm" wraps into a ragged three-and-a-half lines, and the reader has to
 * find the options before they can compare them. Nine equal cells in
 * three rows can be read as a set, and a set is what a question with nine
 * answers is.
 *
 * The glyph goes above the word rather than before it for the same
 * reason: stacked, every cell's icon lands on one line and the eye can
 * run down the column; inline, each one sits wherever its label's width
 * put it.
 *
 * ── one ink (owner, 3 Nov 2026) ──
 *
 * The glyph wears its word's ink: the secondary ink idle, the accent
 * chosen, on the `accentSoft` ground selection lays under both. It used
 * to keep its concept's own hue in both states, to tie the cell to the
 * dot the same kind wears on a place card. On the planner that was
 * thirteen fixed hues in two grids under an illustration, and the one
 * thing a chooser must show at a glance — which cells are chosen — was
 * a pale ground among colours that did not change: the hues are the same
 * hex on every look, so on Rose the pink heart read as already picked.
 * The reader tells the kinds apart by their words; the dot on a card and
 * the well of a stop keep the hue, where it is the only label there is.
 * `UnderlineChoice` came to the same rule first (30 Oct 2026), and
 * `Chip` follows it here so no chooser in the app is left on the old one.
 */
export function Tile({ label, icon, active, compact, onPress, testID }: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  active?: boolean;
  /** The smaller cell, for a grid that shares the screen with a keyboard:
   *  Search's Browse — see `s.tileCompact`. */
  compact?: boolean;
  onPress?: () => void;
  testID?: string;
}) {
  return (
    <PressableScale
      onPress={onPress}
      haptic="selection"
      scaleTo={0.97}
      style={{ flex: 1 }}
      contentStyle={[s.tile, compact && s.tileCompact, active && s.tileOn]}
      accessibilityRole="button"
      // `aria-selected` rather than `accessibilityState`, which
      // react-native-web drops — see `Chip`.
      aria-selected={!!active}
      testID={testID}
    >
      <Glyph name={icon} size={ICON.nav} color={active ? colors.accent : colors.textSecondary} />
      {/* Two lines allowed, and needed: "Nightlife" is "Về đêm" in one
          language and "ナイトライフ" in another, and a cell a third of
          the screen wide cannot hold the third on one line. Centred, so
          a wrapped label stays under its own glyph. */}
      <Text style={[s.tileText, compact && s.tileTextCompact, active && s.tileTextOn]} numberOfLines={2}>{label}</Text>
    </PressableScale>
  );
}

/**
 * `Tile`s in even columns.
 *
 * Rows are built here rather than left to `flexWrap`, and the last one is
 * padded with spacers, because a wrapped row of `flex: 1` children
 * stretches whatever landed in it: seven categories in threes would draw
 * two normal rows and then one cell twice the width of the others,
 * reading as emphasis on whichever concept happened to be seventh.
 */
export function TileGrid({ cols, gap = 8, rowGap = gap, children }: {
  cols: number;
  /** Between the cells, both ways. 0 where a cell has no ground until it
   *  is chosen and never is (Search's Browse): the air is then the cells'
   *  own padding, and the width goes to the words. */
  gap?: number;
  /** Between the rows, when it is not `gap`: Browse's 0 across leaves its
   *  rows too close (see SearchScreen). */
  rowGap?: number;
  children: React.ReactNode;
}) {
  const items = React.Children.toArray(children);
  const rows: React.ReactNode[][] = [];
  for (let i = 0; i < items.length; i += cols) rows.push(items.slice(i, i + cols));
  return (
    <View style={{ gap: rowGap }}>
      {rows.map((row, i) => (
        <View key={i} style={[s.tileRow, { gap }]}>
          {row}
          {Array.from({ length: cols - row.length }, (_, k) => (
            <View key={`pad${k}`} style={{ flex: 1 }} />
          ))}
        </View>
      ))}
    </View>
  );
}

/** What the tabs leave under themselves. A screen that hangs a row just
 *  below them (Collections' pinned city bar) reaches up into it. */
export const TABS_ROW_GAP = 14;

/**
 * The switch between the halves of a screen: words alone, the chosen one
 * in the page's ink and a weight heavier, the others in the tertiary
 * grey, and a figure after a word as a pill (owner, 20 Nov 2026 — from a
 * reference of "text tabs" over an activity list).
 *
 * ── how it got here ──
 *
 * The Crew screen tried two filled switches first: a gradient made a tab
 * as loud as Accept, and the soft pill that works over the tab bar's
 * glass sank into flat paper — pale coral on a pale track on cream is
 * three warm greys pretending to differ. So the switch became labelled
 * doors with the open one underlined: the chosen word and its glyph in
 * the accent over a 2pt rule, no tray, no fill.
 *
 * On 20 Nov 2026 the owner took the glyphs and the rule away, on Crew
 * first, then Activity, then Collections once the first had been seen on
 * the phone. What the underline was answering, and what is kept of it:
 *
 * - "contrast has to come from the type itself" — kept, and taken further:
 *   with no rule the type is the only cue, so the chosen tab differs in
 *   two things, weight and colour, never colour alone. Colour alone on
 *   cream was the failure above.
 * - The row hugs its words, left-aligned, like every chip row in the app.
 * - The row's height: the rule's 2pt is in the item's foot as padding, so
 *   no screen holding it moved when the rule went.
 *
 * What it gave up: the glyphs, which told a tab at a glance — the
 * envelope from the two heads, the globe from the bookmark. Two words do
 * that well enough; a row of five would want them back.
 *
 * ── the figures ──
 *
 * `count` is news: what waits on the reader (requests, new rows). A pill
 * in the badge, on the chosen tab as on the other. The underline folded
 * it into the chosen tab's name, where what it counts is already on
 * screen; beside a 17pt word with nothing else near it, "Requests (1)"
 * read as part of the name, and the owner chose the reference's pill on
 * the chosen tab knowing that.
 *
 * `tally` is a fact: how many the tab holds. The same pill on the glass
 * Crew's quiet "Add" stands on, its figure in the secondary grey — the
 * two must differ, since one asks something of the reader and one does
 * not, and the ground is now the only thing that says which. A tab
 * carries one kind or the other, not both.
 *
 * Zero draws nothing either way: "Friends (0)" states an absence twice.
 * VoiceOver hears "Requests (1)": the pill is drawn, and the name it
 * reads is written out.
 */
export function WordTabs<K extends string>({ tabs, active, onChange, right }: {
  /** `anchorRef`: where the sign-up guide rings this tab (`SignupTour`). */
  tabs: { key: K; label: string; count?: number; tally?: number; testID?: string; anchorRef?: React.Ref<React.ComponentRef<typeof View>> }[];
  active: K;
  onChange: (k: K) => void;
  /** The row's far end — a small control about the list the tabs switch
   *  (a view toggle), in the space left-aligned tabs leave free. Removed
   *  once as unused; back with a tenant. */
  right?: React.ReactNode;
}) {
  // The strip's gap is the one thing in it that can give on a small
  // phone: Crew's two tabs — "Requests" with its pill, "Your friends"
  // with its — come to about 280pt with the 26pt gap, and a 320pt window
  // has 276 between the page margins. The tabs can also shrink, so on a
  // width nothing anticipated the last label ellipsizes rather than
  // running off the edge under the screen's rounded corner.
  const narrow = useNarrowWindow();
  return (
    <View style={[s.tabsRow, narrow && s.tabsRowNarrow]}>
      {tabs.map(({ key, label, count, tally, testID, anchorRef }) => {
        const on = active === key;
        const figure = tally || count || 0;
        return (
          <PressableScale
            key={key}
            contentStyle={s.wordItem}
            scaleTo={0.97}
            haptic="selection"
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
            onPress={() => onChange(key)}
            testID={testID}
            anchorRef={anchorRef}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={figure ? `${label} (${figure})` : label}
          >
            <Text style={[s.tabWord, on && s.tabWordOn]} numberOfLines={1}>{label}</Text>
            {tally ? (
              <View style={[s.tabBadge, s.tabTally]}>
                <Text style={[s.tabBadgeText, s.tabTallyText]} maxFontSizeMultiplier={labelScaleCap}>{tally}</Text>
              </View>
            ) : null}
            {count ? (
              <View style={s.tabBadge}>
                {/* A 21pt pill; the number is capped so it stays a number
                    in a pill rather than a digit spilling out of one. See
                    `labelScaleCap`. */}
                <Text style={s.tabBadgeText} maxFontSizeMultiplier={labelScaleCap}>{count}</Text>
              </View>
            ) : null}
          </PressableScale>
        );
      })}
      {right ? <View style={{ marginLeft: 'auto', flexShrink: 0 }}>{right}</View> : null}
    </View>
  );
}

/** How wide the far end of an `UnderlineChoice` fades into the page:
 *  narrower than the `PEEK_SHOWN` the cut leaves, so the cut item's glyph
 *  is in the clear and only its word goes under. */
const CHOICE_FADE = 28;
/** The row's spacing, and how far the gap may give to cut an item at the
 *  edge (`lib/peek`, where 14–34 is measured). */
const CHOICE_ROW: PeekRow = { padLeft: space.page, base: 22, min: 14, max: 34 };
/** The key the "All" item answers to: never a key a caller's item has. */
const ALL_KEY = '__all__';

/**
 * A row of things to narrow by, one at a time, drawn as the tabs drew a
 * switch until 20 Nov 2026 (`WordTabs` has what they became): the word
 * and a 2pt rule in the accent under the chosen one, no fill, no outline (owner, 24 Oct 2026 — Explore's categories,
 * which were chips with a filled ground, the last boxed row in a header
 * whose other controls had all lost theirs).
 *
 * Three things set it apart from the tabs, each because it narrows a list
 * rather than switching between halves of a screen:
 *
 * - Nothing chosen is an answer: the whole list. So the chosen one tapped
 *   again lets go, as every filter chip in the app does, and `chosen` may
 *   be null. A tab bar always has a tab open.
 * - It scrolls, and says so: nine categories are some 900pt of row on a
 *   390pt phone, and a row that simply stops at the screen's edge reads
 *   as finished. The edge always cuts an item — the gap gives a little,
 *   measured against this phone, these words and this text size, so a
 *   glyph and a letter of the next kind show (`lib/peek`) — and the far
 *   end fades into the page while anything is left to scroll to, and
 *   not once the row is at its end or fits whole (owner, 24 Oct 2026: on
 *   one phone the edge fell in a gap, and the row read as finished).
 * - A glyph wears its word's ink: the secondary ink idle, the accent
 *   chosen (owner, 30 Oct 2026). It used to keep its category's hue, the
 *   rule `Chip` and `Tile` kept until 3 Nov, to tie the row to the dot on a card and
 *   the pin on the map. On paper those hues are pastels at 1.7–2.2:1
 *   against the page, under the 3:1 a meaningful glyph wants, so in a
 *   row of 16pt glyphs they did not read as colours at all but as a
 *   muddy grey beside each word. The dot and the pin keep the hue, where
 *   it is large enough or on a ground that carries it; a row of words
 *   says its kinds in words.
 *
 * `aria-selected` on a button rather than the tabs' role, which says
 * "one of these is always open": this is a filter, and VoiceOver should
 * read it as one.
 *
 * ── "All" (owner, 25 Oct 2026) ──
 *
 * `all` puts an item first that stands for nothing chosen, and wears the
 * rule while nothing is. The owner took "All" out on 15 Oct, when it was
 * a chip that meant "no chip" and a tap on it was the only way to leave a
 * choice; with the boxes gone the row has room for it, and a row with one
 * word always underlined says what it is showing where a row with none
 * underlined says nothing. Tapping the chosen item still lets go.
 *
 * The cut is measured against where the fade begins, not the screen's
 * edge, so the piece of the next item it shows is clear of the fade.
 *
 * A › on the fade, while the row sat at its start, shipped for a day
 * (#1176) and came out (owner, 25 Oct 2026, on a phone): it stood on the
 * very item the edge cuts, so the two signs that the row goes on drew
 * over each other, and the cut alone says it.
 *
 * ── figures (owner, 25 Oct 2026) ──
 *
 * Search's cities came over from chips with the figures they carried, so
 * an item may have one, set after its word as `Chip` sets it: "Hà Nội
 * (6)", in the tertiary ink. "All" takes `allCount`, and draws none until
 * the caller knows it.
 *
 * ── an item that would leave nothing (owner, 25 Oct 2026) ──
 *
 * `off` dims an item to the 0.45 `ActionSheet`'s rows wear for "not now"
 * and takes the press away: on a sheet asking two questions, a city with
 * none of the kind already chosen is a tap that would show nothing. Dimmed
 * rather than dropped, the owner's choice — dropped, the row would close
 * up and reorder under the reader's thumb each time the other question
 * changed. The chosen item is never off, whatever the caller says: it is
 * the way back to everything.
 *
 * ── no longer stacked (owner, 3 Nov 2026) ──
 *
 * It had a `stacked` form, the glyph over the word, for Search's Browse:
 * a row that launches rather than filters. Browse became a grid of
 * `Tile`s, because a row that scrolls showed five and a half of nine
 * doors and hid the rest, and doors are for seeing. Nothing else drew it.
 */
export function UnderlineChoice<K extends string>({ items, chosen, onPick, all, allCount, ground, testID }: {
  /** `count`, when given, follows the word as `Chip`'s does: "Hà Nội (6)". */
  items: { key: K; label: string; count?: number; icon?: keyof typeof Ionicons.glyphMap; testID?: string; off?: boolean }[];
  chosen: K | null;
  /** The key tapped, or null for "All". */
  onPick: (k: K | null) => void;
  /** The "All" item's word, when the row has one, and its figure. */
  all?: string;
  allCount?: number;
  /** The ground the row sits on, as plain hex, for the fade to end in:
   *  the page's unless the row is on something else (a sheet). */
  ground?: string;
  testID?: string;
}) {
  // The page's own colour, as plain hex: the fade has to end in exactly
  // the ground the row sits on, and a gradient takes no dynamic colour.
  const page = bgHex[useScheme().scheme];
  const bg = ground ?? page;
  // What the row measures of itself: its own width, each item's, and how
  // far it is scrolled. Until every item has been measured the row keeps
  // its own gap and draws no fade — a beat, before the first frame shows.
  const [edge, setEdge] = useState(0);
  const [widths, setWidths] = useState<Record<string, number>>({});
  const [scrollX, setScrollX] = useState(0);
  const row: { key: string; label: string; count?: number; icon?: keyof typeof Ionicons.glyphMap; testID?: string; off?: boolean; on: boolean; pick: K | null }[] = [
    ...(all ? [{ key: ALL_KEY, label: all, count: allCount, testID: testID ? `${testID}-all` : undefined, on: chosen === null, pick: null }] : []),
    ...items.map((i) => ({ ...i, on: chosen === i.key, pick: i.key })),
  ];
  const measured = row.map((i) => widths[i.key] ?? 0);
  const known = edge > 0 && measured.every((w) => w > 0);
  const gap = known ? peekGap(measured, edge - CHOICE_FADE, CHOICE_ROW) : CHOICE_ROW.base;
  const more = known && moreToTheRight(rowWidth(measured, gap, space.page, space.page), edge, scrollX);
  return (
    <View testID={testID}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[s.choiceRow, { gap }]}
        onLayout={(e) => setEdge(e.nativeEvent.layout.width)}
        onScroll={(e) => setScrollX(e.nativeEvent.contentOffset.x)}
        // A row under a search box is tapped with the keyboard up. The
        // default ('never') spends that first tap on putting the keyboard
        // away, and the choice is never made.
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={32}
        testID={testID ? `${testID}-scroll` : undefined}
      >
        {row.map(({ key, label, count, icon, testID: itemID, off, on, pick }) => {
          const dim = !!off && !on;
          return (
            <PressableScale
              key={key}
              onLayout={(e) => {
                const w = e.nativeEvent.layout.width;
                setWidths((was) => (was[key] === w ? was : { ...was, [key]: w }));
              }}
              contentStyle={[s.tabItem, on && s.tabItemOn, dim && s.choiceOff]}
              scaleTo={dim ? 1 : 0.97}
              haptic="selection"
              // The row is 33pt drawn; the slop makes it the 44pt a
              // target is, above and below, without spacing the words out.
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              onPress={() => onPick(pick)}
              // `disabled` alone, as `ActionSheet`'s rows: the press is
              // dropped and VoiceOver says "dimmed" by itself.
              disabled={dim}
              testID={itemID}
              accessibilityRole="button"
              aria-selected={on}
            >
              {icon ? <Glyph name={icon} size={ICON.text} color={on ? colors.accent : colors.textSecondary} /> : null}
              <Text style={[s.choiceText, on && s.tabTextOn]} numberOfLines={1}>
                {label}
                {count !== undefined ? <Text style={s.chipCount}>{` (${count})`}</Text> : null}
              </Text>
            </PressableScale>
          );
        })}
      </ScrollView>
      {more ? (
        <LinearGradient
          pointerEvents="none"
          colors={[`${bg}00`, bg]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={s.choiceFade}
          testID={testID ? `${testID}-fade` : undefined}
        />
      ) : null}
    </View>
  );
}

/**
 * The ink a bar lends the bare controls inside it, where the ground under
 * them is not the page: a person page's bar over its cover photograph
 * (`person/Bar`, owner, 22 Nov 2026), whose dark glass the glyphs stand
 * on in `onPhoto.text` until the page's own ground fades in behind them.
 * Null, the default, is the page's ink. A control's own `color` still
 * wins: that is a state, and a state is the same colour on any ground.
 */
export const BarInk = React.createContext<Color | null>(null);

export function RoundIconButton({ icon, onPress, label, size = ICON.nav, color, bare, style, glass, glassTestID, testID }: {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  label?: string;
  size?: IconSize;
  /**
   * Ink, when the glyph carries a state rather than an action.
   *
   * Every button in this shape used to draw in `colors.text`, which is
   * right for back and for an overflow menu — both of them are doors, and
   * a door is not on or off. The heart is: it shipped through here and
   * came out near-black while the identical heart on the shelf was coral,
   * so the same gesture wore two colours on two screens.
   *
   * Optional, and the default is the one to reach for. A coloured round
   * button is for a control whose colour *is* the information.
   *
   * The theme's `Color` rather than `string`, because every token in the
   * theme is a `dyn()` — a value that resolves per theme, not a hex.
   */
  color?: Color;
  /**
   * The glyph alone, on the page, with no glass disc behind it (owner,
   * 12 Nov 2026: "reduce the noise of blocks"). The 44pt box stays, so
   * the target and the glyph's place do not move; only the fill goes.
   * On the page's ground the disc is 5% ink and the glyph already reads
   * at full contrast without it, so it was a shape and not a help.
   *
   * Opt-in, one screen at a time — the owner's call, so the app does not
   * change everywhere at once: the friends screen first. Every back
   * control on the page's ground wears it since 14 Nov 2026 (owner),
   * the forms, the sign-in flow and the error page with the rest. A round
   * control over a photograph is never bare; that one is `photoDisc`,
   * whose ground is what keeps a white glyph legible on a pale picture.
   */
  bare?: boolean;
  /** The outer box: where a bare control hangs its target past the
   *  margin so the glyph's ink, not the empty box, meets it — see
   *  `BACK_HANG`. */
  style?: StyleProp<ViewStyle>;
  /** Bare, over a photograph: the photograph's disc behind the glyph,
   *  faded by this as the page's ground comes in (`GlassDisc`), and the
   *  photograph's press (`PHOTO_PRESS_SCALE`). */
  glass?: Animated.AnimatedInterpolation<number> | Animated.Value;
  /** The disc's, when `glass` draws one. */
  glassTestID?: string;
  testID?: string;
}) {
  const barInk = React.useContext(BarInk);
  const glyph = <Glyph name={icon} size={size} color={color ?? barInk ?? colors.text} />;
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={glass ? PHOTO_PRESS_SCALE : 0.92}
      style={style}
      contentStyle={bare || glass ? [s.backBtn, s.backBtnBare] : s.backBtn}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {glass
        ? (pressed: boolean) => <><GlassDisc glass={glass} pressed={pressed} testID={glassTestID} />{glyph}</>
        : glyph}
    </PressableScale>
  );
}

/**
 * The lone action in an empty-state card: gradient, glyph, label.
 *
 * There were two of these, written apart and landing 2pt apart —
 * 24/15 under "No collections yet", 22/13 under an empty list. Nobody
 * chose that difference, and it is the kind that compounds: the next one
 * would have been a third figure. One size, and it is the roomier of the
 * two, which also buys a 46pt touch target instead of 42.
 *
 * Distinct from `AddPill` on purpose. That one sits beside a heading or
 * inside a bar and is sized to stay quiet next to them; this one is the
 * only thing on its card and carries a full sentence of a label.
 *
 * `quiet` for a button that is the way out rather than the way on: the
 * plans screen's "Regenerate", under three cards whose own "View & edit"
 * is what the screen is for (owner, 26 Oct 2026). Filled, it was the
 * largest solid thing on the screen and the cards' rival. Quiet is
 * `AddPill`'s quiet — the round buttons' glass, the body's ink, the mark
 * in the accent — so one word means one look.
 */
export function GradientCta({ icon, label, onPress, wide, quiet, busy, disabled, testID }: {
  /**
   * Optional, and the omission is a choice rather than an oversight. A
   * glyph beside a label is a second way of saying the same thing, worth
   * it where the label is generic — and noise where the button is the
   * only action on the screen and the words already name it.
   */
  icon?: keyof typeof Ionicons.glyphMap;
  /** For the iOS smoke flows; see `.maestro/README.md`. */
  testID?: string;
  label: string;
  onPress: () => void;
  /** Full width, for the one action that commits a sheet. Sized to its
   *  label everywhere else: a button as wide as the screen reads as "the
   *  only thing here", which is true at the foot of a sheet and false in
   *  the middle of a card. */
  wide?: boolean;
  /** Glass, not the gradient: a second way on, not the first. */
  quiet?: boolean;
  /**
   * Working, and not to be pressed again.
   *
   * The glyph turns and the label does not move. The first version of a
   * busy CTA swapped the words instead — "Regenerate" for "Finding three
   * more…" — and a `wide` button centres its contents, so the longer
   * label spread the row and slid the icon about 70pt to the left. A
   * button whose mark jumps position while it works reads as a different
   * button, not as the same one running.
   *
   * So the mark holds its place and rotates, which is what a circular
   * arrow is for. `useLoop` and the 1600ms turn are the ones the sketch
   * screen's step marks already spin by; a third rotation in this app
   * should not be a third speed.
   */
  busy?: boolean;
  /**
   * Not ready to be pressed — the draft is incomplete, nothing has changed.
   * Said to VoiceOver as "dimmed" and refused for every kind of press,
   * including the activate a screen reader sends, which a caller's
   * `pointerEvents="none"` never stopped. How it looks stays the caller's:
   * the screens that dim one already say why beside it.
   */
  disabled?: boolean;
}) {
  const still = useReducedMotion();
  const spin = useLoop(1600, still || !busy);
  // An iconless button still has to show that it is working, so `busy`
  // borrows a mark rather than leaving the reader with a dead press.
  const glyph = icon ?? (busy ? 'sync' : null);
  const inside = (
    <>
      {/* The rotation wraps the glyph whether or not it is turning. At
          rest `useLoop` holds zero, so it is the identity transform —
          no branch between rest and busy, no reflow, and the icon
          cannot shift by a pixel between the two states. The branch
          here is over having a glyph at all, which does not change
          while the button is on screen. */}
      {glyph && (
        <Animated.View
          style={{ transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}
        >
          <Glyph name={glyph} size={ICON.nav} color={quiet ? colors.accent : colors.accentInk} />
        </Animated.View>
      )}
      <Text style={[s.ctaText, quiet && s.ctaTextQuiet]}>{label}</Text>
    </>
  );
  return (
    <PressableScale
      onPress={onPress}
      // Straight through to `Pressable`, which is what stops the scale as
      // well as the press: a button that dips under a thumb and then does
      // nothing has answered, and answered wrongly.
      disabled={busy || disabled}
      accessibilityRole="button"
      aria-busy={!!busy}
      aria-disabled={!!(busy || disabled)}
      testID={testID}
      style={wide ? { alignSelf: 'stretch' } : undefined}
    >
      {/* Dimmed for everyone, not only as a second opinion beside the
          spin. Reduced motion holds the glyph still — `useLoop` parks it
          at zero — and without this the button would take a tap and show
          nothing at all to the readers who asked for less movement, which
          is worse than the label it replaces. Fade is not motion. */}
      {quiet
        ? <View style={[s.cta, s.ctaQuiet, (busy || disabled) && s.ctaDim]}>{inside}</View>
        : <LinearGradient {...gradAI} style={[s.cta, (busy || disabled) && s.ctaDim]}>{inside}</LinearGradient>}
    </PressableScale>
  );
}

/**
 * The tick on a row you have chosen.
 *
 * Filled with `gradAI`, not `colors.accent`, and the distinction is one
 * this codebase has now got wrong twice. `colors.accent` is
 * `dyn('#C4402C', '#FF6F5B')` — on paper a *foreground* colour, dark
 * enough to read as text on a light page. Filling something with it puts
 * the `accentInk` glyph at 3.64:1 in the light theme while measuring 6.79
 * in the dark, so the control is right half the time and muddy the other
 * half. The theme file says it at the gradient itself: a gradient is a
 * fill.
 *
 * Three rows wanted this — Add a place, Search, and the wizard's
 * collections — which is why it stopped being a style object copied
 * between them.
 */
export function SelectTick({ on }: { on: boolean }) {
  if (!on) return <View style={s.tick} />;
  return (
    <LinearGradient {...gradAI} style={[s.tick, s.tickOn]}>
      <Glyph name="checkmark" size={ICON.text} color={colors.accentInk} />
    </LinearGradient>
  );
}

/**
 * How far a bare chevron's box hangs past the page margin, so the
 * chevron's ink stands on the margin the content below it starts at.
 *
 * With the disc, the disc's edge was on the margin and that was the line.
 * Without it the 44pt box is invisible, and the glyph centred in it left
 * the ink inside the line: on the owner's phone (12 Nov 2026) the friends
 * screen's chevron stood well in from the list's card and the tab's
 * envelope below it. Measured from the icon font itself, rasterised at
 * 22pt: the chevron's ink starts 6.75pt into its 22pt advance, so 11 +
 * 6.75 = 17.8pt in from the box's edge — and the owner's screenshot (a
 * 440pt phone at 2.1px a point) has it 18.5 in, the difference being the
 * edge's antialiasing. The target keeps its 44pt; it only moves outward,
 * and its edge stays 4pt clear of the screen's.
 *
 * The first cut was 14, from the same screenshot read at a 393pt phone's
 * scale; the phone is 440, which left the chevron 4pt short.
 */
export const BACK_HANG = 18;

/**
 * The same, for the glyphs a bare control wears at the header's right
 * end: how far each one's ink stops short of its 44pt box's right edge,
 * from the icon font rasterised at 21pt (12 Nov 2026; the gear read the
 * same way from the font's own outline on 20 Nov 2026, 12.8, the
 * ellipsis reading 13.4 by that method). Hung by this much, the ink ends on the margin
 * the content's right edge does.
 */
export const INK_GAP_END = { 'person-add-outline': 12, 'ellipsis-horizontal': 13, 'settings-outline': 13 } as const;

/** In-page back control: the round glass button wearing a chevron —
 *  or, `bare`, the chevron alone, hung to the margin (`BACK_HANG`). */
export function BackButton({ onPress, bare, testID }: { onPress: () => void; bare?: boolean; testID?: string }) {
  const { t } = useI18n();
  return (
    <RoundIconButton
      icon="chevron-back"
      size={22}
      bare={bare}
      style={bare ? s.backHang : undefined}
      onPress={onPress}
      label={t('Back', 'Quay lại', '戻る', '返回', '返回')}
      testID={testID}
    />
  );
}

const s = StyleSheet.create({
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 7,
    borderWidth: 1, borderColor: colors.borderGlassSoft, borderRadius: radius.pill,
    minHeight: CHIP_H, paddingHorizontal: 14, paddingVertical: 6, marginRight: 8,
  },
  // Selected control carries the accent — same rule as the language pill.
  chipOn: { backgroundColor: colors.surfaceGlass, borderColor: colors.borderGlass },
  chipText: { color: colors.textSecondary, fontSize: 14, fontWeight: font.medium },
  // 82pt minimum so a two-line label does not make its cell taller than
  // the rest of its row — the whole point of a grid is that the cells
  // measure the same.
  tile: {
    minHeight: 82, borderRadius: 14, paddingHorizontal: 6, paddingTop: 12, paddingBottom: 10,
    alignItems: 'center', justifyContent: 'center', gap: 7,
  },
  tileOn: { backgroundColor: colors.accentSoft },
  tileText: {
    color: colors.textSecondary, fontSize: 14, fontWeight: font.medium,
    textAlign: 'center', lineHeight: 18,
  },
  tileTextOn: { color: colors.accent, fontWeight: font.semibold },
  // Search's Browse (owner, 3 Nov 2026): two rows of five over the
  // keyboard. The glyph a step down from 24 and the word from 14, as the
  // stacked underline row it replaced drew them, and the air trimmed to
  // what a row of glyphs needs: 6 + 22 + 4 + 16 + 4 is a 52pt row. No
  // padding at the sides, since that grid sets no gap either — the width
  // goes to the word. "Thiên nhiên" at 13pt medium measures 72.9pt (Inter,
  // a little wider than SF), and a cell on a 390pt phone is 74.8; a wrap
  // on a narrower phone costs that row 16pt and nothing else.
  tileCompact: { minHeight: 52, paddingHorizontal: 0, paddingTop: 6, paddingBottom: 4, gap: 4 },
  tileTextCompact: { fontSize: 13, lineHeight: 16 },
  tileRow: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  chipTextOn: { color: colors.accent, fontWeight: font.semibold },
  // The same in either state: the figure is not what is chosen.
  chipCount: { color: colors.textTertiary, fontWeight: font.regular },
  tabsRow: {
    flexDirection: 'row', alignItems: 'center', gap: 26,
    marginHorizontal: space.page, marginBottom: TABS_ROW_GAP,
  },
  tabsRowNarrow: { gap: 18 },
  tabItem: {
    flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 1,
    paddingVertical: 7,
    // The rule is drawn transparent when unchosen rather than added when
    // chosen, so switching tabs never moves a pixel of layout.
    borderBottomWidth: 2, borderBottomColor: 'transparent',
  },
  tabItemOn: { borderBottomColor: colors.accent },
  // `WordTabs`' item: `tabItem` with no rule, its 2pt kept as padding at
  // the foot so the row is the height it was when it had one.
  wordItem: { flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 1, paddingTop: 7, paddingBottom: 9 },
  // `UnderlineChoice`: the tabs' items with the page's margins and the
  // tabs' 26pt gap brought down to 22 — nine of them rather than two, and
  // the gap is what tells one from the next, not a box. The unchosen word
  // a step brighter than a tab's: here it is the thing being read, where
  // a tab's name is a door the reader already knows.
  // The gap is the row's to choose (`CHOICE_ROW`); the paddings are the
  // page's. No air for the fade at the end: the fade goes when the end
  // comes into sight.
  choiceRow: { paddingHorizontal: space.page },
  choiceText: { color: colors.textSecondary, fontSize: 15, fontWeight: font.medium },
  choiceFade: { position: 'absolute', top: 0, bottom: 0, right: 0, width: CHOICE_FADE },
  // `ActionSheet`'s `rowOff`, so "not now" reads the same on a row of
  // words as on a row of actions.
  choiceOff: { opacity: 0.45 },
  tabTextOn: { color: colors.accent, fontWeight: font.semibold },
  // `WordTabs`. 17pt where the underlined word was 15: with the
  // glyph gone the word is the whole tab. Chosen, not measured — one
  // step over the 16pt names in the list the tabs head (`type.body`,
  // Crew's `name`), so the switch reads above its rows and still well
  // under the screen's title. A number to argue with on the phone.
  // Unchosen in regular,
  // chosen in semibold — the weight is the cue that is not colour.
  // Chosen in the page's ink rather than the accent: the reference's
  // dark word over grey, and the accent stays the colour of a press.
  tabWord: { color: colors.textTertiary, fontSize: 17, fontWeight: font.regular, flexShrink: 1 },
  tabWordOn: { color: colors.text, fontWeight: font.semibold },
  tabBadge: {
    minWidth: 21, height: 21, borderRadius: 10.5, paddingHorizontal: 6,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.badgeSolid,
  },
  tabBadgeText: { color: colors.badgeSolidInk, fontSize: 13, fontWeight: font.semibold },
  // The tally's pill (`WordTabs`): the badge's shape on the glass
  // Crew's quiet "Add" stands on, so it reads as a fact beside the name,
  // not as news.
  tabTally: { backgroundColor: colors.surfaceGlass },
  tabTallyText: { color: colors.textSecondary },
  cta: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    minHeight: CONTROL_H, paddingHorizontal: 24, paddingVertical: 10,
    borderRadius: radius.pill,
  },
  // 0.6, where the busy state on a text link takes 0.4. The lighter hand
  // is the surface: 0.4 on a hairline of type reads as "not yet", and the
  // same figure on a coral gradient running the width of the screen reads
  // as broken. Chosen by eye rather than measured — a value to argue with,
  // not a finding.
  // Busy and not-ready wear the same dim: both mean "a press does
  // nothing now", and a disabled button at full strength (the start
  // sheet's, after a refused pin) read as the one thing to press.
  ctaDim: { opacity: 0.6 },
  // Nothing left to say about the wide one but that it is wide — the
  // centring and the height it used to carry are now what every button of
  // this class gets. `wide` still stretches it in its parent; see
  // `GradientCta`.
  ctaText: { color: colors.accentInk, fontSize: 16, fontWeight: font.semibold },
  // `AddPill`'s quiet, to the token: see the note on `GradientCta`.
  ctaQuiet: { backgroundColor: colors.surfaceGlass },
  // And in medium, as `AddPill`'s quiet word is (owner, 3 Nov 2026): one
  // look for the way out wherever it stands.
  ctaTextQuiet: { color: colors.text, fontWeight: font.medium },
  tick: {
    width: 26, height: 26, borderRadius: 13,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5, borderColor: colors.borderGlass,
  },
  tickOn: { borderColor: 'transparent' },
  // Every round action in the app wears this: header search, back, share,
  // the overflow menu, the heart, person-add, reorder Done. Glass fill,
  // 44pt target, no hairline — the ring came off in the borderless pass,
  // because a filled circle is already unmistakably a button and the
  // stroke was the app's most-repeated one, on screens carrying four of
  // these at once.
  //
  // Three things this is deliberately *not*. The discs on a photograph
  // keep their dark scrim: that fill is doing contrast work over imagery
  // nobody has seen, not saying "button". Accent-tinted controls keep
  // their coral hairline, which is information rather than chrome.
  //
  // And a circle holding a *photograph of a person* is not a button
  // either — see `Avatar`. Nothing distinguishes the two shapes except
  // scale, so scale is what has to carry it: this size class is a
  // control, and a face belongs at the size of the type it sits beside.
  // A curator's face on a collection is 18pt against a 15pt line, which
  // no thumb has ever tried to press. The rule only fails if a face is
  // ever drawn at 44 next to one of these, which is why `Avatar` refuses
  // to have a default size.
  backBtn: {
    width: SECONDARY_CONTROL_H, height: SECONDARY_CONTROL_H, borderRadius: SECONDARY_CONTROL_H / 2,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surfaceGlass,
  },
  backBtnBare: { backgroundColor: 'transparent' },
  // The photograph's disc inside a 44 box: 4 in a side, on its ground.
  glassDisc: { ...photoDisc, position: 'absolute', left: 4, top: 4 },
  // Round over whatever box it lights: 36 or the ✕'s 24.
  pressTint: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 999, backgroundColor: PHOTO_PRESS_TINT },
  backHang: { marginLeft: -BACK_HANG },
});
