// The Check-in pill on a place, the sheet the worn pill opens — the visits
// here, each with its own undo, and "again" when the rules allow it — and
// the note sheet that follows a tap (`useCheckIn`).
//
// Out of PlaceDetailScreen since 24 Nov 2026. The pill, its sheets and the
// state behind them were 13 of the screen's complexity, none of it read by
// anything else on the page: the screen decides only whether the pill is
// drawn (`place_checkin`). The lines were moved, not retyped. Both sheets
// are Modals, so drawing them from inside the score's row puts them where
// they always appeared.
import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import ActionSheet, { type SheetAction } from '../../components/ActionSheet';
import { CountBadge, GradientCta, PressableScale } from '../../components/ui';
import { Glyph, ICON } from '../../components/ui/glyph';
import { useSession } from '../../lib/auth';
import { canRepeat, visitedToday, visitsAt } from '../../lib/checkin';
import { useMyCheckins } from '../../lib/checkins';
import type { Place } from '../../lib/data';
import { clockOf, dateline } from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { useRemoveCheckin } from '../../lib/useRemoveCheckin';
import { colors } from '../../theme';
import { actionStyles } from './Actions';
import { HISTORY_ROWS, s } from './styles';
import { useCheckIn } from './useCheckIn';

/** `name` and `cover` are what the note sheet shows of the place; `cityId`
 *  is the city a visit is filed under; `askToSignIn` is the screen's, so a
 *  guest's tap opens the same sheet the bookmark's does. */
/**
 * The button as something else on the page can press it: the pill under
 * the place's name, once the page's own has scrolled away (`Actions`). `worn` is today's visit, which
 * decides what the press does and so what the dock calls it.
 */
export type CheckinControl = { worn: boolean; press: () => void };

export function CheckinPill({ place, name, cover, cityId, askToSignIn, onControl }: {
  place: Place;
  name: string;
  cover: string | null;
  cityId: string | null;
  askToSignIn: (why: 'checkin') => void;
  /**
   * Told what the button is, on mount and whenever today's visit comes
   * or goes; null when the button leaves the page. The visits, the sheets and the rules of a second visit all
   * live here; lending the press out keeps one of each on the page,
   * where a second button with its own copy would be a second sheet.
   */
  onControl?: (control: CheckinControl | null) => void;
}) {
  const { t, lang } = useI18n();
  // The door before the room: see `place_checkin` in `lib/flags`. For
  // everyone, guests included. It was the signed-in's only, on the
  // argument that a guest has nobody to check in as and the bookmark
  // already played the door-to-sign-in part here. The owner's review
  // (15 Oct 2026): a control that appears only after signing in is one
  // a guest never learns exists, and the bookmark and the like are both
  // drawn for guests and open the sign-in sheet on a tap. So this does
  // the same — see `checkIn`.
  const { session } = useSession();
  const uid = session?.user?.id ?? null;
  // The reader's visits — the one copy the whole app shares, so the
  // reload after a tap here is what the profile's count draws too.
  const visits = useMyCheckins();
  const removeVisit = useRemoveCheckin(visits.reload);
  const [checkinMenu, setCheckinMenu] = useState(false);
  const tap = useCheckIn({ uid, visits, askToSignIn });

  // Worn for the day of the reader's newest visit here, plain after it:
  // `visitedToday`. Plain, the tap is a check-in, and the history sheet
  // is reached again by the day's first visit — or from the Visited list
  // on the reader's own page, which holds every visit.
  const worn = visitedToday(visits.data, place.slug, new Date());
  const visitsHere = visitsAt(visits.data, place.slug);
  // The tap, its refusals and the sheet that follows: `useCheckIn`.
  const checkIn = () => tap.checkIn({
    slug: place.slug, name, cover, cityId,
  });
  // Any one visit, not only the newest: the sheet lists them all, each
  // with its own undo, because the one that was a slip is not always
  // the last. The sheet stays open after one goes — the reader may be
  // tidying two — and closes itself only when the last goes, since a
  // sheet about a visit that no longer exists has nothing to show. No
  // "are you sure": the sheet is already the second step after the
  // pill, as the ⋯-then-sheet on the check-ins list was. The check-ins
  // list itself no longer offers the undo for a place that opens, so
  // this is the one place a visit is taken back (#831).
  const undoCheckin = async (id: string) => {
    if (visitsHere.length <= 1) setCheckinMenu(false);
    await removeVisit(id);
  };
  // "Again" is the sheet's one commit, so it is drawn as every sheet's
  // commit is — the wide gradient CTA under the history — and not as a
  // menu row among rows (the reference mock made it a filled card of
  // its own; the CTA is this app's filled card). Offered only while the
  // rules allow another — ten minutes since the last, fewer than three
  // today — because inside those a second tap is a slip, and the undo
  // for a slip is on its row above. Hidden rather than dimmed: the
  // sheet is most often opened in the minutes after a check-in, and a
  // big dimmed button there would read as a button that is broken.
  // Worn, the press opens what was written; plain, it writes.
  const press = worn ? () => setCheckinMenu(true) : () => { void checkIn(); };
  // The press as it is at the moment it is made: the one lent out is
  // made once per state, and must not hold a render's stale visits.
  const pressNow = useRef(press);
  pressNow.current = press;
  useEffect(() => { onControl?.({ worn, press: () => pressNow.current() }); }, [worn, onControl]);
  // Gone with the button: a switch thrown mid-visit takes both.
  useEffect(() => () => onControl?.(null), [onControl]);
  const canAgain = canRepeat(visits.data, place.slug, new Date());
  // Below it, what else a visit might lead to. The review is a door
  // drawn before its room, as the Check-in pill itself was (#812): the
  // owner wants the reader to learn that a visit will be rateable here,
  // and a row that says "coming soon" and refuses the tap teaches that
  // without pretending.
  const closeMenu = () => setCheckinMenu(false);
  const checkinActions: SheetAction[] = [{
    key: 'review', icon: 'create-outline' as const, disabled: true,
    title: t('Write a review', 'Viết đánh giá', 'レビューを書く', '写评价', '寫評價'),
    desc: t('Coming soon — share what it was like.', 'Sắp có — chia sẻ trải nghiệm của bạn.', '近日公開 — 感想を共有できます。', '即将推出 — 分享你的体验。', '即將推出 — 分享你的體驗。'),
    // Never called — a disabled row drops the press (`ActionSheet`). The
    // sheet's own close stands in for the handler the type asks for, so the
    // file holds no function that exists only to be skipped.
    onPress: closeMenu,
  }];

  return (
    <>
      {/* ── check-in: the first part of the page's pill ──
          `Actions` has the pill and why it is one. This is its first
          part and not one of `Actions`' own because what the press
          does lives here: the visits, the sheets, the rules.

          How it got here. A bordered pill at the end of the score's
          line (13 Oct 2026), because among facts a button had to say
          "press me" without a fill; a filled button the page's width,
          then one sharing a row with a disc for Directions (29 Nov,
          morning); and now a part of one flat pill with Directions and
          Save, wearing the accent in its glyph and its word only (29
          Nov, the owner's reference).

          ── the glyph: a ringed tick, hollow then filled ──

          The rest glyph was a filled pin and the worn glyph a bare
          tick. The owner found the pin indistinguishable from the pin
          on the address row and from the map tab — three pins on one
          screen, one of which is a verb. A pin says *where*; this says
          *I was here*, which is what a tick in a ring says, on a form,
          on a passport stamp, on the owner's own reference (13 Oct
          2026). Hollow at rest, filled once worn: one glyph in two
          states, as the bookmark is.

          Behind `place_checkin`, so the day it misleads it comes down
          on every phone without a build. */}
        <PressableScale
          // Rest: the tap is the visit. Worn: the tap is the menu —
          // again, or undo — so a slip never writes a second row.
          onPress={press}
          disabled={tap.checking}
          haptic="selection"
          accessibilityRole="button"
          accessibilityState={{ selected: !!worn, busy: tap.checking }}
          accessibilityLabel={worn
            ? t('Visited — options', 'Đã qua — tuỳ chọn', '訪問済み — オプション', '已打卡 — 选项', '已打卡 — 選項')
            : t('Check in', 'Check-in', 'チェックイン', '打卡', '打卡')}
          style={actionStyles.part}
          // ── worn ──
          // Green in the glyph and the word (`okInk`), and no fill: a
          // fill on one part of three would read as a switch set to
          // it. It had a fill while it was a button of its own —
          // `accentSoft`, then `accentFill`, then `okSoft` — and each
          // step was away from "one more coral ask": coral means "do
          // this", green "you did".
          //
          // The word changes too. "Check-in" and
          // "Checked in" (VI "Check-in" / "Đã check-in") share the
          // word that carries the meaning, so a glance read both as
          // the verb. "Visited" / "Đã qua" shares nothing with it,
          // and stays true months later, where "Checked in" read as
          // "you are here now". "Đã qua", not "Đã ghé" — the first
          // draft, borrowed from the Visited screen's "Bỏ lần ghé
          // này"; the owner read "Đã qua" as the better word.
          //
          // The rest label is a verb because a button is one: "Check
          // in", not the noun. Vietnamese has no such split and keeps
          // "Check-in".
          contentStyle={actionStyles.face}
          testID={worn ? 'detail-checked-in' : 'detail-checkin'}
        >
          <Glyph name={worn ? 'checkmark-circle' : 'checkmark-circle-outline'} size={ICON.text} color={worn ? colors.okInk : colors.accent} />
          {/* ── one width in both states ──
              The pill was as wide as its word, and the two words
              are not the same length: "Check-in" and "Đã qua" are
              8 and 6 characters, so on the phone the pill shrank
              by about 18pt on the tap and grew back on the undo.
              The owner read that as the control breathing.

              So the label is a column holding both words: the one
              being shown, and the other at zero height, invisible
              and hidden from VoiceOver. A column is as wide as its
              widest child, so the pill is the width of the longer
              word whichever is showing, and the shown word sits
              centred in that width under the glyph. Measured, not
              fixed: a `minWidth` would be a number for one
              language and one type size, and the ghost word is
              right in all three languages and at every Dynamic
              Type step, because it is the other word itself. */}
          <View style={s.checkinWords}>
            <Text style={[actionStyles.text, worn ? actionStyles.done : actionStyles.lead]} numberOfLines={1}>
              {worn ? t('Visited', 'Đã qua', '訪問済み', '已打卡', '已打卡') : t('Check in', 'Check-in', 'チェックイン', '打卡', '打卡')}
            </Text>
            <Text
              style={[actionStyles.text, actionStyles.lead, s.checkinGhost]}
              aria-hidden
              importantForAccessibility="no-hide-descendants"
              testID="detail-checkin-ghost"
            >
              {worn ? t('Check in', 'Check-in', 'チェックイン', '打卡', '打卡') : t('Visited', 'Đã qua', '訪問済み', '已打卡', '已打卡')}
            </Text>
          </View>
        </PressableScale>

      {/* The worn pill's sheet: the history of visits here, newest
          first, each in the reader's own date format with its own undo
          on the right, and "again" below when the rules allow it. The
          list scrolls past HISTORY_ROWS rows rather than growing the
          sheet off the top of the screen — three a day for a regular
          adds up — and the count in the header says when it does. */}
      {worn && (
        <ActionSheet
          visible={checkinMenu}
          onClose={closeMenu}
          actions={checkinActions}
          header={(
            <View style={s.checkinHead}>
              {/* The count is the Profile's pill at the row's end, not a
                  line of words under the title: one shape for "how many"
                  across the app, and 20pt of sheet given back. Inset by
                  the history card's padding so it stands on the trash
                  column's axis below. */}
              <View style={s.checkinHeadRow} testID="checkin-head">
                <Text style={s.checkinHeadTitle}>{t('Checked in here', 'Bạn đã check-in ở đây', 'ここにチェックイン済み', '你在这里打过卡', '你在這裡打過卡')}</Text>
                <CountBadge n={visitsHere.length} style={s.checkinCount} />
              </View>
              <ScrollView style={s.history} bounces={false} showsVerticalScrollIndicator={visitsHere.length > HISTORY_ROWS}>
                {visitsHere.map((v, i) => {
                  const d = new Date(v.at);
                  return (
                    <View key={v.id} style={[s.historyRow, i > 0 && s.historyDivider]} testID="checkin-visit">
                      <Glyph name="time-outline" size={ICON.action} color={colors.textTertiary} />
                      <Text style={s.historyText} numberOfLines={1}>
                        {dateline(lang, d)} · {clockOf(d.getHours() * 60 + d.getMinutes())}
                      </Text>
                      <PressableScale
                        onPress={() => { void undoCheckin(v.id); }}
                        // One id for every row's trash: a flow tidying up
                        // taps the first until the sheet closes itself.
                        testID="checkin-visit-remove"
                        scaleTo={0.85}
                        hitSlop={{ top: 8, bottom: 8, left: 10, right: 10 }}
                        accessibilityRole="button"
                        accessibilityLabel={t('Remove this visit', 'Bỏ lần ghé này', 'この訪問を削除', '删除这次打卡', '刪除這次打卡')}
                      >
                        <Glyph name="trash-outline" size={ICON.action} color={colors.bad} />
                      </PressableScale>
                    </View>
                  );
                })}
              </ScrollView>
              {canAgain && (
                <GradientCta
                  wide
                  icon="location"
                  label={t('Check in again', 'Check-in lần nữa', 'もう一度チェックイン', '再次打卡', '再次打卡')}
                  onPress={() => { setCheckinMenu(false); void checkIn(); }}
                  testID="detail-checkin-again"
                />
              )}
            </View>
          )}
        />
      )}
      {tap.sheet}
    </>
  );
}
