// The list a place was opened from, over that place's photographs when
// they have the whole screen: its other places as a strip of chips, each
// a picture and a name (owner, 29 Nov 2026).
//
// ── why chips, with a picture ──
//
// The first drawing was a pill of two arrows: "‹ Saigon Pizza Night · 3 /
// 12 ›". It said that there were other places and nothing of which. The
// owner asked that a reader "know something of the places they are about
// to go to", from a reference that drew them as chips with a thumbnail.
// A chip also goes anywhere in the list in one press, where an arrow
// goes one along.
//
// ── only over the photographs ──
//
// It has been in three places in a morning. Under the page's actions,
// with a "Next in <list>" row at the page's foot: the two said one thing
// twice, and the strip took 76 points of the first screen. Then at the
// page's foot alone. Then here alone (owner): going through a list is
// looking at one place's photographs after another's, and a reader who
// has read a place and wants the next has the way back to the list, as
// before any of this.
//
// What that costs: it is behind the zoom, and a reader who never opens
// the photographs does not learn it is there.
//
// ── going ──
//
// A press makes the page under the photographs that place's, on the
// route it already has (`PlaceDetailScreen`'s `toPlace`), so the
// photographs stay up and closing them lands on the place they are of —
// not on the one the reader started from four places ago. The way back
// is still the list. The place in hand is the light chip, and the strip
// opens on it with a piece of the one before showing; it does not press.
//
// Seen on the owner's phone in its first cut, which replaced the screen
// and showed the old page between two places; not seen since.

import React, { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { Image } from 'expo-image';
import { PressableScale } from '../../components/ui';
import { Glyph, ICON } from '../../components/ui/glyph';
import { SECONDARY_CONTROL_H } from '../../components/ui/layout';
import { useI18n } from '../../lib/i18n';
import { placeIn, type PlaceTrail } from '../../lib/placeTrail';
import { font, onPhoto, radius, space } from '../../theme';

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
  // Where each chip is, as it lays out, and whether the strip has been
  // opened on one yet.
  const xs = useRef<Record<string, number>>({});
  const opened = useRef(false);
  const bring = (x: number, animated: boolean) => {
    strip.current?.scrollTo({ x: Math.max(0, x - space.page - PEEK), animated });
  };
  // ── moving along the list ──
  // The strip stays where it is when the place changes, and slides to
  // the new one: the light chip moving along is what says "the next
  // place" (owner's recording, 29 Nov 2026 — it was torn down with the
  // photographs and drawn again from its start, pictures and all, and
  // then jumped). Opening is not animated: the view has only just come.
  useEffect(() => {
    const x = xs.current[slug];
    if (opened.current && x !== undefined) bring(x, true);
  }, [slug]);
  if (!trail || here === null) return null;
  const onChip = (at: string, on: boolean) => (e: LayoutChangeEvent) => {
    xs.current[at] = e.nativeEvent.layout.x;
    if (on && !opened.current) {
      opened.current = true;
      bring(e.nativeEvent.layout.x, false);
    }
  };
  return (
    <View testID="detail-trail">
      <View style={s.head}>
        <Glyph name="copy-outline" size={ICON.meta} color={onPhoto.textSecondary} />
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
              onLayout={onChip(stop.slug, on)}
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
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  title: { flex: 1, color: onPhoto.textSecondary, fontSize: 12, fontWeight: font.medium },
  count: { color: onPhoto.textSecondary, fontSize: 12, fontVariant: ['tabular-nums'] },
  strip: { marginHorizontal: -space.page },
  chips: { paddingHorizontal: space.page, gap: 8 },
  // The secondary control's 44. Glass over the photograph, as the ×
  // and the count have: 6 to the picture, 14 after the name.
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 8, height: SECONDARY_CONTROL_H,
    paddingLeft: 6, paddingRight: 14, borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  // The one in hand: the photograph's ink as a ground, black on it.
  chipOn: { backgroundColor: onPhoto.text },
  name: { color: onPhoto.text, fontSize: 14, fontWeight: font.medium, maxWidth: 180 },
  nameOn: { color: '#141412', fontWeight: font.semibold },
  thumb: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.12)' },
  emoji: { fontSize: 16 },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
});
