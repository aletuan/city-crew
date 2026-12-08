// What a map's quick filters say when pressed — one sentence each way, the
// same on Explore's map and a collection's (owner, 9 Dec 2026), so they
// are written once. Pure: the screens own the state, this owns the words.
//
// One plain sentence, and no count. It said "Open now · 12 places", which
// is two answers where the question was one, and the owner asked for the
// plainer "only showing places open now". Switching off is said as the
// filter going, not as "all places": the other cells, and the kinds, may
// well still be narrowing the map.

import type { ExploreStatus } from './exploreFilters';

type T = (en: string, vi: string, ja?: string, zh?: string, hant?: string) => string;

/** The opening-hours cell, after a press took it to `next`. */
export function statusSaid(next: ExploreStatus, t: T): string {
  if (next === 'open') return t('Showing only places open now.', 'Chỉ hiện những điểm đang mở.', '営業中のスポットのみ表示します。', '仅显示正在营业的地点。', '僅顯示正在營業的地點。');
  if (next === 'closed') return t('Showing only places closed now.', 'Chỉ hiện những điểm đã đóng cửa.', '営業時間外のスポットのみ表示します。', '仅显示当前已打烊的地点。', '僅顯示目前已打烊的地點。');
  return t('Opening-hours filter off.', 'Bỏ lọc theo giờ mở cửa.', '営業時間の絞り込みを解除しました。', '已取消营业时间筛选。', '已取消營業時間篩選。');
}

/** The bookmark cell. */
export function savedSaid(on: boolean, t: T): string {
  return on
    ? t('Showing only places you saved.', 'Chỉ hiện những điểm lưu lại.', '保存したスポットのみ表示します。', '仅显示你保存的地点。', '僅顯示你儲存的地點。')
    : t('Saved-places filter off.', 'Bỏ lọc theo điểm đã lưu.', '保存済みの絞り込みを解除しました。', '已取消已保存筛选。', '已取消已儲存篩選。');
}

/** The check-in cell. */
export function visitedSaid(on: boolean, t: T): string {
  return on
    ? t('Showing only places you checked in at.', 'Chỉ hiện những điểm đã check-in.', 'チェックインしたスポットのみ表示します。', '仅显示你打过卡的地点。', '僅顯示你打過卡的地點。')
    : t('Visited-places filter off.', 'Bỏ lọc theo điểm đã check-in.', '訪問済みの絞り込みを解除しました。', '已取消已打卡筛选。', '已取消已打卡篩選。');
}

/**
 * Said in place of any of them when the press, or a kind chosen with a
 * cell on, leaves a collection's map with no place on it: "showing only
 * places you saved" over a map of nothing is true and no use. Explore
 * does not say it — a city's map narrowed to nothing has the sheet and
 * its badge to say why.
 */
export function noneSaid(t: T): string {
  return t('No places match.', 'Không có địa điểm nào khớp.', '該当するスポットがありません。', '没有符合的地点。', '沒有符合的地點。');
}
