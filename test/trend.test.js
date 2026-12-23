import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weighIns, avgOn, weeklyRate, trendSummary, rateLabel } from '../public/js/trend.js';
import { addDays } from '../public/js/program.js';

const series = (start, kgs) => kgs.map((w, i) => ({ date: addDays(start, i), weight: w }));

test('weighIns drops blanks and sorts', () => {
  const p = weighIns([{ date: '2026-03-03', weight: 60 }, { date: '2026-03-01', weight: '61.2' }, { date: '2026-03-02', weight: '' }, { date: '2026-03-04', weight: null }]);
  assert.deepEqual(p, [{ date: '2026-03-01', weight: 61.2 }, { date: '2026-03-03', weight: 60 }]);
});

test('7-day average uses only the trailing week', () => {
  const p = series('2026-03-01', [70, 70, 70, 70, 70, 70, 70, 63]);
  assert.equal(avgOn(p, '2026-03-08').value, (70 * 6 + 63) / 7);
  assert.equal(avgOn(p, '2026-03-08').count, 7);
  assert.equal(avgOn(p, '2026-02-20'), null);
});

test('weekly rate needs 3 weigh-ins over a week', () => {
  assert.equal(weeklyRate(series('2026-03-01', [70, 69.9]), '2026-03-02'), null);
  assert.equal(weeklyRate(series('2026-03-01', [70, 69.9, 69.8]), '2026-03-03'), null); // only 2 days apart
  const p = series('2026-03-01', Array.from({ length: 15 }, (_, i) => 70 - i * 0.1)); // −0.7 kg / week
  assert.ok(Math.abs(weeklyRate(p, '2026-03-15') + 0.7) < 1e-9);
});

test('summary projects the goal date when heading toward it', () => {
  const p = series('2026-03-01', Array.from({ length: 15 }, (_, i) => 80 - i * 0.1));
  const s = trendSummary(p, { goal: 75, asOf: '2026-03-15' });
  assert.equal(s.rate, -0.7);
  assert.equal(s.advice, 'steady');
  assert.equal(s.projection.reached, false);
  // avg on day 15 = mean(78.6..79.2) = 78.9 → 3.9 kg at 0.7/week ≈ 39 days
  assert.equal(s.avg, 78.9);
  assert.equal(s.projection.days, 39);
  assert.equal(s.projection.date, addDays('2026-03-15', 39));
});

test('summary: no projection when moving away; flat and fast advice', () => {
  const up = trendSummary(series('2026-03-01', Array.from({ length: 15 }, (_, i) => 60 + i * 0.05)), { goal: 55, asOf: '2026-03-15' });
  assert.equal(up.projection, null);
  assert.equal(up.advice, 'away');
  const flat = trendSummary(series('2026-03-01', Array(15).fill(60)), { goal: 55, asOf: '2026-03-15' });
  assert.equal(flat.advice, 'flat');
  assert.equal(flat.projection, null);
  const fast = trendSummary(series('2026-03-01', Array.from({ length: 15 }, (_, i) => 80 - i * 0.2)), { goal: 60, asOf: '2026-03-15' });
  assert.equal(fast.advice, 'fast');
});

test('summary: at goal, empty and need-data', () => {
  assert.equal(trendSummary([], { asOf: '2026-03-15' }).advice, 'empty');
  assert.equal(trendSummary([{ date: '2026-03-15', weight: 60 }], { goal: 55, asOf: '2026-03-15' }).advice, 'need-data');
  const at = trendSummary(series('2026-03-01', Array(10).fill(55.1)), { goal: 55, asOf: '2026-03-10' });
  assert.equal(at.advice, 'at-goal');
  assert.deepEqual(at.projection, { reached: true });
  // future rows are ignored
  assert.equal(trendSummary([{ date: '2026-04-01', weight: 50 }], { asOf: '2026-03-15' }).advice, 'empty');
});

test('rate label', () => {
  assert.equal(rateLabel(-0.43), '−0.4 kg / 週');
  assert.equal(rateLabel(0.26), '+0.3 kg / 週');
  assert.equal(rateLabel(0.01), '± 0 kg / 週');
  assert.equal(rateLabel(null), '—');
});
