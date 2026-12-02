// Which place: the sheet your own page's Check in opens
// (`docs/profile-create-plan.md`, N2).
//
// A check-in began on a place's page, so the place had to be found
// first, on another screen. Here it is found in the sheet: a name typed,
// or one press on a place the reader is likely to mean — where they have
// been, what they saved (`checkinPicks`). Above those, once the phone
// says where it is, the places nearest it (N3, `useNearFix`): the five
// nearest within 2 km, each with how far, and fifteen when asked.
//
// The sheet stands on the keyboard. It is at the screen's foot and the
// field is in it: on the owner's phone, 1 Dec 2026, touching the field
// put the keyboard over the whole of it, field and all. So while the
// keyboard is up the sheet's foot is the keyboard's top (`useRide`'s
// distance, the one the check-in's own sheet rides), and it may be only
// as tall as what is left above. Set, not animated: the sheet is there a
// moment before the keys, which is the right way round for a field.
//
// A place the app does not hold (N4) is found the way Search finds one:
// under the answer to a name typed, "Add “…”" asks Google Maps, by
// Search's own hook and rows (`useCandidates`, `GoogleAsk`,
// `CandidateRow`), with the allowances that hook already keeps. A press
// on a result adds the place and checks in at it; one the catalog has
// under another name says so and its press checks in there. Google is
// asked only on that press, and with the name and the city, as Search
// asks — not with where the phone is. The plan had the position sent to
// put the place the reader is in first; a name typed in full finds it
// without, the rows already say how far each is, and a position sent to
// Google for this would be one more thing the policy has to say.
//
// A press on a row is the check-in. It is on a place's page too — the
// visit is written on the tap and the sheet that follows only adds to it
// (`useCheckIn`) — and a second "are you sure" here would make the short
// way the long one. What it costs: a row pressed by mistake is a visit
// to take off again, from its card's menu. Five rows a shelf and the
// place's picture on each are what there is against that.
//
// The rows are Search's own (`ShelfRow`): the picture, the name, the
// part of town and the hour, the score. One row for a place in a list,
// wherever the list is.
//
// The field is not focused as the sheet rises: with a keyboard up the
// shelves are under it, and they are the faster answer when they hold
// the place.

import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AddSlot } from '../../components/add';
import CandidateRow from '../../components/CandidateRow';
import { useRide } from '../../components/keyboard';
import SearchField from '../../components/SearchField';
import { PressableScale } from '../../components/ui';
import { SECONDARY_CONTROL_H } from '../../components/ui/layout';
import { Sheet } from '../../components/ui/sheet';
import { useCandidates } from '../../lib/candidates';
import { useCatalogIn, useSearchTerms } from '../../lib/catalog';
import { useMyCheckins } from '../../lib/checkins';
import { useCity } from '../../lib/city';
import { DEFAULT_TZ } from '../../lib/clock';
import type { Place } from '../../lib/data';
import type { Candidate } from '../../lib/suggest';
import { fmtDistance } from '../../lib/geo';
import { useI18n } from '../../lib/i18n';
import { useSavedSlugs } from '../../lib/save';
import { colors, font, space } from '../../theme';
import { GoogleAsk, GoogleNothing } from '../search/google';
import { Eyebrow, ShelfRow } from '../search/rows';
import { cityAt, hitsFor, NEAR_M, NEAR_MORE, nearby, SHELF, shelves, type Near } from './checkinPicks';
import { useNearFix } from './useNearFix';

const NEAR_KM = NEAR_M / 1000;
/** The sheet's height at most, of the screen's: the rest is the page it
 *  came from, still in sight over it. */
const TALLEST = 0.88;

/**
 * Where the sheet is, and so whose places it lists.
 *
 * The city it answers for is the one the phone stands in, and the one
 * chosen on Explore only while the phone does not say, or says somewhere
 * outside them all (`cityAt` has why). Every list in the sheet, and
 * Google's answer, is this city's.
 *
 * Another city's catalog is fetched the first time the phone is found in
 * it. Until it lands, `nearState` keeps saying the sheet is looking: "no
 * place within 2 km" over a list that has not arrived is the wrong answer
 * this is here to stop.
 */
function useWhere(visible: boolean) {
  const { city: chosen, cities } = useCity();
  // Where the phone is, while the sheet is up — `useNearFix`.
  const fix = useNearFix(visible);
  const here = useMemo(() => (fix.at ? cityAt(cities, fix.at) : null), [cities, fix.at]);
  const city = here ?? chosen;
  const catalog = useCatalogIn(city?.id ?? null).places;
  const nearState = fix.state === 'found' && catalog.loaded === false ? 'finding' as const : fix.state;
  return { fix, here, city, places: catalog.data, nearState };
}

export function CheckinPicker({ visible, onClose, onPick, onDismiss }: {
  visible: boolean;
  onClose: () => void;
  onPick: (place: Place) => void;
  /** The sheet has gone: what a pick was waiting for (`Create`). */
  onDismiss?: () => void;
}) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // How far the keyboard stands over the screen's foot; 0 with none.
  const { lift } = useRide(insets.bottom);
  const terms = useSearchTerms();
  const visits = useMyCheckins().data;
  const saved = useSavedSlugs(visible);
  const { fix, here, city, places, nearState } = useWhere(visible);
  const [query, setQuery] = useState('');
  // The box keeps up with the keys; the rows follow.
  const words = useDeferredValue(query);
  const typed = words.trim().length > 0;
  const hits = useMemo(() => (typed ? hitsFor(places, words, terms) : []), [typed, places, words, terms]);
  const [further, setFurther] = useState(false);
  const near = useMemo(
    () => (fix.at ? nearby(places, fix.at, NEAR_M, further ? NEAR_MORE : SHELF) : []),
    [places, fix.at, further],
  );
  // Whether asking for more would show any: a row that adds nothing is
  // not offered.
  const more = useMemo(
    () => !further && !!fix.at && nearby(places, fix.at, NEAR_M, NEAR_MORE).length > near.length,
    [places, fix.at, further, near.length],
  );
  const nearSlugs = useMemo(() => new Set(near.map((n) => n.place.slug)), [near]);
  const shelf = useMemo(() => shelves(places, saved, visits, nearSlugs), [places, saved, visits, nearSlugs]);
  // One clock for the sheet's rows, read as it opens.
  const now = useMemo(() => new Date(), [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  // Google Maps, for a place not here — Search's own hook.
  const google = useCandidates(here);
  const asked = google.results !== null || google.searching;
  // An answer to the last words under these would be the sheet saying
  // it had asked what it had not (`useGoogleChoice` has the same guard).
  useEffect(() => { if (asked) google.clear(); }, [query]); // eslint-disable-line react-hooks/exhaustive-deps
  // Emptying the field is what forgets Google's answer too: the effect
  // above, which an answer always has words over it to trip.
  const reset = () => { setQuery(''); setFurther(false); };
  const close = () => { reset(); onClose(); };
  const pick = (p: Place) => { reset(); onPick(p); };
  // A place Google names that the catalog on screen does not hold as a
  // row: its slug and its name are all a check-in needs.
  const named = (slug: string, c: Candidate) => places.find((p) => p.slug === slug)
    ?? ({ slug, name_en: c.name, name_vi: c.name, city_id: city?.id ?? null, place_photos: [] } as unknown as Place);
  const add = async (c: Candidate) => {
    const { made } = await google.addMany([c]);
    // Not made — refused, or the day's allowance spent: the hook has
    // said which, and the row wears it.
    if (made[0]) pick(made[0]);
  };
  const row = (p: Place, distance?: string) => (
    <View key={p.slug} testID={`checkin-pick-${p.slug}`}>
      <ShelfRow place={p} kind="latest" now={now} tz={city?.tz ?? DEFAULT_TZ} onOpen={() => pick(p)} distance={distance} />
    </View>
  );
  const rows = (list: Place[]) => list.map((p) => row(p));
  const nearRows = (list: Near[]) => list.map((n) => row(n.place, fmtDistance(n.km)));
  // The hint is for a sheet with nothing else on it.
  const nobody = shelf.been.length + shelf.saved.length === 0 && nearState !== 'ask' && nearState !== 'finding' && nearState !== 'found';
  return (
    <Sheet
      visible={visible}
      onClose={close}
      onDismiss={onDismiss}
      title={t('Check in', 'Check-in', 'チェックイン', '打卡', '打卡')}
      maxHeight={Math.round(height * TALLEST) - lift}
      style={lift ? { bottom: lift } : undefined}
      pull="head"
      testID="checkin-picker"
      closeTestID="checkin-picker-close"
    >
      <SearchField
        value={query}
        onChangeText={setQuery}
        placeholder={t('Find a place by name', 'Tìm quán theo tên', '店名で探す', '按名称查找地点', '按名稱查詢地點')}
        testID={{ input: 'checkin-picker-input', cancel: 'checkin-picker-cancel' }}
      />
      <ScrollView style={s.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} testID="checkin-picker-list">
        {typed ? (
          <>
            {hits.length ? rows(hits) : asked ? null : (
              <Text style={s.none} testID="checkin-picker-none">
                {t('No place by that name here yet.', 'Chưa có quán nào tên này ở đây.', 'その名前の場所はまだありません。', '这里还没有叫这个名字的地点。', '這裡還沒有叫這個名字的地點。')}
              </Text>
            )}
            <GoogleAsk google={google} typed={words} shown={words.trim()} />
            {google.results?.length === 0 ? <GoogleNothing /> : null}
            {(google.results ?? []).map((c) => (
              <View key={c.place_id} testID={`checkin-google-${c.place_id}`}>
                <CandidateRow
                  c={c}
                  known={google.known[c.place_id] ?? { state: 'none' }}
                  busy={google.adding === c.place_id}
                  away={google.awayFrom(c)}
                  item={google.batch.state[c.place_id]}
                  onToggle={() => { void add(c); }}
                  onOpen={(slug) => pick(named(slug, c))}
                  openLabel={t('Check in', 'Check-in', 'チェックイン', '打卡', '打卡')}
                />
              </View>
            ))}
          </>
        ) : nobody ? (
          <Text style={s.none} testID="checkin-picker-hint">
            {t('Type a place’s name to find it.', 'Gõ tên quán để tìm.', '店名を入力して探しましょう。', '输入地点名称来查找。', '輸入地點名稱來查詢。')}
          </Text>
        ) : (
          <>
            {nearState === 'ask' ? (
              <AddSlot
                title={t('Places near you', 'Quán gần bạn', '近くの場所', '你附近的地点', '你附近的地點')}
                subtitle={t('Your location is used on this phone only', 'Vị trí chỉ được dùng ngay trên máy này', '位置情報はこの端末でのみ使います', '位置信息仅在本机使用', '位置資訊僅在本機使用')}
                onPress={fix.allow}
                testID="checkin-picker-allow"
              />
            ) : null}
            {nearState === 'finding' ? (
              <View style={s.finding} testID="checkin-picker-finding">
                <ActivityIndicator color={colors.accent} />
                <Text style={s.findingText}>{t('Finding where you are…', 'Đang tìm vị trí của bạn…', '現在地を確認しています…', '正在获取你的位置…', '正在取得你的位置…')}</Text>
              </View>
            ) : null}
            {nearState === 'found' ? (
              <View testID="checkin-picker-near">
                <Eyebrow label={t('Near you', 'Gần bạn', '現在地', '你附近', '你附近')} />
                {near.length ? nearRows(near) : (
                  <Text style={s.nowhere} testID="checkin-picker-nowhere">
                    {t(`No place in City Crew within ${NEAR_KM} km of you.`, `Chưa có quán nào của City Crew trong ${NEAR_KM} km quanh bạn.`, `${NEAR_KM} km以内にCity Crewの場所はありません。`, `你周围 ${NEAR_KM} 公里内还没有 City Crew 的地点。`, `你周圍 ${NEAR_KM} 公里內還沒有 City Crew 的地點。`)}
                  </Text>
                )}
                {more ? (
                  <PressableScale onPress={() => setFurther(true)} accessibilityRole="button" contentStyle={s.more} testID="checkin-picker-more">
                    <Text style={s.moreText}>{t('More places nearby', 'Xem thêm quán gần đây', '近くの場所をもっと見る', '查看更多附近地点', '檢視更多附近地點')}</Text>
                  </PressableScale>
                ) : null}
              </View>
            ) : null}
            {shelf.been.length ? (
              <View testID="checkin-picker-been">
                <Eyebrow label={t('Been before', 'Đã từng đến', '行ったことのある場所', '去过的地方', '去過的地方')} />
                {rows(shelf.been)}
              </View>
            ) : null}
            {shelf.saved.length ? (
              <View testID="checkin-picker-saved">
                <Eyebrow label={t('Saved', 'Đã lưu', '保存済み', '已保存', '已儲存')} />
                {rows(shelf.saved)}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </Sheet>
  );
}

const s = StyleSheet.create({
  // The rows are Search's and carry the page's margin themselves; in a
  // sheet that has it too they stood 22 further in than its field and
  // its title (N2 and N3, seen in the code on 1 Dec 2026, not on a
  // phone). The list goes out to the sheet's edges, and they line up.
  list: { marginTop: 12, marginHorizontal: -space.page },
  none: { color: colors.textSecondary, fontSize: 15, lineHeight: 21, textAlign: 'center', paddingVertical: 28, paddingHorizontal: space.page },
  finding: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 18, paddingHorizontal: space.page },
  findingText: { color: colors.textSecondary, fontSize: 15 },
  nowhere: { color: colors.textSecondary, fontSize: 15, lineHeight: 21, paddingVertical: 10, paddingHorizontal: space.page },
  // A line to press, not a button with a face: the rows above it are
  // the thing, and this only lengthens them.
  more: { height: SECONDARY_CONTROL_H, alignItems: 'center', justifyContent: 'center' },
  moreText: { color: colors.accent, fontSize: 15, fontWeight: font.semibold },
});
