// The video in a check-in's note, as a card draws it (issue #1739;
// owner, 2 Dec 2026). `lib/noteVideo.ts` has what a video in a note is
// and why the note itself is where it is kept.
//
// Three forms, for the two kinds of place a note is read.
//
// **The cover** — the video's own picture, 16:9 across the card, a play
// disc on it and nothing else — on a card that is read in full, once there is a picture to draw (`video-preview` made a copy;
// `useVideoPreview` found its row). The owner chose a thumbnail on 2 Dec
// and there was no source for one; on 3 Dec there was (Microlink, with
// our own copy of what it finds), and he chose this large form over a
// 128×72 row beside the words.
//
// **The chip** — a play disc, the service, the creator — under the words
// on the same cards (a guest's say on a place's page, a visit on a
// person's page) while there is no cover. Either is a control of its own. A press plays
// the video in the app, in the sheet (`VideoSheet`), on a binary that
// has the WebView; on one built before it (`lib/webview.ts`) the press
// opens the video outside — in TikTok where that is installed, in the
// browser where it is not (a universal link: the system decides, the app
// asks for no `LSApplicationQueriesSchemes` entry).
//
// **The mark** — the same words as one quiet line, no frame, no press —
// where the note is a two-line aside on something that is itself the
// press: Explore's shelf, whose card is a fixed height and opens the
// place, and the list of your own visits. A second control in a card
// 150pt wide would be a target nobody could hit without hitting the
// card; the mark says "there is a video here", and the page it leads to
// has the chip.
//
// The chip is what a card draws until there is a cover, and for good
// where there never is one: TikTok itself serves no picture (measured,
// 2–3 Dec 2026 — oEmbed answers without a thumbnail or a title, and the
// video's page carries no `og:image` when a server asks), and the
// service that finds one can fail or have none. Rejected in the cover's
// place: the place's own photograph behind a play mark — a picture that
// is not a frame of the video, captioned as if it were.
//
// Nothing is asked of the service to draw any of them. The creator and
// the id are in the note and the cover is our copy, in our bucket; the
// first request TikTok sees from a reader is the one their press makes — the policy says so, and a test here holds it.

import React, { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../lib/i18n';
import { serviceName, type NoteVideo } from '../lib/noteVideo';
import { loadWebView, type WebViewComponent } from '../lib/webview';
import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { useVideoPreview, type VideoPreview } from '../lib/data';
import { colors, font, onPhoto } from '../theme';
import { PressableScale, Skeleton } from './ui';
import { Glyph, ICON } from './ui/glyph';
import { SECONDARY_CONTROL_H } from './ui/layout';
import VideoSheet from './VideoSheet';

/** The sheet a video plays in, and the press that opens it — or, on a
 *  binary built before the WebView (`lib/webview.ts`), opens the video
 *  outside the app, as the press did before there was a player. */
function usePlayer(video: NoteVideo) {
  const [Player, setPlayer] = useState<WebViewComponent | null>(null);
  const play = async () => {
    const found = await loadWebView();
    if (found) setPlayer(() => found);
    else Linking.openURL(video.url).catch(() => {});
  };
  const sheet = <VideoSheet video={Player ? video : null} WebView={Player} onClose={() => setPlayer(null)} />;
  return { play: () => { void play(); }, sheet };
}

function useSaid(video: NoteVideo) {
  const { t } = useI18n();
  const who = `@${video.creator}`;
  const service = serviceName(video);
  return {
    who, service,
    label: t(`Video by ${who} on ${service}`, `Video của ${who} trên ${service}`, `${who} の ${service} 動画`, `${who} 的 ${service} 视频`, `${who} 的 ${service} 影片`),
  };
}

function Chip({ video, onPress, testID }: { video: NoteVideo; onPress: () => void; testID: string }) {
  const { who, service, label } = useSaid(video);
  return (
    <PressableScale onPress={onPress} scaleTo={0.97} haptic="selection" accessibilityRole="button" accessibilityLabel={label} contentStyle={s.chip} testID={testID}>
      <View style={s.disc}><Glyph name="play" size={ICON.meta} color={colors.bg} style={s.play} /></View>
      <Text style={s.name}>{service}</Text>
      <Text style={s.who} numberOfLines={1}> · {who}</Text>
    </PressableScale>
  );
}

/**
 * The video's own cover, 16:9 across the card, with a play disc on it
 * (owner, 3 Dec 2026 — the large form, chosen over a 128×72 row beside
 * the words: the point of a cover is that the video is seen). The
 * picture is our copy (`video-preview`); the whole of it is the press,
 * and plays as the chip does.
 *
 * No words on it. It was first drawn with the video's title and
 * "TikTok · @creator" at its foot, over a scrim; seen on a phone the
 * same day, the titles TikTok gives were the channel's name ("Kim Phát
 * Reels", "Chendy") a line above the handle that said it again, and the
 * owner took both off: the picture and the disc say "a video", and who
 * made it is on the sheet it plays in (`VideoSheet`). A screen reader
 * is still told the title, the creator and the service — it has no
 * picture to go by.
 */
function Cover({ video, preview, onPress, testID }: { video: NoteVideo; preview: VideoPreview; onPress: () => void; testID: string }) {
  const { label } = useSaid(video);
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.985}
      haptic="selection"
      accessibilityRole="button"
      accessibilityLabel={preview.title ? `${preview.title}. ${label}` : label}
      contentStyle={s.cover}
      testID={testID}
    >
      <Image source={{ uri: preview.uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={160} cachePolicy="memory-disk" />
      <View style={s.playOn} pointerEvents="none">
        <BlurView intensity={GLASS} tint="default" style={StyleSheet.absoluteFill} testID={`${testID}-glass`} />
        <View style={s.playVeil} />
        <Glyph name="play" size={ICON.action} color={onPhoto.text} style={s.playOnGlyph} />
      </View>
    </PressableScale>
  );
}

/**
 * The frame a cover is about to be in, while the server makes it: the
 * cover's own shape, pulsing as every waiting surface here does, with
 * the play disc on it — it plays as the chip does, the wait is for the
 * picture only.
 *
 * Owner, 4 Dec 2026, having saved a note twice and seen a chip sit
 * there for the fourteen seconds its cover took: nothing said anything
 * was happening. Chosen over a spinner on the chip, which says so too
 * but leaves the card to jump from 44 points to nine sixteenths of its
 * width when the picture lands; here the picture arrives in a frame
 * that was already its size. Where no cover comes of it the frame
 * gives way to the chip — the one jump left, and the rare one.
 */
function Making({ video, onPress, testID }: { video: NoteVideo; onPress: () => void; testID: string }) {
  const { label } = useSaid(video);
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.985}
      haptic="selection"
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-busy
      contentStyle={[s.cover, s.making]}
      testID={testID}
    >
      <Skeleton style={s.pulse} />
      <View style={[s.playOn, s.playMaking]} pointerEvents="none"><Glyph name="play" size={ICON.action} color={onPhoto.text} style={s.playOnGlyph} /></View>
    </PressableScale>
  );
}

/**
 * The video on a card that is read in full: its cover where there is
 * one (`useVideoPreview`), the cover's frame while one is being made,
 * the chip where there is none to be had. Each is the one press that
 * plays it.
 */
export function NoteVideoCard({ video, testID = 'note-video' }: { video: NoteVideo; testID?: string }) {
  const { play, sheet } = usePlayer(video);
  // The hook brings the cover the moment the server has made it
  // (`onCoverAnswer`), so nothing here keeps time.
  const { data, making } = useVideoPreview(video);
  let drawn = <Chip video={video} onPress={play} testID={testID} />;
  if (data) drawn = <Cover video={video} preview={data} onPress={play} testID={testID} />;
  else if (making) drawn = <Making video={video} onPress={play} testID={testID} />;
  return (
    <>
      {drawn}
      {sheet}
    </>
  );
}

/** The chip alone, whatever covers there are. */
export function NoteVideoChip({ video, testID = 'note-video' }: { video: NoteVideo; testID?: string }) {
  const { play, sheet } = usePlayer(video);
  return <><Chip video={video} onPress={play} testID={testID} />{sheet}</>;
}

export function NoteVideoMark({ video, testID = 'note-video-mark' }: { video: NoteVideo; testID?: string }) {
  const { t } = useI18n();
  const who = `@${video.creator}`;
  const service = serviceName(video);
  return (
    <View
      style={s.mark}
      accessible
      accessibilityRole="text"
      accessibilityLabel={t(`Video by ${who} on TikTok`, `Video của ${who} trên TikTok`, `${who} の TikTok 動画`, `${who} 的 TikTok 视频`, `${who} 的 TikTok 影片`)}
      testID={testID}
    >
      <Glyph name="play" size={ICON.tiny} color={colors.textSecondary} />
      <Text style={s.markText} numberOfLines={1}>{service} · {who}</Text>
    </View>
  );
}

/**
 * Whose video, under a cover that says nothing of it (owner, 10 Dec
 * 2026): the mark, where `NoteVideoCard` draws the picture or its frame.
 * Nothing where it draws the chip, which is the same words already.
 *
 * The cover lost these words on the day it was first drawn — they stood
 * on the picture, over a scrim, under a title that was the channel's
 * name again. Off the picture and alone, on the card's foot beside the
 * heart, they are what Explore's shelf says of the same visit, and a
 * reader no longer has to play a video to learn it is somebody else's.
 */
export function NoteVideoSource({ video, testID = 'note-video-source' }: { video: NoteVideo; testID?: string }) {
  const { data, making } = useVideoPreview(video);
  return data || making ? <NoteVideoMark video={video} testID={testID} /> : null;
}

// The play mark on a cover: 44 across — the size a single frosted disc
// is in the players this was weighed against, and small enough on a
// 16:9 cover (a quarter of its height on the narrowest phone) to be a
// mark on the picture rather than a thing in front of it.
const PLAY = 44;
// How far the picture under the mark is blurred, on expo-blur's 0–100.
// Low: the picture is meant to be seen through the disc, softened just
// enough that the disc is a surface. It was 40 under a dark veil, which
// was opaque on a phone. This number is the first tried on one; the
// owner's screenshot decides the next.
const GLASS = 14;

const s = StyleSheet.create({
  // 16:9, the shape the service's picture came in (960×540 for the
  // issue's video), whatever one later comes in: the card keeps one
  // height and the picture is cropped to it. 10 under the words, as the
  // chip stands; 14, the radius of the place's row under it.
  cover: {
    marginTop: 10, width: '100%', aspectRatio: 16 / 9, borderRadius: 14, overflow: 'hidden',
    backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center',
  },
  // The mark of "plays", not a control of its own — the whole cover is
  // the press. One disc of clear glass, `PLAY` across, a solid triangle
  // (owner, 5 Dec 2026). It was a 56pt disc of 45% black with a 1.5pt
  // white rim and a 22pt triangle: three things stacked, and the rim
  // the one that made it an old player's button. Weighed against the
  // triangle alone, which sinks into a bright or busy picture, and
  // against a 30pt badge in a corner, which leaves the picture clear
  // and says "video" too quietly beside the check-in photographs in
  // the same feed.
  //
  // The hairline is what parts clear glass from the picture; it is a
  // third of the photo's ink and a hairline, not the old rim.
  playOn: {
    width: PLAY, height: PLAY, borderRadius: PLAY / 2, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.35)',
  },
  // A breath of white over the glass, and nothing dark. The first glass
  // had 30% black here, for the triangle's contrast on a white picture
  // (2.1:1, computed) — and on a phone, over a dim café, the disc was
  // solid charcoal and hid what was under it (owner's screenshot, 5 Dec
  // 2026, the same afternoon). The contrast is the triangle's own
  // shadow now (`playOnGlyph`), which darkens only what is under the
  // triangle.
  playVeil: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(255,255,255,0.14)' },
  // A play triangle's weight is to its left; two points right centre it.
  // Its shadow is its ground on a bright picture: soft, straight down a
  // point, so it reads as depth under the glyph and not as an outline.
  playOnGlyph: {
    marginLeft: 2,
    textShadowColor: 'rgba(0,0,0,0.45)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 6,
  },
  // The frame with no picture in it yet: the page's own ground rather
  // than the cover's ink, so a wait does not read as a black, broken
  // picture; the disc a plain tint, there being no picture to frost.
  making: { backgroundColor: 'transparent' },
  pulse: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 14 },
  playMaking: { backgroundColor: 'rgba(0,0,0,0.28)', borderWidth: 0 },
  // As drawn for the owner (2 Dec 2026) — a 26pt disc, a hairline, the
  // pill's full radius, 10 under the words — but on the button scale:
  // the drawing's 42 is the secondary step's 44, which is also the least
  // a control may be, so the chip needs no slop to be pressed.
  chip: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', maxWidth: '100%',
    marginTop: 10, height: SECONDARY_CONTROL_H, paddingLeft: 9, paddingRight: 15,
    borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderGlass,
  },
  disc: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  // A play triangle's weight is to its left; a point right centres it.
  play: { marginLeft: 1 },
  name: { color: colors.text, fontSize: 14, fontWeight: font.semibold },
  who: { flexShrink: 1, color: colors.textSecondary, fontSize: 14 },
  // One line of the note's own size where it stands: 18, the shelf's
  // line, so a note of one line and the mark are the two lines a note of
  // two was.
  mark: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 18 },
  markText: { flexShrink: 1, color: colors.textSecondary, fontSize: 13, fontWeight: font.medium },
});
