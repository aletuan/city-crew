// Every list a plan can start from, in a sheet: the rows the planner's
// section used to be, with a field to search them by name (owner, 2 Dec
// 2026). The strip on the page (`Seeds`) shows the first few; this is
// where the rest are, and where ten or sixty can be read as a list.
//
// A tick here is a tick on the plan at once — the sheet holds no
// selection of its own, so there is nothing to lose by closing it and
// "Done" only closes. What it does keep is which lists were ticked when
// it opened: those stand in their own group at the top and stay there.
// A row that climbed to that group as it was ticked would move under
// the thumb, and the next row would be pressed by mistake.
//
// The keyboard is `CitySwitcher`'s: the sheet lifts by its height, so the
// rows a search leaves are over it, not under.

import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import SearchField from '../../components/SearchField';
import { GradientCta, PressableScale, SelectTick, Sheet } from '../../components/ui';
import { Glyph, ICON } from '../../components/ui/glyph';
import type { City } from '../../lib/city';
import { coverUriOf } from '../../lib/data';
import { useI18n } from '../../lib/i18n';
import { placesOf } from '../../lib/collectionShelf';
import { colors, font, space, type } from '../../theme';
import { named } from './seedStrip';
import { s as page } from './styles';
import type { Seed } from './useSeedLists';

export function SeedSheet({ visible, onClose, all, from, onToggle, city }: {
  visible: boolean;
  onClose: () => void;
  /** Every list, in the strip's order. */
  all: Seed[];
  from: string[];
  onToggle: (slug: string) => void;
  city: City | null;
}) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const [q, setQ] = useState('');
  /** What was ticked as the sheet opened — see the head of the file. */
  const [was, setWas] = useState<string[]>([]);
  const [kb, setKb] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const up = Keyboard.addListener('keyboardWillShow', (e) => setKb(e.endCoordinates.height));
    const down = Keyboard.addListener('keyboardWillHide', () => setKb(0));
    return () => { up.remove(); down.remove(); };
  }, []);
  // Each opening starts from the whole list, and from the ticks as they
  // are now. `from` is read, not watched: a tick made in here must not
  // move its row.
  useEffect(() => { if (visible) { setQ(''); setWas(from); } }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const found = named(all, q);
  const first = found.filter((x) => was.includes(x.c.slug));
  const others = found.filter((x) => !was.includes(x.c.slug));
  const ticked = all.filter((x) => from.includes(x.c.slug)).length;

  const row = ({ c, members }: Seed, i: number) => {
    const cover = coverUriOf(c, members);
    const on = from.includes(c.slug);
    return (
      <View key={c.slug}>
        {i > 0 ? <View style={s.rule} /> : null}
        <PressableScale
          onPress={() => onToggle(c.slug)}
          contentStyle={s.row}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: on }}
          testID="seed-sheet-row"
        >
          {cover
            ? <Image source={{ uri: cover }} style={page.thumb} contentFit="cover" transition={200} />
            : <View style={[page.thumb, page.thumbEmpty]}>
                <Glyph name="copy-outline" size={ICON.action} color={colors.accentFaint} />
              </View>}
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={page.fromTitle} numberOfLines={1}>{t(c.title_en, c.title_vi, c.title_ja)}</Text>
            <View style={page.fromCount} accessible accessibilityLabel={placesOf(members.length, t)}>
              <Glyph name="location-outline" size={ICON.meta} color={colors.textTertiary} />
              <Text style={page.fromMeta} numberOfLines={1}>{members.length}</Text>
            </View>
          </View>
          <SelectTick on={on} />
        </PressableScale>
      </View>
    );
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      testID="seed-sheet"
      pull="head"
      head={
        <Text style={s.title}>
          {city
            ? t(
              `Collections in ${city.short_en}`, `Bộ sưu tập ở ${city.short_vi}`,
              `${city.short_ja ?? city.short_en}のコレクション`, `${city.short_en}的合集`, `${city.short_en}的合集`,
            )
            : t('Collections', 'Bộ sưu tập', 'コレクション', '合集', '合集')}
        </Text>
      }
      style={[s.sheet, { bottom: kb, paddingBottom: 14 + (kb ? 0 : insets.bottom), maxHeight: (winH - kb) * 0.92 }]}
    >
      <SearchField
        value={q}
        onChangeText={setQ}
        placeholder={t('Search by name', 'Tìm theo tên', '名前で検索', '按名称搜索', '按名稱搜尋')}
        testID={{ input: 'seed-sheet-search', cancel: 'seed-sheet-cancel' }}
      />
      {/* Without `keyboardShouldPersistTaps` the first press on a row
          only puts the keyboard away (`CitySwitcher`). */}
      <ScrollView style={s.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {found.length === 0 && (
          <Text style={s.none} testID="seed-sheet-none">
            {t('No collection by that name.', 'Không có bộ sưu tập nào tên như vậy.', 'その名前のコレクションはありません。', '没有这个名称的合集。', '沒有這個名稱的合集。')}
          </Text>
        )}
        {first.length > 0 && (
          <>
            <Text style={s.group} accessibilityRole="header">{t('Chosen', 'Đã chọn', '選択済み', '已选', '已選')}</Text>
            {first.map(row)}
          </>
        )}
        {others.length > 0 && (
          <>
            {/* Named only when there is a group over it to tell it from. */}
            {first.length > 0 && (
              <Text style={s.group} accessibilityRole="header">{t('All', 'Tất cả', 'すべて', '全部', '全部')}</Text>
            )}
            {others.map(row)}
          </>
        )}
      </ScrollView>
      <View style={s.done}>
        <GradientCta
          wide
          label={ticked > 0
            ? t(`Done · ${ticked}`, `Xong · ${ticked} bộ`, `完了 · ${ticked}件`, `完成 · ${ticked} 个`, `完成 · ${ticked} 個`)
            : t('Done', 'Xong', '完了', '完成', '完成')}
          onPress={onClose}
          testID="seed-sheet-done"
        />
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  sheet: { paddingHorizontal: space.cardPadding, paddingTop: 8 },
  title: { color: colors.text, ...type.sheetTitle, marginBottom: 12, paddingHorizontal: 4 },
  // `CitySwitcher`'s list: a height the sheet can shrink under a keyboard.
  list: { maxHeight: 420, flexShrink: 1, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 4, paddingVertical: 11 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.borderGlassSoft, marginHorizontal: 4 },
  group: {
    color: colors.textTertiary, fontSize: 12, fontWeight: font.semibold,
    letterSpacing: 0.7, textTransform: 'uppercase', paddingHorizontal: 4, paddingTop: 12, paddingBottom: 2,
  },
  none: { color: colors.textTertiary, fontSize: 14, paddingVertical: 22, textAlign: 'center' },
  done: { marginTop: 12 },
});
