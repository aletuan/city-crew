// A visit on a person's page: the place, as a card (owner, 24 Nov 2026).
//
// ── a place card, not a line on a collection's ──
//
// `docs/collection-feed-plan.md` first had a visit as a reason a
// *collection* surfaced ("Dương checked in at a place in this list").
// The owner, designing this: a visit is something done to a place; a
// place need not be in any list and may be in five; nothing ties the two.
// So the card is the place — its picture, its name, its kind and city —
// under the same line of "who did what, when" a list's card has, and it
// is the same card (`ActivityCard`): one column of things a person did
// should not be drawn two ways.
//
// ── what a friend sees, and what you see ──
//
// A friend: the visits you answered "Friends" for, by day ("yesterday",
// never an hour — the server does not send one), with your note as the
// card's two lines, and a heart.
//
// You, on your own page: every visit, each marked with who sees it — the
// padlock or the two heads, as a list's card is — and the note as a
// control (`VisitNote`): a press edits it, and a visit without one asks
// for it in the pencil's italic. A private visit has no heart: nobody
// else can see it to give one (the server refuses one too).
//
// The newest visit at each place, not every visit (`person_checkins`).
//
// ── the words before the picture (owner, 28 Nov 2026) ──
//
// A visit with a note leads with it (`ActivityCard` › `lead`): a friend's
// at 16pt in the page's ink, four lines and a "Read more" (`MoreText`);
// your own exactly the same (owner, 29 Nov 2026). Until then yours was a
// control: one press on the note edited it, a pencil after it said so,
// and for a few hours "Edit" in words. But a note of 280 characters is
// seven lines here and yours was cut at four with no read-more, so its
// own writer could read it whole only by opening the sheet that edits
// it — while a friend had "Read more". Words are read where they stand
// and Edit is in the ⋯, the first row of it; `EditInvite` has what other
// apps do and what was drawn. The line that asks for a note where there
// is none is still `VisitNote`'s.
// Every visit's card is then in one order, words or none — who, the
// words, the place as a row, the picture (`placeRow`, where the head
// naming the place, tried the same morning, is written up).
//
// The ask for a note stands on your newest visit without one, and only
// there (owner, 28 Nov 2026). On every such card it was eight times in a
// row on a phone, and a line said eight times is read as none. The rest
// are written to from the ⋯ (Edit check-in), as they were.
//
// ── the heart, before the server has heard ──
//
// Flipped here on the press and written behind it, as a list's is
// (`lib/likes`): a heart that waits for a round trip reads as a missed
// tap. A refusal puts it back and says nothing — the likeliest refusal
// is a visit made private a moment ago, and the next read drops the
// card.
//
// ── a visit's own photos (K4 of `docs/checkin-photos-plan.md`) ──
//
// Behind `checkin_photos`. They wear the card's picture in place of the
// place's cover, paging across when there are more than one
// (`ActivityCard`); a press on one opens all of them full screen, on it
// (`PhotoViewer`), and the words stay the press into the place. Links
// for the whole column are asked for at once (`useSignedPhotos`); until
// they come, and for a visit with none, the card is the place's as it
// was. The viewer is a `Modal` of its own: the page has none to draw it
// in, as the photo sheet does.
//
// ── a report ──
//
// Of the visit, whole, from the ⋯ on somebody else's card (owner, 25 Nov
// 2026): its note and photos are one post to the reader, as a collection
// is reported whole (`20261126090000_checkin_report.sql` has what that
// was weighed against). The viewer's flag that reported one photo (K5)
// is gone — one way to report a visit, and it is on the card. Your own
// visits have no ⋯: they are yours to edit or take back.
//
// The ⋯ is on your own cards too (owner, 26 Nov 2026), in the same place
// with your own things in it: Edit check-in — the note, the photos, who
// sees it — See the place, and Remove this visit. A reader had two presses on the card and
// nothing to say which was which; the ⋯ names both, and the › after the
// place's name says the one that is left on the card.
//
// What the desk took down is said on your own card: a hidden visit wears
// "Hidden by City Crew" for its mark, a hidden note a line under it.
// Nobody else is sent either (`person_checkins`).
//
// ── while the page is searched ──
//
// No visits. The search is of a person's *collections* and the places in
// them (`person/Find`), and its empty card says so; a visit matching by
// its place's name would be a second kind of answer in a list that
// explains itself as one.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, StyleSheet, Text } from 'react-native';
import ActivityCard, { type ActivityMark } from '../../components/ActivityCard';
import MoreText from '../../components/MoreText';
import { NoteVideoCard } from '../../components/NoteVideo';
import CheckinSheet from '../../components/CheckinSheet';
import PersonSheet from '../../components/PersonSheet';
import PhotoViewer from '../../components/PhotoViewer';
import { useReport } from '../../components/reportFlow';
import { useSignedPhotos } from '../../components/useSignedPhotos';
import VisitNote from '../../components/VisitNote';
import { fireHaptic } from '../../components/ui';
import { dayLabel } from '../../lib/ago';
import { categoryLabel } from '../../lib/categories';
import { AUDIENCE_ON, type PersonCheckin } from '../../lib/checkin';
import { useMyCheckins } from '../../lib/checkins';
import { useRemoveCheckin } from '../../lib/useRemoveCheckin';
import { useCityList } from '../../lib/city';
import { cityShortById } from '../../lib/cityName';
import { fetchPersonCheckins, likeCheckin, usePersistedFetch, type Fetch, type FriendProfile } from '../../lib/data';
import { CACHE_CATALOG, cacheKey } from '../../lib/data/cache';
import { atHandle } from '../../lib/handle';
import { useI18n } from '../../lib/i18n';
import { localized } from '../../lib/localized';
import { noteParts, videoIn } from '../../lib/noteVideo';
import { SEEN_GLYPH } from '../../lib/shares';
import { useFlag, useFlagsReady } from '../../lib/useFlag';
import { colors } from '../../theme';

const NONE: PersonCheckin[] = [];

/**
 * How long the column waits for the visits before drawing without them.
 *
 * 1200ms: chosen, not measured on a phone. A cached page answers in the
 * time it takes to read storage, well inside it; the function itself
 * answered in about 300ms from this desk. Past a second a blank column
 * reads as a page that is broken rather than one that is loading.
 */
export const HOLD_MS = 1200;

/**
 * The visits on `person`'s page for the reader `me`, their cards, and
 * the sheet a note of your own is edited in.
 *
 * Nothing is asked for a guest (the read is for somebody signed in), nor
 * with check-ins switched off (`place_checkin`, the pill's own flag). The
 * page leaves them out while it is searched — see the header.
 */
export function useVisitCards({ me, person, onPlace }: {
  me: string | null;
  person: FriendProfile | null;
  onPlace: (slug: string) => void;
}): {
  /** The visits to draw — none while the page is searched. */
  visits: (searching: boolean) => PersonCheckin[];
  /** The column should wait for the visits — never while searching,
   *  which draws none. */
  holding: (searching: boolean) => boolean;
  card: (v: PersonCheckin) => React.ReactElement;
  sheet: React.ReactElement;
  /** The read itself, for the page's pull to refresh. */
  read: Fetch<PersonCheckin[]>;
} {
  const { t, lang } = useI18n();
  const { cities } = useCityList();
  const on = useFlag('place_checkin');
  const mine = useMyCheckins();
  // Taken back from your own card's ⋯ as from the Check-ins list's, by
  // the same hook and its rule: no "are you sure" after a second step.
  const removeVisit = useRemoveCheckin(mine.reload);
  const personId = person?.id ?? null;
  const own = !!me && personId === me;

  // Asked again when your own visits were — a check-in made, a note
  // written, on any screen — which is the one way your own page's cards
  // change under it. Somebody else's page is read as it opens.
  const stamp = own ? mine.loadedAt : null;
  const fetcher = useCallback(
    () => (on && me && personId ? fetchPersonCheckins(personId) : Promise.resolve(NONE)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [on, me, personId, stamp],
  );
  // Kept between launches, per reader and per page, as your own visits
  // are (`lib/checkins`): a page opened before draws its visits from the
  // last answer while this one is on its way.
  const asks = on && !!me && !!personId;
  const read = usePersistedFetch(
    CACHE_CATALOG && asks ? cacheKey('personvisits', personId as string, me) : null, fetcher, NONE,
  );

  // The column waits for the visits, briefly (owner, 24 Nov 2026, the
  // evening of the day the cards shipped). The lists are in memory and
  // draw on the first frame; the visits are a read, and landed a moment
  // later among them — the newest visit pushing every list down, a page
  // that looked loaded twice. So nothing of the column is drawn until
  // the visits have answered, from the cache or the network, or failed.
  //
  // `HOLD_MS` at most: past that the lists are drawn without them, and
  // the visits join when they come. A reader on a train must not be shown
  // a spinner over lists the phone already has.
  //
  // And while the switches are not known yet (owner, 25 Nov 2026): as the
  // app opens, `place_checkin` is as shipped — off — until the last
  // answer is put back or the table's arrives (`lib/flagsSync`), and a
  // column drawn then took its visits in at the top a moment later. So
  // not knowing whether to ask is waited out too, within the same
  // `HOLD_MS`, counted from the first of the two.
  const ready = useFlagsReady();
  const unsure = !ready && !!me && !!personId;
  const waits = asks || unsure;
  const [waited, setWaited] = useState<string | null>(null);
  useEffect(() => {
    if (!waits) return undefined;
    const t0 = setTimeout(() => setWaited(personId), HOLD_MS);
    return () => clearTimeout(t0);
  }, [waits, personId]);
  const holding = waits && (unsure || !read.loaded) && waited !== personId;

  // The reader's presses since the read, by visit: true set, false
  // taken back. Laid over what the server said.
  const [pressed, setPressed] = useState<Record<string, boolean>>({});
  const heart = (v: PersonCheckin) => {
    const was = pressed[v.id] ?? v.liked;
    fireHaptic('light');
    setPressed((p) => ({ ...p, [v.id]: !was }));
    likeCheckin(v.id, !was).catch(() => setPressed((p) => ({ ...p, [v.id]: was })));
  };

  const { photosOn, videoOn } = useVisitFlags();
  const all = useMemo(() => read.data.flatMap((v) => v.photos ?? []), [read.data]);
  const linkOf = useSignedPhotos(all, photosOn);
  /** The photos of `v` that have a link to draw, in order. */
  const shown = (v: PersonCheckin) => (v.photos ?? []).flatMap((ph) => {
    const uri = linkOf(ph);
    return uri ? [{ ph, uri }] : [];
  });
  const [viewing, setViewing] = useState<{ v: PersonCheckin; at: number } | null>(null);
  const { report, canReport, node: reportSheet } = useReport();
  const [menuFor, setMenuFor] = useState<PersonCheckin | null>(null);

  const [noteFor, setNoteFor] = useState<PersonCheckin | null>(null);
  const nameOf = (v: PersonCheckin) => localized(v.place, 'name', lang);
  // The newest of your visits with no note: the one card that asks for one.
  // The read is newest first (`person_checkins`).
  const askOn = own ? read.data.find((v) => !v.note)?.id : undefined;

  const card = (v: PersonCheckin) => {
    const liked = pressed[v.id] ?? v.liked;
    const shared = !own || (v.audience != null && v.audience !== 'private');
    const kind = v.place.categories[0];
    const pics = shown(v);
    const name = nameOf(v);
    // What leads the card: a note, yours or a friend's; on your newest
    // visit without one, the ask for one.
    const said = v.note
      ? <Said note={v.note} />
      : own && v.id === askOn ? <VisitNote note={null} onEdit={() => setNoteFor(v)} /> : null;
    const taken = own && v.note_hidden ? (
      <Text style={s.taken} testID="person-visit-note-hidden">
        {t('City Crew hid this note from others.', 'City Crew đã ẩn ghi chú này với người khác.', 'このメモは City Crew により他の人から非表示になりました。', 'City Crew 已对他人隐藏此备注。', 'City Crew 已對他人隱藏此備註。')}
      </Text>
    ) : null;
    return (
      <ActivityCard
        key={v.id}
        testID="person-visit"
        // Never without a person: there are no visits to draw without one.
        face={(person as FriendProfile).avatar_url}
        who={(person as FriendProfile).full_name || atHandle((person as FriendProfile).handle)}
        did={t(' checked in', ' đã check-in', 'さんがチェックイン', ' 打卡了', ' 打卡了')}
        didGlyph="location-outline"
        when={dayLabel(v.day, new Date(), lang, t)}
        // Anybody else is told Public when it is and nothing for Friends
        // (`person_checkins`), so a card on somebody else's page wears
        // the friends' mark unless it says otherwise.
        mark={markOf(v, shared, t)}
        lead={said ? <>{said}{taken}</> : undefined}
        placeRow
        title={name}
        {...pictureOf(v, photosOn, videoOn)}
        photo={pics.length > 0 ? {
          pages: pics.map(({ ph, uri }) => ({ uri, cacheKey: ph.id })),
          onPress: (at) => setViewing({ v, at }),
        } : undefined}
        meta={[kind ? categoryLabel(kind, t) : null, cityShortById(cities, v.city_id, t)].filter(Boolean).join(' · ')}
        // Your own is refused by `canReport` (`reportable`): yours to edit or
        // take back, not to report.
        onMore={own || canReport({ kind: 'checkin', id: v.id, ownerId: personId }) ? {
          onPress: () => setMenuFor(v),
          label: t('More about this check-in', 'Thêm về lần check-in này', 'このチェックインのその他', '关于此打卡的更多操作', '關於此打卡的更多操作'),
        } : undefined}
        liked={liked}
        // The server's count, moved by the reader's own press and no
        // further: one heart is the most a press can change it by.
        likes={v.likes + (liked === v.liked ? 0 : liked ? 1 : -1)}
        onOpen={() => onPlace(v.place_slug)}
        goes
        onHeart={shared ? () => heart(v) : undefined}
      />
    );
  };

  const viewed = viewing ? shown(viewing.v) : [];
  const viewer = (
    <Modal visible={viewed.length > 0} transparent animationType="fade" onRequestClose={() => setViewing(null)} statusBarTranslucent>
      {viewing ? (
        <PhotoViewer
          photos={viewed.map(({ ph, uri }) => ({ id: ph.id, photo_uri: uri, cacheKey: ph.id }))}
          index={Math.min(viewing.at, viewed.length - 1)}
          onIndex={(at) => setViewing({ ...viewing, at })}
          onClose={() => setViewing(null)}
        />
      ) : null}
    </Modal>
  );

  const sheet = (
    <>
      <CheckinSheet
        visit={noteFor ? {
          id: noteFor.id, name: nameOf(noteFor), cover: noteFor.place.cover,
          // The day at local noon: the sheet writes a date from this, and a
          // bare `YYYY-MM-DD` is read as UTC midnight — the day before, west
          // of Greenwich.
          at: `${noteFor.day}T12:00:00`,
          note: noteFor.note, audience: noteFor.audience ?? 'private', fresh: false, photos: noteFor.photos,
        } : null}
        withAudience={AUDIENCE_ON}
        // Saved: your visits are asked again, and this page after them.
        onClose={(saved) => { setNoteFor(null); if (saved) mine.reload(); }}
      />
      {viewer}
      <VisitMenu
        visit={menuFor}
        person={person as FriendProfile | null}
        name={menuFor ? nameOf(menuFor) : ''}
        own={own}
        onEdit={(v) => setNoteFor(v)}
        onPlace={(v) => onPlace(v.place_slug)}
        onRemove={(v) => { void removeVisit(v.id); }}
        onReport={(v) => report({
          kind: 'checkin', id: v.id, ownerId: personId,
          name: nameOf(v), avatarUrl: (person as FriendProfile).avatar_url || undefined,
        })}
        onClose={() => setMenuFor(null)}
      />
      {reportSheet}
    </>
  );

  return {
    visits: (searching) => (searching ? NONE : read.data),
    holding: (searching) => !searching && holding,
    card, sheet, read,
  };
}

type T = (en: string, vi: string, ja: string, zh: string, hant?: string) => string;

/** Why nobody else has this card, said on the card: the mark names the
 *  state in the place's own word (`ReviewBadge`), and this line says
 *  what it means for who sees the visit — without it the owner shows a
 *  friend the page, the friend sees nothing, and the app reads as broken
 *  (the same reasoning as the place card's pill, `PlaceCard`). Under the
 *  note, not instead of it: a note is still theirs to read. */
/** The two switches a visit's card asks. */
function useVisitFlags() {
  return { photosOn: useFlag('checkin_photos'), videoOn: useFlag('checkin_video') };
}

/**
 * The picture under a visit's place row, when it has no photographs of
 * its own to draw there.
 *
 * `uri`: the place's cover — and not while the visit's own photographs
 * are on their way, when the plain ground stands in: the place's cover,
 * then the reader's photo, read as the card changing its mind (owner, 25
 * Nov 2026). Once the link is in, a photo seen before comes off the phone
 * by its id, not the network.
 *
 * `bare`: no picture at all, for a visit that links a video and has no
 * photographs (owner, 3 Dec 2026). The video is its picture — cover or
 * chip, among the words — and the place's cover under it was one
 * thumbnail too many. The place's cover is for a visit with neither.
 */
function pictureOf(v: PersonCheckin, photosOn: boolean, videoOn: boolean): { uri?: string; bare: boolean } {
  const own = (v.photos?.length ?? 0) > 0;
  return {
    uri: photosOn && own ? undefined : v.place.cover ?? undefined,
    bare: videoOn && !own && videoIn(v.note).video !== null,
  };
}

/** A note on a card: the words, and under them the video that was among
 *  them (`lib/noteVideo.ts`). A note that was only a link is the chip
 *  alone. */
function Said({ note }: { note: string }) {
  const parts = noteParts(note, useFlag('checkin_video'));
  return (
    <>
      {parts.words ? <MoreText text={parts.words} style={s.said} testID="person-visit-note" /> : null}
      {parts.video ? <NoteVideoCard video={parts.video} testID="person-visit-video" /> : null}
    </>
  );
}

/** A card's mark: what the desk did, before who sees it — a hidden visit
 *  is seen by nobody but you, whatever it was answered — then a place
 *  still to be reviewed, which hides it the same way. Anybody else is
 *  told Public when it is and nothing for Friends (`person_checkins`),
 *  so a card on somebody else's page wears the friends' mark unless it
 *  says otherwise. */
function markOf(v: PersonCheckin, shared: boolean, t: T): ActivityMark {
  if (v.hidden) {
    const said = t('Hidden by City Crew', 'Đã bị City Crew ẩn', 'City Crew により非表示', '已被 City Crew 隐藏', '已被 City Crew 隱藏');
    return { icon: 'eye-off-outline', label: said, text: said };
  }
  // After the desk's own hand, before the answer: whatever the visit was
  // answered, nobody else is sent one at a place still to be reviewed
  // (`person_checkins`), so "Public" here would be untrue. The word is
  // the place's pill's (`ReviewBadge`) — one state, one name.
  //
  // The mark says it alone (owner, 10 Dec 2026). A line under the note
  // spelled it out — "Only you see this until City Crew approves the
  // place." — and on the device it sat against the photograph like its
  // caption, saying a second time what the mark had said. The sentence
  // is still what VoiceOver reads for the mark, where the hourglass is
  // not seen.
  if (v.pending) {
    const said = t('Pending', 'Chờ duyệt', '審査待ち', '待审核', '待審核');
    const why = t('Only you see this until City Crew approves the place.', 'Chỉ bạn thấy cho tới khi City Crew duyệt địa điểm này.', 'City Crew がこのスポットを承認するまで、あなたにだけ表示されます。', '在 City Crew 审核通过这个地点之前，只有你能看到。', '在 City Crew 審核通過這個地點之前，只有你能看到。');
    return { icon: 'hourglass-outline', label: `${said}. ${why}`, text: said };
  }
  if (v.audience === 'public') return { icon: SEEN_GLYPH.public, label: t('Public', 'Công khai', '公開', '公开', '公開') };
  return shared
    ? { icon: SEEN_GLYPH.friends, label: t('Friends', 'Bạn bè', '友達', '好友', '好友') }
    : { icon: SEEN_GLYPH.private, label: t('Only me', 'Chỉ mình tôi', '自分のみ', '仅自己', '僅自己') };
}

/** The ⋯ on a card: who and which visit, and what can be done with it —
 *  your own edited or its place opened, somebody else's reported. */
function VisitMenu({ visit, person, name, own, onEdit, onPlace, onRemove, onReport, onClose }: {
  visit: PersonCheckin | null;
  person: FriendProfile | null;
  name: string;
  own: boolean;
  onEdit: (v: PersonCheckin) => void;
  onPlace: (v: PersonCheckin) => void;
  onRemove: (v: PersonCheckin) => void;
  onReport: (v: PersonCheckin) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const actions = !visit ? [] : own ? [{
    key: 'edit',
    icon: 'create-outline' as const,
    title: t('Edit check-in', 'Sửa check-in', 'チェックインを編集', '编辑打卡', '編輯打卡'),
    onPress: () => onEdit(visit),
  }, {
    key: 'place',
    icon: 'location-outline' as const,
    title: t('See the place', 'Xem địa điểm', '場所を見る', '查看地点', '檢視地點'),
    onPress: () => onPlace(visit),
  }, {
    // The Check-ins list's words for the same act, and its red.
    key: 'remove',
    icon: 'trash-outline' as const,
    destructive: true,
    title: t('Remove this visit', 'Bỏ lần ghé này', 'この訪問を削除', '删除这次打卡', '刪除這次打卡'),
    onPress: () => onRemove(visit),
  }] : [{
    key: 'report',
    icon: 'flag-outline' as const,
    title: t('Report check-in', 'Báo cáo check-in', 'チェックインを報告', '举报打卡', '舉報打卡'),
    onPress: () => onReport(visit),
  }];
  return (
    <PersonSheet
      visible={visit !== null}
      name={person?.full_name || atHandle(person?.handle ?? '')}
      // Which visit the menu is about: the place, as the card names it.
      meta={visit ? name : undefined}
      avatarUrl={person?.avatar_url || undefined}
      actions={actions}
      onClose={onClose}
    />
  );
}

const s = StyleSheet.create({
  // Under the note, in the byline's quiet ink and size: a fact about the
  // note, not a second note.
  // A friend's words at the card's reading size and in the page's ink — see the header.
  said: { color: colors.text, fontSize: 16, lineHeight: 22 },
  taken: { color: colors.textTertiary, fontSize: 13, lineHeight: 17, marginTop: 2 },
});
