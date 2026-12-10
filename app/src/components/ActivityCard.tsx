// One thing somebody did with a collection, as a card.
//
// ── what it is for (owner, 17 Nov 2026) ──
//
// The plan (`docs/collection-feed-plan.md`): a person's
// page, and later the community's collections, become a feed whose unit
// is the collection — one card a collection, never one a like — with a
// line over it saying why it is here: "Trang created a collection",
// later "Minh and 2 friends liked this". Everything social in the app is
// to hang on a collection or a place, and this card is the hook.
//
// So the card knows nothing about people's pages. It is handed who, what
// they did, when, and the collection, and it draws them. The first
// screen to use it has one reason to give ("created a collection"); the
// reason is a string so the second screen brings its own.
//
// ── what it draws ──
//
// The reason: a small face, the name in bold with what they did after
// it, and when, under it in the quiet type.
// The collection: its photograph the card's full width, then its title,
// how much is on it, and two lines of its description when it has one —
// a feed is read, and a grid's tile had no room to say what a list is.
// The heart: the collection's own like, the one the shelf and the list's
// own screen flip (`catalog.toggleLike`). Liking the card is liking the
// collection; there is nothing else here to like, and no second tally.
//
// The photograph and the words are one press, into the collection. The
// heart is its own.
//
// ── the mark (owner, 17 Nov 2026) ──
//
// After the time, when the collection is not for everybody: a padlock on
// a private one, two heads and a number on one shared with friends, two
// heads and "Shared with you" on one lent to the reader. A person's page
// began to hold such collections that day (`person.listsOn`), and the
// owner's condition for it was that each says so on its face — a page of
// your own private lists with nothing to tell them from the public ones
// reads as a page everybody sees. The glyphs are the list's own
// (`shares.SEEN_GLYPH`), at the size its byline draws them. A glyph with
// no word where the page is your own, as that byline is; the caller
// decides, and hands the word VoiceOver says either way.
//
// A collection nobody may like — a private one — shows the likes it
// kept from being public as a figure in the heart's place: the outline
// in the quiet grey, the number, and nothing to press, as its own page
// draws them. With none kept it ends in the card's own padding.
//
// ── somebody's own words first (owner, 28 Nov 2026) ──
//
// A visit's note was the card's last line: 14pt in the secondary ink,
// under the photograph, the place's 17pt name and its kind, held to two
// lines with an ellipsis and nothing to open the rest. It is the one thing
// on the card that is found nowhere else — the picture and the name are
// the place's own page — and it read as a caption to them. A card handed
// `lead` draws it under the head, before the picture.
//
// The same morning the place went to a row under the picture, and the
// head said "checked in at <place>" so the words had somewhere to stand.
// On a phone (owner's recording, 28 Nov 2026) the head ran to three lines
// on a long name, the name was said twice, and a column of visits mixed
// two orders — words, picture, row; and picture, name — so the eye looked
// for the place in a new spot on every card. So a visit's card has one
// order whether it has words or not (`placeRow`): who, the words if any,
// the place as a row — a pin, the name at 15 on one line, the kind and
// city, the › — and then the picture. A collection's card keeps its own.
//
// ── a visit's own photos (K4 of `docs/checkin-photos-plan.md`) ──
//
// A visit with photos wears its first in the cover's place (`photo`),
// and the picture is then its own press, into the photos, full screen;
// the words under it stay the press into the place. Two presses on one
// card, one above the other, rather than one nested in the other: a
// press inside a press is the inner one's on a phone and a warning on
// the web, and the line between them is the picture's own edge.
//
// More than one: they page across, on the card, as a place's hero does
// (owner, 25 Nov 2026) — the same paging (`PhotoCarousel`) and the same
// dots at their top (`PageCount`), so a swipe on a card does
// what a swipe on a picture does everywhere else in the app. A press on
// any of them opens the viewer on that one.
//
// The first two are drawn and the third waits for a swipe onto the
// second: a column of visits is a column of cards, and a third picture
// on each, drawn for a reader who never swipes, is the weight that
// would be. The next one is always ready before it is reached. Each is a
// check-in photo of about 150–200 KB (`lib/guide`'s shrink), so a card
// costs at most two of those until it is swiped.

import React, { useState } from 'react';
import type Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import LikeHeart from './LikeHeart';
import { CopyGlyph } from './CopyGlyph';
import { Glyph, ICON, type GlyphName } from './ui/glyph';
import { PressableScale } from './ui/controls';
import { CONTROL_H } from './ui/layout';
import PhotoCarousel, { type PageSize } from './PhotoCarousel';
import { Avatar, Card } from './ui/surfaces';
import EditInvite from './EditInvite';
import { useI18n } from '../lib/i18n';
import type { Preview } from '../lib/comments';
import { likesWorthShowing } from '../lib/likes';
import { colors, font, space, type } from '../theme';

/** The face beside the reason: a line of the reason and a line of the
 *  time is 20 + 17, and the face is their height. */
const FACE = 36;
/** Who can see a collection that is not for everybody — see the note
 *  on the mark above. */
export type ActivityMark = {
  icon: keyof typeof Ionicons.glyphMap;
  /** Drawn after the glyph; absent where the glyph says it alone. */
  text?: string;
  /** What VoiceOver says for the mark. */
  label: string;
};

/** The photograph: 16:9 of a 349pt card is 196; 168 keeps the title and
 *  the heart of the first card on a 393 × 852 screen with a head above
 *  it (drawn to scale, not measured on a phone). */
const PHOTO_H = 168;
/** The figure a private list kept, at the size the heart is drawn at
 *  (`LikeHeart`, the `card` tone). */
const HEART = ICON.action;
/** The mark's glyph: 13, a cap's height beside the time's 13pt type. */
const MARK = ICON.meta;

/** The copy button's part on a card: how many people copied the list,
 *  whether the reader has a copy, what VoiceOver says, and the press. */
export type CardCopy = { n: number; have: boolean; label: string; onPress: () => void };

/** The copy button in the foot, drawn as the comments are; a tick in the
 *  front sheet once the reader has a copy (`CopyGlyph`, where the states
 *  and what they replaced are written). */
function CopyFoot({ copy }: { copy: CardCopy }) {
  return (
    <PressableScale
      onPress={copy.onPress}
      haptic="selection"
      scaleTo={0.82}
      contentStyle={s.heart}
      hitSlop={{ top: 12, bottom: 12, left: 16, right: 16 }}
      accessibilityRole="button"
      accessibilityLabel={copy.label}
      testID="activity-copy"
    >
      <CopyGlyph have={copy.have} size={HEART} color={colors.textSecondary} />
      {copy.n > 0 ? <Text style={s.count} testID="activity-copy-count">{copy.n}</Text> : null}
    </PressableScale>
  );
}

/** A visit's own photos in the cover's place: each one's link and the
 *  key it is cached under (the photo's id — the link changes hourly),
 *  and the press that opens them, on the one pressed. */
export type CardPhoto = { pages: readonly { uri: string; cacheKey: string }[]; onPress: (i: number) => void };

/** The line that asks for a description — see `invite` below. */
export type CardInvite = { onPress: () => void; ask: string };

export default function ActivityCard({
  face, who, did, didGlyph, when, mark, lead, title, uri, bare, photo, meta, desc, invite, under, placeRow, liked, likes, onOpen, onHeart, comments, onComments, commentsOff, copy, onMore, goes, testID,
}: {
  /** Whose face, as `Avatar` takes it. */
  face?: string | null;
  /** Their name, and what they did, as the rest of the sentence — with
   *  its own leading space where the language wants one. */
  who: string;
  did: string;
  /** A glyph after the sentence that says what kind of thing this is, at
   *  a glance and in any language: a check-in's pin (owner, 26 Nov 2026 —
   *  a visit and a new collection read alike in a column of cards). After
   *  the words, not before them: Japanese puts the verb after the name
   *  with no space, and a pin between them would split さん from が. */
  didGlyph?: GlyphName;
  /** How long ago, already in words; absent when nothing says. */
  when?: string;
  /** Who can see it, when that is not everybody. */
  mark?: ActivityMark | null;
  /** Somebody's own words, drawn under the head and before the picture —
   *  see the header. Outside the card's press: a control of its own (a
   *  read-more, the owner's pencil) is never inside another. */
  lead?: React.ReactNode;
  title: string;
  uri?: string;
  /** No picture under the place's row at all — neither `uri` nor the
   *  tint that stands for a missing one. A visit whose words carry its
   *  picture already (a video's cover, `NoteVideoCard`). `photo` still wins:
   *  a visit's own photographs are never left out. `placeRow` only. */
  bare?: boolean;
  /** Drawn instead of `uri`, as its own press — see the header. */
  photo?: CardPhoto;
  meta: string;
  desc?: string | null;
  /** The card is about something of the reader's own that has no
   *  description yet: the line that asks for one, in `ask`'s words, in
   *  the description's place (owner, 29 Nov 2026 — an empty visit asked
   *  and an empty list did not). With a description there is nothing
   *  here but the words; editing them is in the ⋯ (`EditInvite`, which
   *  has why). Inside the card's press; React Native gives the press to
   *  the inner one. */
  invite?: CardInvite;
  /** Drawn under the words, in the description's place, by a card whose
   *  last line is a control of its own — a visit's note on its owner's
   *  page, which a press edits (`VisitNote`). Inside the card's press,
   *  and React Native gives the press to the inner one. */
  under?: React.ReactNode;
  /** The place as a row, before the picture — see the header. Nothing
   *  is drawn under it: `under` and `desc` belong to the other order. */
  placeRow?: boolean;
  liked: boolean;
  likes: number;
  onOpen: () => void;
  /** Absent on a collection nobody may like — then no heart is drawn. */
  onHeart?: () => void;
  /** What the thread holds, when anything. Only the count is drawn
   *  (owner, 18 Nov 2026): for a day the two newest stood under the foot
   *  as well, a line each, and on a phone they read as two stray words
   *  — "trang Thanks" — that made one card taller than its neighbours
   *  and said nothing the bubble's figure had not. The thread is a press
   *  away. Absent for a thread with nothing in it, which draws the way
   *  in and no figure. */
  comments?: Pick<Preview, 'n'>;
  /** Opens the thread. Absent where there is none to open — the switch
   *  off, or a collection that is not public — and then nothing about
   *  comments is drawn at all. Only ever handed in beside `onHeart`: a
   *  thread and a heart are both a public collection's. */
  onComments?: () => void;
  /** The thread is closed and has nothing in it: the bubble is drawn
   *  dimmed and opens nothing — there is nothing to read and nothing may
   *  be written. (A closed thread with comments still opens.) */
  commentsOff?: boolean;
  /** The copy button, after the comments (owner, 20 Nov 2026) —
   *  `components/CopyCount`. Only beside `onHeart`, as the comments are:
   *  a public collection's. */
  copy?: CardCopy;
  /** The card's ⋯, at the head's end: what can be done about the thing
   *  (a check-in's report, 25 Nov 2026). `label` is what VoiceOver says.
   *  Absent, the head is the face and the words to its edge. */
  onMore?: { onPress: () => void; label: string };
  /** A › after the title: the press goes somewhere else — a check-in's
   *  card opens its place, which nothing about a visit otherwise says
   *  (owner, 26 Nov 2026). Absent, the title stands alone. */
  goes?: boolean;
  testID?: string;
}) {
  const { t } = useI18n();
  const n = comments?.n ?? 0;
  return (
    <Card testID={testID}>
      <View style={s.head}>
        <Avatar url={face} size={FACE} />
        <View style={s.headWords}>
          <Text style={s.line} numberOfLines={2} testID="activity-line">
            <Text style={s.who}>{who}</Text>{did}
            {didGlyph ? <>{' '}<Glyph name={didGlyph} size={MARK} color={colors.textTertiary} testID="activity-did-glyph" /></> : null}
          </Text>
          <View style={s.under}>
            {when ? <Text style={s.when} numberOfLines={1} testID="activity-when">{when}</Text> : null}
            {mark ? (
              <View style={s.mark} accessible accessibilityLabel={mark.label} testID="activity-mark">
                {when ? <Text style={s.when}>·</Text> : null}
                <Glyph name={mark.icon} size={MARK} color={colors.textTertiary} />
                {mark.text ? <Text style={s.when} numberOfLines={1}>{mark.text}</Text> : null}
              </View>
            ) : null}
          </View>
        </View>
        {/* The comment row's ⋯ (`CommentRow`), for its reason: quiet ink,
            because it is on every card of somebody else's and a column of
            them at full ink would be louder than the names; 44 to the
            thumb by its slop, the glyph's 18 and 13 a side. */}
        {onMore ? (
          <PressableScale
            onPress={onMore.onPress}
            haptic="selection"
            hitSlop={{ top: 13, bottom: 13, left: 13, right: 13 }}
            accessibilityRole="button"
            accessibilityLabel={onMore.label}
            testID="activity-more"
          >
            <Glyph name="ellipsis-horizontal" size={ICON.action} color={colors.textTertiary} />
          </PressableScale>
        ) : null}
      </View>
      {lead ? <View style={s.lead} testID="activity-lead">{lead}</View> : null}
      {placeRow ? (
        <PlaceFirst title={title} meta={meta} uri={uri} bare={bare} photo={photo} onOpen={onOpen} />
      ) : (
        <>
          {photo ? <PhotoPress photo={photo} /> : null}
          <PressableScale
            onPress={onOpen}
            haptic="selection"
            scaleTo={0.985}
            accessibilityRole="button"
            accessibilityLabel={[title, meta].join(', ')}
            testID="activity-open"
          >
            {photo ? null : <Cover uri={uri} />}
            <Words title={title} meta={meta} desc={desc} under={under} goes={goes} invite={invite} />
          </PressableScale>
        </>
      )}
      {onHeart ? (
        <View style={s.foot}>
          {onComments || commentsOff ? (
            <PressableScale
              onPress={commentsOff ? undefined : onComments}
              disabled={commentsOff}
              haptic="selection"
              scaleTo={0.82}
              // Dimmed, not gone — `CommentRow` has the reason.
              contentStyle={commentsOff ? [s.heart, s.off] : s.heart}
              hitSlop={{ top: 12, bottom: 12, left: 16, right: 16 }}
              accessibilityRole="button"
              accessibilityLabel={n === 1
                ? t('1 comment', '1 bình luận', 'コメント1件', '1 条评论', '1 條評論')
                : n > 1
                  ? t(`${n} comments`, `${n} bình luận`, `コメント${n}件`, `${n} 条评论`, `${n} 條評論`)
                  : t('Comments', 'Bình luận', 'コメント', '评论', '評論')}
              testID="activity-comments"
            >
              <Glyph name="chatbubble-outline" size={HEART} color={colors.textSecondary} />
              {n > 0 ? <Text style={s.count} testID="activity-comments-count">{n}</Text> : null}
            </PressableScale>
          ) : null}
          {copy ? <CopyFoot copy={copy} /> : null}
          <LikeHeart
            liked={liked}
            count={likes}
            onPress={onHeart}
            contentStyle={s.heart}
            countStyle={s.count}
            hitSlop={{ top: 12, bottom: 12, left: 16, right: 16 }}
            testID="activity-heart"
            countTestID="activity-likes"
          />
        </View>
      ) : likesWorthShowing(likes) ? (
        <View
          style={[s.foot, s.heart]}
          accessible
          accessibilityLabel={likes === 1
            ? t('1 like', '1 lượt thích', '1件のいいね', '1 个赞', '1 個讚')
            : t(`${likes} likes`, `${likes} lượt thích`, `${likes}件のいいね`, `${likes} 个赞`, `${likes} 個讚`)}
          testID="activity-likes-kept"
        >
          <Glyph name="heart-outline" size={HEART} color={colors.textTertiary} />
          <Text style={[s.count, s.kept]}>{likes}</Text>
        </View>
      ) : <View style={s.noFoot} testID="activity-no-heart" />}
    </Card>
  );
}

function PhotoPress({ photo }: { photo: CardPhoto }) {
  const { t } = useI18n();
  const [page, setPage] = useState(0);
  const n = photo.pages.length;
  const picture = (p: CardPhoto['pages'][number], i: number, size?: PageSize) => (
    <PressableScale
      key={p.cacheKey}
      onPress={() => photo.onPress(i)}
      haptic="selection"
      scaleTo={0.985}
      accessibilityRole="button"
      accessibilityLabel={n > 1
        ? t(`Photo ${i + 1} of ${n}`, `Ảnh ${i + 1}/${n}`, `写真 ${i + 1}/${n}`, `第 ${i + 1} 张照片，共 ${n} 张`, `第 ${i + 1} 張照片，共 ${n} 張`)
        : t('Photo', 'Ảnh', '写真', '照片', '照片')}
      testID="activity-photo"
    >
      {/* Drawn up to the page after the one on screen — see the header. */}
      {i <= page + 1
        ? <Image source={{ uri: p.uri, cacheKey: p.cacheKey }} style={size ?? s.photo} contentFit="cover" transition={160} cachePolicy="memory-disk" />
        : <View style={[size, s.tint]} testID="activity-photo-later" />}
    </PressableScale>
  );
  if (n === 1) return picture(photo.pages[0], 0);
  return (
    <PhotoCarousel
      pages={photo.pages}
      page={page}
      onPage={setPage}
      height={PHOTO_H}
      attributionOf={() => null}
      renderPage={(p, i, size) => picture(p, i, size)}
      testID="activity-photos"
    />
  );
}

/** The words under the picture: the title, a › when the press goes
 *  elsewhere, the meta line, the description and whatever is drawn under. */
function Words({ title, meta, desc, under, goes, invite }: {
  title: string; meta: string; desc?: string | null; under?: React.ReactNode; goes?: boolean; invite?: CardInvite;
}) {
  return (
    <View style={s.words}>
      {goes ? (
        <View style={s.goes}>
          <Text style={[s.title, s.goesTitle]} numberOfLines={2}>{title}</Text>
          <Glyph name="chevron-forward" size={MARK} color={colors.textTertiary} testID="activity-goes" />
        </View>
      ) : <Text style={s.title} numberOfLines={2}>{title}</Text>}
      <Text style={s.meta} numberOfLines={1}>{meta}</Text>
      {desc ? <Text style={s.desc} numberOfLines={2} testID="activity-desc">{desc}</Text>
        : invite ? <EditInvite ask={invite.ask} onEdit={invite.onPress} testID="activity-desc-add" /> : null}
      {under}
    </View>
  );
}

/** The picture a card wears when it has no photos of its own: the
 *  cover, or the accent's tint where there is none. */
function Cover({ uri }: { uri?: string }) {
  return uri
    // `memory-disk`, where `expo-image` defaults to `disk`: a feed
    // prefetches the covers it is about to draw into memory, and a card
    // must read from where they were put (`Avatar` has the same reason).
    ? <Image source={{ uri }} style={s.photo} contentFit="cover" transition={160} cachePolicy="memory-disk" />
    : <View style={[s.photo, s.tint]} testID="activity-tint" />;
}

/**
 * The place as a row, then the picture (owner, 28 Nov 2026): who, what
 * they said, where, then what it looked like — one order for every
 * visit, with words or without. The row is the press into the place;
 * the place's cover under it is the same press, silent to a screen
 * reader, which has already heard the row. A visit's own photos are
 * their own press, as everywhere.
 */
function PlaceFirst({ title, meta, uri, bare, photo, onOpen }: {
  title: string; meta: string; uri?: string; bare?: boolean; photo?: CardPhoto; onOpen: () => void;
}) {
  return (
    <>
      <PressableScale
        onPress={onOpen}
        haptic="selection"
        scaleTo={0.985}
        accessibilityRole="button"
        accessibilityLabel={[title, meta].join(', ')}
        style={s.placeRowWrap}
        testID="activity-open"
      >
        <View style={s.placeRow} testID="activity-place-row">
          <Glyph name="location-outline" size={ICON.action} color={colors.textSecondary} />
          <View style={s.placeWords}>
            <Text style={s.placeName} numberOfLines={1}>{title}</Text>
            <Text style={s.meta} numberOfLines={1}>{meta}</Text>
          </View>
          <Glyph name="chevron-forward" size={MARK} color={colors.textTertiary} testID="activity-goes" />
        </View>
      </PressableScale>
      {photo ? <PhotoPress photo={photo} /> : bare ? null : (
        <PressableScale onPress={onOpen} scaleTo={0.985} accessible={false} importantForAccessibility="no-hide-descendants" testID="activity-cover">
          <Cover uri={uri} />
        </PressableScale>
      )}
    </>
  );
}

const s = StyleSheet.create({
  off: { opacity: 0.35 },
  // Under the head's 12, the words at the card's edge, 12 to the picture.
  lead: { paddingHorizontal: space.cardPadding, paddingBottom: 12 },
  // The row stands between the words and the picture, 12 to the picture.
  placeRowWrap: { paddingHorizontal: space.cardPadding, paddingBottom: 12 },
  // A hairline box, as a place's row is in a list: something to press,
  // where the plain words above were something to read.
  // The tall step of the button scale (`CONTROL_H`, 52): the name's 20
  // and the meta's 18 with 7 above and below, where padding of its own
  // stood at 54.
  placeRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: CONTROL_H, paddingHorizontal: 10,
    borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderGlass,
  },
  placeWords: { flex: 1, minWidth: 0 },
  placeName: { color: colors.text, fontSize: 15, lineHeight: 20, fontWeight: font.semibold },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: space.cardPadding, paddingBottom: 12 },
  headWords: { flex: 1 },
  line: { color: colors.textSecondary, fontSize: 15, lineHeight: 20 },
  who: { color: colors.text, fontWeight: font.semibold },
  when: { color: colors.textTertiary, fontSize: 13, lineHeight: 17 },
  // The time and the mark on one line; the mark's dot, glyph and word 4
  // apart, as the collection's byline sets its own.
  under: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  mark: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  kept: { color: colors.textTertiary },
  // Where the heart's row would be: the card's padding under its words.
  noFoot: { height: space.cardPadding },
  photo: { width: '100%', height: PHOTO_H },
  // The accent's tint: a collection with no photograph to wear.
  tint: { backgroundColor: colors.accentSoft },
  words: { paddingHorizontal: space.cardPadding, paddingTop: 12, gap: 4 },
  title: { color: colors.text, fontSize: 17, fontWeight: font.semibold, lineHeight: 22 },
  goes: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  goesTitle: { flexShrink: 1 },
  meta: { color: colors.textTertiary, fontSize: 13, lineHeight: 18 },
  desc: { color: colors.textSecondary, ...type.meta, lineHeight: 20, marginTop: 2 },
  // The heart's row: 44 tall, its marks at the row's end (owner, 10 Dec
  // 2026). They stood at the words' edge, at the start; that day the
  // heart of a collection's own card and of a place's review went to the
  // end of their rows, and a card in a feed that kept its heart at the
  // start would have been the one place in the app it was. The heart is
  // the last of them, at the card's edge, as on those rows: comments,
  // copy, heart.
  // 18 between the heart and the bubble: with each one's 6 to its own
  // figure, the two read as two things and not as one row of four.
  foot: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 18,
    minHeight: 44, paddingHorizontal: space.cardPadding,
  },
  heart: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  count: { color: colors.textSecondary, fontSize: 14, fontWeight: font.medium, fontVariant: ['tabular-nums'] },
});
