// Per-user profile: body data, goals, daily targets, reminders and the 壓力想吃 mode.
// Nothing here is specific to one person; every number comes from the user's own settings.

export const SEXES = [
  { id: 'female', label: '女性' },
  { id: 'male', label: '男性' },
  { id: 'none', label: '不想填' },
];
export const ACTIVITY = [
  { id: 'sedentary', label: '久坐', hint: '大多坐著，很少運動', factor: 1.2 },
  { id: 'light', label: '輕度活動', hint: '每週運動 1–3 天', factor: 1.375 },
  { id: 'moderate', label: '中度活動', hint: '每週運動 3–5 天', factor: 1.55 },
  { id: 'high', label: '高度活動', hint: '幾乎每天運動或勞力工作', factor: 1.725 },
];
export const GOALS = [
  { id: 'lose', label: '慢慢減重' },
  { id: 'maintain', label: '維持體重' },
  { id: 'gain', label: '增肌' },
  { id: 'record', label: '只記錄，不設目標' },
];
export const PACES = [
  { id: 'gentle', label: '溫和', deficit: 300 },
  { id: 'normal', label: '一般', deficit: 500 },
];
export const DIETS = [
  { id: 'general', label: '一般' },
  { id: 'vegan', label: '素食' },
  { id: 'lacto-ovo', label: '蛋奶素' },
  { id: 'other', label: '其他' },
];
export const COMMON_ALLERGENS = ['蛋', '牛奶', '花生', '堅果', '海鮮', '甲殼類', '大豆', '小麥', '芝麻'];
export const AVOID_SUGGESTIONS = ['甜湯', '含糖飲料', '炸物', '零食'];
export const TONES = [
  { id: 'gentle', label: '溫柔鼓勵' },
  { id: 'direct', label: '直接簡潔' },
  { id: 'snarky', label: '毒舌但嘴硬心軟' },
];
export const FOOD_MEALS = [
  { id: 'breakfast', label: '早餐' },
  { id: 'lunch', label: '午餐' },
  { id: 'dinner', label: '晚餐' },
  { id: 'snack', label: '零食' },
  { id: 'drink', label: '飲料' },
];
export const DEFAULT_ALTERNATIVES = ['無糖茶', '無糖豆漿', '無糖優格', '水果', '堅果一小把', '先喝水', '走路 5 分鐘'];

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const num = (v, { min = 0, max = Infinity } = {}) => {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};
const oneOf = (v, list, fallback = null) => (list.some((x) => x.id === v) ? v : fallback);
const strList = (v) => [...new Set((Array.isArray(v) ? v : []).map(str).filter(Boolean))];

export function newProfileId() {
  return globalThis.crypto?.randomUUID?.() ?? `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function emptyProfile() {
  return {
    nickname: '',
    sex: 'none',
    age: null,
    heightCm: null,
    weightKg: null,
    goalWeightKg: null,
    activity: null,
    goal: null,
    pace: null,
    diet: 'general',
    dietOther: '',
    allergies: [],
    avoid: [], // [{ name, weeklyLimit|null }]
    stressFoods: '',
    targets: { kcal: null, protein: null, snack: null },
    reminders: { enabled: true, thresholds: [80, 100], tone: 'gentle' },
    stress: { waitMin: 10, alternatives: [...DEFAULT_ALTERNATIVES] },
    setup: null, // 'done' | 'skipped' once the first-run wizard has been answered
  };
}

/** Fill missing or invalid fields so older or hand-edited data always works. */
export function normalizeProfile(p) {
  const src = p && typeof p === 'object' ? p : {};
  const base = emptyProfile();
  const t = src.targets || {};
  const r = src.reminders || {};
  const s = src.stress || {};
  const thresholds = [...new Set((Array.isArray(r.thresholds) ? r.thresholds : base.reminders.thresholds).map((x) => num(x, { min: 1, max: 300 })).filter((x) => x !== null))].sort((a, b) => a - b);
  const alternatives = strList(s.alternatives);
  return {
    nickname: str(src.nickname).slice(0, 30),
    sex: oneOf(src.sex, SEXES, 'none'),
    age: num(src.age, { min: 10, max: 120 }),
    heightCm: num(src.heightCm, { min: 80, max: 250 }),
    weightKg: num(src.weightKg, { min: 20, max: 400 }),
    goalWeightKg: num(src.goalWeightKg, { min: 20, max: 400 }),
    activity: oneOf(src.activity, ACTIVITY),
    goal: oneOf(src.goal, GOALS),
    pace: oneOf(src.pace, PACES),
    diet: oneOf(src.diet, DIETS, 'general'),
    dietOther: str(src.dietOther).slice(0, 60),
    allergies: strList(src.allergies),
    avoid: (Array.isArray(src.avoid) ? src.avoid : [])
      .map((a) => (typeof a === 'string' ? { name: a } : a || {}))
      .map((a) => ({ name: str(a.name).slice(0, 30), weeklyLimit: num(a.weeklyLimit, { min: 0, max: 99 }) }))
      .filter((a, i, all) => a.name && all.findIndex((b) => b.name === a.name) === i),
    stressFoods: str(src.stressFoods).slice(0, 200),
    targets: {
      kcal: num(t.kcal, { min: 1, max: 10000 }),
      protein: num(t.protein, { min: 1, max: 500 }),
      snack: num(t.snack, { min: 0, max: 5000 }),
    },
    reminders: {
      enabled: r.enabled !== false,
      thresholds: r.thresholds === undefined ? base.reminders.thresholds : thresholds,
      tone: oneOf(r.tone, TONES, 'gentle'),
    },
    stress: {
      waitMin: num(s.waitMin, { min: 1, max: 60 }) ?? 10,
      alternatives: s.alternatives === undefined ? base.stress.alternatives : alternatives,
    },
    setup: src.setup === 'done' || src.setup === 'skipped' ? src.setup : null,
  };
}

// ---------- estimates (Mifflin-St Jeor) ----------

/** Basal metabolic rate, or null when body data is missing. */
export function bmr(p) {
  if (!p.weightKg || !p.heightCm || !p.age) return null;
  const s = p.sex === 'male' ? 5 : p.sex === 'female' ? -161 : -78; // 不想填: midpoint
  return 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + s;
}

const round = (v, step) => Math.round(v / step) * step;

/** Suggested daily kcal / protein / snack budget; null when body data or activity is missing. */
export function estimateTargets(p) {
  const base = bmr(p);
  const act = ACTIVITY.find((a) => a.id === p.activity);
  if (base === null || !act) return null;
  const tdee = base * act.factor;
  const deficit = PACES.find((x) => x.id === p.pace)?.deficit ?? 400;
  const kcal = p.goal === 'lose' ? tdee - deficit : p.goal === 'gain' ? tdee + 250 : tdee;
  const perKg = p.goal === 'gain' ? 1.6 : p.goal === 'lose' ? 1.2 : 1.0;
  const k = round(kcal, 10);
  return {
    bmr: Math.round(base),
    tdee: Math.round(tdee),
    kcal: k,
    protein: round(p.weightKg * perKg, 5),
    snack: Math.max(0, round(k * 0.1, 10)),
  };
}

/** A gentle note when a daily budget looks too low to keep up; never blocks saving. */
export function lowKcalNote(p, kcal) {
  if (!kcal) return '';
  const floor = p.sex === 'male' ? 1500 : 1200;
  const base = bmr(p);
  if (kcal >= floor && (base === null || kcal >= base)) return '';
  return `每天 ${kcal} kcal 可能偏低，長期執行容易疲倦、掉肌肉，也不容易持續。建議和醫師或營養師討論；你仍然可以先這樣設定。`;
}

// ---------- day totals ----------

const n0 = (v) => (Number.isFinite(Number(v)) && v !== '' && v !== null ? Number(v) : 0);
export const foodsOf = (entry) => (Array.isArray(entry?.foods) ? entry.foods : []);

/** kcal of one meal card: its food items when there are any, else the number typed in the card. */
export function mealKcal(entry, mealId) {
  const items = foodsOf(entry).filter((f) => f.meal === mealId);
  if (items.length) return items.reduce((a, f) => a + n0(f.kcal), 0);
  const m = entry?.meals?.[mealId];
  if (!m || (mealId === 'snack' && !m.enabled)) return null;
  return m.kcal === '' || m.kcal === null || m.kcal === undefined ? null : n0(m.kcal);
}

/** Totals for the daily overview. Old entries (kcal typed per meal, no items) still count. */
export function dayTotals(entry) {
  const foods = foodsOf(entry);
  const typed = ['breakfast', 'lunch', 'dinner', 'snack']
    .filter((id) => !foods.some((f) => f.meal === id))
    .map((id) => [id, mealKcal(entry, id)])
    .filter(([, v]) => v !== null);
  const kcal = foods.reduce((a, f) => a + n0(f.kcal), 0) + typed.reduce((a, [, v]) => a + v, 0);
  const protein = foods.reduce((a, f) => a + n0(f.protein), 0);
  const snack = foods.filter((f) => f.meal === 'snack').reduce((a, f) => a + n0(f.kcal), 0) + (typed.find(([id]) => id === 'snack')?.[1] ?? 0);
  return { kcal: Math.round(kcal), protein: Math.round(protein * 10) / 10, snack: Math.round(snack), count: foods.length + typed.length };
}

/** Whether the overview should compare against budgets at all. */
export const hasGoals = (p) => p.goal !== 'record' && Boolean(p.targets.kcal || p.targets.protein || p.targets.snack);

// ---------- 想少吃 list ----------

/** The avoid-list item a food name matches, or null. */
export function matchAvoid(name, avoid) {
  const n = str(name).toLowerCase();
  if (!n) return null;
  return avoid.find((a) => n.includes(a.name.toLowerCase())) ?? null;
}

/** How many logged foods match each avoid item across the given rows [{ foods }]. */
export function avoidCounts(rows, avoid) {
  const counts = Object.fromEntries(avoid.map((a) => [a.name, 0]));
  for (const r of rows) for (const f of foodsOf(r)) {
    const hit = matchAvoid(f.name, avoid);
    if (hit) counts[hit.name]++;
  }
  return counts;
}

// ---------- reminders ----------

const PROTEIN_FOODS = {
  general: ['蛋', '豆腐', '雞胸肉', '魚', '無糖豆漿', '優格'],
  'lacto-ovo': ['蛋', '豆腐', '豆干', '無糖豆漿', '希臘優格', '起司'],
  vegan: ['豆腐', '豆干', '毛豆', '天貝', '無糖豆漿', '鷹嘴豆'],
  other: ['蛋', '豆腐', '雞胸肉', '魚', '無糖豆漿', '優格'],
};

// Words that point to an allergen inside a food name (大豆 → 豆漿, 牛奶 → 優格 …).
const ALLERGEN_WORDS = {
  蛋: ['蛋'], 牛奶: ['奶', '優格', '起司'], 奶: ['奶', '優格', '起司'], 花生: ['花生'], 堅果: ['堅果', '核桃', '杏仁'],
  海鮮: ['魚', '蝦', '蟹', '貝', '海鮮'], 甲殼類: ['蝦', '蟹'], 魚: ['魚'], 大豆: ['豆'], 黃豆: ['豆'], 小麥: ['麥', '麵'], 芝麻: ['芝麻'],
};
const hitsAllergy = (food, allergy) => (ALLERGEN_WORDS[allergy] || [allergy]).some((w) => food.includes(w));

/** Protein ideas for this diet, leaving out anything that matches an allergy. */
export function proteinIdeas(p) {
  const list = PROTEIN_FOODS[p.diet] || PROTEIN_FOODS.general;
  const safe = list.filter((f) => !p.allergies.some((a) => hitsAllergy(f, a)));
  return (safe.length ? safe : list).slice(0, 5);
}

const TEXT = {
  near: {
    gentle: (x) => `今天的額度用了 ${x.pct}%，快到了。下一餐輕一點，蛋白質和青菜優先就很好。`,
    direct: (x) => `熱量已達 ${x.pct}%。下一餐輕一點，先吃蛋白質和青菜。`,
    snarky: (x) => `${x.pct}% 了喔。不是在念你，下一餐就讓蛋白質和青菜當主角吧。`,
  },
  reached: {
    gentle: () => '今天的額度到了。再吃也不是犯罪，記下來就好，我們看的是長期趨勢。',
    direct: () => '今天額度已滿。還要吃就照實記錄，看長期趨勢。',
    snarky: () => '額度剛好用完，精準。再吃不會被抓，但要記帳喔。',
  },
  over: {
    gentle: () => '今天已經超過額度了。先停一下、喝杯水，明天照平常吃就好，不需要用節食補回來。',
    direct: () => '已超過今日額度。先停、喝水。明天正常吃，不要節食補償。',
    snarky: () => '超過了，好啦我看到了。喝杯水休息一下，明天正常吃，別想著餓肚子抵銷，那招沒用。',
  },
  protein: {
    gentle: (x) => `蛋白質還差 ${x.gap} 克，可以補一點：${x.ideas}。`,
    direct: (x) => `蛋白質差 ${x.gap} g。可補：${x.ideas}。`,
    snarky: (x) => `蛋白質還欠 ${x.gap} 克，肌肉在排隊等你。${x.ideas}，挑一個吧。`,
  },
  snack: {
    gentle: () => '今天的零食額度用完了。先等 10 分鐘，再決定要不要吃小份就好。',
    direct: () => '零食額度已用完。等 10 分鐘再決定，要吃就小份。',
    snarky: () => '零食額度見底了。給自己 10 分鐘冷靜，真的還想吃再拿小份，我不會阻止你。',
  },
};

export function reminderText(type, tone, ctx = {}) {
  const t = TEXT[type];
  return (t[tone] || t.gentle)(ctx);
}

/**
 * Reminders that are due now. Each has a stable key so it shows only once a day.
 * `now` is a Date; protein is only nudged from 17:00 on and once something is logged.
 */
export function dueReminders(p, totals, { now = new Date() } = {}) {
  if (!p.reminders.enabled || p.goal === 'record') return [];
  const out = [];
  const { kcal, protein, snack } = p.targets;
  if (kcal) {
    const pct = Math.round((totals.kcal / kcal) * 100);
    for (const th of p.reminders.thresholds) {
      if (pct >= th) out.push({ key: `kcal-${th}`, type: th < 100 ? 'near' : th === 100 ? 'reached' : 'over', ctx: { pct }, rank: th });
    }
    if (totals.kcal > kcal) out.push({ key: 'kcal-over', type: 'over', ctx: { pct }, rank: 1000 });
  }
  if (snack && totals.snack > snack) out.push({ key: 'snack', type: 'snack', ctx: {}, rank: 50 });
  if (protein && totals.count > 0 && now.getHours() >= 17 && totals.protein < protein) {
    out.push({ key: 'protein', type: 'protein', ctx: { gap: Math.ceil(protein - totals.protein), ideas: proteinIdeas(p).join('、') }, rank: 10 });
  }
  return out;
}
