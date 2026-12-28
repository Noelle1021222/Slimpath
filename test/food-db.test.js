import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchFoods, normFood, FOOD_DB, qtyOf, scaleFood } from '../public/js/food-db.js';

test('normFood drops spaces and a trailing quantity', () => {
  assert.equal(normFood('榛果可可 一份'), '榛果可可');
  assert.equal(normFood('茶葉蛋 2顆'), '茶葉蛋');
  assert.equal(normFood(' 白飯半碗 '), '白飯');
});

test('built-in list: name, alias and partial matches', () => {
  assert.equal(searchFoods('茶葉蛋')[0].name, '茶葉蛋');
  assert.equal(searchFoods('水煮蛋 一顆')[0].name, '茶葉蛋'); // alias
  assert.equal(searchFoods('珍奶')[0].name, '珍珠奶茶');
  assert.ok(searchFoods('可可').some((f) => f.name === '熱可可'));
  assert.deepEqual(searchFoods(''), []);
  assert.ok(FOOD_DB.every((f) => f.kcal >= 0 && f.protein >= 0 && f.portion));
});

test("the user's own entries come first and use their numbers", () => {
  const history = [
    { name: '榛果可可', portion: '中杯', kcal: 320, protein: 8 },
    { name: '榛果可可', portion: '大杯', kcal: 999, protein: 1 }, // older duplicate is skipped
    { name: '沒熱量的', portion: '', kcal: '', protein: '' },
  ];
  const r = searchFoods('榛果可可 一份', history);
  assert.equal(r[0].from, 'mine');
  assert.equal(r[0].kcal, 320);
  assert.equal(r.filter((f) => f.name === '榛果可可').length, 1);
  assert.equal(searchFoods('沒熱量', history).length, 0);
});

test('typed amounts scale a single serving', () => {
  assert.deepEqual(qtyOf('茶葉蛋 2顆'), { n: 2, unit: '顆' });
  assert.deepEqual(qtyOf('白飯半碗'), { n: 0.5, unit: '碗' });
  assert.equal(qtyOf('榛果可可'), null);
  const egg = FOOD_DB.find((f) => f.name === '茶葉蛋');
  const two = scaleFood(egg, '茶葉蛋 兩顆');
  assert.equal(two.kcal, 150);
  assert.equal(two.protein, 14);
  assert.match(two.portion, /^2 顆/);
  const rice = FOOD_DB.find((f) => f.name === '白飯');
  assert.equal(scaleFood(rice, '白飯 半碗').kcal, 140);
  const dumplings = FOOD_DB.find((f) => f.name === '水餃'); // serving is 「10 顆」: 20顆 is not a multiplier
  assert.equal(scaleFood(dumplings, '水餃 20顆').kcal, dumplings.kcal);
  assert.equal(scaleFood(dumplings, '水餃 兩份').kcal, dumplings.kcal * 2);
  assert.equal(scaleFood(egg, '茶葉蛋 一顆'), egg);
});
