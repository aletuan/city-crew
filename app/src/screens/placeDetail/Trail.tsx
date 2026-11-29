// The list a place was opened from, on the place's own page: its other
// places as a strip of chips at the page's foot, each a picture and a
// name (owner, 29 Nov 2026).
//
// ── why chips, with a picture ──
//
// The first drawing was a pill on the photograph: "‹ Saigon Pizza Night
// · 3 / 12 ›". It said that there were other places and nothing of which.
// The owner asked that a reader "know something of the places they are
// about to go to", from a reference that drew them as chips with a
// thumbnail. A chip also goes anywhere in the list in one press, where an
// arrow goes one along.
//
// ── at the foot, and nothing else ──
//
// Not on the photograph: between the way back and the zoom there are
// about 230 points, a chip and a half.
//
// For an hour it was under the page's actions, with a row at the foot as
// well — "Next in <list>", the next place's picture and name. On the
// phone the two said one thing twice (owner, the same morning), and the
// strip took 76 points of the first screen from the highlights. So there
// is one, and it is where the row was: a reader who has read this place
// is the reader who wants another, and the strip opens on the place in
// hand with the next one beside it, which is all the row said.
//
// What that gives up: going through a list at a glance, place after
// place, without reading down each page. That is what the photographs'
// full screen is for.
//
// ── going ──
//
// A press replaces this page with that place's (`replace`), so the way
// back is still the list and not a walk back through its places. The
// place in hand is the dark chip, drawn where the strip opens with a
// piece of the one before it showing; it does not press.
//
// Not seen on a phone.

import React, { useRef } from 'react';
import { ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { Image } from 'expo-image';
import { PressableScale } from '../../components/ui';
import { Glyph, ICON } from '../../components/ui/glyph';
import { SECONDARY_CONTROL_H } from '../../components/ui/layout';
import { useI18n } from '../../lib/i18n';
import { placeIn, type PlaceTrail } from '../../lib/placeTrail';
import { colors, font, radius, space } from '../../theme';

type Stop = PlaceTrail['places'][number];

/** How much of the chip before the one in hand shows at the strip's left
 *  edge when it opens. */
const PEEK = 40;

/** A place's picture in a round: its cover, or its emoji on the card's
 *  tint for a place with no photograph. */
function Thumb({ stop }: { stop: Stop }) {
  return stop.cover
    ? <Image source={{ uri: stop.cover }} style={s.thumb} contentFit="cover" transition={150} />
    : <View style={[s.thumb, s.noPhoto]}><Text style={s.emoji}>{stop.emoji ?? '📍'}</Text></View>;
}

/** The strip. Nothing without a trail, for a list of one, or for a place
 *  that is not in the list it is said to be from. */
export function TrailStrip({ trail, slug, onGo }: {
  trail: PlaceTrail | undefined;
  /** The place in hand. */
  slug: string;
  onGo: (slug: string) => void;
}) {
  const { t } = useI18n();
  const strip = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const here = placeIn(trail, slug);
  if (!trail || here === null) return null;
  // Once the chip in hand knows where it is, the strip opens on it. Not
  // animated: the page has only just arrived.
  const onHere = (e: LayoutChangeEvent) => {
    strip.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - space.page - PEEK), animated: false });
  };
  return (
    <View style={s.wrap} testID="detail-trail">
      <View style={s.head}>
        <Glyph name="copy-outline" size={ICON.meta} color={colors.textSecondary} />
        <Text style={s.title} numberOfLines={1}>{trail.title}</Text>
        <Text style={s.count} testID="detail-trail-count">{`${here + 1} / ${trail.places.length}`}</Text>
      </View>
      <ScrollView
        ref={strip}
        horizontal
        showsHorizontalScrollIndicator={false}
        // To the screen's edges, through the page's margins, so a chip
        // cut by the edge is cut by the screen and not by a column.
        style={s.strip}
        contentContainerStyle={s.chips}
        testID="detail-trail-strip"
      >
        {trail.places.map((stop, i) => {
          const on = i === here;
          return (
            <PressableScale
              key={stop.slug}
              onPress={() => onGo(stop.slug)}
              disabled={on}
              haptic="selection"
              scaleTo={0.96}
              onLayout={on ? onHere : undefined}
              accessibilityRole="button"
              accessibilityLabel={stop.name}
              accessibilityHint={on ? undefined : t('Opens this place', 'Mở địa điểm này', 'このスポットを開く', '打开这个地点', '開啟這個地點')}
              accessibilityState={{ selected: on }}
              contentStyle={[s.chip, on && s.chipOn]}
              testID={`detail-trail-${stop.slug}`}
            >
              <Thumb stop={stop} />
              <Text style={[s.name, on && s.nameOn]} numberOfLines={1}>{stop.name}</Text>
            </PressableScale>
          );
        })}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  // 20 under the page's last card: a step more than a card keeps from a
  // card, since this is not one.
  wrap: { marginTop: 20 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  title: { flex: 1, color: colors.textSecondary, fontSize: 12, fontWeight: font.medium },
  count: { color: colors.textTertiary, fontSize: 12, fontVariant: ['tabular-nums'] },
  strip: { marginHorizontal: -space.page },
  chips: { paddingHorizontal: space.page, gap: 8 },
  // The secondary control's 44, the card's ground in a hairline: the
  // actions' pill, a size down. 6 to the picture, 14 after the name.
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 8, height: SECONDARY_CONTROL_H,
    paddingLeft: 6, paddingRight: 14, borderRadius: radius.pill,
    backgroundColor: colors.surfaceCard,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderGlass,
  },
  // The one in hand: the page's ink as a ground, the ground's as ink.
  // Not the accent, which on this page is Check in's.
  chipOn: { backgroundColor: colors.text, borderColor: 'transparent' },
  name: { color: colors.text, fontSize: 14, fontWeight: font.medium, maxWidth: 180 },
  nameOn: { color: colors.bg, fontWeight: font.semibold },
  thumb: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surfaceGlass },
  emoji: { fontSize: 16 },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
});
