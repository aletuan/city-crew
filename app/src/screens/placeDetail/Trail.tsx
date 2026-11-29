// The list a place was opened from, on the place's own page: its other
// places as a strip of chips under the page's actions, each a picture and
// a name; and the next of them as a row at the page's foot (owner, 29
// Nov 2026).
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
// Not on the photograph: between the way back and the zoom there are
// about 230 points, a chip and a half. Under the actions it runs the
// page's width and past its edge, which is what says "there are more".
//
// ── what it costs ──
//
// About 76 points of the first screen (a line of 16, 8, a chip of 44, 8
// more), which the highlights give up — only on a page opened from a
// list. A place opened from anywhere else has no trail and no strip.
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
import { Card, PressableScale } from '../../components/ui';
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
function Thumb({ stop, size }: { stop: Stop; size: number }) {
  const round = { width: size, height: size, borderRadius: size / 2 };
  return stop.cover
    ? <Image source={{ uri: stop.cover }} style={[s.thumb, round]} contentFit="cover" transition={150} />
    : <View style={[s.thumb, s.noPhoto, round]}><Text style={{ fontSize: size * 0.5 }}>{stop.emoji ?? '📍'}</Text></View>;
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
  if (!trail || !here) return null;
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
        <Text style={s.count} testID="detail-trail-count">{`${here.at + 1} / ${trail.places.length}`}</Text>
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
          const on = i === here.at;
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
              <Thumb stop={stop} size={32} />
              <Text style={[s.name, on && s.nameOn]} numberOfLines={1}>{stop.name}</Text>
            </PressableScale>
          );
        })}
      </ScrollView>
    </View>
  );
}

/**
 * The next place in the list, at the page's foot: a reader who has read
 * to the end is a page away from the strip. Nothing for the list's last
 * place — it does not wrap round — or where there is no strip.
 */
export function TrailNext({ trail, slug, onGo }: {
  trail: PlaceTrail | undefined;
  slug: string;
  onGo: (slug: string) => void;
}) {
  const { t } = useI18n();
  const next = placeIn(trail, slug)?.next;
  if (!trail || !next) return null;
  return (
    <PressableScale onPress={() => onGo(next.slug)} haptic="selection" scaleTo={0.98} accessibilityRole="button" testID="detail-next">
      <Card style={s.next}>
        <Thumb stop={next} size={52} />
        <View style={s.nextWords}>
          <Text style={s.nextLabel} numberOfLines={1}>
            {t(`Next in ${trail.title}`, `Tiếp theo trong ${trail.title}`, `${trail.title}の次`, `${trail.title} 的下一个`, `${trail.title} 的下一個`)}
          </Text>
          <Text style={s.nextName} numberOfLines={1}>{next.name}</Text>
        </View>
        <Glyph name="chevron-forward" size={ICON.action} color={colors.textTertiary} />
      </Card>
    </PressableScale>
  );
}

const s = StyleSheet.create({
  // 16 under the actions; the highlights' card keeps its own gap under it.
  wrap: { marginTop: 16 },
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
  thumb: { backgroundColor: colors.surfaceGlass },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  next: { marginTop: space.cardGap, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  nextWords: { flex: 1, gap: 2 },
  nextLabel: { color: colors.textTertiary, fontSize: 12 },
  nextName: { color: colors.text, fontSize: 16, fontWeight: font.semibold },
});
