// A page reached from another wears its title at 20, one size for all of
// them (owner, 12 Nov 2026): a collection, a place, a trip, the pages
// inside Profile — and, the same day, the four still at 26: planning a
// trip, adding a place, a place's photographs and a trip invitation.
// `type.titleCompact` says why 20; `Screen`'s `compactTitle` draws it.
//
// ── the failure this exists to catch ──
//
// Each of those was its own one-line change, and four were missed the
// first time round: the size is a prop at every call site, so the next
// page pushed onto a stack comes out at 26 unless somebody remembers.
// So every `<Screen` with a back button is read here, and one without
// `compactTitle` fails. A tab's own root has no back button and keeps
// its 26.
//
// ── what this can and cannot see ──
//
// It reads the source, as `icons.test` does: each `<Screen` opening tag,
// up to the `>` that closes it outside any `{…}` — so a `() =>` in a
// prop does not end it early. `SketchingScreen` has no back button and is
// held by name: it is the step between the trip wizard and the plans,
// both at 20.
//
// ── and the forms, which it did not see (16 Nov 2026) ──
//
// "A page drawn through some other wrapper is not seen", this said, and
// the forms are drawn through `AuthHeader`: a collection's, the
// profile's and deleting the account stayed at 26 for four days, until
// the owner opened a collection's form from its page and saw the title
// grow. `<AuthHeader` is read the same way now. It always has a back
// button, so every one is held to 20 — but for the three ways in, named
// below, which the owner left at 26: where a reader arrives, not a room
// inside something. A page drawn through a third wrapper is still not
// seen.

import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { type } from './theme';

const ROOT = __dirname;

function sources(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...sources(p));
    else if (e.name.endsWith('.tsx') && !e.name.includes('.test.')) out.push(p);
  }
  return out;
}

/** Every `<Name …>` opening tag in `code`, braces and line comments skipped. */
export function openTags(code: string, name: string): string[] {
  const tags: string[] = [];
  for (const m of code.matchAll(new RegExp(`<${name}\\b`, 'g'))) {
    let i = m.index! + m[0].length;
    let depth = 0;
    while (i < code.length) {
      const c = code[i];
      if (depth === 0 && c === '/' && code[i + 1] === '/') { i = code.indexOf('\n', i); continue; }
      if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth === 0) break;
      i++;
    }
    tags.push(code.slice(m.index!, i + 1));
  }
  return tags;
}
export const screenTags = (code: string) => openTags(code, 'Screen');

/** The ways in, which keep the larger title — see the note above. Sign-up's
 *  headers are drawn by its steps (`screens/signUp/`) since 25 Nov 2026. */
const WAYS_IN = [
  'screens/ForgotPasswordScreen.tsx', 'screens/SignInScreen.tsx',
  'screens/signUp/FormStep.tsx', 'screens/signUp/steps.tsx',
];

describe('page titles', () => {
  const tags = sources(ROOT).flatMap((f) => screenTags(readFileSync(f, 'utf8')).map((tag) => ({ f, tag })));

  it('finds the pages, so this cannot pass by finding nothing', () => {
    expect(tags.filter(({ tag }) => /\bonBack=/.test(tag)).length).toBeGreaterThanOrEqual(14);
  });

  it('draws every page with a back button at the compact size', () => {
    const big = tags
      .filter(({ tag }) => /\bonBack=/.test(tag) && !/\bcompactTitle\b/.test(tag))
      .map(({ f, tag }) => `${f.slice(ROOT.length + 1)}: ${tag.split('\n')[0]}`);
    expect(big).toEqual([]);
  });

  it('draws the planning step between the wizard and the plans at it too', () => {
    const sketching = screenTags(readFileSync(join(ROOT, 'screens/SketchingScreen.tsx'), 'utf8'));
    expect(sketching.length).toBeGreaterThan(0);
    expect(sketching.every((tag) => /\bcompactTitle\b/.test(tag))).toBe(true);
  });

  // The forms, drawn through `AuthHeader` (16 Nov 2026).
  describe('of the forms', () => {
    const forms = sources(ROOT).flatMap((f) => openTags(readFileSync(f, 'utf8'), 'AuthHeader')
      .map((tag) => ({ f: f.slice(ROOT.length + 1), tag })));
    const compact = ({ tag }: { tag: string }) => /\bcompactTitle\b/.test(tag);

    // Nine today: a collection's form, the profile's, deleting the
    // account, Activity, signing in, three steps of signing up and two of
    // a forgotten password.
    it('finds them, so this cannot pass by finding nothing', () => {
      expect(forms.length).toBeGreaterThanOrEqual(9);
      expect(forms.filter(compact).map(({ f }) => f)).toEqual(expect.arrayContaining([
        'screens/CollectionFormScreen.tsx', 'screens/EditProfileScreen.tsx', 'screens/DeleteAccountScreen.tsx',
      ]));
    });

    it('draws every form at the compact size, but for the ways in', () => {
      const big = forms.filter((x) => !compact(x)).map(({ f }) => f);
      expect([...new Set(big)].sort()).toEqual(WAYS_IN);
    });

    // The other half of the owner's ruling: a way in moved to 20 is a
    // decision, and this is where it gets written down.
    it('leaves every step of the ways in at the larger size', () => {
      expect(forms.filter((x) => WAYS_IN.includes(x.f) && compact(x))).toEqual([]);
    });
  });

  it('reads a tag to its end past an arrow function and a comment', () => {
    const [tag] = screenTags('<Screen\n  // a > in a comment\n  onBack={() => go()}\n  compactTitle\n>\n<Text/>');
    expect(tag).toContain('compactTitle');
    expect(tag.endsWith('>')).toBe(true);
    expect(tag).not.toContain('<Text');
  });
});

// ── and the sheets (1 Dec 2026) ──
//
// A sheet's title had five sizes, 18 to 22, each set where the sheet was
// written. One now, `type.sheetTitle`; a sheet that asks (signing in) and
// a state that stands in for content (nothing to plan from) wear
// `type.headline`. Read from the source as above: a literal size put
// back in any of these fails here.
describe('a sheet’s title', () => {
  const titleOf = (file: string) => /\n  title: \{([^}]*)\}/.exec(readFileSync(join(ROOT, file), 'utf8'))?.[1] ?? '';

  it.each([
    'components/ui/sheet.tsx', 'components/FriendPicker.tsx',
    'components/ExploreFilterSheet.tsx', 'components/SaveSheet.tsx',
  ])('is the one size in %s', (file) => {
    expect(titleOf(file)).toContain('...type.sheetTitle');
    expect(titleOf(file)).not.toMatch(/fontSize/);
  });

  it.each(['components/AuthSheet.tsx', 'screens/sketching/styles.ts'])('is a headline in %s', (file) => {
    expect(titleOf(file)).toContain('...type.headline');
    expect(titleOf(file)).not.toMatch(/fontSize/);
  });
});

// ── and the three sizes a title has (1 Dec 2026) ──
//
// 26 where a reader arrives, 22 for the name of a thing on its
// photograph, 20 for a page reached from another. Collections named its
// featured list at 26 under a title of 30, and that is what this holds:
// nothing on a photograph is named at the size of the page it is on.
describe('the sizes of a title', () => {
  const styleOf = (file: string, name: string) =>
    new RegExp(`\\n  ${name}: \\{([^}]*)\\}`).exec(readFileSync(join(ROOT, file), 'utf8'))?.[1] ?? '';

  it('are three: where you arrive, a name on a photograph, a page inside', () => {
    expect(type.title.fontSize).toBe(26);
    expect(type.titleDetail.fontSize).toBe(type.title.fontSize);
    expect(type.titleCompact.fontSize).toBe(20);
  });

  it.each([
    ['screens/collections/styles.ts', 'mosaicTitleFeatured'],
    ['screens/collectionDetail/styles.ts', 'listName'],
  ])('names a thing on its photograph at 22 over 28 (%s)', (file, name) => {
    expect(styleOf(file, name)).toContain('fontSize: 22, lineHeight: 28');
  });

  it('sets the hero’s line for the size it now is', () => {
    expect(styleOf('screens/explore/styles.ts', 'heroTitle')).toContain('...type.title, lineHeight: 32');
  });
});
