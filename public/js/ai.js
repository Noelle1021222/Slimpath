// Optional meal-photo calorie estimate with Claude, called straight from the browser.
// The API key is the user's own and lives ONLY in this browser's localStorage:
// it is never written to the journal, the backup export, Supabase or the repo.
const KEY = 'slimpath.anthropicKey';
const MODEL = 'slimpath.aiModel';
const AUTO = 'slimpath.aiAuto';

export const AI_MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', note: '最準，每餐約 NT$0.5–1' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', note: '最省，每餐約 NT$0.02' },
];

const read = (k) => {
  try {
    return localStorage.getItem(k) || '';
  } catch {
    return '';
  }
};
const write = (k, v) => {
  try {
    if (v) localStorage.setItem(k, v);
    else localStorage.removeItem(k);
  } catch {
    /* storage blocked: the feature simply stays off */
  }
};

export const ai = {
  key: () => read(KEY),
  setKey: (v) => write(KEY, v.trim()),
  model: () => (AI_MODELS.some((m) => m.id === read(MODEL)) ? read(MODEL) : AI_MODELS[0].id),
  setModel: (v) => write(MODEL, v),
  auto: () => read(AUTO) !== 'off',
  setAuto: (on) => write(AUTO, on ? '' : 'off'),
  ready: () => Boolean(read(KEY)),
};

// JSON schema for structured output: the reply is guaranteed to match it.
const SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: '一句話描述這餐吃了什麼（繁體中文，30 字內）' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          portion: { type: 'string', description: '估計份量，例如「約半碗」「一掌心」' },
          kcal: { type: 'integer' },
          protein_g: { type: 'integer', description: '這一項的蛋白質克數估計' },
        },
        required: ['name', 'portion', 'kcal', 'protein_g'],
        additionalProperties: false,
      },
    },
    kcal: { type: 'integer', description: '整餐熱量最佳估計' },
    kcal_low: { type: 'integer' },
    kcal_high: { type: 'integer' },
    protein_g: { type: 'integer', description: '整餐蛋白質克數最佳估計' },
    veg_enough: { type: 'boolean', description: '蔬菜量是否約有雙手捧起的份量（約 2 份）' },
    protein_enough: { type: 'boolean', description: '蛋白質是否約有一個手掌大小與厚度' },
    good_fat: { type: 'boolean', description: '是否有好油來源：橄欖油、苦茶油、堅果、酪梨等' },
    starch: { type: 'boolean', description: '是否有澱粉：飯、麵、麵包、地瓜等' },
    tip: { type: 'string', description: '一句溫和、具體的小建議（繁體中文，25 字內），不責備' },
  },
  required: ['summary', 'items', 'kcal', 'kcal_low', 'kcal_high', 'protein_g', 'veg_enough', 'protein_enough', 'good_fat', 'starch', 'tip'],
  additionalProperties: false,
};

const SYSTEM = `你是台灣的營養師助理，從使用者的餐點照片估算每樣食物的熱量與蛋白質。
- 以台灣常見食物與份量估算；看不清楚時取常見份量，並把不確定性反映在 kcal_low / kcal_high 的範圍。
- 照片左上角可能有日期與餐別的文字標籤，請忽略。
- 若有使用者補充的文字描述，以它為準（例如醬料、看不到的食材）。
- items 每一項是一樣可以分開記錄的食物或飲料，各自估 kcal 與 protein_g；整餐的 kcal、protein_g 是加總。
- 份量的參考：蔬菜「雙手捧起」約 2 份；蛋白質「一手掌」約 1 份；好油是橄欖油、苦茶油、堅果、酪梨。
- 照片裡如果不是食物，summary 寫「看不出是餐點」，kcal 填 0。
- 語氣溫和，不評價、不責備。全部使用繁體中文。`;

/** Shrink a photo to ≤ 1280px JPEG base64 (smaller upload, fewer image tokens). */
async function toBase64Jpeg(blob, maxSide = 1280) {
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const jpeg = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('無法讀取照片'))), 'image/jpeg', 0.85));
  const buf = new Uint8Array(await jpeg.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

let sdk = null;
const loadSdk = () => (sdk ??= import('../vendor/anthropic.js').then((m) => m.default));

/** A message the user can act on, for each kind of failure. */
function friendly(err, Anthropic) {
  if (err instanceof Anthropic.AuthenticationError) return 'API 金鑰無效，請到「設定」重新貼上。';
  if (err instanceof Anthropic.PermissionDeniedError) return '這把金鑰沒有使用這個模型的權限。';
  if (err instanceof Anthropic.RateLimitError) return '請求太頻繁，稍等一下再試。';
  if (err instanceof Anthropic.BadRequestError) {
    return /credit balance/i.test(err.message) ? 'API 額度不足，請到 Claude Console 儲值。' : `請求有誤：${err.message}`;
  }
  if (err instanceof Anthropic.APIConnectionError) return '連不上 Claude，請確認網路後再試。';
  if (err instanceof Anthropic.APIError) return `Claude 暫時無法回應（${err.status ?? '?'}），稍後再試。`;
  return err?.message || '估算失敗';
}

/**
 * Estimate one meal from its photos (Blobs) and optional text.
 * Resolves to the parsed estimate plus { model, at }.
 */
export async function estimateMeal({ blobs, mealLabel, note }) {
  if (!ai.ready()) throw new Error('尚未設定 API 金鑰');
  if (navigator.onLine === false) throw new Error('目前離線，連上網路後再估算。照片已經存好了。');
  const Anthropic = await loadSdk();
  const model = ai.model();
  const client = new Anthropic({
    apiKey: ai.key(),
    // The key belongs to this user and stays on their device; nobody else's key is ever shipped.
    dangerouslyAllowBrowser: true,
    maxRetries: 1,
    timeout: 90_000,
  });
  const images = await Promise.all(blobs.slice(0, 4).map((b) => toBase64Jpeg(b)));
  const text = `這是「${mealLabel}」的照片（共 ${images.length} 張，可能是同一餐的不同角度）。${note ? `\n使用者補充：${note}` : ''}\n請估算整餐熱量與內容。`;
  const isOpus = model === 'claude-opus-5-5';
  let res;
  try {
    res = await client.beta.messages.create({
      model,
      max_tokens: 16000,
      system: SYSTEM,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      // On Opus, a safety-classifier decline is retried server-side on a fallback model.
      ...(isOpus ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {}),
      messages: [{
        role: 'user',
        content: [
          ...images.map((data) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } })),
          { type: 'text', text },
        ],
      }],
    });
  } catch (err) {
    throw new Error(friendly(err, Anthropic));
  }
  if (res.stop_reason === 'refusal') throw new Error('這張照片這次沒辦法估算，可以換一張再試。');
  if (res.stop_reason === 'max_tokens') throw new Error('回覆被截斷了，請再試一次。');
  const block = res.content.find((b) => b.type === 'text');
  let out;
  try {
    out = JSON.parse(block?.text ?? '');
  } catch {
    throw new Error('回覆格式不完整，請再試一次。');
  }
  return {
    summary: String(out.summary || ''),
    items: (Array.isArray(out.items) ? out.items.slice(0, 12) : []).map((it) => ({
      name: String(it?.name || '').slice(0, 60),
      portion: String(it?.portion || '').slice(0, 40),
      kcal: Math.max(0, Math.round(Number(it?.kcal) || 0)),
      protein: Math.max(0, Math.round(Number(it?.protein_g) || 0)),
    })),
    kcal: Math.max(0, Math.round(Number(out.kcal) || 0)),
    kcalLow: Math.max(0, Math.round(Number(out.kcal_low) || 0)),
    kcalHigh: Math.max(0, Math.round(Number(out.kcal_high) || 0)),
    proteinG: Math.max(0, Math.round(Number(out.protein_g) || 0)),
    veg: out.veg_enough === true,
    protein: out.protein_enough === true,
    goodFat: out.good_fat === true,
    starch: out.starch === true,
    tip: String(out.tip || ''),
    model: res.model,
    at: new Date().toISOString(),
  };
}
