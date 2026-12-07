// The two Edge Function calls, pinned by name and by body — and by what
// they do *not* do: a refusal and a throw both reach the caller exactly as
// supabase-js gave them, because each caller reads them its own way (see
// the note at the top of `functions.ts`).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ fake: null as ReturnType<typeof import('../testing').fakeSupabase> | null }));
vi.mock('../supabase', async () => {
  const { fakeSupabase } = await import('../testing');
  h.fake = fakeSupabase();
  return { supabase: h.fake.client };
});

import { askVideoPreview, invokeFetchPlace, invokePlanAssist, RESOLVE_WAIT_MS, resolveVideo } from './functions';

const fake = () => h.fake!;
beforeEach(() => fake().reset());

describe.each([
  ['fetch-place', invokeFetchPlace, { action: 'search', query: 'phở', city: 'hanoi' }],
  ['plan-assist', invokePlanAssist, { action: 'parse', text: 'cà phê sáng mai' }],
] as const)('%s', (name, call, body) => {
  it('calls that function with the body as given', async () => {
    fake().replies({ data: { ok: true } });
    expect(await call(body)).toEqual({ data: { ok: true } });
    expect(fake().log).toEqual([{ fn: name, op: 'invoke', payload: body, filters: [] }]);
  });

  // The 401 `searchPlaces` turns into a sign-in sheet is read off this
  // object; a wrapper that threw on it would leave nothing to read.
  it('hands a refusal back rather than throwing it', async () => {
    const error = { message: 'non-2xx', context: { status: 401 } };
    fake().replies({ error });
    expect(await call(body)).toEqual({ error });
  });

  it('lets a request that never left the phone reject', async () => {
    fake().replies({ throws: new Error('offline') });
    await expect(call(body)).rejects.toThrow('offline');
  });
});

// `resolve-video` is the other kind of caller: a note is saved whatever
// this says, so every way it can go wrong is one answer — null.
describe('resolveVideo', () => {
  const SHORT = 'https://vt.tiktok.com/ZSsCtFJTa/';
  const FULL = 'https://www.tiktok.com/@damdalat_/video/7710571301353606408';
  afterEach(() => { vi.useRealTimers(); });

  it('asks the function where the link leads, and answers with the address', async () => {
    fake().replies({ data: { url: FULL } });
    expect(await resolveVideo(SHORT)).toBe(FULL);
    expect(fake().log).toEqual([{ fn: 'resolve-video', op: 'invoke', payload: { url: SHORT }, filters: [] }]);
  });

  it.each([
    ['a refusal', { error: { message: 'non-2xx', context: { status: 422 } } }],
    ['an answer with no address', { data: {} }],
    ['an answer that is not one', { data: null }],
    ['an address that is not a string', { data: { url: 7 } }],
    ['a request that never left the phone', { throws: new Error('offline') }],
  ])('is null for %s', async (_what, reply) => {
    fake().replies(reply);
    expect(await resolveVideo(SHORT)).toBeNull();
  });

  // The save does not wait on TikTok longer than the function itself does.
  it('is null once the wait is over, whatever arrives after', async () => {
    vi.useFakeTimers();
    let arrive: (v: unknown) => void = () => {};
    const invoke = vi.spyOn(fake().client.functions, 'invoke').mockReturnValue(new Promise((done) => { arrive = done; }) as never);
    const led = resolveVideo(SHORT);
    await vi.advanceTimersByTimeAsync(RESOLVE_WAIT_MS - 1);
    let answered = false;
    void led.then(() => { answered = true; });
    await Promise.resolve();
    expect(answered).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await led).toBeNull();
    arrive({ data: { url: FULL }, error: null });
    invoke.mockRestore();
  });
});

// Asked and not waited on: whatever the function says, and whether it
// could be reached at all, the caller hears nothing.
describe('askVideoPreview', () => {
  const FULL = 'https://www.tiktok.com/@damdalat_/video/7710571301353606408';

  it('asks the function about the video', async () => {
    fake().replies({ data: { ok: true, fresh: true } });
    await expect(askVideoPreview(FULL)).resolves.toBeUndefined();
    expect(fake().log).toEqual([{ fn: 'video-preview', op: 'invoke', payload: { url: FULL }, filters: [] }]);
  });

  it.each([
    ['a refusal', { error: { message: 'non-2xx', context: { status: 403 } } }],
    ['a request that never left the phone', { throws: new Error('offline') }],
  ])('is as quiet about %s', async (_what, reply) => {
    fake().replies(reply);
    await expect(askVideoPreview(FULL)).resolves.toBeUndefined();
  });
});
