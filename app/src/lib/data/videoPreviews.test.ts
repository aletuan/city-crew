// A video's cover and title, as a card reads them: the one row, by the
// id found in the note, and the picture's address in our own bucket.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { fakeSupabase } from '../testing';

const h = vi.hoisted(() => ({ fake: null as unknown as ReturnType<typeof fakeSupabase> }));
vi.mock('../supabase', async () => {
  const { fakeSupabase } = await import('../testing');
  h.fake = fakeSupabase();
  return { supabase: h.fake.client };
});

import { askForCover, coverBeingMade, fetchVideoPreview, forgetAskedCovers, makeCover, onCoverAnswer } from './videoPreviews';

const ID = '7710571301353606408';
beforeEach(() => { h.fake.reset(); forgetAskedCovers(); });

describe('fetchVideoPreview', () => {
  it('reads the video’s row, and gives the picture’s address in our bucket', async () => {
    h.fake.replies({ data: { title: '1 ngày thật ĐẬM lạt', path: `tiktok/${ID}.jpg`, width: 960, height: 540 } });
    expect(await fetchVideoPreview('tiktok', ID)).toEqual({
      title: '1 ngày thật ĐẬM lạt', uri: `https://storage.test/video-thumbs/tiktok/${ID}.jpg`, width: 960, height: 540,
    });
    expect(h.fake.log[0]).toMatchObject({
      table: 'video_previews', op: 'select', payload: 'title, path, width, height',
      filters: [['provider', 'tiktok'], ['video_id', ID]],
    });
  });

  it('is null for a video with no cover — and that is not an error', async () => {
    h.fake.replies({ data: null, error: null });
    expect(await fetchVideoPreview('tiktok', ID)).toBeNull();
  });

  it('keeps a missing title and missing sides as they are', async () => {
    h.fake.replies({ data: { title: null, path: `tiktok/${ID}.webp`, width: null, height: null } });
    expect(await fetchVideoPreview('tiktok', ID)).toEqual({
      title: null, uri: `https://storage.test/video-thumbs/tiktok/${ID}.webp`, width: null, height: null,
    });
  });

  it('throws what the database refused with', async () => {
    h.fake.replies({ data: null, error: { message: 'permission denied' } });
    await expect(fetchVideoPreview('tiktok', ID)).rejects.toThrow('permission denied');
  });
});

describe('askForCover', () => {
  const URL = `https://www.tiktok.com/@damdalat_/video/${ID}`;
  const signedIn = { data: { session: { user: { id: 'u1' } } }, error: null };
  const asks = () => h.fake.log.filter((c) => c.op === 'invoke');

  it('asks `video-preview` about the video, for a reader who is signed in', async () => {
    h.fake.replies(signedIn, { data: { ok: true } });
    await askForCover(URL);
    expect(asks()).toEqual([{ fn: 'video-preview', op: 'invoke', payload: { url: URL }, filters: [] }]);
  });

  it('asks once for a video however many cards find it missing, and again for another', async () => {
    h.fake.replies(signedIn, { data: null }, signedIn, { data: null });
    await askForCover(URL);
    await askForCover(URL);
    expect(asks()).toHaveLength(1);
    await askForCover(`${URL}9`);
    expect(asks()).toHaveLength(2);
  });

  it('sends nothing for a guest — and asks once they have signed in', async () => {
    h.fake.replies({ data: { session: null }, error: null }, signedIn, { data: null });
    await askForCover(URL);
    expect(asks()).toEqual([]);
    await askForCover(URL);
    expect(asks()).toHaveLength(1);
  });

  it('sends nothing, and does not throw, when the session cannot be read; the next card may ask', async () => {
    h.fake.replies({ throws: new Error('storage') }, { data: null }, signedIn, { data: null });
    await expect(askForCover(URL)).resolves.toBeUndefined();
    expect(asks()).toEqual([]);
    h.fake.reset();
    h.fake.replies({ data: null, error: null });
    await askForCover(URL);
    expect(asks()).toEqual([]);
  });

  // Twice: as the ask goes out (the wait can be drawn) and when its
  // answer is in (the cover can be looked for).
  it('tells whoever is drawing the video as the ask goes out and when it is answered — them, and nobody drawing another', async () => {
    const seen: boolean[] = [];
    const mine = vi.fn(() => { seen.push(coverBeingMade(URL)); });
    const twin = vi.fn(); const other = vi.fn(); const gone = vi.fn();
    onCoverAnswer(URL, mine); onCoverAnswer(URL, twin); onCoverAnswer(`${URL}9`, other);
    onCoverAnswer(URL, gone)();
    expect(coverBeingMade(URL)).toBe(false);
    h.fake.replies(signedIn, { data: { ok: true } });
    const asked = askForCover(URL);
    // The session is read first: nothing is out yet.
    expect(seen).toEqual([]);
    await asked;
    expect(seen).toEqual([true, false]);
    expect(coverBeingMade(`${URL}9`)).toBe(false);
    expect([twin.mock.calls.length, other.mock.calls.length, gone.mock.calls.length]).toEqual([2, 0, 0]);
  });

  it('tells them whatever the answer was, and nobody when nothing was asked', async () => {
    const seen: boolean[] = [];
    const off = onCoverAnswer(URL, () => { seen.push(coverBeingMade(URL)); });
    h.fake.replies(signedIn, { throws: new Error('offline') }, { data: { session: null }, error: null });
    await askForCover(URL);
    expect(seen).toEqual([true, false]);
    // Already asked this opening: silence.
    await askForCover(URL);
    expect(seen).toHaveLength(2);
    // The last listener gone, a later answer has nobody to tell.
    off();
    await makeCover(URL);
    expect(seen).toHaveLength(2);
    expect(coverBeingMade(URL)).toBe(false);
  });

  it('is making nothing for a guest', async () => {
    const heard = vi.fn();
    onCoverAnswer(URL, heard);
    h.fake.replies({ data: { session: null }, error: null });
    await askForCover(URL);
    expect(heard).not.toHaveBeenCalled();
  });
});

describe('makeCover', () => {
  const URL = `https://www.tiktok.com/@damdalat_/video/${ID}`;
  const asks = () => h.fake.log.filter((c) => c.op === 'invoke');

  it('asks every time, without reading the session, and tells the card', async () => {
    const heard = vi.fn();
    onCoverAnswer(URL, heard);
    h.fake.replies({ data: { ok: true } }, { data: { ok: true } });
    await makeCover(URL);
    await makeCover(URL);
    expect(h.fake.log.map((c) => c.op)).toEqual(['invoke', 'invoke']);
    // Out and answered, for each.
    expect(heard).toHaveBeenCalledTimes(4);
  });

  it('is this opening’s ask for the video: the card that finds no cover sends no second', async () => {
    h.fake.replies({ data: null });
    await makeCover(URL);
    await askForCover(URL);
    expect(asks()).toHaveLength(1);
    expect(h.fake.log).toHaveLength(1);
  });
});
