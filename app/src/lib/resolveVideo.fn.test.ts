// The `resolve-video` Edge Function, as deployed.
//
// It makes our server ask TikTok where a share link leads, for a URL the
// caller chose. What is pinned here is what keeps that from being a
// general-purpose fetch: who may ask, which hosts are ever asked, how far
// a redirect is followed and where it may not lead — and that the answer
// is the creator and the post, with nothing of who shared the link.
//
// Loaded unchanged, as `deleteAccount.fn.test.ts` does: `Deno` captures
// the handler, the `npm:` client is `lib/testing`'s, and `fetch` is
// TikTok, answering per test.

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { fakeSupabase } from './testing';

const h = vi.hoisted(() => ({
  fake: null as unknown as ReturnType<typeof fakeSupabase>,
  handler: null as unknown as (req: Request) => Promise<Response>,
}));

vi.mock('npm:@supabase/supabase-js@2', async () => {
  const { fakeSupabase } = await import('./testing');
  h.fake = fakeSupabase();
  return { createClient: () => h.fake.client };
});

const ENV: Record<string, string> = { SUPABASE_URL: 'https://project.test', SUPABASE_SERVICE_ROLE_KEY: 'service-role-key' };
const tiktok = vi.fn();

beforeAll(async () => {
  vi.stubGlobal('Deno', {
    serve: (fn: (req: Request) => Promise<Response>) => { h.handler = fn; },
    env: { get: (k: string) => ENV[k] },
  });
  vi.stubGlobal('fetch', tiktok);
  const fn = '../../../supabase/functions/resolve-video/index.ts';
  await import(/* @vite-ignore */ fn);
});

const SHORT = 'https://vt.tiktok.com/ZSsCtFJTa/';
const FULL = 'https://www.tiktok.com/@damdalat_/video/7710571301353606408';
const signedIn = { data: { user: { id: 'u1' } }, error: null };
const to = (location: string | null, status = 301) =>
  new Response(null, { status, headers: location ? { location } : {} });

beforeEach(() => {
  h.fake.reset();
  h.fake.replies(signedIn);
  tiktok.mockReset();
});

const call = (init: { method?: string; token?: string | null; body?: unknown; raw?: string } = {}) =>
  h.handler(new Request('https://project.test/functions/v1/resolve-video', {
    method: init.method ?? 'POST',
    headers: init.token === null ? {} : { Authorization: `Bearer ${init.token ?? 'jwt'}` },
    body: init.raw ?? (init.body === undefined ? undefined : JSON.stringify(init.body)),
  }));
const asked = () => tiktok.mock.calls.map((c) => String(c[0]));

describe('resolve-video', () => {
  it('answers the preflight, and refuses anything but POST, asking nobody', async () => {
    expect((await call({ method: 'OPTIONS' })).status).toBe(200);
    expect((await call({ method: 'GET' })).status).toBe(405);
    expect(h.fake.log).toEqual([]);
    expect(tiktok).not.toHaveBeenCalled();
  });

  it('follows nothing for a caller who is not signed in', async () => {
    h.fake.reset();
    h.fake.replies({ data: { user: null }, error: null });
    expect((await call({ token: null, body: { url: SHORT } })).status).toBe(401);
    expect(h.fake.log[0]).toMatchObject({ fn: 'getUser', payload: '' });
    expect(tiktok).not.toHaveBeenCalled();
  });

  it('follows a short link to the video, and answers with the creator and the post alone', async () => {
    tiktok.mockResolvedValueOnce(to(`${FULL}?_r=1&_t=ZS-9BtZMIqaeiC`));
    const res = await call({ body: { url: SHORT } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ url: FULL });
    expect(asked()).toEqual([SHORT]);
    // The redirect is read, never followed by `fetch` itself: a hop is
    // only taken after its host has been checked.
    expect(tiktok.mock.calls[0][1]).toMatchObject({ method: 'GET', redirect: 'manual' });
    expect(tiktok.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });

  it('answers a full link without asking TikTok at all', async () => {
    const res = await call({ body: { url: `https://m.tiktok.com/@a.b/video/123456789012/?_r=1` } });
    expect(await res.json()).toEqual({ url: 'https://www.tiktok.com/@a.b/video/123456789012' });
    expect(tiktok).not.toHaveBeenCalled();
  });

  it('follows a relative redirect, and a second hop', async () => {
    tiktok.mockResolvedValueOnce(to('/t/ZTabc123/', 302)).mockResolvedValueOnce(to(FULL, 302));
    const res = await call({ body: { url: 'https://vm.tiktok.com/ZMrRs9oPp/' } });
    expect(await res.json()).toEqual({ url: FULL });
    expect(asked()).toEqual(['https://vm.tiktok.com/ZMrRs9oPp/', 'https://vm.tiktok.com/t/ZTabc123/']);
  });

  it.each([
    ['another site', 'https://evil.test/ZSsCtFJTa/'],
    ['a look-alike host', 'https://vt.tiktok.com.evil.test/ZSsCtFJTa/'],
    ['plain http', 'http://vt.tiktok.com/ZSsCtFJTa/'],
    ['an address on our own network', 'https://169.254.169.254/latest/meta-data'],
    ['words', 'not a link'],
    ['a number', 7],
  ])('asks nothing for %s', async (_what, url) => {
    expect((await call({ body: { url } })).status).toBe(400);
    expect(tiktok).not.toHaveBeenCalled();
  });

  it('asks nothing for a body that is not JSON, or has no link', async () => {
    expect((await call({ raw: '{' })).status).toBe(400);
    h.fake.replies(signedIn);
    expect((await call({ body: {} })).status).toBe(400);
    expect(tiktok).not.toHaveBeenCalled();
  });

  // The hop that would have made this a way to reach any address.
  it('does not follow a redirect off TikTok', async () => {
    tiktok.mockResolvedValueOnce(to('https://evil.test/@a/video/7710571301353606408'));
    const res = await call({ body: { url: SHORT } });
    expect(res.status).toBe(422);
    expect(asked()).toEqual([SHORT]);
  });

  it.each([
    ['a profile', to('https://www.tiktok.com/@damdalat_')],
    ['a live', to('https://www.tiktok.com/@damdalat_/live/7710571301353606408')],
    ['a link that redirects nowhere', to(null, 200)],
    ['a redirect with no address', to(null)],
  ])('is not a video: %s', async (_what, answer) => {
    tiktok.mockResolvedValueOnce(answer).mockResolvedValue(to(null, 200));
    expect((await call({ body: { url: SHORT } })).status).toBe(422);
  });

  // The owner's link of 6 Dec 2026 led to one, and was answered 422.
  it('answers a slideshow with its own address, and nothing of who shared it', async () => {
    tiktok.mockResolvedValueOnce(to('https://www.tiktok.com/@damdalat_/photo/7710571301353606408?_r=1&_t=ZS-9BtZMIqaeiC'));
    const res = await call({ body: { url: SHORT } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ url: 'https://www.tiktok.com/@damdalat_/photo/7710571301353606408' });
  });

  it('gives up after three hops', async () => {
    tiktok.mockImplementation(async () => to('https://www.tiktok.com/t/ZTloop1234/'));
    expect((await call({ body: { url: SHORT } })).status).toBe(422);
    expect(tiktok).toHaveBeenCalledTimes(3);
  });

  it('says so when TikTok does not answer', async () => {
    tiktok.mockRejectedValueOnce(new Error('timed out'));
    const res = await call({ body: { url: SHORT } });
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'TikTok did not answer' });
  });
});
