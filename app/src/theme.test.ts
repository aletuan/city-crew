// The one colour in the system whose value is an argument rather than a
// choice, and the argument is measurable.
//
// Every palette is measured, not only the one the test runner loads: a
// look the runner never wears would otherwise ship unread. The punishing
// case for the veil is a dark ground — a near-black disc thinned over a
// Google tile, which is always pale because `MiniMap` passes no night
// style — but the light looks are held to the same numbers.

import { describe, expect, it } from 'vitest';
import { LOOK_DEFS, type Pinned } from './lib/look';
import { colors, coverScrim, LOOKS, mosaicScrim, PALETTES, switchOnOf, type, type Palette } from './theme';

/** `rgba(r,g,b,a)` → the three channels and the alpha. */
function rgba(value: unknown): { rgb: [number, number, number]; alpha: number } {
  const m = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(String(value));
  if (!m) throw new Error(`not an rgba string: ${String(value)}`);
  return { rgb: [Number(m[1]), Number(m[2]), Number(m[3])], alpha: Number(m[4]) };
}

function hex(value: unknown): [number, number, number] {
  const s = String(value);
  return [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) as [number, number, number];
}

function luminance([r, g, b]: [number, number, number]): number {
  const lin = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrast(a: [number, number, number], b: [number, number, number]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The veil composited over what is behind it. */
function over(veil: ReturnType<typeof rgba>, tile: [number, number, number]): [number, number, number] {
  return veil.rgb.map((c, i) => Math.round(veil.alpha * c + (1 - veil.alpha) * tile[i])) as [number, number, number];
}

/**
 * What a Google tile is, at the five colours it spends most of its area
 * on. Sampled off the map previews this app actually draws, and light in
 * every case: no map in this app asks for the night style except
 * `PlacesMap`, and no floating control sits on that one.
 */
const TILES: Record<string, [number, number, number]> = {
  'white road': [0xFF, 0xFF, 0xFF],
  'pale land': [0xF2, 0xEF, 0xE9],
  'park green': [0xC8, 0xE6, 0xC9],
  water: [0xAA, 0xDA, 0xFF],
  'road casing': [0xBF, 0xBF, 0xBF],
};

const NAMED = Object.entries(PALETTES);

describe('bgElevatedVeil', () => {
  // One of the palette's own grounds, thinned: the elevated one on paper
  // and on charcoal, the page itself on the coffee brown, whose elevated
  // brown is too light to hold the coral over a white road (see the
  // token's note).
  it.each(NAMED)('is a ground of %s thinned, not a wash of its own', (_, p) => {
    const veil = rgba(p.bgElevatedVeil);
    expect([hex(p.bg), hex(p.bgElevated)]).toContainEqual(veil.rgb);
    expect(veil.alpha).toBeLessThan(1);
  });

  // The whole point of the number. A control that floats over a map has
  // to keep a ground its glyph can stand on; thin it too far and the
  // glyph is reading against the tiles instead, which change at every
  // address. 4.5 rather than the 3:1 a glyph is held to, because these
  // are the one control their cards exist for.
  it.each(NAMED)('keeps the %s accent glyph at 4.5:1 over every tile a map puts under it', (_, p) => {
    const veil = rgba(p.bgElevatedVeil);
    const glyph = hex(p.accent);
    for (const [name, tile] of Object.entries(TILES)) {
      expect(contrast(glyph, over(veil, tile)), `glyph over ${name}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  // It still has to *look* thinned. A veil at 0.99 would pass the test
  // above and be a lie about what the token is for.
  it.each(NAMED)('lets enough of the map through %s to read as translucent', (_, p) => {
    expect(rgba(p.bgElevatedVeil).alpha).toBeLessThanOrEqual(0.9);
  });
});

// The three text steps, on the two grounds they are drawn on — the step
// that went unmeasured until it was found at 3.6:1 was charcoal's third.
describe('text on its grounds', () => {
  it.each(NAMED)('keeps every text step at 4.5:1 or better on %s', (_, p) => {
    for (const g of ['bg', 'bgElevated'] as const) {
      for (const s of ['text', 'textSecondary', 'textTertiary', 'ink', 'accent', 'shutInk'] as const) {
        expect(contrast(hex(p[s]), hex(p[g])), `${s} on ${g}`).toBeGreaterThanOrEqual(4.5);
      }
    }
    // `soon` is drawn on a card's hours line, never on the page, and was
    // measured there (see its note).
    expect(contrast(hex(p.soon), hex(p.bgElevated)), 'soon on bgElevated').toBeGreaterThanOrEqual(4.5);
  });
  // The third ground, and the one most text sits on: a Card draws
  // `surfaceCard`, a veil over the page on the dark looks, not
  // `bgElevated` (13 Nov 2026). Unmeasured until the collection card's age
  // and "Read more" moved to the third step, which then stood at 4.10 on
  // Navy, 4.46 on Coffee and 4.50 on Royal, as every tertiary word on a
  // card there already did.
  it.each(NAMED)('keeps every text step at 4.5:1 or better on a card on %s', (_, p) => {
    const card = p.surfaceCard.startsWith('#') ? hex(p.surfaceCard) : over(rgba(p.surfaceCard), hex(p.bg));
    for (const s of ['text', 'textSecondary', 'textTertiary', 'ink', 'accent', 'shutInk', 'soon'] as const) {
      expect(contrast(hex(p[s]), card), `${s} on the card`).toBeGreaterThanOrEqual(4.5);
    }
  });
  // Lifting the third step must not collapse it into the second. Paper is
  // left out, and knowingly: its two steps are 1.31:1 apart and have been
  // since the light theme shipped — they were never lifted, so never at
  // risk of collapsing, and moving them is not this change's to make.
  it.each(NAMED.filter(([n]) => n !== 'paper'))('keeps tertiary visibly quieter than secondary on %s', (_, p) => {
    expect(contrast(hex(p.textSecondary), hex(p.textTertiary))).toBeGreaterThanOrEqual(1.4);
  });
});

// What sits on the accent as a surface. 4.5 because a button's label is
// type: rose is the palette that had to move to white for this, the
// reference's yellow on its rose being 3.9:1.
describe('accentInk', () => {
  it.each(NAMED)('reads at 4.5:1 or better on every %s accent fill', (_, p) => {
    for (const fill of [p.accentFill, ...p.gradAI]) {
      expect(contrast(hex(p.accentInk), hex(fill)), fill).toBeGreaterThanOrEqual(4.5);
    }
  });
});

// The 4.5 above flatters one case: a dark ink on a mid-tone fill. Duck's
// near-black teal on #2A9D8F was 4.73 and the owner could not read the
// icon (30 Nov 2026). APCA's lightness contrast (0.0.98G-4g, the figures
// from its reference) says what the eye said: Lc 40, where a 16pt
// semibold label wants 60. So the two looks that moved are held to 60,
// and every look to 40 — a ratchet at the weakest that stands, the
// darker end of Ember's gradient (40.0) and of Neon's (41.3), not a
// claim that 40 is enough.
function lc(ink: [number, number, number], ground: [number, number, number]): number {
  const y = (c: [number, number, number]) => {
    const v = 0.2126729 * (c[0] / 255) ** 2.4 + 0.7151522 * (c[1] / 255) ** 2.4 + 0.072175 * (c[2] / 255) ** 2.4;
    return v > 0.022 ? v : v + (0.022 - v) ** 1.414;
  };
  const [t, b] = [y(ink), y(ground)];
  const s = b > t ? (b ** 0.56 - t ** 0.57) * 1.14 : (b ** 0.65 - t ** 0.62) * 1.14;
  return Math.abs(s) < 0.1 ? 0 : (Math.abs(s) - 0.027) * 100;
}

describe('accentInk, as the eye reads it', () => {
  const weakest = (p: Palette) => Math.min(...[p.accentFill, ...p.gradAI].map((f) => lc(hex(p.accentInk), hex(f))));

  it('measures as the reference does', () => {
    // APCA's own pairs: black on white 106.0, white on black 107.9.
    expect(lc([0, 0, 0], [255, 255, 255])).toBeCloseTo(106.04, 1);
    expect(lc([255, 255, 255], [0, 0, 0])).toBeCloseTo(107.88, 1);
    expect(lc([0x12, 0x34, 0x56], [0x12, 0x34, 0x56])).toBe(0);
  });

  it.each(NAMED)('is no weaker than Lc 40 on any %s fill', (_, p) => {
    expect(weakest(p)).toBeGreaterThanOrEqual(40);
  });

  it('is Lc 60 or better on the two looks moved for it, duck and cosmic', () => {
    expect(weakest(PALETTES.duck)).toBeGreaterThanOrEqual(60);
    expect(weakest(PALETTES.cosmic)).toBeGreaterThanOrEqual(60);
  });
});

// The tab bar's selected pill: the glyph on it, at the 4.5 its note in
// FloatingTabBar was measured to when the pill still carried a word.
describe('pillInk', () => {
  it.each(NAMED)('reads at 4.5:1 or better on the %s pill', (_, p) => {
    expect(contrast(hex(p.pillInk), hex(p.badgeSolid))).toBeGreaterThanOrEqual(4.5);
  });

  // `colors.badgeSolidInk` is this ink, for a count on the same ground
  // (the word tabs' pill, the bell's figure). The fill's ink there was
  // 1.42 on rose, 1.64 on blush, 1.20 on slate.
  it.each(['rose', 'blush', 'slate'] as const)('is the ink a count needs on the %s badge, where the fill ink is not', (name) => {
    const p = PALETTES[name];
    expect(contrast(hex(p.accentInk), hex(p.badgeSolid))).toBeLessThan(2);
    expect(contrast(hex(p.pillInk), hex(p.badgeSolid))).toBeGreaterThanOrEqual(4.5);
  });
});

// The visited pill's pair; and the delete well's, its counterpart.
describe('okInk, warnInk and bad', () => {
  it.each(NAMED)('read at 4.5:1 or better on their wells in %s', (_, p) => {
    expect(contrast(hex(p.okInk), hex(p.okSoft))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(hex(p.warnInk), hex(p.warnSoft))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(hex(p.bad), hex(p.badSoft))).toBeGreaterThanOrEqual(3);
  });
});

describe('looks', () => {
  // The standard look is the only one that is two palettes, and so the
  // only one that puts a `dyn` pair anywhere; the borders test reads it.
  it('pairs paper with charcoal, and wears every other look on both sides', () => {
    expect(LOOKS.standard).toEqual({ light: PALETTES.paper, dark: PALETTES.charcoal });
    expect(LOOKS.coffee.light).toBe(LOOKS.coffee.dark);
    expect(LOOKS.rose.light).toBe(LOOKS.rose.dark);
    // Every look `LOOK_DEFS` names, and none it does not: read off the
    // rows, so the look added next is held here without a line here.
    expect(Object.keys(LOOKS)).toEqual(['standard', ...Object.keys(LOOK_DEFS)]);
    for (const l of Object.keys(LOOK_DEFS) as Pinned[]) {
      expect(LOOKS[l]).toEqual({ light: PALETTES[l], dark: PALETTES[l] });
    }
  });

  // The runner has no `Settings`, so it loads the standard look, and `dyn`
  // settles on its dark side: what every UI test reads is charcoal.
  it('loads the standard look where nothing is stored', () => {
    expect(colors.bg).toBe(PALETTES.charcoal.bg);
    expect(colors.accentLine).toBe(PALETTES.paper.accentLine);
  });
});

// The words on a collection's cover are white on whatever the photograph
// is; a white photograph is the case to hold (owner, 30 Oct 2026). The
// title's line box runs from 66% of the card's height (a 320pt phone) to
// 86% (its foot on a 430pt one), the line under it from 80% to 95%: the
// shelf's and the grid's geometry, measured in `coverScrim`'s note.
describe('coverScrim', () => {
  const lin = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const darkAt = (f: number) => {
    const at = coverScrim.locations;
    const a = coverScrim.colors.map((c) => Number(/,\s*([\d.]+)\)$/.exec(c)![1]));
    for (let i = 1; i < at.length; i++) {
      if (f <= at[i]) return a[i - 1] + ((a[i] - a[i - 1]) * (f - at[i - 1])) / (at[i] - at[i - 1]);
    }
    return a[a.length - 1];
  };
  /** White ink (at `ink` strength) over a white photograph under the scrim. */
  const contrastAt = (f: number, ink = 1) => {
    const d = darkAt(f);
    const bg = 255 * (1 - d) + 10 * d;
    const fg = 247 * ink + bg * (1 - ink);
    return (lin(fg) + 0.05) / (lin(bg) + 0.05);
  };
  const band = (from: number, to: number) => Array.from({ length: 21 }, (_, i) => from + ((to - from) * i) / 20);

  it('holds the title at 4.5:1 or more over a white photograph, on every phone', () => {
    for (const f of band(0.66, 0.86)) expect(contrastAt(f)).toBeGreaterThanOrEqual(4.5);
  });

  it('holds the line under it, in the secondary ink, at 4.5:1 too', () => {
    for (const f of band(0.8, 0.95)) expect(contrastAt(f, 0.82)).toBeGreaterThanOrEqual(4.5);
  });

  it('leaves the top half of the picture nearly bare', () => {
    for (const f of band(0, 0.5)) expect(darkAt(f)).toBeLessThanOrEqual(0.22);
  });
});


// The Mosaic caption's dark (owner, 5 Nov 2026). Every line of a caption
// sits on `body`, so its far end — the lightest point any word can land
// on — is the one to hold, and over a white photograph, the worst case.
describe('mosaicScrim', () => {
  const white: [number, number, number] = [255, 255, 255];
  const ink: [number, number, number] = [247, 247, 245];
  const body = mosaicScrim.body.map(rgba);
  const tail = mosaicScrim.tail.map(rgba);
  const lightest = body.at(-1)!;

  it('holds the description and byline, full white, at 4.5:1 on a white photograph', () => {
    expect(contrast(ink, over(lightest, white))).toBeGreaterThanOrEqual(4.5);
  });

  it('holds the title, as large text, at 3:1 or more there too', () => {
    expect(contrast(ink, over(lightest, white))).toBeGreaterThanOrEqual(3);
  });

  it('is darkest at the photo’s edge and never lightens inside the caption', () => {
    expect(body[0].alpha).toBeGreaterThanOrEqual(lightest.alpha);
  });

  it('carries on from the body without a step and fades to nothing', () => {
    expect(tail[0].alpha).toBe(lightest.alpha);
    expect(tail.at(-1)!.alpha).toBe(0);
    for (let i = 1; i < tail.length; i++) expect(tail[i].alpha).toBeLessThan(tail[i - 1].alpha);
    expect(mosaicScrim.tailLocations[0]).toBe(0);
    expect(mosaicScrim.tailLocations.at(-1)).toBe(1);
    expect(mosaicScrim.tailLocations).toHaveLength(tail.length);
    expect(mosaicScrim.tailHeight).toBeGreaterThan(0);
  });

  it('is one ink throughout, the onPhoto dark', () => {
    for (const s of [...body, ...tail]) expect(s.rgb).toEqual([10, 11, 10]);
  });
});

// A switch's track when on (owner, 12 Nov 2026: "the left of the switch is
// too dark", under Slate). Measured on the card the Profile settings sit
// on, which is where every switch in the app is drawn.
describe('switchOn', () => {
  /** The card, flattened onto the page where it is a veil. */
  const card = (p: Palette): [number, number, number] =>
    p.surfaceCard.startsWith('#') ? hex(p.surfaceCard) : over(rgba(p.surfaceCard), hex(p.bg));
  const on = (p: Palette) => over(rgba(switchOnOf(p)), card(p));
  const off = (p: Palette) => over(rgba(p.borderGlass), card(p));

  // iOS's own green is 2.22 on white; 0.72 of a near-black accent was
  // 4.16 (Slate) and 5.68 (Amber). The ceiling is what fails if either
  // goes back to `accentFaint`.
  it('is about the weight of the platform switch on the two neutral looks', () => {
    for (const name of ['slate', 'amber'] as const) {
      const p = PALETTES[name];
      expect(contrast(on(p), card(p)), name).toBeGreaterThanOrEqual(2);
      expect(contrast(on(p), card(p)), name).toBeLessThan(3);
    }
  });

  // Lighter must not mean unreadable: on still differs from off on every
  // look. The lowest today is Coffee, 1.49, which the owner has not
  // flagged; iOS's own on/off is 1.83.
  it('stays apart from the off track on every look', () => {
    for (const [name, p] of NAMED) {
      expect(contrast(on(p), off(p)), name).toBeGreaterThanOrEqual(1.4);
    }
  });

  it('is the accent at accentFaint on every look that does not set one', () => {
    expect(switchOnOf(PALETTES.coffee)).toBe(PALETTES.coffee.accentFaint);
    expect(switchOnOf(PALETTES.slate)).not.toBe(PALETTES.slate.accentFaint);
    expect(colors.switchOn).toBe(PALETTES.charcoal.accentFaint);
    expect(NAMED.filter(([, p]) => p.switchOn).map(([n]) => n).sort()).toEqual(['amber', 'slate']);
  });
});

// The accent's tint as a ground for words: the line over a collection's
// places (`ArrangeHint`). It was first written in `accentInk`, the ink
// for the solid fill, and on a phone was the tint's own colour.
describe('the accent’s tint over the page', () => {
  const ground = (p: Palette) => over(rgba(p.accentSoft), hex(p.bg));
  it.each(NAMED)('carries the secondary ink as type and the accent as a glyph on %s', (_, p) => {
    expect(contrast(hex(p.textSecondary), ground(p)), 'textSecondary').toBeGreaterThanOrEqual(4.5);
    expect(contrast(hex(p.accent), ground(p)), 'accent').toBeGreaterThanOrEqual(3);
  });
  it('does not carry `accentInk`, which is the solid fill’s', () => {
    const lost = NAMED.filter(([, p]) => contrast(hex(p.accentInk), ground(p)) < 3).map(([n]) => n);
    expect(lost.length).toBeGreaterThanOrEqual(15);
  });
});

// A part is never louder than its whole: Account's headings stood over
// the page's own title, 22 over 20, until 1 Dec 2026. Explore has no
// such title over its sections; its hero's is `title`.
describe('the type scale', () => {
  it('keeps a settings page’s headings under its title, and a section over its cards', () => {
    expect(type.group.fontSize).toBeLessThan(type.titleCompact.fontSize);
    expect(type.group.fontSize).toBeLessThan(type.section.fontSize);
    expect(type.titleCompact.fontSize).toBeLessThan(type.title.fontSize);
    // A section stays over the cards it heads — a place card's name is
    // `cardTitle` — and no larger than a pushed page's title. Two points
    // over is the step the owner chose (see `type.section`), so this
    // holds the order, not a ratio.
    expect(type.section.fontSize).toBeGreaterThan(type.cardTitle.fontSize);
    expect(type.section.fontSize).toBeLessThanOrEqual(type.titleCompact.fontSize);
  });
});
