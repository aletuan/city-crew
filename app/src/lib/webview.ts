// The WebView, asked for at the press that needs it.
//
// `react-native-webview` is a native module, added on 3 Dec 2026 for the
// sheet that plays a video (`components/VideoSheet`), and this app ships
// JavaScript over EAS Update to binaries built before that. Its package
// asks for its native half the moment it is imported
// (`TurboModuleRegistry.getEnforcing('RNCWebViewModule')`), so a static
// import anywhere under `App.tsx` would throw at launch on every phone
// still on an older build — over a chip nobody had pressed. `takeout.tsx`
// has the same reasoning for the two modules it loads this way.
//
// Imported here instead, on a binary without it the import rejects, this
// answers null, and the caller does what it did before there was a
// player: opens the video outside the app.

import type { WebView } from 'react-native-webview';

export type WebViewComponent = typeof WebView;

/** The WebView, or null on a binary that was built without it. */
export async function loadWebView(): Promise<WebViewComponent | null> {
  try {
    const { WebView } = await import('react-native-webview');
    return (WebView as WebViewComponent | undefined) ?? null;
  } catch {
    return null;
  }
}
