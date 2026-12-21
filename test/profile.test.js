import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeProfile, emptyProfile, bmr, estimateTargets, lowKcalNote, dayTotals, mealKcal, hasGoals,
  matchAvoid, avoidCounts, dueReminders, reminderText, proteinIdeas,
} from '../public/js/profile.js';
import { normalizeEntry } from '../public/js/program.js';

test('normalizeProfile fills defaults and drops bad values', () => {
  const p = normalizeProfile({ age: 'abc', heightCm: 5, sex: 'x', avoid: ['燒仙草', { name: '燒仙草' }, { name: '', weeklyLimit: 2 }, { name: '芋圓', weeklyLimit: '1' }], reminders: { thresholds: ['100', 80, 80, 'x'] } });
  assert.equal(p.age, null);
  assert.equal(p.heightCm, null);
  assert.equal(p.sex, 'none');
  assert.deepEqual(p.avoid, [{ name: '燒仙草', weeklyLimit: null }, { name: '芋圓', weeklyLimit: 1 }]);
  assert.deepEqual(p.reminders.thresholds, [80, 100]);
  assert.equal(p.stress.waitMin, 10);
  assert.equal(p.stress.alternatives.length, 7);
  assert.deepEqual(normalizeProfile(null), normalizeProfile(emptyProfile()));
  // an emptied list stays empty
  assert.deepEqual(normalizeProfile({ stress: { alternatives: [] } }).stress.alternatives, []);
});

test('Mifflin-St Jeor estimate', () => {
  const p = normalizeProfile({ sex: 'female', age: 30, heightCm: 160, weightKg: 60, activity: 'light', goal: 'lose', pace: 'gentle' });
  assert.equal(bmr(p), 600 + 1000 - 150 - 161); // 1289
  const t = estimateTargets(p);
  assert.equal(t.tdee, Math.round(1289 * 1.375));
  assert.equal(t.kcal, Math.round((1289 * 1.375 - 300) / 10) * 10);
  assert.equal(t.protein, 70); // 60 × 1.2 = 72 → 70
  assert.equal(t.snack, Math.round(t.kcal * 0.1 / 10) * 10);
  assert.equal(estimateTargets(normalizeProfile({ age: 30 })), null);
  const male = normalizeProfile({ sex: 'male', age: 30, heightCm: 175, weightKg: 80, activity: 'sedentary', goal: 'maintain' });
  assert.equal(estimateTargets(male).kcal, Math.round((800 + 1093.75 - 150 + 5) * 1.2 / 10) * 10);
});

test('low kcal note is advice only', () => {
  const f = normalizeProfile({ sex: 'female' });
  assert.match(lowKcalNote(f, 1000), /偏低/);
  assert.equal(lowKcalNote(f, 1400), '');
  assert.match(lowKcalNote(normalizeProfile({ sex: 'male' }), 1400), /偏低/);
  assert.equal(lowKcalNote(f, null), '');
});

test('day totals use food items, and still count old per-meal kcal', () => {
  const old = normalizeEntry({ meals: { lunch: { kcal: '450' }, snack: { kcal: '200', enabled: false } } });
  assert.deepEqual(dayTotals(old), { kcal: 450, protein: 0, snack: 0, count: 1 });
  const e = normalizeEntry({
    meals: { lunch: { kcal: '999' }, dinner: { kcal: '300' }, snack: { enabled: true, kcal: '120' } },
    foods: [
      { meal: 'lunch', name: '雞腿便當', kcal: 650, protein: 35 },
      { meal: 'drink', name: '無糖豆漿', kcal: 80, protein: 7 },
    ],
  });
  assert.equal(mealKcal(e, 'lunch'), 650); // items replace the typed 999
  assert.deepEqual(dayTotals(e), { kcal: 650 + 80 + 300 + 120, protein: 42, snack: 120, count: 4 });
  e.foods.push({ meal: 'snack', name: '洋芋片', kcal: 160, protein: 2 });
  assert.equal(dayTotals(e).snack, 160); // snack card number is replaced by its items
});

test('record-only users get no goals or reminders', () => {
  const p = normalizeProfile({ goal: 'record', targets: { kcal: 1500 } });
  assert.equal(hasGoals(p), false);
  assert.deepEqual(dueReminders(p, { kcal: 3000, protein: 0, snack: 0, count: 1 }), []);
  assert.equal(hasGoals(normalizeProfile({ goal: 'lose' })), false); // no targets yet
});

test('avoid list matching and weekly counts', () => {
  const avoid = normalizeProfile({ avoid: [{ name: '燒仙草', weeklyLimit: 1 }, { name: '湯圓' }] }).avoid;
  assert.equal(matchAvoid('熱燒仙草加芋圓', avoid).name, '燒仙草');
  assert.equal(matchAvoid('雞胸肉', avoid), null);
  const rows = [{ foods: [{ name: '燒仙草' }, { name: '芝麻湯圓' }] }, { foods: [{ name: '燒仙草(小)' }] }, {}];
  assert.deepEqual(avoidCounts(rows, avoid), { 燒仙草: 2, 湯圓: 1 });
});

test('reminders follow thresholds, snack budget and protein after 17:00', () => {
  const p = normalizeProfile({ goal: 'lose', targets: { kcal: 1500, protein: 80, snack: 150 } });
  const at = (h) => ({ now: new Date(2026, 11, 21, h) });
  assert.deepEqual(dueReminders(p, { kcal: 1100, protein: 70, snack: 0, count: 2 }, at(12)), []);
  assert.deepEqual(dueReminders(p, { kcal: 1200, protein: 70, snack: 0, count: 2 }, at(12)).map((r) => r.key), ['kcal-80']);
  assert.deepEqual(dueReminders(p, { kcal: 1600, protein: 90, snack: 200, count: 3 }, at(12)).map((r) => r.key).sort(), ['kcal-100', 'kcal-80', 'kcal-over', 'snack']);
  const pr = dueReminders(p, { kcal: 900, protein: 50, snack: 0, count: 2 }, at(18));
  assert.equal(pr[0].key, 'protein');
  assert.equal(pr[0].ctx.gap, 30);
  assert.deepEqual(dueReminders(p, { kcal: 900, protein: 50, snack: 0, count: 0 }, at(18)), []);
  assert.deepEqual(dueReminders(normalizeProfile({ ...p, reminders: { enabled: false } }), { kcal: 9000, protein: 0, snack: 0, count: 1 }), []);
});

test('reminder wording: three tones, never shaming', () => {
  for (const type of ['near', 'reached', 'over', 'protein', 'snack']) {
    for (const tone of ['gentle', 'direct', 'snarky']) {
      const s = reminderText(type, tone, { pct: 85, gap: 20, ideas: '蛋、豆腐' });
      assert.ok(s.length > 5);
      assert.doesNotMatch(s, /失敗|罪惡|丟臉|胖/);
    }
  }
  assert.match(reminderText('protein', 'gentle', { gap: 20, ideas: '蛋' }), /20 克/);
});

test('protein ideas follow diet and allergies', () => {
  assert.ok(!proteinIdeas(normalizeProfile({ diet: 'vegan' })).some((f) => /蛋|雞|魚|優格|起司/.test(f)));
  assert.ok(!proteinIdeas(normalizeProfile({ diet: 'lacto-ovo' })).some((f) => /雞|魚/.test(f)));
  assert.ok(!proteinIdeas(normalizeProfile({ allergies: ['蛋', '大豆'] })).some((f) => /蛋|豆/.test(f)));
});

test('program mode: course, free, or not chosen; old data with a start date stays on the course', async () => {
  const { programMode, checklistOn, FREE_CHECKLIST, ADAPT_CHECKLIST, CHECKLIST } = await import('../public/js/program.js');
  assert.equal(programMode({}), null);
  assert.equal(programMode({ startDate: '2026-12-07' }), 'course');
  assert.equal(programMode({ startDate: '2026-12-07', program: 'course' }), 'course');
  assert.equal(programMode({ program: 'free' }), 'free');
  assert.equal(programMode({ program: 'free', startDate: '2026-12-07' }), 'free');
  assert.equal(checklistOn({ program: 'free', startDate: '2026-12-07' }, '2026-12-08'), FREE_CHECKLIST);
  assert.equal(checklistOn({ startDate: '2026-12-07' }, '2026-12-08'), ADAPT_CHECKLIST);
  assert.equal(checklistOn({ startDate: '2026-12-07' }, '2026-12-30'), CHECKLIST);
});
