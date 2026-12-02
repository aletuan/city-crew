// What the planner's strip of lists shows, and what the tick adds up to.
// Out of the component so a Node process can test the rules.

import { fold } from '../../lib/search';
import type { Seed } from './useSeedLists';

/**
 * The most lists the strip holds before "See all" takes the rest.
 *
 * A tile is about 160pt and two and a half fit a 430pt screen, so eight
 * are three swipes: the length a friend strip reaches at its longest
 * (`FriendPicker`, twelve faces at four and a half). The strip is the
 * city's answer to "what is there", ranked; past it is a list to search,
 * which is the sheet's job. Đà Lạt had ten lists the day this was
 * written (2 Dec 2026) and Saigon will have several times that, which
 * is why this is a ceiling and a friend strip has none: a crew tops out
 * at twelve and a city's lists do not top out.
 */
export const STRIP_MOST = 8;

/**
 * The lists in the order the strip draws them, and how many it leaves
 * for the sheet.
 *
 * Yours first, then the community's as ranked — except the ones in
 * `lead`, which go before both. `lead` is what was ticked somewhere the
 * strip could not show it: in the sheet, or by a list sent here from its
 * own page. A tick made on the strip itself is not in it, on purpose: a
 * tile that jumped to the front under the thumb that pressed it would
 * be a different tile under the next press.
 *
 * Every led list is shown, however many: a tick out of sight is the one
 * thing a strip must not have.
 */
export function stripOf(own: Seed[], community: Seed[], lead: string[]): { all: Seed[]; shown: Seed[]; rest: number } {
  const every = [...own, ...community];
  const led = every.filter((x) => lead.includes(x.c.slug));
  const all = [...led, ...every.filter((x) => !lead.includes(x.c.slug))];
  const shown = all.slice(0, Math.max(STRIP_MOST, led.length));
  return { all, shown, rest: all.length - shown.length };
}

/**
 * What is ticked, as two figures: the lists, and the places they hold
 * here between them. A place on two ticked lists is one place — it is
 * one stop a plan can use — so the second figure is not the sum of the
 * tiles' counts, and is the honest one of the two.
 */
export function chosenOf(all: Seed[], from: string[]): { lists: number; places: number } {
  const ticked = all.filter((x) => from.includes(x.c.slug));
  return { lists: ticked.length, places: new Set(ticked.flatMap((x) => x.members.map((p) => p.slug))).size };
}

/** The lists a search for `q` keeps: by name, in any of its languages,
 *  marks and case aside (`fold`, as place search reads a name). */
export function named(all: Seed[], q: string): Seed[] {
  const want = fold(q).trim();
  if (!want) return all;
  return all.filter(({ c }) => [c.title_en, c.title_vi, c.title_ja].some((n) => fold(n).includes(want)));
}
