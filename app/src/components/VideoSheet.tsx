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
// reports it in a message (`onPlayerError`, passed on by `BRIDGE`); a
// page that never loaded is the WebView's own `onError`. Autoplay the
// browser refused is not that: the player is left showing its play
// button.
//
// Sound. The player's `muted` defaults to 0 and is not set here, and on
// the owner's phone (1.0.21 build 52, 3 Dec 2026) the video played from
// the first frame — silent. A video that starts by itself starts muted:
// the web's rule for autoplay, which the player follows even where the
// WebView would allow sound (`mediaPlaybackRequiresUserAction` is off).
// But the reader did press play — on the chip. So once the player says
// it has begun, it is asked, once, to unmute (`UNMUTE`). Once: a reader
// who then mutes it on the player's own button is not argued with.
// Rejected: dropping `autoplay`, which gives sound for the price of a
// second press on a second play button, a moment after the first.
// NOT YET HEARD on a phone as this is written.
//
// NOT SEEN ON A PHONE as written (3 Dec 2026): this arrives with the
// binary that first carries the WebView. The layout is the drawing the
// owner approved on 2 Dec; the player's behaviour inside a WebView in
// Vietnam is the first thing to check on that build.

import React, { useRef, useState } from 'react';
import { Linking, Modal, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../lib/i18n';
import { playerUrl, serviceName, staysInPlayer, type NoteVideo } from '../lib/noteVideo';
import type { WebViewComponent } from '../lib/webview';
import { font, onPhoto, radius, space } from '../theme';
import { PHOTO_GLYPH, PHOTO_SLOP, PHOTO_PRESS_SCALE, photoDisc, PressableScale } from './ui';
import { Glyph } from './ui/glyph';
import { SECONDARY_CONTROL_H } from './ui/layout';

// The player speaks to the page that embeds it: `parent.postMessage`, a
// documented set of events. The WebView's `onMessage` hears only
// `ReactNativeWebView.postMessage`, so the embedding page — ours
// (`embedded`) — passes each of those events on. Injected into every
// frame, as the trail is, and kept to the top one: a frame of the
// player's that passed on what it was sent would say everything twice.
// As written on 3 Dec the sheet had the listener and not this, and
// would never have heard the player say anything.
const BRIDGE = `
if (!window.top || window.top === window) window.addEventListener('message', function (e) {
  try {
    var d = e.data;
    if (d && window.ReactNativeWebView) window.ReactNativeWebView.postMessage(typeof d === 'string' ? d : JSON.stringify(d));
  } catch (_) {}
});
true;`;

// The page the player is embedded in, and the site it says it is on.
//
// The sheet first opened the player's address as the page itself. On
// 5 Dec 2026 every video stopped playing: the trail showed the page
// loading, then `player/api/v1/items` answering 429 four times and the
// player giving up with 2005 TOO_MANY_REQUESTS — on Wi-Fi and on 5G,
// for different videos, from a WebView that keeps no cookie. TikTok's
// page says its limits are counted "per embedding domain", and the
// page had no referrer: nothing embedded it. Opened the same way in
// Safari, the address is not a player at all but "Watch this video on
// TikTok". It is made to be an iframe on somebody's site.
//
// So it is one: a page of ours, a line of HTML given to the WebView
// with the app's own site as its address (the policy and support pages
// live there; nothing is fetched from it), and the player in a frame on
// it. TikTok is told the site that embeds it, as any site that embeds
// it tells it, and nothing else new.
//
// NOT SEEN ON A PHONE as written: whether the 429 goes with this is
// what the next trail says. The frame's own "page" line names the
// referrer it was given.
const EMBEDDER = 'https://aletuan.github.io/city-crew/';
const embedded = (player: string) => `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><style>html,body{margin:0;height:100%;background:#000;overflow:hidden}iframe{border:0;width:100%;height:100%;display:block}</style></head><body><iframe src="${player.replace(/&/g, '&amp;')}" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></body></html>`;

// What the page saw, for the trail under a video that would not play
// (5 Dec 2026: every video answered `player 2005`, a code TikTok's own
// table does not list, and the code alone did not say what had been
// refused). Three things, each posted the way the player's events are:
//   - where the page is and whether it was given a referrer — the
//     player's limits are "per embedding domain", and here there is
//     none;
//   - every request that came back refused or not at all, as its status
//     and its host and path. Never the query: that is where a token
//     would be;
//   - a script error, its first words.
// It reads; it changes nothing the page does. The answers and the
// errors are passed on untouched.
const TRAIL = `
(function () {
  var w = window, at = w.location;
  var say = function (o) { try { w.ReactNativeWebView && w.ReactNativeWebView.postMessage(JSON.stringify(o)); } catch (_) {} };
  var where = function (u) { try { var a = new w.URL(String(u), at.href); return a.host + a.pathname; } catch (_) { return '?'; } };
  say({ cc: 'page', at: at.host + at.pathname, ref: w.document.referrer ? where(w.document.referrer) : '' });
  var f = w.fetch;
  if (f) w.fetch = function (input) {
    var u = input && input.url ? input.url : input;
    return f.apply(this, arguments).then(
      function (r) { if (!r.ok) say({ cc: 'net', s: r.status, u: where(u) }); return r; },
      function (e) { say({ cc: 'net', s: 0, u: where(u) }); throw e; });
  };
  var X = w.XMLHttpRequest && w.XMLHttpRequest.prototype;
  var open = X && X.open;
  if (open) X.open = function (m, u) {
    this.addEventListener('loadend', function () { if (this.status === 0 || this.status >= 400) say({ cc: 'net', s: this.status, u: where(u) }); });
    return open.apply(this, arguments);
  };
  w.addEventListener('error', function (e) { say({ cc: 'js', m: String(e && e.message || '').slice(0, 60) }); });
})();`;

// The lines the trail keeps: the last of them are what matters, and
// they have to fit under the sentence on one screen.
const TRAIL_MOST = 12;
// The player's events worth a line. The rest — the clock, the volume —
// come many a second and would push the cause off the end.
const TOLD = new Set(['onPlayerReady', 'onStateChange', 'onPlayerError', 'onError', 'onMute']);

/** A message from the page as one line of the trail, or null for one
 *  that is not worth a line. */
function line(data: string): string | null {
  try {
    const said = JSON.parse(data) as { cc?: unknown; type?: unknown; value?: unknown; at?: unknown; ref?: unknown; s?: unknown; u?: unknown; m?: unknown } | null;
    if (said?.cc === 'page') return `page ${String(said.at)} ref:${String(said.ref) || '-'}`;
    if (said?.cc === 'net') return `net ${String(said.s)} ${String(said.u)}`;
    if (said?.cc === 'js') return `js ${String(said.m)}`;
    if (typeof said?.type !== 'string' || !TOLD.has(said.type)) return null;
    return said.value === undefined ? said.type : `${said.type} ${JSON.stringify(said.value)}`;
  } catch {
    return null;
  }
}

// TikTok's code for "the browser would not let me start on my own".
// The video is there and a press on its play button plays it: not a
// failure, and the line that covers the player must not be shown for it.
const AUTOPLAY_BLOCKED = 3002;

// The player's own "turn the sound on", as its page documents it for a
// host: a message with the player's mark and `type: 'unMute'`, posted
// to the frame the player is in.
const UNMUTE = `(function () {
  var f = document.querySelector('iframe');
  if (f && f.contentWindow) f.contentWindow.postMessage({ 'x-tiktok-player': true, type: 'unMute' }, '*');
})(); true;`;

/**
 * Whether a message from the page says the video has begun: the player
 * is ready, or its state went to playing (1). Either is the moment to
 * ask for the sound.
 */
function began(data: string): boolean {
  try {
    const said = JSON.parse(data) as { type?: unknown; value?: unknown } | null;
    return said?.type === 'onPlayerReady' || (said?.type === 'onStateChange' && said.value === 1);
  } catch {
    return false;
  }
}

/**
 * The code of the player saying it cannot play this video, or null for
 * any other message: `onPlayerError`, with any code but the one above
 * (1001 a video that is gone, 2001 their servers, 3001 playback). The
 * older `onError` it also sends is the same event twice and carries no
 * code, so it is not read.
 */
function failed(data: string): string | null {
  try {
    const said = JSON.parse(data) as { type?: unknown; value?: { errorCode?: unknown } | null } | null;
    if (said?.type !== 'onPlayerError' || said.value?.errorCode === AUTOPLAY_BLOCKED) return null;
    return `player ${String(said.value?.errorCode ?? '?')}`;
  } catch {
    return null;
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
  // Why the video is not playing, where it is not: null while it is.
  // Three things end here and the sheet used to say the same sentence
  // for all of them, with nothing to tell them apart — on 5 Dec 2026
  // every video stopped playing, on Wi-Fi and on 5G, and there was no
  // way to say whether the page had not loaded, TikTok had refused it,
  // or its player had given up. So the cause is written under the
  // sentence, small: "http 403", "load -1009", "player 2001". On the
  // screen and nowhere else — nothing is sent (`legal.ts`), a
  // screenshot is the report.
  const [why, setWhy] = useState<string | null>(null);
  // What led to it: the page's own account, a line an event, with the
  // seconds since the sheet opened (`TRAIL`). Shown under the cause.
  const trail = useRef<string[]>([]);
  const since = useRef(0);
  const web = useRef<InstanceType<WebViewComponent>>(null);
  // Whether the sound has been asked for on this opening of the sheet.
  const asked = useRef(false);
  const hear = (data: string) => {
    const told = line(data);
    if (told) {
      since.current ||= Date.now();
      trail.current = [...trail.current, `+${((Date.now() - since.current) / 1000).toFixed(1)}s ${told}`.slice(0, 72)].slice(-TRAIL_MOST);
    }
    const code = failed(data);
    if (code) setWhy(code);
    if (!asked.current && began(data)) {
      asked.current = true;
      web.current?.injectJavaScript(UNMUTE);
    }
  };
  if (!video || !WebView) return null;
  const service = serviceName(video);
  const close = () => { setWhy(null); asked.current = false; trail.current = []; since.current = 0; onClose(); };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <View style={[s.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]} testID="video-sheet">
        <View style={s.top}>
          <PressableScale
            contentStyle={s.round} scaleTo={PHOTO_PRESS_SCALE} pressTint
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
            ref={web}
            source={{ html: embedded(playerUrl(video)), baseUrl: EMBEDDER }}
            style={s.player}
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            allowsFullscreenVideo
            incognito
            injectedJavaScriptBeforeContentLoaded={TRAIL + BRIDGE}
            injectedJavaScriptBeforeContentLoadedForMainFrameOnly={false}
            bounces={false}
            onShouldStartLoadWithRequest={(req) => req.isTopFrame === false || req.url.startsWith(EMBEDDER) || staysInPlayer(video, req.url)}
            onMessage={(e) => hear(e.nativeEvent.data)}
            onError={(e) => setWhy(`load ${String(e?.nativeEvent?.code ?? '?')}`)}
            onHttpError={(e) => setWhy(`http ${String(e?.nativeEvent?.statusCode ?? '?')}`)}
            testID="video-sheet-player"
          />
          {why ? (
            <View style={s.broken} testID="video-sheet-broken">
              <Text style={s.brokenText}>
                {t('This video can’t be played here.', 'Không phát được video này ở đây.', 'この動画はここでは再生できません。', '此视频无法在这里播放。', '此影片無法在這裡播放。')}
              </Text>
              <Text style={s.brokenWhy} testID="video-sheet-why">{service} · {why}</Text>
              {trail.current.length ? (
                <Text style={s.trail} selectable testID="video-sheet-trail">{trail.current.join('\n')}</Text>
              ) : null}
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
  // The page's account under it: small and fixed-width, to be read off a
  // screenshot or copied, not by a reader of the app.
  trail: { marginTop: 16, color: onPhoto.textSecondary, fontSize: 10, lineHeight: 14, opacity: 0.7, fontFamily: 'Menlo', alignSelf: 'stretch' },
  // The cause, for whoever is asked what happened: read off a screenshot.
  brokenWhy: { marginTop: 8, color: onPhoto.textSecondary, fontSize: 12, opacity: 0.7, textAlign: 'center' },
  // A secondary action on the scale's second step, in the scrim's ink.
  out: {
    height: SECONDARY_CONTROL_H, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  outText: { color: onPhoto.text, fontSize: 15, fontWeight: font.semibold },
});
