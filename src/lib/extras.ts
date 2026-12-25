import { secureRandomIndex } from './random';

export const lines = (value: string) => value.split('\n').map((line) => line.trim()).filter(Boolean);

export function shuffle<T>(items: T[], pick: (length: number) => number = secureRandomIndex) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const other = pick(index + 1);
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

/** 名前をまぜて、人数差が1以内になるようにチームへ分ける */
export function splitTeams(names: string[], count: number, pick?: (length: number) => number) {
  const size = Math.max(1, Math.min(Math.floor(count) || 1, names.length || 1));
  const teams: string[][] = Array.from({ length: size }, () => []);
  shuffle(names, pick).forEach((name, index) => teams[index % size].push(name));
  return names.length ? teams : [];
}

const day = 86_400_000;
const utc = (value: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const time = Date.UTC(+match[1], +match[2] - 1, +match[3]);
  return new Date(time).toISOString().slice(0, 10) === value ? time : null;
};

/** 開始日を1日目として数え、次の節目（100日ごと・周年）を返す */
export function activityDays(start: string, today: string) {
  const from = utc(start);
  const to = utc(today);
  if (from === null || to === null || to < from) return null;
  const days = Math.round((to - from) / day) + 1;
  const nextHundred = Math.ceil((days + 1) / 100) * 100;
  const startDate = new Date(from);
  let years = 1;
  const anniversary = (n: number) => Date.UTC(startDate.getUTCFullYear() + n, startDate.getUTCMonth(), startDate.getUTCDate());
  while (anniversary(years) <= to) years++;
  return {
    days,
    milestones: [
      { label: `活動${nextHundred}日`, date: new Date(from + (nextHundred - 1) * day).toISOString().slice(0, 10), left: nextHundred - days },
      { label: `${years}周年`, date: new Date(anniversary(years)).toISOString().slice(0, 10), left: Math.round((anniversary(years) - to) / day) },
    ],
  };
}

/** 透明でない部分を囲む範囲。全部透明なら null */
export function opaqueBounds(data: Uint8ClampedArray, width: number, height: number, threshold = 8) {
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] <= threshold) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

/** ビンゴのマス。中央をFREEにできる（奇数マスのとき） */
export function bingoCells(items: string[], size: number, free: boolean, pick?: (length: number) => number) {
  const center = free && size % 2 === 1 ? Math.floor((size * size) / 2) : -1;
  const needed = size * size - (center >= 0 ? 1 : 0);
  if (items.length < needed) return { needed, cells: null };
  const chosen = shuffle(items, pick).slice(0, needed);
  if (center >= 0) chosen.splice(center, 0, 'FREE');
  return { needed, cells: chosen };
}
