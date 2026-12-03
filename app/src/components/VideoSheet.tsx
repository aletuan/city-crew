// A video from a check-in's note, played without leaving the app
// (issue #1739; owner, 3 Dec 2026).
//
// The whole screen, black, as a photograph is looked at
// (`PhotoViewer`): a × and who made the video across the top, the
// service's own player in the middle, and one button under it that opens
// the same video in the service's app. The player is the service's web
// page in a WebView — TikTok's embed player, documented for exactly this
// (`lib/noteVideo.ts` › `playerUrl`). The video is never copied: it plays
// from TikTok, its creator keeps the view and can take it down, and when
// they do the player says so and the button below is still there.
//
// Why a sheet and not a player in the card. The player is a portrait
// page that wants 325×578 at the least, and a WebView in every card of a
// scrolling list is a call to TikTok for each video scrolled past, by
// readers who pressed nothing. Here nothing is loaded until the press
// that opens the sheet, and the policy says so (`lib/legal.ts`).
//
// Written for any service, not for TikTok: what is loaded, what the
// service is called and where its frame may go all come from
// `lib/noteVideo.ts`, and this file names none.
//
// The WebView is handed in, not imported: it is a native module the
// binaries before 3 Dec 2026 do not have (`lib/webview.ts`), and the
// chip that opens this loads it at the press.
//
// What the frame may do:
//   - play inline, and with sound at once — the press that opened the
//     sheet is the reader's press on play;
//   - go nowhere else. A tap on the creator or the sound inside the
//     player is a navigation to TikTok's site; the top frame is held to
//     the player's own address (`staysInPlayer`), so the sheet stays a
//     player and does not become a browser with no address bar;
//   - keep nothing. `incognito`: no cookie outlives the sheet, so one
//     video played here does not tell TikTok about the next.
//
// When the player cannot play (a deleted video, no network), a line says
// so over the black, and the button is the way on. TikTok's player
// reports it in a message (`onPlayerError`); a page that never loaded is
// the WebView's own `onError`.
//
// NOT SEEN ON A PHONE as written (3 Dec 2026): this arrives with the
// binary that first carries the WebView. The layout is the drawing the
// owner approved on 2 Dec; the player's behaviour inside a WebView in
// Vietnam is the first thing to check on that build.

import React, { useState } from 'react';
import { Linking, Modal, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../lib/i18n';
import { playerUrl, serviceName, staysInPlayer, type NoteVideo } from '../lib/noteVideo';
import type { WebViewComponent } from '../lib/webview';
import { font, onPhoto, radius, space } from '../theme';
import { PHOTO_GLYPH, PHOTO_SLOP, photoDisc, PressableScale } from './ui';
import { Glyph } from './ui/glyph';
import { SECONDARY_CONTROL_H } from './ui/layout';

/** Whether a message from the frame is the player saying it cannot play. */
function failed(data: string): boolean {
  try {
    const said = JSON.parse(data) as { type?: unknown } | null;
    return said?.type === 'onPlayerError' || said?.type === 'onError';
  } catch {
    return false;
  }
}

export default function VideoSheet({ video, WebView, onClose }: {
  /** The video to play; null and the sheet is not there. */
  video: NoteVideo | null;
  /** The WebView, loaded by the caller (`lib/webview.ts`). */
  WebView: WebViewComponent | null;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const [broken, setBroken] = useState(false);
  if (!video || !WebView) return null;
  const service = serviceName(video);
  const close = () => { setBroken(false); onClose(); };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <View style={[s.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]} testID="video-sheet">
        <View style={s.top}>
          <PressableScale
            contentStyle={s.round}
            hitSlop={PHOTO_SLOP}
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel={t('Close', 'Đóng', '閉じる', '关闭', '關閉')}
            testID="video-sheet-close"
          >
            <Glyph name="close" size={PHOTO_GLYPH} color={onPhoto.text} />
          </PressableScale>
          <Text style={s.who} numberOfLines={1} accessibilityRole="header" testID="video-sheet-who">
            @{video.creator}<Text style={s.service}> · {service}</Text>
          </Text>
        </View>
        <View style={s.stage}>
          <WebView
            source={{ uri: playerUrl(video) }}
            style={s.player}
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            allowsFullscreenVideo
            incognito
            bounces={false}
            onShouldStartLoadWithRequest={(req) => req.isTopFrame === false || staysInPlayer(video, req.url)}
            onMessage={(e) => { if (failed(e.nativeEvent.data)) setBroken(true); }}
            onError={() => setBroken(true)}
            onHttpError={() => setBroken(true)}
            testID="video-sheet-player"
          />
          {broken ? (
            <View style={s.broken} pointerEvents="none" testID="video-sheet-broken">
              <Text style={s.brokenText}>
                {t('This video can’t be played here.', 'Không phát được video này ở đây.', 'この動画はここでは再生できません。', '此视频无法在这里播放。', '此影片無法在這裡播放。')}
              </Text>
            </View>
          ) : null}
        </View>
        <PressableScale
          contentStyle={s.out}
          onPress={() => { Linking.openURL(video.url).catch(() => {}); }}
          haptic="selection"
          accessibilityRole="link"
          testID="video-sheet-out"
        >
          <Text style={s.outText}>{t(`Open in ${service}`, `Mở trong ${service}`, `${service} で開く`, `在 ${service} 中打开`, `在 ${service} 中開啟`)}</Text>
        </PressableScale>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000', paddingHorizontal: space.page, gap: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  // The photo viewer's ×, for the same job on the same ground.
  round: photoDisc,
  who: { flex: 1, color: onPhoto.text, fontSize: 16, fontWeight: font.semibold },
  service: { color: onPhoto.textSecondary, fontWeight: font.regular },
  // The player takes what the bar and the button leave: on the owner's
  // 430×932 phone that is about 430×760, over the 325×578 it asks for.
  stage: { flex: 1, marginHorizontal: -space.page, backgroundColor: '#000' },
  player: { flex: 1, backgroundColor: '#000' },
  broken: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000', padding: space.page },
  brokenText: { color: onPhoto.textSecondary, fontSize: 15, textAlign: 'center' },
  // A secondary action on the scale's second step, in the scrim's ink.
  out: {
    height: SECONDARY_CONTROL_H, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  outText: { color: onPhoto.text, fontSize: 15, fontWeight: font.semibold },
});
