// Signed links on the phone: what is read back is only what can be
// handed to an image, and what is written is the newest, to a bound.

import { describe, expect, it } from 'vitest';
import { LINKS_KEPT, packLinks, parseLinks } from './signedLinks';

describe('parseLinks', () => {
  it('reads back what packLinks wrote', () => {
    const links = new Map([['u/k/a.jpg', { url: 'https://a', until: 5 }], ['u/k/b.jpg', { url: 'https://b', until: 9 }]]);
    expect(parseLinks(packLinks(links))).toEqual(links);
  });

  it.each([
    ['nothing', null], ['an empty string', ''], ['what does not parse', '{'], ['an object', '{"a":1}'], ['a word', '"x"'],
  ])('is empty for %s', (_, raw) => {
    expect(parseLinks(raw).size).toBe(0);
  });

  it('drops a row that is not a path, a link and an hour, and keeps the rest', () => {
    const raw = JSON.stringify([
      'x', ['', 'https://a', 1], ['p', '', 1], ['p', 'https://a', '1'], ['p', 'https://a', null], [1, 'https://a', 1],
      ['p', 2, 1], ['p', 'https://a'], ['ok', 'https://ok', 7],
    ]);
    expect([...parseLinks(raw)]).toEqual([['ok', { url: 'https://ok', until: 7 }]]);
  });
});

describe('packLinks', () => {
  it('keeps the links that expire last, to the bound', () => {
    const links = new Map(Array.from({ length: LINKS_KEPT + 5 }, (_, i) => [`p${i}`, { url: `https://${i}`, until: i }] as const));
    const back = parseLinks(packLinks(links));
    expect(back.size).toBe(LINKS_KEPT);
    expect(back.has('p4')).toBe(false);
    expect(back.has('p5')).toBe(true);
    expect(back.has(`p${LINKS_KEPT + 4}`)).toBe(true);
  });

  it('takes a smaller bound, newest first', () => {
    const links = new Map([['old', { url: 'https://o', until: 1 }], ['new', { url: 'https://n', until: 2 }]]);
    expect(packLinks(links, 1)).toBe(JSON.stringify([['new', 'https://n', 2]]));
  });
});
