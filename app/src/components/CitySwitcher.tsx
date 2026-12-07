// City switcher — a bottom sheet with two ways to choose, and the
// difference between them kept visible.
//
// The sheet slides from the bottom with a grab handle, the platform's own
// grammar for "a quick choice, then back to what you were doing" — the
// centered fade it replaced read as an interruption. "Use my location" is
// the primary action; it sat in a tinted well until 4 Dec 2026 and is now
// "Near me" beside the search field (`NearMe`). The city rows carry no
// glyphs, because five identical buildings said nothing five times — the
// chosen row wears the tint and a tick instead (the tick stays: colour
// alone must never be the whole signal).
//
// The count moved to the right edge: the number is what you compare rows
// by, so it belongs in a column you can read down. The chosen row keeps
// the sheet's tint and turns its text accent.
//
// No chevrons. A chevron promises a screen on the other side, and these
// rows have none — a tap sets the city and the sheet closes. It was also
// a second thing in the right-hand column, standing between the eye and
// the numbers the column exists for.
//
// The tick went when the chevron came, and it was carrying something:
// colour alone should never be the whole signal. `aria-selected` now
// carries it instead, so VoiceOver still announces the chosen row; what
// is lost is the sighted non-colour cue, which the tint and the weight
// have to do on their own.
//
// The search field folds diacritics through `lib/search`'s own `fold`, so
// "hue" finds Huế and "da lat" finds Đà Lạt — typing a Vietnamese name
// without the marks is the ordinary case on a phone keyboard.
//
// Two lists since 21 Oct 2026 (owner): RECENT, the few cities this phone
// has shown lately, and OTHER CITIES, A to Z, without them. A reader
// lives in one city and visits two or three, and the one list in the
// desk's order made them hunt for those every time. What goes in each,
// and why three, is `lib/cityBook`'s.
//
// When auto is on, the subtitle names the city it resolved — "On" alone
// answered half the question. And a tap on the location row that comes
// back empty-handed says so in place instead of closing the sheet over
// nothing: refusing the permission at the system prompt is an answer,
// but silence after the person explicitly asked is a broken button.

import React, { useEffect, useRef, useState } from 'react';
import {
  Keyboard, Platform, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Glyph, ICON } from './ui/glyph';
import { useCity } from '../lib/city';
import { fetchPlaceCountByCity } from '../lib/data';
import { useI18n } from '../lib/i18n';
import { useFlag } from '../lib/useFlag';
import { cityBook } from '../lib/cityBook';
import { colors, font, radius, space } from '../theme';
import { PressableScale, SECONDARY_CONTROL_H, Sheet } from './ui';
import { CityRow } from './CityRow';

/** Under this many live places a city is introduced as new — a promise
 *  kept small on purpose, so nobody walks into a young catalog expecting
 *  Hanoi. The number is a judgement, not a measurement; move it when a
 *  city stops feeling young before it crosses. */
const YOUNG_CITY_MAX = 30;

/**
 * "Near me", beside the search field (owner, 4 Dec 2026).
 *
 * It was a well of its own under the field — a glyph, "Use my location"
 * and a sentence saying how the city had been chosen — 74pt with its
 * margin, a point short of a city row's 75: the sheet opened with one
 * city fewer on it for the sake of a sentence. Now it is the field's
 * height and stands beside it.
 *
 * What the sentence said is kept, in three places. Whether the city
 * follows the phone: the button's ground and its glyph, filled and in
 * the accent when it does — two signals, since colour alone is never the
 * whole one. Which city that made it: on the city's own row ("You are
 * here", `CityRow`). And the whole sentence, as before, for a screen
 * reader, which has neither the tint nor the row beside it.
 *
 * Apart from the field, not inside it (weighed and drawn for the owner):
 * a button in a text field's tail is read as acting on what was typed —
 * the clear, the microphone — its "on" ground would colour one end of
 * the field, and the field's focus would ring it.
 *
 * With a word, not the glyph alone: it is the sheet's first action, and
 * an arrow by itself tells a new reader nothing. That costs the field
 * about 100pt; the placeholder still fits a 320pt window.
 */
function NearMe({ on, locating, here, onPress }: { on: boolean; locating: boolean; here: string | null; onPress: () => void }) {
  const { t } = useI18n();
  const how = locating
    ? t('Locating…', 'Đang định vị…', '位置情報を取得中…', '定位中…', '定位中…')
    : !on
      ? t('Currently picking manually', 'Bạn đang tự chọn', '現在は手動で選択中', '当前为手动选择', '目前為手動選擇')
      : here
        ? t(`On · you're in ${here}`, `Đang bật · đang ở ${here}`, `オン · ${here}にいます`, `已开启 · 你在${here}`, `已開啟 · 你在${here}`)
        : t('On · nearest city is selected for you', 'Đang bật · chọn thành phố gần bạn nhất', 'オン · 最寄りの都市を自動選択', '已开启 · 自动选择最近的城市', '已開啟 · 自動選擇最近的城市');
  return (
    <PressableScale
      haptic="selection"
      contentStyle={[s.near, on && s.nearOn]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t('Use my location', 'Dùng vị trí của tôi', '現在地を使う', '使用我的位置', '使用我的位置')}. ${how}`}
      aria-pressed={on}
      testID="city-near-me"
    >
      <Glyph name={on ? 'navigate' : 'navigate-outline'} size={ICON.action} color={on ? colors.accent : colors.textSecondary} />
      <Text style={[s.nearText, on && s.nearTextOn]} numberOfLines={1}>
        {locating ? t('Finding…', 'Đang tìm…', '検索中…', '查找中…', '查詢中…') : t('Near me', 'Gần tôi', '現在地', '附近', '附近')}
      </Text>
    </PressableScale>
  );
}

export function CitySwitcherModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const { city, cities, mode, setCity, followMyLocation, recentCityIds } = useCity();
  // The number on each row, behind a switch that ships off — see
  // `city_place_counts` in `lib/flags`. The counts are still asked for:
  // the NEW chip reads them.
  const showCounts = useFlag('city_place_counts');
  const [locating, setLocating] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  // How many places each row is promising — asked once, the first time
  // the sheet opens, because the answer moves at the desk's pace, not the
  // reader's. A count that never comes leaves the rows exactly as quiet
  // as they were before this existed.
  const [counts, setCounts] = useState<Record<string, number>>({});
  const askedCounts = useRef(false);
  useEffect(() => {
    if (!visible || askedCounts.current) return;
    askedCounts.current = true;
    fetchPlaceCountByCity().then(setCounts).catch(() => {});
  }, [visible]);

  const here = city ? t(city.short_en, city.short_vi, city.short_ja) : null;

  // Every name a city answers to, not just the one on screen: somebody
  // reading the app in Vietnamese still types "saigon" as often as
  // "sài gòn", and a search that only looked at the shown language would
  // refuse them.
  const book = cityBook(cities, {
    recent: recentCityIds,
    query,
    label: (c) => t(c.short_en, c.short_vi, c.short_ja),
    names: (c) => [c.short_en, c.short_vi, c.short_ja, c.name_en, c.name_vi, c.name_ja],
    folded: lang !== 'ja',
  });

  // ── the keyboard ──
  //
  // The sheet is pinned to the bottom of the screen, so a keyboard raised
  // by the search field covered the field itself, the location well and
  // every city row — the whole sheet, on a phone whose keyboard is 336pt
  // of a 852pt screen. Typing was aiming at something you could not see.
  //
  // Measured rather than handed to `KeyboardAvoidingView`, for the reason
  // `StartSheet` gives at length: that component works by adding bottom
  // padding to itself, and an absolutely positioned child is laid out
  // against its parent's *padding box*, so padding moves it not at all.
  //
  // iOS only. Android resizes its own window through `windowSoftInputMode`,
  // and lifting the sheet as well would raise it twice.
  const { height: winH } = useWindowDimensions();
  const [kb, setKb] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    // `will`, not `did`: the frame is known before the animation starts.
    const up = Keyboard.addListener('keyboardWillShow', (e) => setKb(e.endCoordinates.height));
    const down = Keyboard.addListener('keyboardWillHide', () => setKb(0));
    return () => { up.remove(); down.remove(); };
  }, []);

  // Each opening starts from the whole list, not the last search.
  useEffect(() => { if (visible) setQuery(''); }, [visible]);

  const locate = async () => {
    if (locating) return;
    setLocating(true);
    setNote(null);
    let found = false;
    try { found = await followMyLocation(); } catch { /* answered below, like any empty hand */ }
    setLocating(false);
    if (found) { onClose(); return; }
    setNote(t(
      'Couldn’t read your location — check location access in Settings.',
      'Không đọc được vị trí — kiểm tra quyền vị trí trong Cài đặt.',
      '位置情報を取得できません — 設定で位置情報のアクセスを確認してください。',
      '无法获取你的位置 — 请在设置中检查位置权限。', '無法取得你的位置 — 請在設定中檢查位置許可權。',
    ));
  };

  // One row, in either list: the same tap, the same count, the same mark
  // for the city on screen. The row is `CityRow`, shared with the
  // Collections screen's "Go to a city" since 7 Nov 2026.
  const cityRow = (c: (typeof cities)[number], testID: string, divided: boolean) => {
    const n = counts[c.id];
    return (
      <CityRow
        key={testID}
        title={t(c.short_en, c.short_vi, c.short_ja)}
        count={showCounts ? n : null}
        active={c.id === city?.id}
        isNew={n != null && n < YOUNG_CITY_MAX}
        here={mode === 'auto' && c.id === city?.id}
        divided={divided}
        onPress={() => { setCity(c.id); onClose(); }}
        testID={testID}
      />
    );
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      testID="city-sheet"
      // The pull lives on the handle and title only: below them is a
      // list that scrolls, and keeps its own gesture.
      pull="head"
      head={<Text style={s.title}>{t('Choose a city', 'Chọn thành phố', '都市を選択', '选择城市', '選擇城市')}</Text>}
      style={[s.sheet, {
        // Stands on the keyboard when there is one. The home-indicator
        // inset goes with it: that strip is under the keyboard now, and
        // paying for it twice leaves a band of empty sheet above the keys.
        bottom: kb,
        paddingBottom: 14 + (kb ? 0 : insets.bottom),
        // Lifted, the sheet has less room, and a sheet taller than what
        // is left would push its own rows off the top of the screen.
        maxHeight: (winH - kb) * 0.92,
      }]}
    >
      <View style={s.top}>
        <View style={s.search}>
          <Glyph name="search-outline" size={ICON.action} color={colors.textTertiary} />
          <TextInput
            style={s.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder={t('Search cities…', 'Tìm thành phố…', '都市を検索…', '搜索城市…', '搜尋城市…')}
            placeholderTextColor={colors.textTertiary}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            accessibilityLabel={t('Search cities', 'Tìm thành phố', '都市を検索', '搜索城市', '搜尋城市')}
            testID="city-search"
          />
        </View>
        <NearMe on={mode === 'auto'} locating={locating} here={here} onPress={locate} />
      </View>
      {note ? <Text style={s.note}>{note}</Text> : null}

      {/* Scrolls, and keeps taps while the keyboard is up: without
          `keyboardShouldPersistTaps` the first tap on a row only
          dismisses the keyboard, so choosing a city you have just
          searched for takes two taps and feels broken. */}
      <ScrollView
        style={s.list}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {book.recent.length > 0 && (
          <>
            <Text style={s.section} accessibilityRole="header">{t('Recent', 'Gần đây', '最近', '最近', '最近')}</Text>
            {book.recent.map((c, i) => cityRow(c, `city-recent-${i}`, i > 0))}
          </>
        )}
        {/* Headed only beside a recent section, and only over something:
            alone, it is the list and needs no name; with every city
            already recent, it would name nothing. */}
        {book.recent.length > 0 && book.others.length > 0 && (
          <Text style={[s.section, s.sectionNext]} accessibilityRole="header">
            {t('Other cities', 'Thành phố khác', 'その他の都市', '其他城市', '其他城市')}
          </Text>
        )}
        {book.others.map((c, i) => cityRow(c, `city-row-${i}`, i > 0))}
        {/* Only a search can come back empty-handed. */}
        {query.trim() !== '' && book.others.length === 0 && (
          <Text style={s.empty}>
            {t('No city by that name', 'Chưa có thành phố này', 'その名前の都市はありません', '没有这个城市', '沒有這個城市')}
          </Text>
        )}
      </ScrollView>
    </Sheet>
  );
}

const s = StyleSheet.create({
  // The settings sheets' inner margin and the 8 above the grabber; the
  // rest of the chrome is `Sheet`'s.
  sheet: { paddingHorizontal: space.cardPadding, paddingTop: 8 },
  title: {
    color: colors.text, fontSize: 18, fontWeight: font.semibold,
    marginBottom: 12, paddingHorizontal: 4,
  },
  // The field the reference draws: a quiet well, the search glyph inside
  // it rather than beside it, and the same radius as everything else on
  // this sheet.
  // The field and "Near me": one height, one radius, 8 apart.
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  search: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9,
    paddingHorizontal: 13, height: SECONDARY_CONTROL_H,
    borderRadius: radius.card - 6, backgroundColor: colors.surfaceGlass,
  },
  near: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 12, height: SECONDARY_CONTROL_H,
    borderRadius: radius.card - 6, backgroundColor: colors.surfaceGlass,
  },
  // The tint the well wore, and the chosen row wears.
  nearOn: { backgroundColor: colors.accentSoft },
  nearText: { color: colors.text, fontSize: 14, fontWeight: font.medium },
  nearTextOn: { color: colors.accent },
  searchInput: {
    flex: 1, color: colors.text, fontSize: 16, padding: 0,
  },
  // Capped, so eight cities cannot push the rows off the bottom of the
  // screen. Below the cap the sheet is still its content's height —
  // nothing grows a scroll bar it does not need.
  //
  // `flexShrink`, because the cap above is a ceiling and not a promise.
  // When the keyboard takes half the screen the sheet's own `maxHeight`
  // leaves less than 380 for this, and a child that cannot shrink simply
  // overflows: the rows would run off the bottom rather than scroll.
  // Everything above this — the title, the field, the location well — is
  // one line of its own and has nothing to give, so the list is the one
  // that yields.
  list: { maxHeight: 380, flexShrink: 1 },
  empty: {
    color: colors.textTertiary, fontSize: 14,
    paddingVertical: 22, textAlign: 'center',
  },
  // The two sections' headings: the eyebrow the Search screen's sections
  // wear, so a heading reads as one thing across the app.
  section: {
    color: colors.textTertiary, fontSize: 12, fontWeight: font.semibold,
    letterSpacing: 0.8, textTransform: 'uppercase',
    paddingHorizontal: 12, paddingTop: 10, paddingBottom: 4,
  },
  sectionNext: { paddingTop: 18 },
  // The empty-handed answer, under the well it answers for.
  note: { color: colors.accent, fontSize: 13, lineHeight: 17, paddingHorizontal: 4, marginBottom: 6 },
});
