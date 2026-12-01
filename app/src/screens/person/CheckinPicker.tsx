// Which place: the sheet your own page's Check in opens
// (`docs/profile-create-plan.md`, N2).
//
// A check-in began on a place's page, so the place had to be found
// first, on another screen. Here it is found in the sheet: a name typed,
// or one press on a place the reader is likely to mean — where they have
// been, what they saved (`checkinPicks`). Above those, once the phone
// says where it is, the places nearest it (N3, `useNearFix`): five
// within 300 m, each with how far, and more out to 500 m when asked. A
// place the app does not hold yet (N4) comes under them all.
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

import React, { useDeferredValue, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AddSlot } from '../../components/add';
import SearchField from '../../components/SearchField';
import { PressableScale } from '../../components/ui';
import { SECONDARY_CONTROL_H } from '../../components/ui/layout';
import { Sheet } from '../../components/ui/sheet';
import { usePlaces, useSearchTerms } from '../../lib/catalog';
import { useMyCheckins } from '../../lib/checkins';
import { useCity } from '../../lib/city';
import { DEFAULT_TZ } from '../../lib/clock';
import type { Place } from '../../lib/data';
import { fmtDistance } from '../../lib/geo';
import { useI18n } from '../../lib/i18n';
import { useSavedSlugs } from '../../lib/save';
import { colors, font } from '../../theme';
import { Eyebrow, ShelfRow } from '../search/rows';
import { hitsFor, NEAR_M, NEAR_MORE, NEAR_MORE_M, nearby, SHELF, shelves, type Near } from './checkinPicks';
import { useNearFix } from './useNearFix';

export function CheckinPicker({ visible, onClose, onPick, onDismiss }: {
  visible: boolean;
  onClose: () => void;
  onPick: (place: Place) => void;
  /** The sheet has gone: what a pick was waiting for (`Create`). */
  onDismiss?: () => void;
}) {
  const { t } = useI18n();
  const places = usePlaces().data;
  const terms = useSearchTerms();
  const visits = useMyCheckins().data;
  const saved = useSavedSlugs(visible);
  const { city } = useCity();
  const [query, setQuery] = useState('');
  // The box keeps up with the keys; the rows follow.
  const asked = useDeferredValue(query);
  const typed = asked.trim().length > 0;
  const hits = useMemo(() => (typed ? hitsFor(places, asked, terms) : []), [typed, places, asked, terms]);
  // Where the phone is, while the sheet is up — `useNearFix`.
  const fix = useNearFix(visible);
  const [further, setFurther] = useState(false);
  const near = useMemo(
    () => (fix.at ? nearby(places, fix.at, further ? NEAR_MORE_M : NEAR_M, further ? NEAR_MORE : SHELF) : []),
    [places, fix.at, further],
  );
  // Whether asking for more would show any: a row that adds nothing is
  // not offered.
  const more = useMemo(
    () => !further && !!fix.at && nearby(places, fix.at, NEAR_MORE_M, NEAR_MORE).length > near.length,
    [places, fix.at, further, near.length],
  );
  const nearSlugs = useMemo(() => new Set(near.map((n) => n.place.slug)), [near]);
  const shelf = useMemo(() => shelves(places, saved, visits, nearSlugs), [places, saved, visits, nearSlugs]);
  // One clock for the sheet's rows, read as it opens.
  const now = useMemo(() => new Date(), [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => { setQuery(''); setFurther(false); onClose(); };
  const pick = (p: Place) => { setQuery(''); setFurther(false); onPick(p); };
  const row = (p: Place, distance?: string) => (
    <View key={p.slug} testID={`checkin-pick-${p.slug}`}>
      <ShelfRow place={p} kind="latest" now={now} tz={city?.tz ?? DEFAULT_TZ} onOpen={() => pick(p)} distance={distance} />
    </View>
  );
  const rows = (list: Place[]) => list.map((p) => row(p));
  const nearRows = (list: Near[]) => list.map((n) => row(n.place, fmtDistance(n.km)));
  // The hint is for a sheet with nothing else on it.
  const nobody = shelf.been.length + shelf.saved.length === 0 && fix.state !== 'ask' && fix.state !== 'finding' && fix.state !== 'found';
  return (
    <Sheet
      visible={visible}
      onClose={close}
      onDismiss={onDismiss}
      title={t('Check in', 'Check-in', 'チェックイン', '打卡', '打卡')}
      maxHeight="88%"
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
          hits.length ? rows(hits) : (
            <Text style={s.none} testID="checkin-picker-none">
              {t('No place by that name here yet.', 'Chưa có quán nào tên này ở đây.', 'その名前の場所はまだありません。', '这里还没有叫这个名字的地点。', '這裡還沒有叫這個名字的地點。')}
            </Text>
          )
        ) : nobody ? (
          <Text style={s.none} testID="checkin-picker-hint">
            {t('Type a place’s name to find it.', 'Gõ tên quán để tìm.', '店名を入力して探しましょう。', '输入地点名称来查找。', '輸入地點名稱來查詢。')}
          </Text>
        ) : (
          <>
            {fix.state === 'ask' ? (
              <AddSlot
                title={t('Places near you', 'Quán gần bạn', '近くの場所', '你附近的地点', '你附近的地點')}
                subtitle={t('Your location is used on this phone only', 'Vị trí chỉ được dùng ngay trên máy này', '位置情報はこの端末でのみ使います', '位置信息仅在本机使用', '位置資訊僅在本機使用')}
                onPress={fix.allow}
                testID="checkin-picker-allow"
              />
            ) : null}
            {fix.state === 'finding' ? (
              <View style={s.finding} testID="checkin-picker-finding">
                <ActivityIndicator color={colors.accent} />
                <Text style={s.findingText}>{t('Finding where you are…', 'Đang tìm vị trí của bạn…', '現在地を確認しています…', '正在获取你的位置…', '正在取得你的位置…')}</Text>
              </View>
            ) : null}
            {fix.state === 'found' ? (
              <View testID="checkin-picker-near">
                <Eyebrow label={t('Near you', 'Gần bạn', '現在地', '你附近', '你附近')} />
                {near.length ? nearRows(near) : (
                  <Text style={s.nowhere} testID="checkin-picker-nowhere">
                    {t(`No place in City Crew within ${NEAR_M} m of you.`, `Chưa có quán nào của City Crew trong ${NEAR_M} m quanh bạn.`, `${NEAR_M} m以内にCity Crewの場所はありません。`, `你周围 ${NEAR_M} 米内还没有 City Crew 的地点。`, `你周圍 ${NEAR_M} 米內還沒有 City Crew 的地點。`)}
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
  list: { marginTop: 12 },
  none: { color: colors.textSecondary, fontSize: 15, lineHeight: 21, textAlign: 'center', paddingVertical: 28 },
  finding: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 18 },
  findingText: { color: colors.textSecondary, fontSize: 15 },
  nowhere: { color: colors.textSecondary, fontSize: 15, lineHeight: 21, paddingVertical: 10 },
  // A line to press, not a button with a face: the rows above it are
  // the thing, and this only lengthens them.
  more: { height: SECONDARY_CONTROL_H, alignItems: 'center', justifyContent: 'center' },
  moreText: { color: colors.accent, fontSize: 15, fontWeight: font.semibold },
});
