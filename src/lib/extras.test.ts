import { describe, expect, it } from 'vitest';
import { activityDays, bingoCells, opaqueBounds, splitTeams } from './extras';

describe('追加ツールのロジック', () => {
  it('チームの人数差は1以内で、全員が一度ずつ入る', () => {
    const teams = splitTeams(['a', 'b', 'c', 'd', 'e'], 2);
    expect(teams.map((team) => team.length).sort()).toEqual([2, 3]);
    expect(teams.flat().sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(splitTeams([], 3)).toEqual([]);
  });

  it('開始日を1日目として数え、次の節目を出す', () => {
    const result = activityDays('2026-01-01', '2026-04-09')!;
    expect(result.days).toBe(99);
    expect(result.milestones[0]).toEqual({ label: '活動100日', date: '2026-04-10', left: 1 });
    expect(result.milestones[1]).toEqual({ label: '1周年', date: '2027-01-01', left: 267 });
    expect(activityDays('2026-05-01', '2026-04-01')).toBeNull();
    expect(activityDays('2026-02-30', '2026-04-01')).toBeNull();
  });

  it('透明でない部分の範囲を返す', () => {
    const data = new Uint8ClampedArray(4 * 3 * 4);
    data[(1 * 4 + 2) * 4 + 3] = 255;
    data[(2 * 4 + 1) * 4 + 3] = 255;
    expect(opaqueBounds(data, 4, 3)).toEqual({ x: 1, y: 1, width: 2, height: 2 });
    expect(opaqueBounds(new Uint8ClampedArray(16), 2, 2)).toBeNull();
  });

  it('ビンゴは中央をFREEにし、項目が足りなければ作らない', () => {
    const items = Array.from({ length: 8 }, (_, index) => `項目${index}`);
    const card = bingoCells(items, 3, true);
    expect(card.cells).toHaveLength(9);
    expect(card.cells![4]).toBe('FREE');
    expect(bingoCells(items, 5, true)).toEqual({ needed: 24, cells: null });
  });
});
