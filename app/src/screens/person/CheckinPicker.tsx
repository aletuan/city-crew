// Which place: the sheet your own page's Check in opens
// (`docs/profile-create-plan.md`, N2).
//
// A check-in began on a place's page, so the place had to be found
// first, on another screen. Here it is found in the sheet: a name typed,
// or one press on a place the reader is likely to mean — where they have
// been, what they saved (`checkinPicks`). "Near you" (N3) and a place
// the app does not hold yet (N4) come above and under these.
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
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import SearchField from '../../components/SearchField';
import { Sheet } from '../../components/ui/sheet';
import { usePlaces, useSearchTerms } from '../../lib/catalog';
import { useMyCheckins } from '../../lib/checkins';
import { useCity } from '../../lib/city';
import { DEFAULT_TZ } from '../../lib/clock';
import type { Place } from '../../lib/data';
import { useI18n } from '../../lib/i18n';
import { useSavedSlugs } from '../../lib/save';
import { colors } from '../../theme';
import { Eyebrow, ShelfRow } from '../search/rows';
import { hitsFor, shelves } from './checkinPicks';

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
  const shelf = useMemo(() => shelves(places, saved, visits), [places, saved, visits]);
  // One clock for the sheet's rows, read as it opens.
  const now = useMemo(() => new Date(), [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => { setQuery(''); onClose(); };
  const pick = (p: Place) => { setQuery(''); onPick(p); };
  const rows = (list: Place[]) => list.map((p) => (
    <View key={p.slug} testID={`checkin-pick-${p.slug}`}>
      <ShelfRow place={p} kind="latest" now={now} tz={city?.tz ?? DEFAULT_TZ} onOpen={() => pick(p)} />
    </View>
  ));
  const nobody = shelf.been.length + shelf.saved.length === 0;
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
});
