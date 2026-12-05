// A video in a note: what is read as one, what the words are without it,
// and what a note becomes when it is saved. The links are the two of
// issue #1739, as the owner's phone gave them on 2 Dec 2026.

import { describe, expect, it, vi } from 'vitest';
import { carriesLink, noteParts, playerUrl, serviceName, settled, shortLinkIn, staysInPlayer, videoIn, videoUrl, type NoteVideo } from './noteVideo';

const SHORT = 'https://vt.tiktok.com/ZSsCtFJTa/';
const FULL = 'https://www.tiktok.com/@damdalat_/video/7710571301353606408';
const SHARED = `${FULL}?_r=1&_t=ZS-9BtZMIqaeiC`;
const VIDEO: NoteVideo = { provider: 'tiktok', creator: 'damdalat_', id: '7710571301353606408', kind: 'video', url: FULL };

describe('videoIn', () => {
  it('reads the creator and the post out of a full link, wherever it stands', () => {
    expect(videoIn(`${FULL}\nLove the moment`)).toEqual({ words: 'Love the moment', video: VIDEO });
    expect(videoIn(`Love the moment ${FULL}`)).toEqual({ words: 'Love the moment', video: VIDEO });
    expect(videoIn(`Sáng nay ${FULL} ở tầng trên`)).toEqual({ words: 'Sáng nay ở tầng trên', video: VIDEO });
  });

  it('leaves no words for a note that was only the link', () => {
    expect(videoIn(FULL)).toEqual({ words: '', video: VIDEO });
  });

  // The address a press opens is built from the two parts: the sharer's
  // `_r` and `_t`, a trailing slash, `m.` and plain http are all gone.
  it('opens the creator and the post, and nothing else the link carried', () => {
    expect(videoIn(SHARED).video?.url).toBe(FULL);
    expect(videoIn('http://m.tiktok.com/@a.b_c/video/123456789012/ ok')).toEqual({
      words: 'ok', video: { provider: 'tiktok', creator: 'a.b_c', id: '123456789012', kind: 'video', url: videoUrl('a.b_c', '123456789012') },
    });
    expect(videoIn(`${FULL}#x`).words).toBe('');
  });

  it('keeps the lines of a note, and no gap where the link stood alone', () => {
    expect(videoIn(`Một\n${FULL}\nHai`).words).toBe('Một\nHai');
    expect(videoIn(`Một\n\n${FULL}\n\nHai`).words).toBe('Một\n\nHai');
  });

  it('takes the first of two, and leaves the second among the words', () => {
    const other = 'https://www.tiktok.com/@other/video/7000000000000000001';
    expect(videoIn(`${FULL} ${other}`)).toEqual({ words: other, video: VIDEO });
  });

  it.each([
    ['a short link, which only TikTok can follow', SHORT],
    ['a profile', 'https://www.tiktok.com/@damdalat_'],
    ['another host with the same path', 'https://tiktok.com.evil.test/@a/video/7710571301353606408'],
    ['a look-alike host', 'https://nottiktok.com/@a/video/7710571301353606408'],
    ['an id too short to be one', 'https://www.tiktok.com/@a/video/123'],
    ['a post of a kind there is no player for', 'https://www.tiktok.com/@a/live/7710571301353606408'],
    ['plain words', 'Love the moment'],
  ])('is not a video: %s', (_what, note) => {
    expect(videoIn(note)).toEqual({ words: note, video: null });
  });

  // Pictures set to music, shared by the same links and played by the
  // same player. Words until 6 Dec 2026, when the owner pasted one.
  it('reads a slideshow as it reads a video, and keeps which it is in the address it opens', () => {
    const PHOTO = 'https://www.tiktok.com/@damdalat_/photo/7710571301353606408';
    expect(videoIn(`Quay về với thiên nhiên.\n\n${PHOTO}?_r=1`)).toEqual({
      words: 'Quay về với thiên nhiên.',
      video: { provider: 'tiktok', creator: 'damdalat_', id: '7710571301353606408', kind: 'photo', url: PHOTO },
    });
    // The pattern takes either case; the address is written in one.
    expect(videoIn(PHOTO.replace('/photo/', '/PHOTO/')).video).toMatchObject({ kind: 'photo', url: PHOTO });
    expect(videoIn(FULL.replace('/video/', '/Video/')).video).toMatchObject({ kind: 'video', url: FULL });
    // The player is the post's, whatever it is.
    expect(playerUrl(videoIn(PHOTO).video!)).toBe(playerUrl(VIDEO));
  });

  it('answers a note nobody wrote', () => {
    expect(videoIn(null)).toEqual({ words: '', video: null });
    expect(videoIn(undefined)).toEqual({ words: '', video: null });
  });
});

describe('noteParts', () => {
  it('is the note as written with the flag off, and the video with it on', () => {
    expect(noteParts(`${FULL} hi`, false)).toEqual({ words: `${FULL} hi`, video: null });
    expect(noteParts(null, false)).toEqual({ words: '', video: null });
    expect(noteParts(`${FULL} hi`, true)).toEqual({ words: 'hi', video: VIDEO });
  });
});

describe('shortLinkIn and carriesLink', () => {
  it('finds what the share sheet copies, in each of its three shapes', () => {
    expect(shortLinkIn(`${SHORT}\nLove the moment`)).toBe(SHORT);
    expect(shortLinkIn('xem https://vm.tiktok.com/ZMrRs9oPp nhé')).toBe('https://vm.tiktok.com/ZMrRs9oPp');
    expect(shortLinkIn('https://www.tiktok.com/t/ZTabc123/?k=1 hi')).toBe('https://www.tiktok.com/t/ZTabc123/?k=1');
    expect(shortLinkIn(FULL)).toBeNull();
    expect(shortLinkIn('https://vt.tiktok.com.evil.test/ZSsCtFJTa/')).toBeNull();
    expect(shortLinkIn(null)).toBeNull();
  });

  it('says whether a save has a link to settle', () => {
    expect(carriesLink(SHORT)).toBe(true);
    expect(carriesLink(`hi ${SHARED}`)).toBe(true);
    expect(carriesLink('Love the moment')).toBe(false);
    expect(carriesLink(null)).toBe(false);
  });
});

describe('settled', () => {
  const never = vi.fn(async () => null as string | null);

  it('strips who shared a full link, and asks nobody', async () => {
    expect(await settled(`${SHARED}\nLove the moment`, never, 280)).toBe(`${FULL}\nLove the moment`);
    expect(await settled(FULL, never, 280)).toBe(FULL);
    expect(never).not.toHaveBeenCalled();
  });

  it('asks where a short link leads, and writes the creator and the post in its place', async () => {
    const resolve = vi.fn(async () => SHARED);
    expect(await settled(`${SHORT}\nLove the moment`, resolve, 280)).toBe(`${FULL}\nLove the moment`);
    expect(resolve).toHaveBeenCalledWith(SHORT);
  });

  it('leaves the note as typed when the link led nowhere, or somewhere that is not a video', async () => {
    const note = `${SHORT} hi`;
    expect(await settled(note, async () => null, 280)).toBe(note);
    expect(await settled(note, async () => 'https://www.tiktok.com/@a/live/7710571301353606408', 280)).toBe(note);
    expect(await settled(note, async () => 'https://evil.test/@a/video/7710571301353606408', 280)).toBe(note);
  });

  it('settles a slideshow as a slideshow, from a short link and from a full one', async () => {
    const PHOTO = 'https://www.tiktok.com/@damdalat_/photo/7710571301353606408';
    expect(await settled(`${SHORT}\n\nhi`, async () => `${PHOTO}?_r=1&_t=x`, 280)).toBe(`${PHOTO}\n\nhi`);
    expect(await settled(`${PHOTO}?_r=1&_t=x hi`, async () => { throw new Error('asked'); }, 280)).toBe(`${PHOTO} hi`);
  });

  // A full link is longer than the short one it replaces.
  it('leaves a note that would no longer fit as typed', async () => {
    const tight = `${SHORT} ${'a'.repeat(240)}`;
    expect(tight.length).toBeLessThanOrEqual(280);
    expect(await settled(tight, async () => FULL, 280)).toBe(tight);
    expect(await settled(tight, async () => FULL, 400)).toBe(`${FULL} ${'a'.repeat(240)}`);
    // The same bound for a full link whose tidying is the longer form.
    const plain = 'http://tiktok.com/@damdalat_/video/7710571301353606408';
    expect(await settled(plain, never, plain.length)).toBe(plain);
  });

  it('has nothing to do for words, and for no note', async () => {
    expect(await settled('Love the moment', never, 280)).toBe('Love the moment');
    expect(await settled(null, never, 280)).toBeNull();
    expect(await settled('', never, 280)).toBe('');
  });
});

// What the chip prints and the sheet loads: asked of the video, so
// neither spells a service's name or its player's address.
describe('a video’s service', () => {
  it('has a name, and a player for the post', () => {
    expect(serviceName(VIDEO)).toBe('TikTok');
    // TikTok's documented embed player, by post id; playing at once, and
    // nobody else's videos after it.
    expect(playerUrl(VIDEO)).toBe('https://www.tiktok.com/player/v1/7710571301353606408?autoplay=1&rel=0');
  });

  it('keeps the player’s frame on the player, and off the rest of the service’s site', () => {
    expect(staysInPlayer(VIDEO, playerUrl(VIDEO))).toBe(true);
    expect(staysInPlayer(VIDEO, 'https://www.tiktok.com/player/v1/7000000000000000001')).toBe(true);
    expect(staysInPlayer(VIDEO, 'https://www.tiktok.com/@damdalat_')).toBe(false);
    expect(staysInPlayer(VIDEO, FULL)).toBe(false);
    expect(staysInPlayer(VIDEO, 'https://www.tiktok.com.evil.test/player/v1/1')).toBe(false);
    expect(staysInPlayer(VIDEO, 'https://apps.apple.com/app/tiktok/id835599320')).toBe(false);
  });
});
