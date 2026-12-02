// The lists a plan can start from, as a strip of covers to scroll
// sideways, with a sheet behind it for all of them (owner, 2 Dec 2026).
//
// It was a card of rows: yours, then the community's first three and
// "3 more" — a tap that put every list the city has under the first,
// at 66pt each. Ten in Đà Lạt was 650pt of rows over the Plan button,
// and Saigon has several times ten. The owner asked for what the friend
// picker does (`FriendPicker`): a strip, so the section is one height
// whatever the city holds, a tile cut by the screen's edge to say there
// are more, and the tick on the picture.
//
// What a strip of lists needs that a strip of friends does not is a way
// to all of them. A crew tops out at twelve; a city's lists do not. So
// the strip stops at `STRIP_MOST` and ends in "See all", which opens
// `SeedSheet`: the rows this section used to be, with a field to search
// them by name.
//
// What it costs, said to the owner before it was built:
//   - a name gets two lines of a 160pt tile where a row gave it a whole
//     line ("Caffee taste in Đà Lạt" and three emoji wraps);
//   - three lists took about 200pt as rows and take about 200pt as
//     tiles: the gain only starts with the fourth;
//   - "Yours" and "Community" are not labelled on the strip. Yours come
//     first; the sheet is where the two can be told apart at length.
//
// Out of `IdeasScreen` on 25 Nov 2026, so the screen's function fits the
// ceiling (`oversize.js`).

import React, { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Glyph, ICON } from '../../components/ui/glyph';
import { PressableScale, SelectTick } from '../../components/ui';
import type { City } from '../../lib/city';
import { coverUriOf } from '../../lib/data';
import { useI18n } from '../../lib/i18n';
import { placesOf } from '../../lib/collectionShelf';
import { colors, coverScrim, onPhoto, space } from '../../theme';
import { chosenOf, stripOf } from './seedStrip';
import { s } from './styles';
import type { Seed } from './useSeedLists';

/**
 * Tiles to a screen. The fraction is on purpose, as the friend strip's
 * half face is: a tile cut by the edge is what says the strip goes on.
 *
 * 2.8: a tile 136 x 170 on a 430pt phone, 123 x 154 on a 393. It was 2.4
 * for a morning (2 Dec 2026) — 158 x 198 measured on the owner's
 * recording, the section 270pt and the heaviest thing on a screen that
 * is a form, for a step that is optional; the name used the lower third
 * of each tile and the rest was photograph. 3.2 (119 x 149) was drawn
 * beside it and left: "The Way to Hanoi Coffee" just fills two lines
 * there, and a longer name is cut.
 */
const PER_SCREEN = 2.8;
/** A tile's height to its width: upright, 5 to 4, as most of the
 *  catalog's photographs are (`placeDetail/Hero`). */
const UPRIGHT = 1.25;

/** A tile's size for a window. */
export function tileSize(winW: number): { w: number; h: number } {
  const w = Math.round((winW - space.page - 2 * space.cardGap) / PER_SCREEN);
  return { w, h: Math.round(w * UPRIGHT) };
}

/** The lists a plan can start from, yours and the community's. */
export function Seeds({ own, community, from, onToggle, lead, onAll, city, moved, cityName }: {
  own: Seed[];
  community: Seed[];
  /** The slugs ticked. */
  from: string[];
  onToggle: (slug: string) => void;
  /** The slugs the strip puts first — see `stripOf`. */
  lead: string[];
  /** Opens every list, to search. */
  onAll: () => void;
  city: City | null;
  moved: City | null;
  cityName: (c: City) => string;
}) {
  const { t } = useI18n();
  const { w, h } = tileSize(useWindowDimensions().width);
  const { all, shown, rest } = stripOf(own, community, lead);
  const chosen = chosenOf(all, from);

  // Back to its start when what leads it changes. The sheet is opened
  // from the strip's last tile, so on the owner's first recording it
  // closed onto that end, with the lists just ticked at the other.
  const strip = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const led = lead.join(' ');
  useEffect(() => { strip.current?.scrollTo({ x: 0, animated: false }); }, [led]);

  /** One list as a tile: its cover, the tick on it, its name, the places here. */
  const tile = ({ c, members }: Seed) => {
    const cover = coverUriOf(c, members);
    const on = from.includes(c.slug);
    return (
      <PressableScale
        key={c.slug}
        onPress={() => onToggle(c.slug)}
        contentStyle={[s.seedTile, { width: w, height: h }]}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on }}
        testID="ideas-seed-tile"
      >
        {cover
          ? <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
          : <View style={[StyleSheet.absoluteFill, s.seedTileEmpty]}>
              <Glyph name="copy-outline" size={ICON.hero} color={colors.accentFaint} />
            </View>}
        {/* The shelf's scrim, so a name reads on any cover. */}
        <LinearGradient colors={coverScrim.colors} locations={coverScrim.locations} style={StyleSheet.absoluteFill} />
        {/* On the corner, as on a face in the friend strip. Unticked it
            is a ring in the photograph's own white: the page's hairline
            ring would be lost on a picture. */}
        <View style={s.seedTick}>
          {on ? <SelectTick on /> : <View style={s.seedRing} />}
        </View>
        <View style={s.seedTileText}>
          <Text style={s.seedTileTitle} numberOfLines={2}>{t(c.title_en, c.title_vi, c.title_ja)}</Text>
          {/* The count alone. "Your collection" stood here
              once — but every row this section holds is
              yours, and a label identical on every row
              says nothing. The count stays because it is
              the one fact that picks seeds: eight places
              feed a plan, one barely seasons it.

              The pin and the figure, not "13 địa điểm"
              (owner, 21 Nov 2026): the word stood on every
              row of a list where every row counts the same
              thing, and the Explore shelf, Collections'
              tiles and a list's own card already say it with
              the pin (owner, 2 Nov 2026). Spoken in full, so
              VoiceOver still hears "13 places". In the photo cards' ink on a tile, the row's
              tertiary ink in the sheet. */}
          <View style={s.fromCount} accessible accessibilityLabel={placesOf(members.length, t)} testID="ideas-seed-count">
            <Glyph name="location-outline" size={ICON.meta} color={onPhoto.textSecondary} />
            <Text style={s.seedTileMeta} numberOfLines={1}>{members.length}</Text>
          </View>
        </View>
      </PressableScale>
    );
  };

  return (
    <View style={{ marginBottom: space.titleToContent }}>
      <Text style={s.heading}>
        {t('Start from what you love', 'Bắt đầu từ thứ bạn thích', 'お気に入りから始める', '从你喜欢的开始', '從你喜歡的開始')}
      </Text>
      {/* Which lists these are, said once: the rows count places
          here, and this is the line that says what "here" is. The
          city's short name, as the row above the sections prints
          it, so the two never disagree. */}
      {city && (
        <Text style={s.fromHint}>
          {t(
            `Collections with a place in ${city.short_en}`,
            `Bộ sưu tập có địa điểm ở ${city.short_vi}`,
            `${city.short_ja ?? city.short_en}に場所があるコレクション`,
            `有${city.short_en}地点的合集`, `有${city.short_en}地點的合集`,
          )}
        </Text>
      )}
      {/* The start sheet's ok well, for the same fact: a city the
          reader's own choice moved the app to. Only while the app
          is still on it — a switch made afterwards is a new fact. */}
      {moved && city?.id === moved.id && (
        <View style={s.movedWell} testID="ideas-moved">
          <Glyph name="checkmark-circle" size={ICON.action} color={colors.okInk} />
          <Text style={s.movedText}>
            {t(
              `The plan will be made in ${cityName(moved)}.`,
              `Kế hoạch sẽ lập ở ${cityName(moved)}.`,
              `プランは${cityName(moved)}で作ります。`,
              `计划将在${cityName(moved)}制定。`, `計畫將在${cityName(moved)}制定。`,
            )}
          </Text>
        </View>
      )}
      <ScrollView
        ref={strip}
        horizontal
        showsHorizontalScrollIndicator={false}
        // A tile and its gap, as Explore's shelf settles.
        snapToInterval={w + space.cardGap}
        snapToAlignment="start"
        decelerationRate="fast"
        contentContainerStyle={s.seedStrip}
        testID="ideas-seed-strip"
      >
        {shown.map(tile)}
        {rest > 0 && (
          <PressableScale
            onPress={onAll}
            contentStyle={[s.seedTile, s.seedAll, { width: w, height: h }]}
            accessibilityRole="button"
            testID="seeds-all"
          >
            <Glyph name="arrow-forward" size={ICON.nav} color={colors.accent} />
            <Text style={s.seedAllText}>
              {t(`See all (${all.length})`, `Xem tất cả (${all.length})`, `すべて見る（${all.length}）`, `查看全部（${all.length}）`, `檢視全部（${all.length}）`)}
            </Text>
          </PressableScale>
        )}
      </ScrollView>
      {/* What is ticked, said in words: a ticked tile may be a swipe
          away, and the Plan button says nothing of lists. The places
          are counted once each (`chosenOf`). */}
      {chosen.lists > 0 && (
        <Text style={s.seedChosen} testID="seeds-chosen">
          {t(
            `${chosen.lists} chosen · ${placesOf(chosen.places, t)}`,
            `Đã chọn ${chosen.lists} · ${placesOf(chosen.places, t)}`,
            `${chosen.lists}件を選択 · ${placesOf(chosen.places, t)}`,
            `已选 ${chosen.lists} 个 · ${placesOf(chosen.places, t)}`, `已選 ${chosen.lists} 個 · ${placesOf(chosen.places, t)}`,
          )}
        </Text>
      )}
    </View>
  );
}
