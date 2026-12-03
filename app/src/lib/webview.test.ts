// The WebView asked for at the press: the component on a binary that has
// it, and null — not a throw — on one that does not. The second is every
// phone still on a build from before 3 Dec 2026, where the package's own
// import rejects.

import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => { vi.doUnmock('react-native-webview'); vi.resetModules(); });

describe('loadWebView', () => {
  it('answers the WebView where the binary has one', async () => {
    const WebView = () => null;
    vi.doMock('react-native-webview', () => ({ WebView }));
    const { loadWebView } = await import('./webview');
    expect(await loadWebView()).toBe(WebView);
  });

  it('is null where the package has no native half to find', async () => {
    vi.doMock('react-native-webview', () => { throw new Error("TurboModuleRegistry.getEnforcing(...): 'RNCWebViewModule' could not be found"); });
    const { loadWebView } = await import('./webview');
    expect(await loadWebView()).toBeNull();
  });

  it('is null for a package that loaded and has no WebView in it', async () => {
    vi.doMock('react-native-webview', () => ({ WebView: undefined }));
    const { loadWebView } = await import('./webview');
    expect(await loadWebView()).toBeNull();
  });
});
