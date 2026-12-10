// `fetchPlaceGlance` against the fake client: what is asked, and what an
// answer becomes — the server's shape is `place_glance_test.sql`'s to hold.

import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ fake: null as ReturnType<typeof import('../testing').fakeSupabase> | null }));
vi.mock('../supabase', async () => {
  const { fakeSupabase } = await import('../testing');
  h.fake = fakeSupabase();
  return { supabase: h.fake.client };
});

import { fetchPlaceGlance } from './glance';

const fake = () => h.fake!;
beforeEach(() => fake().reset());

describe('fetchPlaceGlance', () => {
  it('asks the one function for this place, and reads its answer as the sheet holds it', async () => {
    fake().replies({ data: {
      photos: [{ id: 'p2', photo_uri: 'https://x/2.jpg' }, { id: 'p3', photo_uri: 'https://x/3.jpg' }],
      photo_count: 10,
      visits: [{ id: 'k1', user_id: 'u2', handle: 'trang', full_name: 'Trang', avatar_url: 'https://x/a.jpg', day: '2026-12-02', note: ' Cửa chớp xanh. ' }],
      count: 2,
    } });
    expect(await fetchPlaceGlance('dom')).toEqual({
      photos: [{ id: 'p2', photo_uri: 'https://x/2.jpg' }, { id: 'p3', photo_uri: 'https://x/3.jpg' }],
      photoCount: 10,
      visits: [{ id: 'k1', user_id: 'u2', handle: 'trang', full_name: 'Trang', avatar_url: 'https://x/a.jpg', day: '2026-12-02', note: 'Cửa chớp xanh.' }],
      count: 2,
    });
    expect(fake().log).toEqual([{ op: 'rpc', fn: 'place_glance', payload: { p_slug: 'dom' }, filters: [] }]);
  });

  it('drops a photograph with no address and a visit with no words or no id, and reads what is missing as nothing', async () => {
    fake().replies({ data: {
      photos: [{ id: 'p2', photo_uri: '' }, { photo_uri: 'https://x/no-id.jpg' }, { id: 'p4', photo_uri: 'https://x/4.jpg' }],
      photo_count: '10',
      visits: [
        { id: 'a', note: '   ' },
        { note: 'No id.' },
        { id: 'c', note: null },
        { id: 'd', note: 'Bare.', avatar_url: '' },
      ],
    } });
    expect(await fetchPlaceGlance('dom')).toEqual({
      photos: [{ id: 'p4', photo_uri: 'https://x/4.jpg' }],
      photoCount: 0,
      visits: [{ id: 'd', user_id: '', handle: '', full_name: '', avatar_url: null, day: '', note: 'Bare.' }],
      count: 0,
    });
  });

  it('reads an answer with neither list as an empty glance', async () => {
    fake().replies({ data: { photo_count: 1, count: 3 } });
    expect(await fetchPlaceGlance('dom')).toEqual({ photos: [], photoCount: 1, visits: [], count: 3 });
  });

  it.each([[null], ['nope']])('is null for a place the server does not show (%s)', async (data) => {
    fake().replies({ data });
    expect(await fetchPlaceGlance('gone')).toBeNull();
  });

  it('throws the server’s refusal', async () => {
    fake().replies({ error: { message: 'boom' } });
    await expect(fetchPlaceGlance('dom')).rejects.toThrow('boom');
  });
});
