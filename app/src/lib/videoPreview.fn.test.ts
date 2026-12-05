// The `video-preview` Edge Function, as deployed.
//
// It spends a paid service and makes our server fetch an address a third
// party handed back. What is pinned here is who may make it do either,
// how often, from where the picture may come and how large it may be —
// and that what Microlink is told is the video and nothing of the asker.
//
// Loaded unchanged, as `resolveVideo.fn.test.ts` does. `fetch` is
// Microlink first and TikTok's CDN second, answering per test; the
// database and the bucket are `lib/testing`'s.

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
const net = vi.fn();

beforeAll(async () => {
  vi.stubGlobal('Deno', {
    serve: (fn: (req: Request) => Promise<Response>) => { h.handler = fn; },
    env: { get: (k: string) => ENV[k] },
  });
  vi.stubGlobal('fetch', net);
  const fn = '../../../supabase/functions/video-preview/index.ts';
  await import(/* @vite-ignore */ fn);
});

const ID = '7710571301353606408';
const PAGE = `https://www.tiktok.com/@damdalat_/video/${ID}`;
const IMG = 'https://p16-common-sign.tiktokcdn-us.com/tos-alisg-p-0037/abc~tplv-tiktokx-origin.image?x-expires=1796450400&x-signature=s';
const signedIn = { data: { user: { id: 'u1' } }, error: null };
const NONE = { data: null, error: null };
const LINKED = { data: [{ id: 'k1' }], error: null };
const QUIET_DAY = { count: 3, error: null };
const OK = { data: null, error: null };

/** The replies of a request that goes all the way, in the order asked. */
const whole = () => h.fake.replies(signedIn, NONE, LINKED, QUIET_DAY, OK, OK);
const microlink = (data: unknown, init: { status?: number; said?: string } = {}) =>
  new Response(JSON.stringify({ status: init.said ?? 'success', data }), { status: init.status ?? 200 });
const found = (over: Record<string, unknown> = {}) =>
  microlink({ title: '1 ngày thật ĐẬM lạt (@damdalat_) on TikTok', image: { url: IMG, width: 960, height: 540 }, ...over });
const picture = (bytes = 19712, type = 'image/jpeg', status = 200) =>
  new Response(new Uint8Array(bytes), { status, headers: { 'content-type': type } });

beforeEach(() => {
  h.fake.reset();
  net.mockReset();
  delete ENV.MICROLINK_API_KEY;
});

const call = (init: { method?: string; token?: string | null; body?: unknown; raw?: string } = {}) =>
  h.handler(new Request('https://project.test/functions/v1/video-preview', {
    method: init.method ?? 'POST',
    headers: init.token === null ? {} : { Authorization: `Bearer ${init.token ?? 'jwt'}` },
    body: (init.method ?? 'POST') === 'POST' ? init.raw ?? JSON.stringify(init.body ?? { url: PAGE }) : undefined,
  }));
const asked = () => net.mock.calls.map((c) => String(c[0]));
// What was stored of a picture; and, apart, the note of a try that found none.
const writes = () => h.fake.log.filter((q) => (q.op === 'insert' || q.op === 'storage') && q.table !== 'video_preview_misses');
const misses = () => h.fake.log.filter((q) => q.table === 'video_preview_misses' && q.op === 'insert');

describe('video-preview', () => {
  it('answers the preflight, and refuses anything but POST, asking nobody', async () => {
    expect((await call({ method: 'OPTIONS' })).status).toBe(200);
    expect((await call({ method: 'GET' })).status).toBe(405);
    expect(h.fake.log).toEqual([]);
    expect(net).not.toHaveBeenCalled();
  });

  it('does nothing for a caller who is not signed in', async () => {
    h.fake.replies({ data: { user: null }, error: null });
    expect((await call({ token: null })).status).toBe(401);
    expect(h.fake.log).toHaveLength(1);
    expect(net).not.toHaveBeenCalled();
  });

  // A slideshow is a post like a video: asked about at its own address,
  // looked for in the notes by its own address, kept under its id.
  it('makes the cover of a slideshow, by its own address', async () => {
    whole();
    net.mockResolvedValueOnce(found()).mockResolvedValueOnce(picture());
    const photo = `https://www.tiktok.com/@damdalat_/photo/${ID}`;
    const res = await call({ body: { url: `${photo}?_r=1` } });
    expect(await res.json()).toEqual({ ok: true, fresh: true });
    expect(asked()[0]).toBe(`https://api.microlink.io/?url=${encodeURIComponent(photo)}`);
    const linked = h.fake.log[2];
    expect(linked.filters).toEqual([['user_id', 'u1'], ['note~~*', `%/@damdalat\\_/photo/${ID}%`]]);
    expect(writes().map((w) => w.table)).toEqual(['video-thumbs', 'video_previews']);
  });

  it.each([
    ['a short link, which is not yet a video', 'https://vt.tiktok.com/ZSsCtFJTa/'],
    ['a live', `https://www.tiktok.com/@damdalat_/live/${ID}`],
    ['another site with the same path', `https://evil.test/@damdalat_/video/${ID}`],
    ['plain http', `http://www.tiktok.com/@damdalat_/video/${ID}`],
    ['words', 'not a link'],
    ['a number', 7],
  ])('asks nothing for %s', async (_what, url) => {
    h.fake.replies(signedIn);
    expect((await call({ body: { url } })).status).toBe(400);
    expect(h.fake.log).toHaveLength(1);
    expect(net).not.toHaveBeenCalled();
  });

  it('asks nothing for a body that is not JSON', async () => {
    h.fake.replies(signedIn);
    expect((await call({ raw: '{' })).status).toBe(400);
    expect(net).not.toHaveBeenCalled();
  });

  it('copies the picture and records it, for a video the caller linked', async () => {
    whole();
    net.mockResolvedValueOnce(found()).mockResolvedValueOnce(picture());
    const res = await call({ body: { url: `https://m.tiktok.com/@damdalat_/video/${ID}/?_r=1&_t=ZS-9` } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, fresh: true });

    // Microlink is told the video — the two parts, nothing of the share —
    // on the free endpoint, with no key to send.
    expect(asked()).toEqual([`https://api.microlink.io/?url=${encodeURIComponent(PAGE)}`, IMG]);
    expect(net.mock.calls[0][1].headers).toEqual({});
    // The picture is fetched where it is, and not wherever it redirects.
    expect(net.mock.calls[1][1]).toMatchObject({ redirect: 'error' });

    const [, have, linked, day, upload, row] = h.fake.log;
    expect(have).toMatchObject({ table: 'video_previews', op: 'select', filters: [['provider', 'tiktok'], ['video_id', ID]] });
    // Asked of the database, for this caller: a check-in of theirs whose
    // note holds the address. The handle's `_` is a literal one.
    expect(linked).toMatchObject({ table: 'checkins', op: 'select', limit: 1, filters: [['user_id', 'u1'], ['note~~*', `%/@damdalat\\_/video/${ID}%`]] });
    expect(day).toMatchObject({ table: 'video_previews', op: 'select' });
    expect(upload).toMatchObject({ table: 'video-thumbs', fn: 'upload', payload: { path: `tiktok/${ID}.jpg`, opts: { contentType: 'image/jpeg', upsert: true } } });
    expect(row).toMatchObject({ table: 'video_previews', op: 'insert', payload: {
      provider: 'tiktok', video_id: ID, title: '1 ngày thật ĐẬM lạt', path: `tiktok/${ID}.jpg`, width: 960, height: 540, bytes: 19712,
    } });
  });

  it('uses the paid endpoint and sends the key, when there is one', async () => {
    ENV.MICROLINK_API_KEY = 'ml-key';
    whole();
    net.mockResolvedValueOnce(found()).mockResolvedValueOnce(picture());
    expect((await call()).status).toBe(200);
    expect(asked()[0]).toBe(`https://pro.microlink.io/?url=${encodeURIComponent(PAGE)}`);
    expect(net.mock.calls[0][1].headers).toEqual({ 'x-api-key': 'ml-key' });
  });

  // ── spending the service ──

  it('answers at once for a video that has its picture, asking nobody', async () => {
    h.fake.replies(signedIn, { data: { video_id: ID }, error: null });
    const res = await call();
    expect(await res.json()).toEqual({ ok: true, fresh: false });
    expect(net).not.toHaveBeenCalled();
    expect(writes()).toEqual([]);
  });

  it('refuses a video no check-in links, the caller’s or anybody’s', async () => {
    h.fake.replies(signedIn, NONE, { data: [], error: null }, { data: [], error: null });
    expect((await call()).status).toBe(403);
    expect(net).not.toHaveBeenCalled();
    h.fake.reset();
    h.fake.replies(signedIn, NONE, { data: null, error: { message: 'x' } }, { data: null, error: { message: 'x' } });
    expect((await call()).status).toBe(403);
    expect(net).not.toHaveBeenCalled();
    // Both looks are in the database: the caller's own, then anyone's.
    const [, , mine, anyones] = h.fake.log;
    expect(mine.filters).toEqual([['user_id', 'u1'], ['note~~*', `%/@damdalat\\_/video/${ID}%`]]);
    expect(anyones).toMatchObject({ table: 'checkins', op: 'select', limit: 1, filters: [['note~~*', `%/@damdalat\\_/video/${ID}%`]] });
    expect(misses()).toEqual([]);
  });

  // A check-in older than covers, read by someone else (3 Dec 2026: one
  // of three was in that state). The reader's ask makes the cover.
  it('makes the cover for a reader, when somebody’s check-in links the video', async () => {
    h.fake.replies(signedIn, NONE, { data: [], error: null }, LINKED, NONE, QUIET_DAY, OK, OK);
    net.mockResolvedValueOnce(found()).mockResolvedValueOnce(picture());
    const before = Date.now();
    const res = await call();
    expect(await res.json()).toEqual({ ok: true, fresh: true });
    // Asked first whether it was tried in the last day.
    const lately = h.fake.log[4];
    expect(lately).toMatchObject({ table: 'video_preview_misses', op: 'select' });
    expect(lately.filters.slice(0, 2)).toEqual([['provider', 'tiktok'], ['video_id', ID]]);
    const [what, since] = lately.filters[2] as [string, string];
    expect(what).toBe('last_at>=');
    expect(Date.parse(since)).toBeGreaterThanOrEqual(before - 86400000);
    expect(Date.parse(since)).toBeLessThanOrEqual(Date.now() - 86400000);
    expect(writes().map((w) => w.table)).toEqual(['video-thumbs', 'video_previews']);
    expect(misses()).toEqual([]);
  });

  it('leaves a video that gave no picture lately alone, when it is a reader who asks', async () => {
    h.fake.replies(signedIn, NONE, { data: [], error: null }, LINKED, { data: { last_at: '2026-12-03T10:00:00Z' }, error: null });
    expect((await call()).status).toBe(429);
    expect(net).not.toHaveBeenCalled();
    expect(h.fake.log).toHaveLength(5);
  });

  // The author saving their note is how a failed cover was retried
  // before, and still is: the rest is for readers.
  it('tries again at once for the video’s own author, without looking for a miss', async () => {
    whole();
    net.mockResolvedValueOnce(found()).mockResolvedValueOnce(picture());
    expect((await call()).status).toBe(200);
    expect(h.fake.log.some((q) => q.table === 'video_preview_misses')).toBe(false);
  });

  it('writes down a try that found no picture, whatever went wrong after the service was asked', async () => {
    const tries: [string, () => void, number][] = [
      ['the service did not answer', () => { net.mockRejectedValueOnce(new Error('timed out')); }, 502],
      ['the service refused', () => { net.mockResolvedValueOnce(microlink(null, { status: 429, said: 'fail' })); }, 502],
      ['three bot walls', () => { net.mockImplementation(async () => microlink({ image: { url: 'https://www.akamai.com/x.svg' } })); }, 422],
      ['not a picture', () => { net.mockResolvedValueOnce(found()).mockResolvedValueOnce(picture(10, 'text/html')); }, 422],
      ['a picture that did not arrive', () => { net.mockResolvedValueOnce(found()).mockRejectedValueOnce(new Error('reset')); }, 502],
      ['an empty picture', () => { net.mockResolvedValueOnce(found()).mockResolvedValueOnce(picture(0)); }, 422],
    ];
    for (const [what, arrange, status] of tries) {
      h.fake.reset(); net.mockReset();
      h.fake.replies(signedIn, NONE, LINKED, QUIET_DAY, OK);
      arrange();
      const before = Date.now();
      expect((await call()).status, what).toBe(status);
      expect(misses(), what).toHaveLength(1);
      const [note] = misses();
      expect(note, what).toMatchObject({ upsert: true, payload: { provider: 'tiktok', video_id: ID } });
      expect(Date.parse((note.payload as { last_at: string }).last_at), what).toBeGreaterThanOrEqual(before);
      expect(writes(), what).toEqual([]);
    }
  });

  it('writes no miss for what was never tried, or for a failure of our own', async () => {
    // The day's ceiling: the service was not asked.
    h.fake.replies(signedIn, NONE, LINKED, { count: 100, error: null });
    expect((await call()).status).toBe(429);
    expect(misses()).toEqual([]);
    // Our storage refused a good picture: the video has one.
    h.fake.reset();
    h.fake.replies(signedIn, NONE, LINKED, QUIET_DAY, { data: null, error: { message: 'bucket' } });
    net.mockResolvedValueOnce(found()).mockResolvedValueOnce(picture());
    expect((await call()).status).toBe(502);
    expect(misses()).toEqual([]);
  });

  it('stops at a hundred new previews in a day, and counts the day', async () => {
    h.fake.replies(signedIn, NONE, LINKED, { count: 100, error: null });
    const before = Date.now();
    expect((await call()).status).toBe(429);
    expect(net).not.toHaveBeenCalled();
    const since = new Date(h.fake.log[3].filters[0][1] as string).getTime();
    expect(h.fake.log[3].filters[0][0]).toBe('created_at>=');
    expect(before - since).toBeGreaterThanOrEqual(86400000 - 50);
    expect(before - since).toBeLessThan(86400000 + 5000);
    // One short of it, and a count the database could not give, go on.
    h.fake.reset(); h.fake.replies(signedIn, NONE, LINKED, { count: 99, error: null }, OK, OK);
    net.mockResolvedValueOnce(found()).mockResolvedValueOnce(picture());
    expect((await call()).status).toBe(200);
    h.fake.reset(); h.fake.replies(signedIn, NONE, LINKED, { count: null, error: null }, OK, OK);
    net.mockResolvedValueOnce(found()).mockResolvedValueOnce(picture());
    expect((await call()).status).toBe(200);
  });

  // ── what the service says ──

  it.each([
    ['did not answer', () => net.mockRejectedValueOnce(new Error('timed out')), 'the preview service did not answer'],
    ['answered with nonsense', () => net.mockResolvedValueOnce(new Response('<html>')), 'the preview service did not answer'],
    ['answered an error', () => net.mockResolvedValueOnce(microlink(null, { status: 429, said: 'fail' })), 'the preview service refused'],
    ['said fail with a 200', () => net.mockResolvedValueOnce(microlink({}, { said: 'fail' })), 'the preview service refused'],
    ['said success with nothing', () => net.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'success' }))), 'the preview service refused'],
  ])('writes nothing when Microlink %s', async (_what, arrange, error) => {
    h.fake.replies(signedIn, NONE, LINKED, QUIET_DAY);
    arrange();
    const res = await call();
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error });
    expect(writes()).toEqual([]);
  });

  // The address comes from a third party: only TikTok's image hosts, https.
  // Anything else is not taken as the video's picture — and is asked about
  // again, since what TikTok hands the service is sometimes its bot wall.
  it.each([
    ['no picture at all', {}],
    ['a picture with no address', { image: { width: 1 } }],
    ['an address that is not one', { image: { url: 'not a url' } }],
    ['an address that is not text', { image: { url: 7 } }],
    ['another site', { image: { url: 'https://evil.test/x.jpg' } }],
    ['the bot wall’s logo', { image: { url: 'https://www.akamai.com/site/im-demo/perceptual-standard.svg', type: 'svg', width: 123, height: 50 } }],
    ['a look-alike host', { image: { url: 'https://tiktokcdn-us.com.evil.test/x.jpg' } }],
    ['the suffix with no dot before it', { image: { url: 'https://eviltiktokcdn.com.evil.test/x.jpg' } }],
    ['an address on our own network', { image: { url: 'https://169.254.169.254/latest/meta-data' } }],
    ['plain http from the right host', { image: { url: 'http://p16-sign.tiktokcdn-us.com/x.jpg' } }],
  ])('fetches nothing for %s, however often it is given', async (_what, data) => {
    h.fake.replies(signedIn, NONE, LINKED, QUIET_DAY);
    net.mockImplementation(async () => microlink({ title: 't', image: null, ...data }));
    expect((await call()).status).toBe(422);
    // The service, three times — the second and third past its cache —
    // and never the address it gave.
    const q = `https://api.microlink.io/?url=${encodeURIComponent(PAGE)}`;
    expect(asked()).toEqual([q, `${q}&force=true`, `${q}&force=true`]);
    expect(writes()).toEqual([]);
  });

  // Seen on 3 Dec 2026: the wall first, the video a minute later.
  it('asks again past the service’s cache when TikTok answered it with its bot wall, and takes the video’s own picture', async () => {
    whole();
    net.mockResolvedValueOnce(microlink({ title: 'Access Denied', image: { url: 'https://www.akamai.com/x.svg', width: 123, height: 50 } }))
      .mockResolvedValueOnce(found({ title: 'Một chiều cuối năm | TikTok', image: { url: IMG, width: 540, height: 960 } }))
      .mockResolvedValueOnce(picture());
    expect((await call()).status).toBe(200);
    const q = `https://api.microlink.io/?url=${encodeURIComponent(PAGE)}`;
    expect(asked()).toEqual([q, `${q}&force=true`, IMG]);
    // The second answer's words and sides, not the wall's.
    expect(h.fake.log[5].payload).toMatchObject({ title: 'Một chiều cuối năm', width: 540, height: 960 });
  });

  it('does not ask a service that failed a second time', async () => {
    h.fake.replies(signedIn, NONE, LINKED, QUIET_DAY);
    net.mockResolvedValueOnce(microlink({ image: { url: 'https://www.akamai.com/x.svg' } })).mockRejectedValueOnce(new Error('timed out'));
    expect((await call()).status).toBe(502);
    expect(net).toHaveBeenCalledTimes(2);
    h.fake.reset(); net.mockReset();
    h.fake.replies(signedIn, NONE, LINKED, QUIET_DAY);
    net.mockResolvedValueOnce(microlink(null, { status: 429, said: 'fail' }));
    expect((await call()).status).toBe(502);
    expect(net).toHaveBeenCalledTimes(1);
  });

  it.each(['p16-sign-va.tiktokcdn.com', 'p19-sign.tiktokcdn-eu.com', 'p16-sg.ibyteimg.com', 'x.byteimg.com', 'p16.muscdn.com'])(
    'takes a picture from %s', async (host) => {
      whole();
      net.mockResolvedValueOnce(found({ image: { url: `https://${host}/a.webp` } })).mockResolvedValueOnce(picture(500, 'image/webp; charset=binary'));
      expect((await call()).status).toBe(200);
      expect(asked()[1]).toBe(`https://${host}/a.webp`);
      // The kind is what arrived, not what the address ends in; the sides
      // the service did not give are not guessed.
      expect(h.fake.log[4].payload).toMatchObject({ path: `tiktok/${ID}.webp`, opts: { contentType: 'image/webp' } });
      expect(h.fake.log[5].payload).toMatchObject({ width: null, height: null, bytes: 500 });
    });

  // ── what arrives ──

  it.each([
    ['is not an image', () => picture(100, 'text/html')],
    ['says no kind', () => new Response(new Uint8Array(10))],
    ['is an error page', () => picture(100, 'image/jpeg', 403)],
    ['is empty', () => picture(0)],
    ['has no body', () => new Response(null, { headers: { 'content-type': 'image/png' } })],
    // One byte past the megabyte, whatever its length header would say.
    ['runs past a megabyte', () => picture(1048577)],
  ])('stores nothing for a picture that %s', async (_what, body) => {
    h.fake.replies(signedIn, NONE, LINKED, QUIET_DAY);
    net.mockResolvedValueOnce(found()).mockResolvedValueOnce(body());
    expect((await call()).status).toBe(422);
    expect(writes()).toEqual([]);
  });

  it('takes a picture of exactly a megabyte, in as many pieces as it comes', async () => {
    whole();
    const pieces = [new Uint8Array(1048000), new Uint8Array(576)];
    const stream = new ReadableStream<Uint8Array>({ pull(c) { const p = pieces.shift(); if (p) c.enqueue(p); else c.close(); } });
    net.mockResolvedValueOnce(found()).mockResolvedValueOnce(new Response(stream, { headers: { 'content-type': 'image/png' } }));
    expect((await call()).status).toBe(200);
    expect(h.fake.log[5].payload).toMatchObject({ bytes: 1048576, path: `tiktok/${ID}.png` });
  });

  it('says so when the picture did not arrive', async () => {
    h.fake.replies(signedIn, NONE, LINKED, QUIET_DAY);
    net.mockResolvedValueOnce(found()).mockRejectedValueOnce(new Error('redirected'));
    const res = await call();
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'the picture did not arrive' });
    expect(writes()).toEqual([]);
  });

  // ── the title and the sides ──

  it.each([
    ['1 ngày thật ĐẬM lạt (@damdalat_) on TikTok', '1 ngày thật ĐẬM lạt'],
    ['Sáng ở Đà Lạt | TikTok', 'Sáng ở Đà Lạt'],
    ['  A title of its own  ', 'A title of its own'],
    ['(@damdalat_) on TikTok', null],
    ['', null],
    [undefined, null],
    [42, null],
    ['x'.repeat(250), 'x'.repeat(200)],
  ])('keeps the video’s own words of %j', async (title, kept) => {
    whole();
    net.mockResolvedValueOnce(found({ title, image: { url: IMG, width: 960.5, height: 5000 } })).mockResolvedValueOnce(picture());
    expect((await call()).status).toBe(200);
    // A side that is not a whole number within reason is not recorded.
    expect(h.fake.log[5].payload).toMatchObject({ title: kept, width: null, height: null });
  });

  // ── our own two writes ──

  it('records nothing when the picture could not be stored', async () => {
    h.fake.replies(signedIn, NONE, LINKED, QUIET_DAY, { data: null, error: { message: 'bucket' } });
    net.mockResolvedValueOnce(found()).mockResolvedValueOnce(picture());
    const res = await call();
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'could not store the picture' });
    expect(h.fake.log.filter((q) => q.op === 'insert')).toEqual([]);
  });

  it('is content when another request recorded the same video first, and not with any other failure', async () => {
    h.fake.replies(signedIn, NONE, LINKED, QUIET_DAY, OK, { data: null, error: { code: '23505', message: 'duplicate' } });
    net.mockResolvedValueOnce(found()).mockResolvedValueOnce(picture());
    const res = await call();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, fresh: false });

    h.fake.reset();
    h.fake.replies(signedIn, NONE, LINKED, QUIET_DAY, OK, { data: null, error: { code: '23514', message: 'check' } });
    net.mockResolvedValueOnce(found()).mockResolvedValueOnce(picture());
    expect((await call()).status).toBe(502);
  });
});
