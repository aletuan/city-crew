// Whose score a place's is, in words.
//
// The rating and its count are Google's, and the page says so beside the
// figure: "4.4 · 4.2k on Google", a line under the place's name on its
// photograph (`Hero`, 29 Nov 2026).
//
// "109 on Google", not "109 reviews" (owner, 27 Nov 2026): the page
// carries its own guests' reviews further down, and two counts of
// reviews on one page, Google's 109 and the app's 2, read as one figure
// that disagreed with itself.
//
// For a morning of 29 Nov the score was a pill on the photograph with no
// words, as on the place's card, and "4.1 from 109 reviews on Google" a
// line under "Guest reviews". The owner brought the words back beside
// the figure, where one line says the score and whose it is; the line
// under the reviews went with the pill.
import { fmtCount, fmtScore, type Place } from '../../lib/data';
import { useI18n } from '../../lib/i18n';

/**
 * `line` is what is printed, `spoken` what VoiceOver says in its place:
 * the same words with a dash where the eye has a dot. Null for a place
 * with no rating.
 */
export function useGoogleScore(place: Place | undefined): { spoken: string; line: string } | null {
  const { t, lang } = useI18n();
  if (!place?.rating) return null;
  const score = fmtScore(place.rating, lang);
  const reviews = fmtCount(place.rating_count, lang);
  if (!reviews) {
    return { spoken: score, line: t(`${score} on Google`, `${score} trên Google`, `Google ${score}`, `Google ${score}`, `Google ${score}`) };
  }
  const whose = t(`${reviews} on Google`, `${reviews} trên Google`, `Google ${reviews}件`, `Google ${reviews} 条`, `Google ${reviews} 條`);
  return { spoken: `${score} — ${whose}`, line: `${score} · ${whose}` };
}
