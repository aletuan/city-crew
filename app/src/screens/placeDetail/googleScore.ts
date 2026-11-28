// Whose score a place's is, in words.
//
// The rating and its count are Google's. The page said so beside the
// score until 29 Nov 2026 ("4.6 · 1.2k on Google"); the score is on the
// photograph now, in the pill the place's card wears, with no words.
// Two places still say them, and both read them here: VoiceOver on that
// pill (`Hero`), and a line under "Guest reviews" (`GuestReviews`),
// where Google's count stands beside the app's own and has to be told
// apart from it. A file of its own so the reviews' card does not import
// the check-in button to learn a sentence.
import { fmtCount, fmtScore, type Place } from '../../lib/data';
import { useI18n } from '../../lib/i18n';

/**
 * Whose score it is, in words: "5.0 — 3.6k on Google" for VoiceOver on
 * the photograph's pill, and "5.0 from 3.6k reviews on Google" as a line
 * of its own beside the app's guests. Null for a place with no rating.
 *
 * "109 on Google", not "109 reviews" (owner, 27 Nov 2026): the page
 * carries its own guests' reviews further down, and two counts of
 * reviews on one page, Google's 109 and the app's 2, read as one figure
 * that disagreed with itself. The rating and its count are Google's;
 * this says whose.
 */
export function useGoogleScore(place: Place | undefined): { spoken: string; line: string } | null {
  const { t, lang } = useI18n();
  if (!place?.rating) return null;
  const score = fmtScore(place.rating, lang);
  const reviews = fmtCount(place.rating_count, lang);
  if (!reviews) return { spoken: score, line: t(`${score} on Google`, `${score} trên Google`, `Google ${score}`, `Google ${score}`, `Google ${score}`) };
  return {
    spoken: `${score} — ${t(`${reviews} on Google`, `${reviews} trên Google`, `Google ${reviews}件`, `Google ${reviews} 条`, `Google ${reviews} 條`)}`,
    line: t(
      `${score} from ${reviews} reviews on Google`,
      `${score} từ ${reviews} đánh giá trên Google`,
      `Google のクチコミ ${reviews}件で ${score}`,
      `Google 上 ${reviews} 条评价，评分 ${score}`,
      `Google 上 ${reviews} 條評價，評分 ${score}`,
    ),
  };
}
