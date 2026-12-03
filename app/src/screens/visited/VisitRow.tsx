// One visit on the check-ins list.
//
// ── a row to read, not to work on (owner, 2 Dec 2026) ──
//
// The row had three things to press: itself (into the place), a pencil
// on its note (the visit's sheet), and — on a visit that had no note —
// a line asking for one. On the owner's phone, eighty-five rows of that
// read as a form. So the list is for looking back: the day, the city,
// who sees the visit, and the words if there are any. A visit is edited
// where it is shown to other people — its card on your own page, whose ⋯
// has Edit — and removed there or on the place's own screen.
//
// What that costs, measured the same day: your page is sent the newest
// 60 visits, one a place, and the account with the most had 85 places;
// its 25 oldest can be removed (the place's screen) but their words can
// no longer be changed anywhere. Across every account 2 of 204 visits
// were an older visit to a place visited again. The owner took that.
//
// The clock went with it: the hour of a visit files nothing and finds
// nothing on a list by month, and its slot is where the mark stands.
// The mark is the one a card on your page wears — globe, two heads,
// padlock (`SEEN_GLYPH`); a visit never answered reads as private
// (`audienceOf`) — or "Pending" at a place the desk has not reviewed,
// which nobody else is sent whatever it was answered (`person_checkins`).
// A glyph and not the word: the row's second line is already two facts,
// and the word is on the mark for a screen reader.
//
// Out of `VisitedScreen` on 24 Nov 2026, when the row gained its third
// line — the note, or the line that asks for one (`VisitNote`) — and the
// screen, held to the size it stood at (`oversize.js`), had no room for
// it. Why the row leads with a picture, and why only a visit at a place
// since removed keeps its ⋯, is written at the head of that screen.
//
// The third line is under the date and not beside it: a note is a
// sentence, and the row's end is the chevron's. Two lines of it at most
// — the whole of it is on the visit's card. It makes a row with words
// taller than one without, and the picture stays on the row's middle
// either way.
//
// A visit with photos of its own (K4 of `docs/checkin-photos-plan.md`,
// behind `checkin_photos`) leads with the first of them instead of the
// place's cover: on a list of where you went, your picture of the place
// is the one that says which visit this was. It is the row's picture and
// nothing more — the press is still into the place; the photos are a
// press away on your page, and in the visit's sheet.

import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { NoteVideoMark } from '../../components/NoteVideo';
import { PressableScale } from '../../components/ui';
import { Glyph, ICON } from '../../components/ui/glyph';
import { audienceOf, type Checkin } from '../../lib/checkin';
import { SEEN_GLYPH, seenName } from '../../lib/shares';
import { useI18n } from '../../lib/i18n';
import { noteParts } from '../../lib/noteVideo';
import { useFlag } from '../../lib/useFlag';
import { useSignedPhotos } from '../../components/useSignedPhotos';
import { colors, font, space, type } from '../../theme';

const LINE = 21;
/** The thumbnail's side: 56, the size a content thumbnail takes in a
 *  list that is about the content (Apple Music's lists, Spotify's).
 *  It opened at 48 and was taken to 44 to match the face on Activity;
 *  the owner's eye on the phone said both were too small, and the
 *  reason is fair — a picture of a place has a whole room in it and
 *  needs the pixels to read, where a face reads at 44. So a place's
 *  picture and a person's face are two sizes on purpose, each the size
 *  its subject needs. Radius 12 keeps the 48:10 proportion. Two lines
 *  of text stand about 41pt; the row is 80 with the padding. */
const THUMB = 56;

export function VisitRow({ v, name, meta, divided, onOpen, onMenu, own }: {
  v: Checkin;
  /** The visit's first photo, signed (`useSignedPhotos`), cached by the
   *  photo's id; its `uri` null while the link is on its way, when the
   *  box is left plain rather than showing the place's cover first.
   *  Absent for a visit without one. */
  own?: { uri: string | null; cacheKey: string };
  name: string;
  meta: string;
  /** Not the first of its month: a hairline over it. */
  divided: boolean;
  /** To the place — absent when the catalog no longer has it. */
  onOpen?: () => void;
  onMenu: () => void;
}) {
  const { t } = useI18n();
  // The note's two lines: both the words', or one each for the words and
  // the mark of the video that was among them (`components/NoteVideo`).
  const said = noteParts(v.note, useFlag('checkin_video'));
  const pending = v.place?.pending === true;
  const seen = pending ? t('Pending', 'Chờ duyệt', '審査待ち', '待审核', '待審核') : seenName(audienceOf(v), t);
  return (
    <PressableScale
      contentStyle={[s.row, divided && s.rowDivider]}
      onPress={onOpen}
      // A button only when it goes somewhere — the same
      // condition as the chevron, so what VoiceOver hears
      // and what the eye sees agree.
      accessibilityRole={onOpen ? 'button' : undefined}
      testID="visit-row"
    >
      <View style={s.thumb} testID="visit-thumb">
        {own ? (
          own.uri ? <Image source={{ uri: own.uri, cacheKey: own.cacheKey }} style={s.thumbImage} contentFit="cover" transition={150} aria-hidden /> : null
        ) : v.place?.cover ? (
          <Image source={{ uri: v.place.cover }} style={s.thumbImage} contentFit="cover" transition={150} aria-hidden />
        ) : (
          <Glyph name="location-outline" size={ICON.action} color={colors.textTertiary} />
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.name} numberOfLines={2} testID="visit-name">{name}</Text>
        <View style={s.metaRow}>
          <Text style={s.meta} testID="visit-meta">{meta}</Text>
          <Text style={s.meta} aria-hidden> · </Text>
          <View accessible accessibilityRole="image" accessibilityLabel={seen} testID="visit-seen">
            <Glyph name={pending ? 'hourglass-outline' : SEEN_GLYPH[audienceOf(v)]} size={ICON.meta} color={colors.textTertiary} />
          </View>
        </View>
        {said.words ? <Text style={s.note} numberOfLines={said.video ? 1 : 2} testID="visit-note">{said.words}</Text> : null}
        {said.video ? <NoteVideoMark video={said.video} testID="visit-video" /> : null}
      </View>
      {onOpen ? (
        <Glyph name="chevron-forward" size={ICON.action} color={colors.textTertiary} style={s.rowEnd} />
      ) : (
        <PressableScale
          onPress={onMenu}
          scaleTo={0.85}
          hitSlop={{ top: 12, bottom: 12, left: 10, right: 10 }}
          style={s.rowEnd}
          accessibilityRole="button"
          accessibilityLabel={t('Options', 'Tuỳ chọn', 'オプション', '选项', '選項')}
        >
          <Glyph name="ellipsis-horizontal" size={ICON.nav} color={colors.textTertiary} />
        </PressableScale>
      )}
    </PressableScale>
  );
}

/**
 * Each visit's first photo, for its row (see the header): signed for
 * the whole list at once, and nothing at all with `checkin_photos` off.
 */
export function useVisitThumbs(visits: readonly Checkin[]): (v: Checkin) => { uri: string | null; cacheKey: string } | undefined {
  const on = useFlag('checkin_photos');
  const firsts = useMemo(() => visits.flatMap((v) => v.photos?.slice(0, 1) ?? []), [visits]);
  const linkOf = useSignedPhotos(firsts, on);
  return (v) => {
    const first = v.photos?.[0];
    return on && first ? { uri: linkOf(first), cacheKey: first.id } : undefined;
  };
}

const s = StyleSheet.create({
  // Centred: a 56pt picture beside two lines of text wants its middle
  // on theirs, where a 19pt glyph wanted the first line's. 12 of
  // padding puts the 56 in an 80pt row.
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: space.cardPadding, paddingVertical: 12,
  },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderGlassSoft },
  rowEnd: { alignSelf: 'center' },
  thumb: {
    width: THUMB, height: THUMB, borderRadius: 12, overflow: 'hidden',
    backgroundColor: colors.surfaceGlassStrong, alignItems: 'center', justifyContent: 'center',
  },
  thumbImage: { width: THUMB, height: THUMB },
  name: { color: colors.text, fontSize: 15, lineHeight: LINE, fontWeight: font.medium },
  metaRow: { flexDirection: 'row', alignItems: 'center' },
  meta: { color: colors.textTertiary, ...type.meta },
  // The words, in the body's colour a step down from the name: read
  // after it, and plainly not a control now that nothing here is.
  note: { color: colors.textSecondary, ...type.meta, lineHeight: 20 },
});
