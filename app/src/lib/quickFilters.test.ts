import { describe, expect, it } from 'vitest';
import { noneSaid, savedSaid, statusSaid, visitedSaid } from './quickFilters';

const en = (e: string) => e;
const vi = (_e: string, v: string) => v;

describe('what a quick filter says', () => {
  it('says each opening-hours answer, and off as the filter going', () => {
    expect(statusSaid('open', en)).toBe('Showing only places open now.');
    expect(statusSaid('closed', en)).toBe('Showing only places closed now.');
    expect(statusSaid('any', en)).toBe('Opening-hours filter off.');
    // The sheet's fourth answer is not one the cell cycles to; it is off to the cell.
    expect(statusSaid('window', en)).toBe('Opening-hours filter off.');
    expect(statusSaid('closed', vi)).toBe('Chỉ hiện những điểm đã đóng cửa.');
  });

  it('says saved on and off', () => {
    expect(savedSaid(true, en)).toBe('Showing only places you saved.');
    expect(savedSaid(false, en)).toBe('Saved-places filter off.');
    expect(savedSaid(false, vi)).toBe('Bỏ lọc theo điểm đã lưu.');
  });

  it('says visited on and off', () => {
    expect(visitedSaid(true, en)).toBe('Showing only places you checked in at.');
    expect(visitedSaid(false, en)).toBe('Visited-places filter off.');
    expect(visitedSaid(false, vi)).toBe('Bỏ lọc theo điểm đã check-in.');
  });

  it('says there is nothing, when there is nothing', () => {
    expect(noneSaid(en)).toBe('No places match.');
    expect(noneSaid(vi)).toBe('Không có địa điểm nào khớp.');
  });
});
