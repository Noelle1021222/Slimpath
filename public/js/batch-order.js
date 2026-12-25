// Ordering for 批次壓日期: which date and meal each photo gets.
import { addDays } from './program.js';

export const MEALS = [
  { id: 'breakfast', label: '早餐' },
  { id: 'lunch', label: '午餐' },
  { id: 'dinner', label: '晚餐' },
];
export const ALL_MEALS = [...MEALS, { id: 'snack', label: '點心' }];
export const labelOf = (id) => ALL_MEALS.find((m) => m.id === id)?.label ?? '';

/**
 * Give every photo (in order) a date and meal, starting at `start` / `first`
 * and cycling through `meals`; the date moves on after the last meal of the day.
 * A photo fixed by hand ({ fix: { date, meal } }) restarts the sequence from itself;
 * a fixed 點心 (or a meal not in the cycle) doesn't use up a slot.
 * A photo marked { same: true } is another shot of the previous photo's meal:
 * it copies that date and meal and doesn't use up a slot either.
 */
export function assign(items, { start, first, meals }) {
  const seq = MEALS.filter((m) => meals.includes(m.id)).map((m) => m.id);
  let date = start;
  let idx = Math.max(0, seq.indexOf(first));
  const advance = () => {
    idx += 1;
    if (idx >= seq.length) { idx = 0; date = addDays(date, 1); }
  };
  let prev = null;
  for (const it of items) {
    if (it.same && prev && !it.fix) {
      it.date = prev.date;
      it.meal = prev.meal;
      continue;
    }
    prev = it;
    if (it.fix) {
      it.date = it.fix.date;
      it.meal = it.fix.meal;
      date = it.fix.date;
      const j = seq.indexOf(it.fix.meal);
      if (j < 0) continue;
      idx = j;
      advance();
    } else {
      it.date = date;
      it.meal = seq[idx];
      advance();
    }
  }
  return items;
}
