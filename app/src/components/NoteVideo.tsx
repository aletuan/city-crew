// The video in a check-in's note, as a card draws it (issue #1739;
// owner, 2 Dec 2026). `lib/noteVideo.ts` has what a video in a note is
// and why the note itself is where it is kept.
//
// Two forms, for the two kinds of place a note is read.
//
// **The chip** — a play disc, the service, the creator — under the words
// on a card that is read in full: a guest's say on a place's page, a
// visit on a person's page. It is a control of its own. A press plays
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
// A chip and not a thumbnail, which is what the owner chose first: no
// documented source gives one (measured, 2–3 Dec 2026 — oEmbed answers
// without a thumbnail or a title, and the video's page carries no
// `og:image` when a server asks). Rejected in its place: the place's own
// cover behind a play mark — a picture that is not a frame of the video,
// captioned as if it were.
//
// Nothing is asked of the service to draw either form. The creator and
// the id are in the note; the first request it sees from a reader is the
// one their press makes — the policy says so, and a test here holds it.

import React, { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../lib/i18n';
import { serviceName, type NoteVideo } from '../lib/noteVideo';
import { loadWebView, type WebViewComponent } from '../lib/webview';
import { colors, font } from '../theme';
import { PressableScale } from './ui';
import { Glyph, ICON } from './ui/glyph';
import { SECONDARY_CONTROL_H } from './ui/layout';
import VideoSheet from './VideoSheet';

export function NoteVideoChip({ video, testID = 'note-video' }: { video: NoteVideo; testID?: string }) {
  const { t } = useI18n();
  const who = `@${video.creator}`;
  const service = serviceName(video);
  // The WebView, once a press has found one: the sheet is up while this
  // is set. A binary without it (`lib/webview.ts`) never sets it, and
  // the press is what it was before there was a player.
  const [Player, setPlayer] = useState<WebViewComponent | null>(null);
  const play = async () => {
    const found = await loadWebView();
    if (found) setPlayer(() => found);
    else Linking.openURL(video.url).catch(() => {});
  };
  return (
    <>
      <PressableScale
        onPress={() => { void play(); }}
        scaleTo={0.97}
        haptic="selection"
        accessibilityRole="button"
        accessibilityLabel={t(`Video by ${who} on ${service}`, `Video của ${who} trên ${service}`, `${who} の ${service} 動画`, `${who} 的 ${service} 视频`, `${who} 的 ${service} 影片`)}
        contentStyle={s.chip}
        testID={testID}
      >
        <View style={s.disc}><Glyph name="play" size={ICON.meta} color={colors.bg} style={s.play} /></View>
        <Text style={s.name}>{service}</Text>
        <Text style={s.who} numberOfLines={1}> · {who}</Text>
      </PressableScale>
      <VideoSheet video={Player ? video : null} WebView={Player} onClose={() => setPlayer(null)} />
    </>
  );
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

const s = StyleSheet.create({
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
