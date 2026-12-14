// Holding a row of a list and dragging it to a new place.
//
// Lifted out of `CollectionDetailScreen`, which built it for its places,
// so that the plan editor's stops can be moved the same way. One gesture
// for the app: a reader who has put a collection in order already knows
// how to put an evening in order.
//
// ── what it is made of ──
//
// The hold is the row's own long press, which the row wires up itself
// (`onLift`); a press that lifted never also opens the row, and a finger
// that moves before the hold completes cancels it and scrolls instead.
// The drag after the lift belongs to a responder on the view around the
// list (`panHandlers`), which asks for the touch on every move and wants
// it only while a row is up, so a scroll or a tap never meets it; once it
// has the touch it does not give it back. While JavaScript holds the
// touch, React Native tells the scroll view to leave it alone — the
// screen still sets `scrollEnabled={!lift}` so the two never answer the
// same drag.
//
// This replaced a gesture-handler pan that waited out a long press. On a
// phone it lifted (the haptic fired) and then never moved: one native
// recognizer arbitrated against the scroll view's, reconfigured on every
// render mid-gesture, and none of it watchable from a test. The responder
// system is the one every button in the app already runs on. And all of
// it is JavaScript and React Native's own `Animated`: the usual recipe is
// `react-native-reanimated`, a native module, which would mean a build
// through the store before anybody could drag and every OTA after it
// refused by the builds already installed.
//
// ── what the rows do ──
//
// Each row measures itself (`onPitch`: its height, gap included) so the
// drop is computed against the rows as they are — they are not one
// height. The row at `from` wears `styleOf(from)`: raised, shadowed, and
// travelling with the finger through `dragY`, driven straight into the
// transform so a move does not re-render the list. The rows it has passed
// wear `styleOf(i)` too — stepped aside by one lifted pitch, into the room
// it left. Letting go calls `onMove(from, to)`, which is the same move
// VoiceOver's "Move up" and "Move down" actions make: VoiceOver cannot
// drag, so a row that can be held also offers those, and says so in its
// hint.
//
// The maths — where a drag lands, who steps aside — is `lib/order`, where
// it can be tested as arithmetic.
//
// ── what a lift looks like (owner, 14 Dec 2026) ──
//
// Measured against Apple's Photos on the owner's screen recording that
// day, frame by frame at 30 a second. A held photo there grows to the
// middle of the screen over a dimmed, blurred library: the frames of that
// lift differ from one another by 15 to 23 grey levels a pixel, and it
// takes 0.27 to 0.50 s. Ours was a tile 2% larger with a shadow, done in
// 0.17 s and 2.6 levels — six to nine times less to see, and all of it
// under the finger. The haptic said a tile was up; the screen hardly did.
// And a tile dragged at full size and solid covered the cell it was
// about to land on, where Photos shrinks the photo so the target shows.
//
// So, three things, for every list the hook drags (a collection's cards
// and tiles, a plan's stops, a review's photos):
//
//  - the held row is 7% larger (`LIFT_SCALE`) and everything else in the
//    list fades to 60% (`REST_OPACITY`) — the dimming is what the eye
//    catches, since it is not under the finger;
//  - the held row is itself 90% solid (`HELD_OPACITY`), enough to read
//    the cell under it;
//  - up and down each take a quarter of a second (`LIFT_MS`). The lift
//    eases in; on letting go the row travels the rest of the way from
//    the finger to its place rather than appearing there.
//
// The figures are first guesses to be judged on a phone, as 1.02 was.
// Not taken from Photos: the preview in the middle of the screen and the
// menu under it. A hold here means one thing.
//
// ── the landing ──
//
// The move is reported the moment the finger comes up, as it always was:
// the list re-orders at once and the screen's own state is never a beat
// behind the finger. Only the picture trails. The row, now drawn in its
// new place, starts as far from it as the finger left it (the travel
// less the distance between the two places, `landTravel`) and is brought
// to zero, while everything else fades back. `up` says which row that
// is for as long as it is up or landing, for a list that has to raise
// more than the row (the collection's `LiftCell`).
//
// ── on a grid ──
//
// The same hook drags the collection's tiles, three to a row (owner, 22
// Oct 2026), given `grid`. The order is still the list's, read row by row,
// so all that changes is the arithmetic: the finger's travel is counted
// both ways, a tile lands on the cell under it (`gridSlot`), and the tiles
// it has passed shuffle one cell along, round a row's end where they have
// to (`gridStepAside`). Every cell is the one size, so the grid hands its
// pitch over rather than having the tiles measure themselves. A grid can
// begin a cell in (`lead`): the collection keeps its first cell for the
// owner's "Add place" tile, which neither moves nor takes a tile dropped
// on it.
//
// ── past the edge of the screen ──
//
// The list is held still while a row is up (the screen's `scrollEnabled`),
// so the drag and the scroll never answer the same finger. That left a
// row no way to reach a place off screen: a list of twenty, three tiles
// to a row, is seven rows, and the first was a drag or three from the
// last (owner, 22 Oct 2026). Given `scroll`, the hook scrolls the list
// itself while the finger is near either end of the part that shows —
// a frame at a time, faster the deeper in (`edgeSpeed`) — and counts the
// distance scrolled as the row's travel, so the row stays under the
// finger and lands where the finger is over. The foot of the list that
// the floating tab bar lies over is not "showing": the edge is measured
// from the bar's top.

import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Animated, PanResponder, StyleSheet, useWindowDimensions, View, type GestureResponderHandlers, type NativeScrollEvent,
  type StyleProp, type ViewStyle,
} from 'react-native';
import { dropSlot, edgeSpeed, gridLandTravel, gridSlot, gridStepAside, landTravel, stepAside } from '../lib/order';
import type { Nav } from '../nav';
import { fireHaptic } from './ui';

/**
 * How long a finger rests on a row before the row lifts.
 *
 * The same row opens on a tap, and the list under it scrolls, so the hold
 * has to be told apart from both. A tap is over in about a tenth of a
 * second. A scroll moves the finger first, and more than ten points of
 * travel before the hold completes cancels the lift, so a flick never
 * picks a row up. What is left is a finger that lands and stays, which is
 * only ever a hold or a hesitation. 400 ms sits under iOS's own 500 ms
 * long press, so the lift does not feel slow to take, and is long enough
 * that a thumb resting on a row while reading does not lift it.
 */
export const LIFT_AFTER_MS = 400;

/** How a lift is drawn, and how long going up or coming down takes — see
 *  "what a lift looks like" in the header for where each came from. */
export const LIFT_SCALE = 1.07;
export const HELD_OPACITY = 0.9;
export const REST_OPACITY = 0.6;
export const LIFT_MS = 250;

/**
 * How near either end of the list the finger has to be before the list
 * scrolls under it, and how fast it scrolls at the most, in points a
 * frame. 72 is a little over a finger's width, so a thumb resting on the
 * last card showing does not set the list moving. 14 is about 840pt a
 * second at 60 frames, a phone's height in a second, so a long list
 * crosses quickly while the start of the edge is slow enough to stop on
 * a card. Both are starting figures, to be judged on a phone.
 */
export const SCROLL_EDGE = 72;
export const SCROLL_MAX = 14;

/**
 * Back is a swipe from the left edge only, while the screen's rows can be
 * held and dragged.
 *
 * iOS 26 made a swipe to the right from anywhere on a screen a way back,
 * and react-native-screens turns it on for every screen that does not say
 * otherwise (`fullScreenGestureEnabled`). It is a native recognizer, so it
 * has the finger before the responder here can ask for it, and it yields
 * only to a list that scrolls sideways. A tile dragged right across the
 * collection's grid took the whole screen back with it instead (owner, 30
 * Oct 2026); a card dragged up or down at a slant did the same.
 *
 * Turned off for the screen, not for the drag: the recognizer decides
 * whether it may have a touch when the finger lands
 * (`gestureRecognizer:shouldReceiveTouch:`), and a row lifts 400 ms after
 * that, so a switch thrown at the lift arrives too late for the very drag
 * it is for. The edge swipe stays, as it was before iOS 26, and so does
 * the back button.
 */
export function useEdgeSwipeBack(navigation: Pick<Nav, 'setOptions'>, arranging: boolean) {
  useEffect(() => {
    navigation.setOptions({ fullScreenGestureEnabled: !arranging });
  }, [navigation, arranging]);
}

/** The row in the finger: where it came from, the slot it hovers over, its
 *  own pitch, where the finger was when it lifted, and how far the list
 *  was scrolled then. */
export type Held = { from: number; to: number; pitch: number; x0: number; y0: number; s0: number };

/** For a list that can scroll itself while a row is dragged near its ends. */
export type DragScroll = {
  /** Scroll the list to this offset, at once. */
  to: (offset: number) => void;
  /** Points at the window's foot that something lies over — the floating
   *  tab bar — so the list's foot edge starts above it. */
  coveredBelow?: number;
};

/** The rows laid out as a grid: so many to a row, each cell `pitch` from the
 *  next both ways (a tile and the gap after it). */
export type DragGrid = {
  cols: number;
  pitch: number;
  /** Cells before the first row, held by something that does not move —
   *  the owner's "Add place" tile in the collection's first cell. The rows
   *  are still counted from 0; only where each one stands moves on. */
  lead?: number;
};

export type ListDrag = {
  /** For drawing: the row that is up and the slot it is over. Null between drags. */
  lift: Held | null;
  /** The row that is in the finger or still landing after it, by where it
   *  stands in the list now; -1 when every row is down. Outlasts `lift`
   *  by the landing, so whatever was raised with the row stays raised
   *  until it is home. */
  up: number;
  /** The finger's travel since the lift, positive downward. */
  dragY: Animated.Value;
  /** The same, across, positive rightward. Only a grid moves along it. */
  dragX: Animated.Value;
  /** For the view around the rows: the responder that carries the drag. */
  panHandlers: GestureResponderHandlers;
  /** The hold completed on row `index`, with the finger at `pageY` (and
   *  `pageX`, which only a grid reads). */
  onLift: (index: number, pageY: number, pageX?: number) => void;
  /** The row's button let go of the touch: by the finger coming up, or by
   *  the list taking the drag over. Only the first is a drop. */
  onRelease: () => void;
  /** Row `key` measured `pitch` points tall, gap included. */
  onPitch: (key: string, pitch: number) => void;
  /** For the view around the rows, with `panHandlers`: where the list
   *  shows on screen, measured when a row lifts. */
  areaRef: React.RefObject<ComponentRef<typeof View> | null>;
  /** For the list's `onScroll`: where it is scrolled to. */
  onScrolled: (e: NativeScrollEvent) => void;
  /** For the list's `onContentSizeChange`: how tall its content is, which
   *  with the height it shows in says how far it can scroll. A list the
   *  reader has not scrolled yet has sent no scroll event to say it. */
  onContentSizeChange: (width: number, height: number) => void;
  /** What row `i` wears right now: raised and travelling, stepped aside, or
   *  nothing. For an `Animated.View`. */
  styleOf: (i: number) => Animated.WithAnimatedValue<StyleProp<ViewStyle>>;
};

/**
 * A value brought to another over `LIFT_MS`, and `done` called if it got
 * there. Every timing still running is kept, so a list that goes mid-lift
 * or mid-landing stops them: one that ran on would set state on a screen
 * that has gone.
 */
function useEase() {
  const live = useRef(new Set<Animated.CompositeAnimation>());
  useEffect(() => {
    const running = live.current;
    return () => { for (const timing of [...running]) timing.stop(); };
  }, []);
  return useCallback((value: Animated.Value, toValue: number, done?: () => void) => {
    const timing = Animated.timing(value, { toValue, duration: LIFT_MS, useNativeDriver: false });
    live.current.add(timing);
    timing.start(({ finished }) => {
      live.current.delete(timing);
      if (finished) done?.();
    });
  }, []);
}

type RowStyle = Animated.WithAnimatedValue<ViewStyle>;

/**
 * What the rows wear, made once for the hook's life: the held row's, the
 * faded rest's, and a stepped-aside row's by how far it stepped. Out of
 * `useListDrag` for its length, and because none of it reads a render.
 */
function useRowStyles(raised: Animated.Value, dragX: Animated.Value, dragY: Animated.Value) {
  const [liftedStyle] = useState(() => [
    s.lifted, {
      opacity: raised.interpolate({ inputRange: [0, 1], outputRange: [1, HELD_OPACITY] }),
      transform: [
        { translateX: dragX }, { translateY: dragY },
        { scale: raised.interpolate({ inputRange: [0, 1], outputRange: [1, LIFT_SCALE] }) },
      ],
    },
  ]);
  // Everybody else, while a row is up or landing: faded, and nothing more
  // for a row that has not been passed.
  const [dim] = useState(() => raised.interpolate({ inputRange: [0, 1], outputRange: [1, REST_OPACITY] }));
  const [restStyle] = useState((): RowStyle => ({ opacity: dim }));
  const asides = useRef(new Map<string, RowStyle>());
  const aside = (dx: number, dy: number) => {
    const key = `${dx},${dy}`;
    let style = asides.current.get(key);
    if (!style) {
      style = { opacity: dim, transform: dx !== 0 ? [{ translateX: dx }, { translateY: dy }] : [{ translateY: dy }] };
      asides.current.set(key, style);
    }
    return style;
  };
  return { liftedStyle, restStyle, aside };
}

export function useListDrag({ keys, onMove, pitchGuess, grid = null, scroll = null }: {
  /** The rows, in their current order, by a key each row reports its pitch under. */
  keys: readonly string[];
  /** The drop: row `from` landed on slot `to`. Never called with `from === to`. */
  onMove: (from: number, to: number) => void;
  /** A row's pitch before it has reported one: the first frame only, or a
   *  platform that does not report layout. */
  pitchGuess: number;
  /** Set when the rows are tiles in a grid rather than one under another. */
  grid?: DragGrid | null;
  /** Set when the list should scroll itself near its ends during a drag. */
  scroll?: DragScroll | null;
}): ListDrag {
  // `lift` is for drawing. `liftRef` is the same thing for the touch
  // handlers, which fire faster than renders and must not read a render
  // behind. `claimed` is whether the list's responder has taken the touch
  // from the row's button.
  const [lift, setLift] = useState<Held | null>(null);
  const liftRef = useRef<Held | null>(null);
  const claimed = useRef(false);
  const dragY = useRef(new Animated.Value(0)).current;
  const dragX = useRef(new Animated.Value(0)).current;
  // 0 with every row down, 1 with one fully up: what the held row's size
  // and everybody's opacity are read off, eased both ways.
  const raised = useRef(new Animated.Value(0)).current;
  // The row let go and not yet home, by its key: it has a new index by
  // the time it is drawn again.
  const [landing, setLanding] = useState<string | null>(null);
  // How far the held row has travelled, for the landing to start from.
  const travel = useRef({ dx: 0, dy: 0 });
  const ease = useEase();
  const pitchByKey = useRef(new Map<string, number>());
  const { height: winH } = useWindowDimensions();
  const areaRef = useRef<ComponentRef<typeof View>>(null);
  // Where the list is scrolled and how far it can go, from its own scroll
  // events; where it shows on screen, from the lift; where the finger is;
  // and the frame waiting to scroll it, if one is.
  const scrolled = useRef({ y: 0, content: 0 });
  const shows = useRef({ top: 0, bottom: 0, height: 0 });
  const finger = useRef({ x: 0, y: 0 });
  const frame = useRef<number | null>(null);
  const raise = (next: Held | null) => {
    liftRef.current = next;
    setLift(next);
  };
  const pitches = () => keys.map((k) => pitchByKey.current.get(k) ?? pitchGuess);

  const onLift = (index: number, pageY: number, pageX = 0) => {
    // A row picked up while the last one is still landing: that one is
    // put down where it belongs, at once.
    setLanding(null);
    dragY.setValue(0);
    dragX.setValue(0);
    travel.current = { dx: 0, dy: 0 };
    ease(raised, 1);
    claimed.current = false;
    finger.current = { x: pageX, y: pageY };
    if (scroll) {
      areaRef.current?.measureInWindow((_x, y, _w, h) => {
        shows.current = { top: y, bottom: Math.min(y + h, winH - (scroll.coveredBelow ?? 0)), height: h };
      });
    }
    raise({ from: index, to: index, pitch: pitches()[index], x0: pageX, y0: pageY, s0: scrolled.current.y });
    fireHaptic('light');
  };
  // Where the held row is over: the finger's travel since the lift, and
  // down, the distance the list has scrolled under it since too.
  const place = () => {
    const held = liftRef.current;
    if (!held) return;
    const { x: pageX, y: pageY } = finger.current;
    const dy = pageY - held.y0 + (scrolled.current.y - held.s0);
    dragY.setValue(dy);
    // A list's row goes nowhere sideways, so only a grid's tile follows
    // the finger across.
    const dx = grid ? pageX - held.x0 : 0;
    dragX.setValue(dx);
    travel.current = { dx, dy };
    // On a grid the arithmetic is the cells', the lead's among them, and a
    // tile over the lead lands first.
    const lead = grid?.lead ?? 0;
    const to = grid
      ? Math.max(0, gridSlot(keys.length + lead, grid.cols, grid.pitch, held.from + lead, dx, dy) - lead)
      : dropSlot(pitches(), held.from, dy);
    if (to !== held.to) {
      raise({ ...held, to });
      fireHaptic('selection');
    }
  };
  // One frame of scrolling, while the finger stays near an end and the
  // list has further to go that way; then the next.
  const tick = () => {
    frame.current = null;
    if (!scroll || !liftRef.current) return;
    const speed = edgeSpeed(finger.current.y, shows.current.top, shows.current.bottom, SCROLL_EDGE, SCROLL_MAX);
    const { y, content } = scrolled.current;
    const next = Math.min(Math.max(0, content - shows.current.height), Math.max(0, y + speed));
    if (next === y) return;
    scrolled.current = { y: next, content };
    scroll.to(next);
    place();
    frame.current = requestAnimationFrame(() => tickRef.current());
  };
  const tickRef = useRef(tick);
  useEffect(() => { tickRef.current = tick; });
  const onDrag = (pageX: number, pageY: number) => {
    finger.current = { x: pageX, y: pageY };
    place();
    if (scroll && frame.current === null) frame.current = requestAnimationFrame(() => tickRef.current());
  };
  // Leaving the screen mid-scroll leaves no frame behind.
  useEffect(() => () => { if (frame.current !== null) cancelAnimationFrame(frame.current); }, []);
  const onScrolled = (e: NativeScrollEvent) => { scrolled.current = { ...scrolled.current, y: e.contentOffset.y }; };
  const onContentSizeChange = (_w: number, h: number) => { scrolled.current = { ...scrolled.current, content: h }; };
  // A frame already asked for when the row lands finds nothing held and
  // does nothing, so letting go needs no cancelling of its own.
  const onDrop = () => {
    const held = liftRef.current;
    if (!held) return;
    raise(null);
    // What is left to travel, measured from the place it lands in — see
    // "the landing".
    const lead = grid?.lead ?? 0;
    const gone = grid
      ? gridLandTravel(held.from + lead, held.to + lead, grid.cols, grid.pitch)
      : { dx: 0, dy: landTravel(pitches(), held.from, held.to) };
    dragX.setValue(travel.current.dx - gone.dx);
    dragY.setValue(travel.current.dy - gone.dy);
    setLanding(keys[held.from]);
    // Three timings of one length, started together; the landing is over
    // when the last of them is. (Not `Animated.parallel`: under test it
    // answers "finished" as it starts, and the landing could not be seen.)
    ease(dragX, 0);
    ease(dragY, 0);
    ease(raised, 0, () => setLanding(null));
    if (held.to !== held.from) onMove(held.from, held.to);
  };
  const onRelease = () => { if (!claimed.current) onDrop(); };

  // Made once. Its handlers read the latest `onDrag` and `onDrop` through
  // a ref, since those close over this render's `keys` and `onMove`.
  const dragTo = useRef({ onDrag, onDrop });
  useEffect(() => { dragTo.current = { onDrag, onDrop }; });
  const [drag] = useState(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: () => liftRef.current !== null,
    onPanResponderGrant: () => { claimed.current = true; },
    onPanResponderMove: (_e, g) => dragTo.current.onDrag(g.moveX, g.moveY),
    onPanResponderRelease: () => dragTo.current.onDrop(),
    onPanResponderTerminate: () => dragTo.current.onDrop(),
    onPanResponderTerminationRequest: () => false,
  }));
  // The three a row is handed, the same from one render to the next, so a
  // row drawn behind `memo` is not drawn again for receiving them (owner,
  // 30 Oct 2026): every slot the held row passes is a render of the whole
  // list. Each reads the latest of itself, as the responder does above.
  const onPitch = useCallback((key: string, pitch: number) => { pitchByKey.current.set(key, pitch); }, []);
  const rowGets = useRef({ onLift, onRelease });
  useEffect(() => { rowGets.current = { onLift, onRelease }; });
  const stableLift = useCallback(
    (index: number, pageY: number, pageX?: number) => rowGets.current.onLift(index, pageY, pageX),
    [],
  );
  const stableRelease = useCallback(() => rowGets.current.onRelease(), []);

  // What a row wears is a new object only when where it stands has moved.
  // The held row's never does — it travels on `dragX` and `dragY`, which
  // are the hook's for its life — and a row stepped aside keeps the one
  // object for as long as it stays the same distance aside. So a slot
  // passed redraws the rows that moved, not the list.
  const { liftedStyle, restStyle, aside } = useRowStyles(raised, dragX, dragY);
  const up = lift ? lift.from : landing === null ? -1 : keys.indexOf(landing);
  const styleOf = (i: number): Animated.WithAnimatedValue<StyleProp<ViewStyle>> => {
    if (up === -1) return undefined;
    if (up === i) return liftedStyle;
    if (!lift) return restStyle;
    if (grid) {
      const lead = grid.lead ?? 0;
      const { dx, dy } = gridStepAside(i + lead, lift.from + lead, lift.to + lead, grid.cols, grid.pitch);
      return dx !== 0 || dy !== 0 ? aside(dx, dy) : restStyle;
    }
    const shift = stepAside(i, lift.from, lift.to, lift.pitch);
    return shift !== 0 ? aside(0, shift) : restStyle;
  };

  return {
    lift, up, dragY, dragX, panHandlers: drag.panHandlers, onLift: stableLift, onRelease: stableRelease, onPitch,
    styleOf, areaRef, onScrolled, onContentSizeChange,
  };
}

const s = StyleSheet.create({
  // Lifted: above its neighbours, with the shadow of something held off
  // the page. `zIndex` for iOS and the web, `elevation` for Android. A
  // `FlatList` draws each row in a cell of its own, and a zIndex here does
  // not reach past the cell to the siblings the row has to pass over — so
  // a list built on one raises the cell too (see `LiftCell` in
  // `CollectionDetailScreen`); rows laid straight into a `ScrollView` are
  // siblings already and need nothing more.
  lifted: {
    zIndex: 10, elevation: 6,
    shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 16, shadowOffset: { width: 0, height: 8 },
  },
});
