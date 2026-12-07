import { describe, expect, it } from 'vitest';
import { isDocLink, parseInline } from './legalmark';
import { DOCS } from './legal';

describe('parseInline', () => {
  it('leaves prose alone', () => {
    expect(parseInline('One account per person.')).toEqual([{ text: 'One account per person.' }]);
  });

  it('lifts a bold run out of the sentence around it', () => {
    expect(parseInline('It does **not** hide their lists.')).toEqual([
      { text: 'It does ' },
      { text: 'not', bold: true },
      { text: ' hide their lists.' },
    ]);
  });

  it('reads a link as its words and its destination', () => {
    expect(parseInline('See our [Privacy Policy](privacy.html) for more.')).toEqual([
      { text: 'See our ' },
      { text: 'Privacy Policy', href: 'privacy.html' },
      { text: ' for more.' },
    ]);
  });

  it('handles both marks in one line, in order', () => {
    expect(parseInline('**A** then [b](c) then d')).toEqual([
      { text: 'A', bold: true },
      { text: ' then ' },
      { text: 'b', href: 'c' },
      { text: ' then d' },
    ]);
  });

  it('takes the shorter of two possible bold runs', () => {
    expect(parseInline('**a** and **b**')).toEqual([
      { text: 'a', bold: true },
      { text: ' and ' },
      { text: 'b', bold: true },
    ]);
  });

  // A typo in a legal document should render as a typo. Swallowing the
  // rest of the paragraph — or throwing — is the one outcome worse than
  // showing a stray asterisk to a reader.
  it('treats an unclosed mark as the text it is', () => {
    expect(parseInline('**never closed')).toEqual([{ text: '**never closed' }]);
    expect(parseInline('a [b without a target')).toEqual([{ text: 'a [b without a target' }]);
  });

  it('has nothing to say about an empty line', () => {
    expect(parseInline('')).toEqual([]);
  });
});

describe('isDocLink', () => {
  it('knows our own pages from everywhere else', () => {
    expect(isDocLink('privacy.html')).toBe(true);
    expect(isDocLink('terms.html')).toBe(true);
    expect(isDocLink('https://supabase.com')).toBe(false);
    expect(isDocLink('mailto:anhlt1983@gmail.com')).toBe(false);
    // The page's own "Tiếng Việt bên dưới" anchor. The sheet shows one
    // language at a time, so there is nothing below to jump to.
    expect(isDocLink('#vi')).toBe(false);
  });
});

// The parser is only worth anything if it survives the documents it was
// written for. This walks every line of both, in both languages, and
// insists nothing came out mangled — no span with an empty text, and
// every link pointing somewhere.
describe('against the real documents', () => {
  it('parses every line of both, in both languages', () => {
    let links = 0;
    let bolds = 0;
    for (const doc of DOCS) {
      for (const b of doc.blocks) {
        const lines = b.k === 'ul' ? [...b.en, ...b.vi] : [b.en, b.vi];
        for (const line of lines) {
          const spans = parseInline(line);
          expect(spans.map((s) => s.text).join('')).not.toBe('');
          for (const s of spans) {
            expect(s.text.length).toBeGreaterThan(0);
            if (s.href) { links += 1; expect(s.href.length).toBeGreaterThan(0); }
            if (s.bold) bolds += 1;
          }
        }
      }
    }
    // Not round numbers for their own sake: they are the count the pages
    // carry, so losing a link to a bad edit of the data shows up here
    // rather than as a dead phrase in the sheet. They move when the
    // documents do, and the move is the thing to read — 42 became 44 when
    // the activity-history clause was rewritten for the on-by-default
    // change, which turned one emphasis per language into two: the default
    // itself, and the delete button that answers it.
    //
    // 44 became 48 when the documents learned to say that a copy can be
    // taken as well as destroyed: two emphases per language, one in each
    // document, both naming the same path. Erasure and portability are
    // separate rights, and the privacy policy had only ever described the
    // first — a section called "Deleting your data" and nothing about
    // getting it. The link count does not move: neither addition points
    // anywhere, because both name a screen rather than a page.
    //
    // 12 became 16 when the Terms learned to credit the weather: two links
    // per language, one to Open-Meteo and one to the CC BY 4.0 licence the
    // credit is owed under. The licence asks for both — the source and the
    // licence itself, "to the extent reasonably practicable" — so a credit
    // that dropped either link here would be a credit that no longer meets
    // it. `weather.test.ts` checks the links point at the right places;
    // this only notices that they are still there.
    //
    // 16 became 22, and 48 became 54, when the privacy policy stopped
    // promising something the app does not do. It had said, in bold, that
    // your location never leaves your phone — while "Where should it
    // start?" sends it through our server to Google to name the street
    // under the pin. The bold line now says only what is true (we do not
    // keep it) and points at a section that says the rest: three uses,
    // each in bold, one of them with a link to Google's policy; and a list
    // of the three services the phone talks to directly, two of them
    // linked. Per language that is three links and three emphases, and the
    // one false emphasis replaced by one true one.
    //
    // 22 became 24, and 54 became 56, when the privacy policy said that
    // the catalog's photographs go to the same model the plans do — to
    // label what each shows and to help write a place's description —
    // which it had been doing without the policy saying so
    // (docs/photo-labels.md §11). Per language, one link to Anthropic and
    // one emphasis on the part a guide most needs to see: that the photos
    // they add are among them.
    //
    // 56 became 64 when comments entered both documents (C9 of
    // docs/comments-plan.md). Per language, four emphases: in the terms,
    // the word that opens the paragraph and the one thing a writer must
    // know before deleting (the replies under it go too); in the policy,
    // the word that opens the paragraph and that the desk's record of a
    // removal does not keep the words. No link was added.
    //
    // 64 became 68 when check-in photos entered the privacy policy (K5 of
    // docs/checkin-photos-plan.md): per language, a bold sentence that
    // they are sent nowhere — the paragraph beside it says that catalog
    // photos are, and a reader skimming the bold would otherwise take
    // theirs for one of them — and the moderation paragraph's lead-in, as
    // "Comments." has. No link: both name what the app does.
    //
    // 68 became 70 when "Places near you" entered the policy's list of
    // what a position is used for (N3 of docs/profile-create-plan.md):
    // per language, the item's opening words, as its neighbours have.
    // 24 links became 26 and 70 bolds 72 with "Videos on a check-in"
    // (3 Dec 2026): per language, the link to TikTok's own policy and the
    // paragraph's opening words.
    // 26 became 28 the same day: the link to Microlink, which finds a
    // video's cover.
    expect(links).toBe(28);
    expect(bolds).toBe(72);
  });
});
