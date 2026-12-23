// Weight trend: 7-day average, weekly rate and a projected goal date.
// A single weigh-in moves 1–2 kg with water, salt, sleep and the menstrual
// cycle, so everything here works from averages and a fitted slope.
import { addDays, diffDays } from './program.js';

const AVG_DAYS = 7; // trailing window for the average
const RATE_DAYS = 21; // window for the weekly-rate fit
const MAX_PROJECT_DAYS = 730;

const round1 = (n) => Math.round(n * 10) / 10;

/** Weigh-ins sorted by date: [{ date, weight }]. Accepts entry summaries or raw points. */
export function weighIns(rows) {
  return rows
    .map((r) => ({ date: r.date, weight: r.weight === '' || r.weight == null ? NaN : Number(r.weight) }))
    .filter((p) => p.date && Number.isFinite(p.weight) && p.weight > 0)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Mean of the weigh-ins in the 7 days ending on `date` (inclusive). */
export function avgOn(points, date) {
  const from = addDays(date, -(AVG_DAYS - 1));
  const win = points.filter((p) => p.date >= from && p.date <= date);
  if (!win.length) return null;
  return { value: win.reduce((n, p) => n + p.weight, 0) / win.length, count: win.length };
}

/** Every weigh-in with the 7-day average ending on its day. */
export function avgSeries(points) {
  return points.map((p) => ({ date: p.date, weight: p.weight, avg: avgOn(points, p.date).value }));
}

/**
 * Weekly change (kg / week) from a least-squares fit over the last 21 days.
 * Needs at least 3 weigh-ins spread over 7 days or more, otherwise null.
 */
export function weeklyRate(points, asOf) {
  const from = addDays(asOf, -(RATE_DAYS - 1));
  const win = points.filter((p) => p.date >= from && p.date <= asOf);
  if (win.length < 3 || diffDays(win.at(-1).date, win[0].date) < 6) return null;
  const xs = win.map((p) => diffDays(p.date, from));
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = win.reduce((a, p) => a + p.weight, 0) / win.length;
  let num = 0;
  let den = 0;
  win.forEach((p, i) => {
    num += (xs[i] - mx) * (p.weight - my);
    den += (xs[i] - mx) ** 2;
  });
  return den ? (num / den) * 7 : null;
}

/**
 * Summary for the day page and the progress page.
 * rows: entries with { date, weight }; goal: target kg (optional); asOf: ISO date.
 */
export function trendSummary(rows, { goal = null, asOf }) {
  const points = weighIns(rows).filter((p) => p.date <= asOf);
  const last = points.at(-1) || null;
  if (!last) return { points, last: null, avg: null, count: 0, rate: null, ratePct: null, projection: null, advice: 'empty' };

  // The average and the rate are measured at the latest weigh-in, so a few
  // days without weighing don't empty them.
  const ref = last.date;
  const a = avgOn(points, ref);
  const avg = a.value;
  const rate = weeklyRate(points, ref);
  const ratePct = rate === null ? null : (rate / avg) * 100;
  const g = Number(goal) > 0 ? Number(goal) : null;
  const remaining = g === null ? null : g - avg; // negative = need to lose

  let projection = null;
  if (g !== null && Math.abs(remaining) < 0.3) projection = { reached: true };
  else if (g !== null && rate !== null && Math.abs(rate) >= 0.05 && Math.sign(rate) === Math.sign(remaining)) {
    const days = Math.round((remaining / rate) * 7);
    if (days > 0 && days <= MAX_PROJECT_DAYS) projection = { reached: false, days, date: addDays(ref, days) };
  }

  let advice;
  if (rate === null) advice = 'need-data';
  else if (g !== null && Math.abs(remaining) < 0.3) advice = 'at-goal';
  else {
    const want = g === null ? -1 : Math.sign(remaining); // no goal: read it as weight loss
    const toward = (ratePct * want); // % of body weight per week, + = toward the goal
    if (want < 0 && toward >= 1) advice = 'fast';
    else if (toward >= 0.25) advice = 'steady';
    else if (toward > -0.25) advice = 'flat';
    else advice = 'away';
  }

  return {
    points, last, avg: round1(avg), count: a.count, rate: rate === null ? null : Math.round(rate * 100) / 100,
    ratePct: ratePct === null ? null : Math.round(ratePct * 100) / 100, projection, advice, goal: g, ref,
  };
}

export const ADVICE = {
  empty: '記下體重後，這裡會出現 7 天平均和每週速度。',
  'need-data': '一週量 3 次以上（同一個時間、起床上完廁所後），就能算出每週速度。',
  'at-goal': '已經到目標附近了。接下來把重點放在維持，每天的數字上下 1 公斤都很正常。',
  fast: '這陣子掉得比較快。記得吃夠蛋白質、別餓過頭；每週掉體重的 0.5–1% 是比較穩、比較不容易復胖的速度。',
  steady: '速度很穩，照這樣走就好。',
  flat: '這幾週大致持平。可以回頭看看這幾天的熱量和「想少吃」的次數，挑一件小事調整就好。',
  away: '最近平均往反方向走了一點。鹽分、睡眠、生理期都會影響，先看下週的平均，再決定要不要調整。',
};

/** "−0.4 kg / 週" style label. */
export function rateLabel(rate) {
  if (rate === null || rate === undefined) return '—';
  const v = Math.round(rate * 10) / 10;
  if (v === 0) return '± 0 kg / 週';
  return `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(1)} kg / 週`;
}
