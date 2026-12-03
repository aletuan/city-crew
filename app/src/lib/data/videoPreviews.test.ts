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

import { fetchVideoPreview } from './videoPreviews';

const ID = '7710571301353606408';
beforeEach(() => { h.fake.reset(); });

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
