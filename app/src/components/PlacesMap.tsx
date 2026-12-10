// Every place the list would show, as pins on Google's map.
//
// Loaded the way `MiniMap` loads its map and for the same reasons — see
// the essay at the top of that file: the module is native, may be absent
// from the binary, and on iOS needs a key. `canDrawMap` is the verdict;
// the screen that renders this checks it first and never shows the map
// mode where it is false, so by the time this mounts the answer is yes.
// The `MapBoundary` is for the one case that answer was wrong.
//
// Plain pins for single places, and a bubble with a count where several
// stand too close to tell apart — see `lib/cluster`. Stock markers for
// the places themselves, so 288 of them stay a map rather than 288
// Views; only the bubbles are drawn, and there are never many of those.
// Each pin is a picture carrying its category's own glyph, drawn by
// `scripts/map-pins.py` and looked up in `mapPins`. It used to be a tint
// on Google's stock marker, which never worked: that prop sets hue and
// little else, so nine categories reached the map as nine hues with no
// glyph and no label beside them. The chosen one is coral with its glyph
// inverted to ink, and a place no category claims gets a grey pin rather
// than a guess.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { clusterPins, clusterSize, clusterSkin, fitRegion, fitSpan, oneSpot, stackAt, type ClusterTint } from '../lib/cluster';
import { mapStyle } from '../lib/mapStyle';
import type { Place } from '../lib/data';
import type { ExploreOrigin } from '../lib/exploreFilters';
import { useI18n } from '../lib/i18n';
import { useScheme } from '../lib/theme';
import { pinImage } from './mapPins';
import { chosenKind } from '../lib/categories';
import { canDrawMap } from './MiniMap';
import { MapView, Marker, PROVIDER_GOOGLE } from './mapsModule';
import MapBoundary from './MapBoundary';
import { usePinFade } from './pinFade';
import { useKeepInView } from './mapKeepInView';
import { MapCorner, useClusterTint } from './mapBubbles';
import { useReducedMotion } from './ui';

/** How long a bubble is redrawn as it moves before it is frozen. A custom
 *  marker view that is frozen from its first frame comes out blank on
 *  iOS, and one that is never frozen redraws on every pan. */
const SETTLE_MS = 600;

/**
 * The one shape a gathering of places takes on this map, whether the
 * places are under the reader's thumb or a country away.
 *
 * A city used to be a named pill, which made two languages out of one
 * idea: at the zoom where the other cities appear, this city is a bubble
 * of its own and the pair read as different kinds of thing. The name was
 * never ours to draw either — Google's map already writes "Hanoi" where
 * Hanoi is.
 */
function Bubble({ count, tint }: { count: number; tint: ClusterTint }) {
  const size = clusterSize(count);
  const skin = clusterSkin(count, tint);
  return (
    <View style={[s.bubble, { width: size, height: size, borderRadius: size / 2, backgroundColor: skin.fill }]}>
      <Text style={[s.bubbleText, { color: skin.ink }]}>{count}</Text>
    </View>
  );
}

/** The same figure, in words, for a listener. */
function spokenCount(n: number, t: (en: string, vi: string, ja?: string, zh?: string, hant?: string) => string): string {
  return t(`${n} ${n === 1 ? 'place' : 'places'}`, `${n} địa điểm`, `${n}件`, `${n} 个地点`, `${n} 個地點`);
}

type Pinned = Place & { lat: number; lng: number };

/**
 * Show all the pins, and show them again whenever the set changes; and
 * (The fit used to be handed back for a button that asked for it again;
 * that button went on 27 Nov 2026, for the crosshair.)
 *
 * The first fit lands at once — the map opens on its pins — and so does
 * a refit for padding measured late. A new set glides there (owner, 23
 * Nov 2026), which is most of what reads as motion when a chip is
 * tapped; it used to jump. See `pinFade` for the pins' half of it.
 */
function useFit(
  ref: React.RefObject<any>,
  pins: readonly Pinned[],
  key: string,
  ready: boolean,
  edgePadding: { top: number; right: number; bottom: number; left: number },
  still: boolean,
  /** A place is chosen: its card is up, and new padding is the card's. */
  held: boolean,
) {
  const fittedKey = useRef<string | null>(null);
  const fitAll = (animated: boolean) => {
    // A set on one spot — one place, often, under a chip with a filter on
    // — has no box to fit: Google fits a box of no size by zooming in as
    // far as it goes, and the owner's recording (24 Nov 2026) shows what
    // that is — a blank street-level square with one pin in it, half a
    // second of gliding to get there and as long to get out. So the
    // camera goes to the spot at a neighbourhood's width instead.
    if (oneSpot(pins)) {
      ref.current?.animateCamera(
        { center: { latitude: pins[0].lat, longitude: pins[0].lng }, zoom: ONE_SPOT_ZOOM },
        { duration: animated ? 500 : 0 },
      );
      return;
    }
    ref.current?.fitToCoordinates(
      pins.map((p) => ({ latitude: p.lat, longitude: p.lng })),
      { edgePadding, animated },
    );
  };
  useEffect(() => {
    if (!ready || !pins.length) return;
    // Padding that changes under a chosen place is its card growing into
    // a sheet (owner, 10 Dec 2026). Fitting every pin into what is left
    // zoomed the map out and put the chosen pin at its top edge — his
    // recording that day. The same pins are left where they are, and the
    // chosen one is brought into the smaller box (`useKeepInView`).
    if (held && fittedKey.current === key) return;
    fitAll(!still && fittedKey.current != null && fittedKey.current !== key);
    fittedKey.current = key;
  // The set is the honest dependency; a re-sort must not snap the map back.
  // The four padding numbers are primitives, so listing them costs nothing,
  // and a measured inset that arrives after the map is already ready — the
  // header's `onLayout` firing late — must still trigger one refit.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ready, edgePadding.top, edgePadding.right, edgePadding.bottom, edgePadding.left]);
}

/**
 * How wide a stretch of the world is on screen — which is the zoom, and
 * so the size of the cells the pins are gathered into. Until the map
 * says, the opening span is the honest guess; and when the set changes,
 * the span the fit is about to land on (`fitSpan`), worked out in the
 * render that brings the set, so the new pins are gathered for where the
 * camera is going rather than where it is. The map's own report when it
 * stops (`onRegionChangeComplete`) has the last word.
 */
function useSpan(
  pins: readonly Pinned[],
  key: string,
  edgePadding: { top: number; right: number; bottom: number; left: number },
  /** Where to open with no pin to open on. */
  elsewhere: ExploreOrigin,
) {
  // The window, standing in for the map's own box until that is laid
  // out. The map opens already fitted to its pins (`openingRegion`), so
  // the first cut of the grid is for that width and not for the district
  // the map used to open on — at which a city's pins came out one by one
  // in a heap, and were gathered a moment, or more than a second, later
  // (owner's recording, 25 Nov 2026). The window is taller than the map
  // by the filter row; the map's report corrects it.
  const guess = useWindowDimensions();
  const [span, setSpan] = useState(() => fitSpan(pins, guess, edgePadding)
    ?? { latitudeDelta: OPENING_SPAN, longitudeDelta: OPENING_SPAN });
  const [view, setView] = useState<{ width: number; height: number } | null>(null);
  const [aimed, setAimed] = useState(key);
  if (aimed !== key) {
    setAimed(key);
    const next = view ? fitSpan(pins, view, edgePadding) : null;
    if (next) setSpan(next);
  }
  const onLayout = (e: { nativeEvent: { layout: { width: number; height: number } } }) =>
    setView({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height });
  return { span, setSpan, onLayout, opening: openingRegion(pins, elsewhere, guess, edgePadding) };
}

/** Google's zoom for a set on one spot: fifteen shows a neighbourhood,
 *  a couple of kilometres across a phone — the streets round the place
 *  and enough of the city to say where it is. Sixteen was a few blocks,
 *  fourteen a district in which the pin was one dot of many labels. */
const ONE_SPOT_ZOOM = 15;

/**
 * The pins the set just lost, fading for a tenth of a second before they
 * go (`pinFade`) — drawn apart from the clusters, which are cut from the
 * set that stays, and not to be tapped on the way out. The picture they
 * wore before the change, unchosen: a chosen place that leaves the set
 * stops being chosen with it. It was drawn from the chips after the
 * change, and on the phone every leaving pin flashed its own colour for
 * a frame (owner's recording, 23 Nov 2026).
 */
function Leaving({ pins, opacity }: { pins: readonly (Pinned & { pic: ReturnType<typeof pinImage>; alone: boolean })[]; opacity: (slug: string) => number }) {
  return (
    <>
      {pins.filter((p) => p.alone).map((p) => (
        <Marker
          key={`gone-${p.slug}`}
          identifier={`gone-${p.slug}`}
          coordinate={{ latitude: p.lat, longitude: p.lng }}
          image={p.pic}
          anchor={{ x: 0.5, y: 1 }}
          zIndex={0}
          tracksViewChanges={false}
          opacity={opacity(p.slug)}
          tappable={false}
        />
      ))}
    </>
  );
}
const pinned = (places: readonly Place[]): Pinned[] =>
  places.filter((p): p is Pinned => p.lat != null && p.lng != null);

/** How wide the map opens, in degrees, before it has been fitted to
 *  anything — about five kilometres, a district. */
const OPENING_SPAN = 0.05;

/**
 * Where the map opens: already on its pins where there are pins to be
 * on (`fitRegion`); a district wide on the one spot they share; and with
 * none, a district wide on the reader's fix or the city's centre.
 */
function openingRegion(
  pins: readonly Pinned[],
  elsewhere: ExploreOrigin,
  win: { width: number; height: number },
  edgePadding: { top: number; right: number; bottom: number; left: number },
) {
  const at = pins[0] ?? elsewhere;
  return fitRegion(pins, win, edgePadding)
    ?? { latitude: at.lat, longitude: at.lng, latitudeDelta: OPENING_SPAN, longitudeDelta: OPENING_SPAN };
}

/** `edgePadding`'s default — see the note on that prop. */
/** What is drawn on the bubbles, as one string: which cells and how many
 *  in each, and the other cities with their counts. */
function shapeOf(
  clusters: readonly { key: string; slugs: readonly string[] }[],
  cities: readonly { id: string; count: number | null }[],
): string {
  return [
    clusters.map((c) => `${c.key}x${c.slugs.length}`).join('|'),
    cities.map((c) => `${c.id}:${c.count ?? ''}`).join('|'),
  ].join('/');
}

const DEFAULT_PADDING = { top: 80, right: 40, bottom: 160, left: 40 };

export default function PlacesMap({ places, selectedSlug, onSelect, categories, origin, fallback, cities, onPickCity, edgePadding = DEFAULT_PADDING, onLocate, locateOnOpen }: {
  places: readonly Place[];
  selectedSlug: string | null;
  /** A pin chosen, or — null — the map's empty ground tapped, which lets
   *  the chosen one go and closes its strip, as on every map the reader
   *  already uses (owner, 23 Nov 2026; the strip has no ✕). */
  onSelect: (slug: string | null) => void;
  /**
   * The category chips the reader has chosen, or none for the whole
   * catalog.
   *
   * Inside a chip every pin is already that kind of place, so painting
   * each one what it is "most" says nothing and reads as noise: the
   * filter row says Focus while a dozen pins say café, because a place
   * that is both takes the earlier of the two. Under a chip the chip's
   * own colour is the honest one — one kind asked for, one colour back.
   * Under several, each pin takes the chosen kind it answers to, first
   * in the row's order (`chosenKind`).
   */
  categories: readonly string[];
  /** The reader's fix, if they gave one — the first place the view
   *  centres on when there is nothing chosen yet. */
  origin: ExploreOrigin | null;
  /** Where to open when there is neither a fix nor a pin — the city's
   *  centre, which the screen always knows. */
  fallback: ExploreOrigin;
  /**
   * The app's other cities, without the one being read.
   *
   * Explore works one city at a time, so at a zoom where the whole
   * country fits, this city is a single bubble and the rest of the app is
   * nowhere — a reader zooming out to see where else there is something
   * found an empty map. These are not places and never join a cluster or
   * the fit: they are somewhere to go, and a tap goes there.
   */
  cities: readonly { id: string; name: string; count: number | null; lat: number; lng: number }[];
  /** A tap on one of those. The screen makes it the city being read, and
   *  everything else on the screen follows. */
  onPickCity: (id: string) => void;
  /** The screen that measures its header passes what it measured;
   *  `DEFAULT_PADDING` otherwise. */
  edgePadding?: { top: number; right: number; bottom: number; left: number };
  /** The reader's position for the crosshair. With `join`, the map is
   *  fitted to the reader and its pins together and does not go to the
   *  reader (`MapCorner`): for a map of a few chosen places. */
  onLocate?: (unasked?: boolean) => Promise<{ lat: number; lng: number; join?: boolean } | null>;
  /** Ask `onLocate` once, unasked, when the map is drawn (`MapCorner`). */
  locateOnOpen?: boolean;
}) {
  const { t } = useI18n();
  const { scheme, look } = useScheme();
  const { tint, tintKey } = useClusterTint(categories);
  const ref = useRef<any>(null), [ready, setReady] = useState(false);
  // Memoised so the lookup that hangs off it can hold: `pinned` filters a
  // new array every render, and a Map rebuilt 288 entries deep each time
  // `settled` flips is a memo in name only.
  const pins = useMemo(() => pinned(places), [places]);
  const key = pins.map((p) => p.slug).sort().join('|');
  const still = useReducedMotion();
  useFit(ref, pins, key, ready, edgePadding, still, !!selectedSlug);

  const { span, setSpan, onLayout, opening } = useSpan(pins, key, edgePadding, origin ?? fallback);
  const clusters = useMemo(
    () => clusterPins(pins.map((p) => ({ slug: p.slug, lat: p.lat, lng: p.lng })), span, selectedSlug),
    // `pins` is rebuilt every render; its content is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, span.latitudeDelta, span.longitudeDelta, selectedSlug],
  );
  const at = useMemo(() => new Map(pins.map((p) => [p.slug, p])), [pins]);
  const keep = useKeepInView(ref, selectedSlug, at, edgePadding, still, setSpan, onLayout);
  // Each pin with the picture it wears now, so one that leaves fades in
  // the colour it had rather than its own: under a chip every pin is the
  // chip's colour, and the next chip is not theirs.
  // And whether it is drawn on its own or inside a bubble: a pin that
  // leaves from inside a bubble has nothing of its own to fade, and the
  // recording showed what drawing it anyway does — every bubble of the
  // old set burst into its dozens of pins for the fade's tenth of a
  // second. The bubble just goes, with the set it counted.
  const fade = usePinFade(useMemo(() => {
    const alone = new Set(clusters.filter((c) => c.slugs.length === 1).map((c) => c.slugs[0]));
    return pins.map((p) => ({ ...p, pic: pinImage(p, chosenKind(p, categories), false), alone: alone.has(p.slug) }));
  }, [pins, categories, clusters]), still);

  // A custom marker view frozen from its first frame comes out blank on
  // iOS; one that is never frozen redraws on every pan. So each new set of
  // bubbles is drawn live for a moment and then put to rest.
  const [settled, setSettled] = useState(false);
  // What is drawn on a bubble: which cell, and how many in it. The
  // ground and the figure follow from the count, so nothing else has to
  // be listed here — a frozen marker keeps what it was frozen with.
  const shape = shapeOf(clusters, cities);
  // `ready` is in here, not only `shape`: the countdown must start when
  // the native map exists, or on a slow first launch it can run out
  // before a bubble has ever been drawn, which is the blank marker this
  // mechanism is here to prevent.
  useEffect(() => {
    setSettled(false);
    if (!ready) return;
    const timer = setTimeout(() => setSettled(true), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [shape, ready]);

  /** A tap on a bubble goes in far enough for it to come apart — unless
   *  its places stand on one spot, where no zoom will part them and the
   *  tap used to land on the same bubble, deeper and deeper, for ever.
   *  Those it shows instead: the first is chosen, which takes it out of
   *  the bubble, and a tap on its pin steps to the next (`tapPin`). */
  const openCluster = (slugs: string[]) => {
    const members = slugs.map((slug) => at.get(slug)).filter((p): p is Pinned => !!p);
    if (!members.length) return;
    if (oneSpot(members)) {
      onSelect(members[0].slug);
      return;
    }
    ref.current?.fitToCoordinates(
      members.map((p) => ({ latitude: p.lat, longitude: p.lng })),
      // The screen's own insets, the same ones the full fit uses — the
      // header and the strip are still there after a bubble is tapped.
      { edgePadding, animated: true },
    );
  };

  /** A tap on a pin chooses it; a tap on the pin already chosen steps to
   *  the next place on the same spot, since that one is drawn under it
   *  and cannot be reached any other way. Alone on its spot, it stays. */
  const tapPin = (slug: string) => {
    if (slug !== selectedSlug) {
      onSelect(slug);
      return;
    }
    const stack = stackAt(pins, slug);
    onSelect(stack[(stack.indexOf(slug) + 1) % stack.length]);
  };
  // Every pin here is Google Places content, which the API's terms allow
  // showing only on Google's own map — see the licence note atop
  // `MiniMap.tsx`. No Google map is not a reason to fall back to Apple's;
  // it is a reason to show no map at all.
  if (!canDrawMap || !Marker) return <View style={s.fill} testID="places-map-missing" />;

  return (
    <MapBoundary>
      <MapView
        ref={ref}
        style={s.fill}
        provider={PROVIDER_GOOGLE}
        // Google draws its own badge for every place we pin, because our
        // places are its places; and it has no dark mode to switch on, so
        // the night reading is a style too — see `lib/mapStyle`.
        customMapStyle={mapStyle(scheme, look)}
        initialRegion={opening}
        showsUserLocation
        showsMyLocationButton={false}
        toolbarEnabled={false}
        onMapReady={() => setReady(true)}
        onLayout={keep.onLayout}
        // iOS's Apple map reports a marker's tap here too, as
        // `marker-press`; Google's does not, but the guard costs nothing.
        onPress={(e: { nativeEvent?: { action?: string } }) => { if (e?.nativeEvent?.action !== 'marker-press') onSelect(null); }}
        // The zoom is the grid: every pan and pinch re-cuts the cells, so
        // the mound comes apart as the reader goes in and gathers again
        // as they come out.
        onRegionChangeComplete={keep.onRegionChangeComplete}
        testID="places-map"
      >
        {clusters.map((c) => {
          if (c.slugs.length > 1) {
            return (
              <Marker
                key={`${c.key}:${tintKey}`}
                identifier={c.key}
                coordinate={{ latitude: c.lat, longitude: c.lng }}
                // Above every pin: a bubble hidden behind the pins it
                // stands for would be a count nobody can read or tap.
                zIndex={2}
                tracksViewChanges={!settled}
                onPress={() => openCluster(c.slugs)}
                accessibilityRole="button"
                accessibilityLabel={oneSpot(c.slugs.map((slug) => at.get(slug)!))
                  ? t(
                    `${c.slugs.length} places at one address, show them`,
                    `${c.slugs.length} địa điểm cùng một địa chỉ, xem từng nơi`,
                    `同じ住所に${c.slugs.length}件、表示`,
                    `同一地址有 ${c.slugs.length} 个地点，逐个查看`, `同一地址有 ${c.slugs.length} 個地點，逐個檢視`,
                  )
                  : t(
                    `${c.slugs.length} places, zoom in`,
                    `${c.slugs.length} địa điểm, phóng to`,
                    `${c.slugs.length}件、拡大`,
                    `${c.slugs.length} 个地点，放大查看`, `${c.slugs.length} 個地點，放大檢視`,
                  )}
                testID={`cluster-${c.key}`}
              >
                <Bubble count={c.slugs.length} tint={tint} />
              </Marker>
            );
          }
          const p = at.get(c.slugs[0])!;
          return (
          <Marker
            // Chosen or not is part of who the marker is (28 Nov 2026). A
            // new `image` on a marker already on the map was never drawn:
            // on the owner's recording four places were chosen by swiping
            // the strip and only one turned coral — the one that had just
            // come out of a bubble, a new marker — and it stayed coral for
            // 0.7 s after it was let go, until it went back into its bubble.
            // A tap hid it, since the place under the finger is often the
            // one a bubble lets go. A marker made again draws its picture,
            // and the picture is a bundled file, so making it costs nothing
            // a reader can see. Not verified on a phone.
            key={`${p.slug}:${p.slug === selectedSlug ? 'chosen' : 'plain'}`}
            identifier={p.slug}
            coordinate={{ latitude: p.lat, longitude: p.lng }}
            // A picture, not a tint. `pinColor` never drew a pin: on iOS
            // Google's marker art imposes its own luminance and takes only
            // hue and some saturation from the prop, and on Android
            // `setPinColor` runs `Color.colorToHSV` and keeps `hsv[0]`
            // alone. Nine categories reached the map as nine hues, with no
            // glyph and no way to say more.
            //
            // `image` and not `icon`, which is the opposite of what the
            // shape of the two props suggests and was settled by watching
            // the simulator rather than by reading them.
            //
            // They are one prop on Android. On iOS `icon` sets
            // `GMSMarker.icon` directly, which sounds lighter than the
            // `UIImageView` `image` installs — but `didInsertInMap` throws
            // the real marker away and builds a new one, re-applying a
            // fixed list of properties. `_iconView` is on that list. The
            // icon is not. So a marker whose bitmap finished loading
            // *before* it was inserted lost it, permanently, and came out
            // as Google's default red pin: seen after one tap, since
            // selecting a place re-clusters and mounts new markers.
            //
            // `image` survives either order. `didInsertInMap` restores the
            // icon view, and `setImageSrc`'s completion block ends with
            // `[realMarker setIconView:]`, so whichever of insertion and
            // loading happens second puts the picture back. Six selections
            // and three pans later there was not one default pin.
            //
            // That assignment is also why `tracksViewChanges={false}` is
            // safe here, where the note above says a frozen custom view
            // comes out blank: nothing re-assigns a React child, and the
            // library re-assigns this.
            //
            // No `pinColor`, and not as an oversight. `setPinColor:`
            // assigns `_realMarker.icon = markerImageWithColor:`
            // unconditionally, and `didInsertInMap` applies it again — it
            // would erase the picture on every tap, since the prop used to
            // vary with the chosen slug. A fallback that eats its subject.
            image={pinImage(p, chosenKind(p, categories), p.slug === selectedSlug)}
            // Already the default; written down so the tip of the teardrop
            // is the thing standing on the coordinate. An asset drawn to a
            // different shape would have to revisit it.
            anchor={{ x: 0.5, y: 1 }}
            // 251 pins overlap; a coral one buried behind three ink ones is
            // invisible. Put the chosen pin on top.
            zIndex={p.slug === selectedSlug ? 1 : 0}
            tracksViewChanges={false}
            opacity={fade.opacity(p.slug)}
            onPress={() => tapPin(p.slug)}
          />
          );
        })}
        <Leaving pins={fade.leaving} opacity={fade.opacity} />
        {cities.filter((c) => c.count != null).map((c) => (
          <Marker
            key={`city-${c.id}:${tintKey}`}
            identifier={`city-${c.id}`}
            coordinate={{ latitude: c.lat, longitude: c.lng }}
            // Above the places: at the zoom where a city label shows at
            // all, everything else on screen is one bubble anyway.
            zIndex={3}
            tracksViewChanges={!settled}
            onPress={() => onPickCity(c.id)}
            accessibilityRole="button"
            accessibilityLabel={[
              c.name,
              spokenCount(c.count!, t),
              t('switch to this city', 'chuyển sang thành phố này', 'この都市に切り替える', '切换到这个城市', '切換到這個城市'),
            ].filter(Boolean).join(', ')}
            testID={`city-${c.id}`}
          >
            <Bubble count={c.count!} tint={tint} />
          </Marker>
        ))}
      </MapView>
      {pins.length ? <MapCorner map={ref} onLocate={onLocate} still={still} around={pins} edgePadding={edgePadding} atOpen={locateOnOpen && ready} /> : null}
    </MapBoundary>
  );
}

// `absoluteFill` spread into an object: RN 0.86's types have no
// `absoluteFillObject`, and the repo already spreads it this way.
const s = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill },
  // A thin white halo and a soft shadow, not a hard dark ring: the halo
  // lifts the bubble off tiles of any colour without drawing a line the
  // reader has to look past, and the ground it lifts is ours — see
  // `clusterSkin` on why the disc is filled and why it is earth.
  bubble: {
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: '#FFFFFF',
    shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 4, shadowOffset: { width: 0, height: 1 },
    elevation: 4,
  },
  bubbleText: { fontSize: 14, fontWeight: '700' },
});
