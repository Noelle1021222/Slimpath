// Common Taiwanese foods with a typical serving: rough estimates for quick text logging.
// [name, portion, kcal, protein g, aliases]
// Real values depend on the shop and the portion; the editor lets the user change them.
const RAW = [
  // 主食
  ['白飯', '一碗（約 200g）', 280, 5, '飯'],
  ['糙米飯', '一碗（約 200g）', 260, 5, '五穀飯 紫米飯'],
  ['半碗白飯', '半碗（約 100g）', 140, 3, ''],
  ['地瓜', '一條中型（約 150g）', 130, 2, '番薯'],
  ['烤地瓜', '一條（約 200g）', 230, 3, '超商地瓜'],
  ['玉米', '一根', 150, 5, ''],
  ['南瓜', '100g', 70, 2, ''],
  ['燕麥片', '40g', 150, 5, '燕麥 麥片'],
  ['全麥吐司', '一片', 80, 3, '吐司 土司'],
  ['白吐司', '一片', 75, 2, ''],
  ['饅頭', '一個', 280, 8, ''],
  ['菠蘿麵包', '一個', 350, 7, '麵包'],
  ['貝果', '一個', 270, 10, ''],
  ['御飯糰', '一個', 200, 5, '飯糰 三角飯糰'],
  ['超商三明治', '一份', 300, 12, '三明治'],
  ['蛋餅', '一份', 250, 8, '原味蛋餅'],
  ['蘿蔔糕', '兩片', 250, 3, ''],
  ['鐵板麵', '一份', 600, 15, ''],
  ['滷肉飯', '小碗', 300, 8, '魯肉飯'],
  ['雞肉飯', '一碗', 350, 15, ''],
  ['雞腿便當', '一個', 800, 35, '便當'],
  ['排骨便當', '一個', 850, 30, ''],
  ['炒飯', '一盤', 700, 20, '蛋炒飯'],
  ['炒麵', '一盤', 650, 18, ''],
  ['牛肉麵', '一碗', 700, 35, '紅燒牛肉麵'],
  ['陽春麵', '一碗', 400, 12, '湯麵'],
  ['乾麵', '一碗', 450, 12, '麻醬麵 炸醬麵'],
  ['涼麵', '一盒', 450, 12, ''],
  ['水餃', '10 顆', 500, 20, '餃子'],
  ['鍋貼', '10 顆', 600, 20, ''],
  ['義大利麵（紅醬）', '一盤', 650, 22, '番茄義大利麵 義大利麵'],
  ['義大利麵（白醬）', '一盤', 800, 22, '奶油義大利麵'],
  ['披薩', '一片', 280, 12, 'pizza'],
  ['漢堡', '一個', 500, 25, ''],
  ['薯條', '中份', 350, 4, ''],
  // 蛋白質
  ['茶葉蛋', '一顆', 75, 7, '水煮蛋 白煮蛋 溏心蛋 蛋'],
  ['荷包蛋', '一顆', 100, 7, '煎蛋'],
  ['滷蛋', '一顆', 80, 7, ''],
  ['雞胸肉', '熟的 100g', 165, 31, '雞胸'],
  ['舒肥雞胸', '一包（約 100g）', 110, 23, '即食雞胸'],
  ['滷雞腿', '一隻', 300, 25, '雞腿'],
  ['炸雞排', '一片', 650, 40, '雞排'],
  ['鹽酥雞', '一份', 500, 25, ''],
  ['鮭魚', '一片（約 100g）', 200, 20, '烤鮭魚'],
  ['鯖魚', '一片（約 100g）', 300, 18, ''],
  ['蝦仁', '100g', 100, 22, '蝦'],
  ['水煮鮪魚罐頭', '一罐', 80, 18, '鮪魚'],
  ['牛排', '約 200g', 450, 50, ''],
  ['豬里肌', '100g', 180, 22, '豬排 里肌'],
  ['板豆腐', '半盒（約 150g）', 130, 13, '豆腐'],
  ['毛豆', '100g', 130, 13, ''],
  ['茶碗蒸', '一個', 80, 6, '蒸蛋'],
  ['乳清蛋白', '一匙（約 30g）', 120, 24, '高蛋白 蛋白粉'],
  ['高蛋白飲', '一瓶', 150, 20, ''],
  // 蔬果
  ['燙青菜', '一盤', 60, 2, '青菜 地瓜葉 高麗菜'],
  ['生菜沙拉', '一盒（含醬）', 150, 3, '沙拉'],
  ['香蕉', '一根', 90, 1, ''],
  ['蘋果', '一顆', 100, 0, ''],
  ['芭樂', '一顆', 80, 1, ''],
  ['奇異果', '一顆', 50, 1, ''],
  ['小番茄', '10 顆', 30, 1, '番茄'],
  ['堅果', '一小把（約 30g）', 180, 6, '綜合堅果 杏仁 核桃'],
  // 飲料
  ['無糖豆漿', '一杯（約 400ml）', 140, 14, '豆漿'],
  ['含糖豆漿', '一杯（約 400ml）', 220, 13, '甜豆漿'],
  ['鮮奶', '一杯（約 240ml）', 150, 8, '牛奶 全脂鮮奶'],
  ['低脂鮮奶', '一杯（約 240ml）', 110, 8, '低脂牛奶'],
  ['希臘優格', '100g', 100, 10, '優格'],
  ['美式咖啡', '中杯', 10, 0, '黑咖啡 咖啡'],
  ['拿鐵', '中杯（全脂）', 180, 9, '咖啡拿鐵 那堤'],
  ['熱可可', '中杯（全脂）', 300, 9, '可可 巧克力牛奶'],
  ['珍珠奶茶', '大杯 700ml 全糖', 650, 5, '珍奶 波霸奶茶'],
  ['珍珠奶茶（微糖）', '大杯 700ml', 450, 5, '珍奶微糖'],
  ['奶茶', '大杯 700ml 半糖', 300, 4, '鮮奶茶'],
  ['無糖茶', '一杯', 0, 0, '綠茶 紅茶 烏龍茶 青茶'],
  ['可樂', '一罐（330ml）', 140, 0, '汽水'],
  ['啤酒', '一罐（330ml）', 140, 1, ''],
  // 點心
  ['豆花', '一碗', 250, 6, ''],
  ['燒仙草', '一碗', 300, 3, '仙草'],
  ['冰淇淋', '一球', 150, 3, ''],
  ['蛋糕', '一塊', 350, 5, ''],
  ['洋芋片', '一小包（約 34g）', 180, 2, ''],
  ['巧克力', '一小片（約 10g）', 55, 1, ''],
  ['餅乾', '一片', 50, 1, ''],
];

export const FOOD_DB = RAW.map(([name, portion, kcal, protein, aliases]) => ({
  name, portion, kcal, protein, aliases: aliases ? aliases.split(' ') : [],
}));

/** Lower-case, drop spaces and common quantity words so 「榛果可可 一份」 matches 「榛果可可」. */
export function normFood(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[\s　,，、。.]+/g, '')
    .replace(/(半|一|兩|二|三|四|五|\d+)(份|杯|碗|個|顆|片|盒|包|根|條|瓶|罐|盤|塊|隻|球|匙|小把)$/u, '');
}

/** Score how well `query` matches a food (higher is better, 0 = no match). */
function score(q, f) {
  const names = [f.name, ...(f.aliases || [])].map(normFood);
  let best = 0;
  for (const n of names) {
    if (!n) continue;
    if (n === q) best = Math.max(best, 100);
    else if (n.startsWith(q)) best = Math.max(best, 80 - (n.length - q.length));
    else if (n.includes(q)) best = Math.max(best, 60 - (n.length - q.length));
    else if (q.includes(n) && n.length >= 2) best = Math.max(best, 40 + n.length);
  }
  return best;
}

/**
 * Suggestions for a typed food: the user's own past entries first (their real
 * portions and numbers), then the built-in list. Returns up to `limit` items.
 */
export function searchFoods(query, history = [], limit = 6) {
  const q = normFood(query);
  if (!q) return [];
  const seen = new Set();
  const mine = [];
  for (const f of history) {
    const key = normFood(f.name);
    if (!key || seen.has(key) || f.kcal === '' || f.kcal == null) continue;
    const s = score(q, { name: f.name });
    if (s) {
      seen.add(key);
      mine.push({ ...f, kcal: Number(f.kcal), protein: f.protein === '' || f.protein == null ? '' : Number(f.protein), from: 'mine', s: s + 10 });
    }
  }
  const db = FOOD_DB.map((f) => ({ ...f, from: 'db', s: score(q, f) }))
    .filter((f) => f.s && !seen.has(normFood(f.name)));
  return [...mine, ...db].sort((a, b) => b.s - a.s).slice(0, limit);
}

const NUM = { 半: 0.5, 一: 1, 兩: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const QTY = /(半|一|兩|二|三|四|五|六|七|八|九|十|\d+(?:\.\d+)?)\s*(份|杯|碗|個|顆|片|盒|包|根|條|瓶|罐|盤|塊|隻|球|匙)/u;

/** The amount typed with a food: 「茶葉蛋 2顆」 → { n: 2, unit: '顆' }, or null. */
export function qtyOf(text) {
  const m = String(text || '').match(QTY);
  if (!m) return null;
  const n = NUM[m[1]] ?? Number(m[1]);
  return n > 0 && n <= 50 ? { n, unit: m[2] } : null;
}

/**
 * Scale a suggestion to the typed amount when it is unambiguous: 「兩份」 always,
 * 「2顆」 only when the serving is 「一顆…」. Otherwise the serving stays as it is.
 */
export function scaleFood(f, text) {
  const q = qtyOf(text);
  if (!q || q.n === 1) return f;
  const single = q.unit === '份' || String(f.portion || '').startsWith(`一${q.unit}`) || String(f.portion || '').startsWith(`一${q.unit === '個' ? '顆' : q.unit}`);
  if (!single) return f;
  const r = (v) => (v === '' || v == null ? v : Math.round(Number(v) * q.n));
  const label = q.n === 0.5 ? `半${q.unit}` : `${q.n} ${q.unit}`;
  return { ...f, kcal: r(f.kcal), protein: r(f.protein), portion: q.unit === '份' ? `${label}（每份 ${f.portion}）`.slice(0, 40) : label };
}
