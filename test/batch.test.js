import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assign } from '../public/js/batch-order.js';

const run = (n, opts, fixes = {}) => assign(Array.from({ length: n }, (_, i) => ({ fix: fixes[i] ?? null })), opts).map((it) => `${it.date.slice(5)} ${it.meal}`);

test('cycles breakfast/lunch/dinner and moves to the next day', () => {
  assert.deepEqual(run(5, { start: '2026-12-30', first: 'breakfast', meals: ['breakfast', 'lunch', 'dinner'] }),
    ['12-30 breakfast', '12-30 lunch', '12-30 dinner', '12-31 breakfast', '12-31 lunch']);
});

test('lunch/dinner alternation starting at dinner, across the year end', () => {
  assert.deepEqual(run(4, { start: '2026-12-31', first: 'dinner', meals: ['lunch', 'dinner'] }),
    ['12-31 dinner', '01-01 lunch', '01-01 dinner', '01-02 lunch']);
});

test('a fixed photo restarts the sequence; a snack takes no slot', () => {
  const opts = { start: '2026-12-01', first: 'lunch', meals: ['lunch', 'dinner'] };
  // 2nd photo is a second shot of lunch → the 3rd continues with dinner
  assert.deepEqual(run(3, opts, { 1: { date: '2026-12-01', meal: 'lunch' } }), ['12-01 lunch', '12-01 lunch', '12-01 dinner']);
  // a snack in between doesn't move the cycle
  assert.deepEqual(run(3, opts, { 1: { date: '2026-12-01', meal: 'snack' } }), ['12-01 lunch', '12-01 snack', '12-01 dinner']);
  // jump ahead: skip a day
  assert.deepEqual(run(3, opts, { 1: { date: '2026-12-03', meal: 'dinner' } }), ['12-01 lunch', '12-03 dinner', '12-04 lunch']);
});

test('single meal per day: one photo per day', () => {
  assert.deepEqual(run(3, { start: '2026-02-27', first: 'dinner', meals: ['dinner'] }), ['02-27 dinner', '02-28 dinner', '03-01 dinner']);
});

test('"same meal" photos copy the previous label and take no slot', () => {
  const opts = { start: '2026-12-01', first: 'lunch', meals: ['lunch', 'dinner'] };
  const items = [{}, { same: true }, {}, {}, { same: true }, { same: true }, {}];
  const out = assign(items, opts).map((it) => `${it.date.slice(5)} ${it.meal}`);
  assert.deepEqual(out, ['12-01 lunch', '12-01 lunch', '12-01 dinner', '12-02 lunch', '12-02 lunch', '12-02 lunch', '12-02 dinner']);
  // "same" on the first photo is ignored; a hand-fixed photo wins over "same"
  assert.deepEqual(assign([{ same: true }, { same: true, fix: { date: '2026-12-05', meal: 'dinner' } }, {}], opts).map((it) => `${it.date.slice(5)} ${it.meal}`),
    ['12-01 lunch', '12-05 dinner', '12-06 lunch']);
  // same after a fixed photo copies the fixed label
  assert.deepEqual(assign([{ fix: { date: '2026-12-03', meal: 'dinner' } }, { same: true }, {}], opts).map((it) => `${it.date.slice(5)} ${it.meal}`),
    ['12-03 dinner', '12-03 dinner', '12-04 lunch']);
});
