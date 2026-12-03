// The video in a check-in's note, as a card draws it (issue #1739;
// owner, 2 Dec 2026). `lib/noteVideo.ts` has what a video in a note is
// and why the note itself is where it is kept.
//
// Three forms, for the two kinds of place a note is read.
//
// **The cover** — the video's own picture, 16:9 across the card, a play
// disc on it, its title and creator at its foot — on a card that is read
// in full, once there is a picture to draw (`video-preview` made a copy;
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

import React, { useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../lib/i18n';
import { serviceName, type NoteVideo } from '../lib/noteVideo';
import { loadWebView, type WebViewComponent } from '../lib/webview';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPreview, type VideoPreview } from '../lib/data';
import { colors, font, onPhoto } from '../theme';
import { PressableScale } from './ui';
import { Glyph, ICON } from './ui/glyph';
import { SECONDARY_CONTROL_H } from './ui/layout';
import VideoSheet from './VideoSheet';

// How long after a card first finds no cover it asks once more. The
// cover is made after the note is saved and takes the server some seven
// seconds (measured, 3 Dec 2026); the author is looking at their own
// card for exactly those seconds. Once, not a poll: a video the service
// has no picture for stays a chip, and a card is not a clock.
export const COVER_RETRY_MS = 10000;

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
 * The video's own cover, 16:9 across the card, a play disc on it and
 * its title and creator at its foot (owner, 3 Dec 2026 — the large form,
 * chosen over a 128×72 row beside the words: the point of a cover is
 * that the video is seen). The picture is our copy (`video-preview`);
 * the whole of it is the press, and plays as the chip does.
 */
function Cover({ video, preview, onPress, testID }: { video: NoteVideo; preview: VideoPreview; onPress: () => void; testID: string }) {
  const { who, service, label } = useSaid(video);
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
      <LinearGradient colors={FOOT} style={s.foot} pointerEvents="none" />
      <View style={s.playOn} pointerEvents="none"><Glyph name="play" size={ICON.nav} color={onPhoto.text} style={s.playOnGlyph} /></View>
      <View style={s.caption} pointerEvents="none">
        {preview.title ? <Text style={s.title} numberOfLines={1} testID={`${testID}-title`}>{preview.title}</Text> : null}
        <Text style={s.by} numberOfLines={1}>{service} · {who}</Text>
      </View>
    </PressableScale>
  );
}

/**
 * The video on a card that is read in full: its cover where there is
 * one (`useVideoPreview`), the chip where there is not — not yet made,
 * or none to be had. Either is the one press that plays it.
 */
export function NoteVideoCard({ video, testID = 'note-video' }: { video: NoteVideo; testID?: string }) {
  const { play, sheet } = usePlayer(video);
  const preview = useVideoPreview(video);
  const { loaded, loading, data, reload } = preview;
  // One more look, a little later, for a cover that was not there.
  const again = useRef(false);
  useEffect(() => {
    if (!loaded || loading || data || again.current) return undefined;
    const timer = setTimeout(() => { again.current = true; reload(); }, COVER_RETRY_MS);
    return () => clearTimeout(timer);
  }, [loaded, loading, data, reload]);
  return (
    <>
      {data
        ? <Cover video={video} preview={data} onPress={play} testID={testID} />
        : <Chip video={video} onPress={play} testID={testID} />}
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

// Clear over the picture, dark under the words: the title is read on
// whatever frame the video's cover happens to be.
const FOOT = ['rgba(0,0,0,0)', 'rgba(0,0,0,0.72)'] as const;

const s = StyleSheet.create({
  // 16:9, the shape the service's picture came in (960×540 for the
  // issue's video), whatever one later comes in: the card keeps one
  // height and the picture is cropped to it. 10 under the words, as the
  // chip stands; 14, the radius of the place's row under it.
  cover: {
    marginTop: 10, width: '100%', aspectRatio: 16 / 9, borderRadius: 14, overflow: 'hidden',
    backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center',
  },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%' },
  // 56 across, a hairline of the photo's ink: the mark of "plays", not
  // a control of its own — the whole cover is the press.
  playOn: {
    width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)', borderWidth: 1.5, borderColor: onPhoto.text,
  },
  playOnGlyph: { marginLeft: 3 },
  caption: { position: 'absolute', left: 12, right: 12, bottom: 10 },
  title: { color: onPhoto.text, fontSize: 15, fontWeight: font.semibold, marginBottom: 1 },
  by: { color: onPhoto.textSecondary, fontSize: 13 },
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
