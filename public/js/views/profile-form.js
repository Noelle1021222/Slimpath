// The profile form, shared by the first-run wizard and the settings page.
import { $, $$, esc } from '../ui.js';
import {
  SEXES, ACTIVITY, GOALS, PACES, DIETS, TONES, COMMON_ALLERGENS, AVOID_SUGGESTIONS,
  normalizeProfile, estimateTargets, lowKcalNote, bmr, newProfileId,
} from '../profile.js';

const v = (x) => (x === null || x === undefined ? '' : esc(String(x)));
const radios = (name, list, value, { cards = false } = {}) => `
  <div class="${cards ? 'choice-cards' : 'choice-pills'}" role="radiogroup">
    ${list.map((o) => `<label class="choice"><input type="radio" name="${name}" value="${o.id}" ${value === o.id ? 'checked' : ''} /><span>${o.label}${o.hint ? `<small>${o.hint}</small>` : ''}</span></label>`).join('')}
  </div>`;
const numField = (name, label, unit, value, { step = '1', min = '0', max = '', hint = '' } = {}) => `
  <label class="field pf-num"><span class="field-label">${label}${hint ? ` <small>${hint}</small>` : ''}</span>
    <span class="pf-num-row"><input class="input" type="number" inputmode="decimal" name="${name}" step="${step}" min="${min}" ${max ? `max="${max}"` : ''} value="${v(value)}" placeholder="—" /><span class="pf-unit">${unit}</span></span>
  </label>`;

const avoidRow = (a = { name: '', weeklyLimit: null }) => `
  <li class="avoid-row">
    <input class="input" type="text" data-avoid="name" value="${v(a.name)}" placeholder="例如：燒仙草" maxlength="30" aria-label="想少吃的食物" />
    <label class="avoid-limit"><span>每週</span><input class="input" type="number" inputmode="numeric" min="0" max="99" data-avoid="limit" value="${v(a.weeklyLimit)}" placeholder="—" aria-label="每週上限次數" /><span>次</span></label>
    <button type="button" class="icon-btn subtle" data-pf="avoid-del" aria-label="移除">✕</button>
  </li>`;

export const DISCLAIMER = '這是依 Mifflin-St Jeor 公式與活動量算出的估算，不是醫療建議。懷孕、哺乳、有慢性病或正在服藥，請先和醫師或營養師討論。';

/** Sections of the form. `all` adds reminders, stress mode (settings page). */
export function profileSections(p, { all = false } = {}) {
  const otherAllergies = p.allergies.filter((a) => !COMMON_ALLERGENS.includes(a));
  const sections = [
    {
      id: 'basics', eyebrow: 'About you', title: '基本資料',
      html: `
        <label class="field"><span class="field-label">暱稱</span><input class="input" type="text" name="nickname" maxlength="30" value="${v(p.nickname)}" placeholder="想被怎麼稱呼？" /></label>
        <div class="field"><span class="field-label">性別</span>${radios('sex', SEXES, p.sex)}</div>
        <div class="pf-grid">
          ${numField('age', '年齡', '歲', p.age, { min: '10', max: '120' })}
          ${numField('heightCm', '身高', 'cm', p.heightCm, { step: '0.1', min: '80', max: '250' })}
          ${numField('weightKg', '目前體重', 'kg', p.weightKg, { step: '0.1', min: '20', max: '400' })}
          ${numField('goalWeightKg', '目標體重', 'kg', p.goalWeightKg, { step: '0.1', min: '20', max: '400', hint: '可不填' })}
        </div>`,
    },
    {
      id: 'goal', eyebrow: 'Goal', title: '活動量與目標',
      html: `
        <div class="field"><span class="field-label">平常的活動量</span>${radios('activity', ACTIVITY, p.activity, { cards: true })}</div>
        <div class="field"><span class="field-label">目標</span>${radios('goal', GOALS, p.goal)}</div>
        <div class="field" data-pf-show="lose" ${p.goal === 'lose' ? '' : 'hidden'}><span class="field-label">減重速度 <small>可不選</small></span>
          ${radios('pace', [...PACES, { id: '', label: '不選' }], p.pace ?? '')}</div>`,
    },
    {
      id: 'food', eyebrow: 'Food', title: '飲食習慣',
      html: `
        <div class="field"><span class="field-label">飲食偏好</span>${radios('diet', DIETS, p.diet)}
          <input class="input" type="text" name="dietOther" maxlength="60" value="${v(p.dietOther)}" placeholder="例如：不吃牛、低醣" ${p.diet === 'other' ? '' : 'hidden'} /></div>
        <div class="field"><span class="field-label">不能吃的食物或過敏原 <small>可多選</small></span>
          <div class="choice-pills">${COMMON_ALLERGENS.map((a) => `<label class="choice"><input type="checkbox" name="allergy" value="${a}" ${p.allergies.includes(a) ? 'checked' : ''} /><span>${a}</span></label>`).join('')}</div>
          <input class="input" type="text" name="allergyOther" value="${v(otherAllergies.join('、'))}" placeholder="其他（用頓號或逗號分開）" /></div>
        <div class="field"><span class="field-label">想少吃的食物 <small>記錄到時會提醒，但不會阻止</small></span>
          <ul class="avoid-list" id="avoidList">${p.avoid.map(avoidRow).join('')}</ul>
          <div class="avoid-add">
            <button type="button" class="chip" data-pf="avoid-add">＋ 新增一項</button>
            ${AVOID_SUGGESTIONS.map((s) => `<button type="button" class="chip subtle" data-pf="avoid-suggest" data-name="${s}">${s}</button>`).join('')}
          </div></div>
        <label class="field"><span class="field-label">壓力大時容易想吃什麼？</span>
          <input class="input" type="text" name="stressFoods" maxlength="200" value="${v(p.stressFoods)}" placeholder="例如：洋芋片、珍奶" /></label>`,
    },
    {
      id: 'targets', eyebrow: 'Daily targets', title: '每日目標',
      html: `
        <div class="estimate" id="pfEstimate"></div>
        <div class="pf-grid three">
          ${numField('kcal', '每日熱量預算', 'kcal', p.targets.kcal, { step: '10', min: '1' })}
          ${numField('protein', '每日蛋白質', 'g', p.targets.protein, { step: '1', min: '1' })}
          ${numField('snack', '每日零食預算', 'kcal', p.targets.snack, { step: '10' })}
        </div>
        <p class="pf-note" id="pfLow" role="status" hidden></p>
        <p class="muted small">${DISCLAIMER} 不想填身體資料也沒關係，直接輸入上面三個數字就好。</p>`,
    },
  ];
  if (all) {
    sections.push(
      {
        id: 'reminders', eyebrow: 'Reminders', title: '提醒',
        html: `
          <label class="check-line"><input type="checkbox" name="remindersOn" ${p.reminders.enabled ? 'checked' : ''} /><span>開啟提醒</span></label>
          <label class="field"><span class="field-label">熱量提醒門檻 <small>每日預算的百分比，用逗號分開</small></span>
            <input class="input" type="text" inputmode="decimal" name="thresholds" value="${v(p.reminders.thresholds.join(', '))}" placeholder="80, 100" /></label>
          <div class="field"><span class="field-label">提醒語氣</span>${radios('tone', TONES, p.reminders.tone)}</div>
          <p class="muted small">每種提醒一天只出現一次，超過預算時另外提醒一次，隔天自動重置。選「只記錄，不設目標」時不會提醒。</p>`,
      },
      {
        id: 'stress', eyebrow: 'Pause', title: '壓力想吃的時候',
        html: `
          ${numField('waitMin', '先等一下', '分鐘', p.stress.waitMin, { min: '1', max: '60' })}
          <label class="field"><span class="field-label">替代選項 <small>一行一個</small></span>
            <textarea class="input" name="alternatives" rows="6">${esc(p.stress.alternatives.join('\n'))}</textarea></label>`,
      },
    );
  }
  return sections;
}

const nums = (s) => String(s || '').split(/[,，、\s]+/).map(Number).filter((n) => Number.isFinite(n) && n > 0);
const words = (s) => String(s || '').split(/[,，、;；\n]+/).map((x) => x.trim()).filter(Boolean);

/** Read the form into a profile, keeping fields that are not on this form from `prev`. */
export function readProfile(form, prev) {
  const f = form.elements;
  const val = (name) => (f[name] ? f[name].value : undefined);
  const checked = (name) => form.querySelector(`input[name="${name}"]:checked`)?.value;
  const next = { ...prev };
  const set = (k, x) => { if (x !== undefined) next[k] = x; };
  set('nickname', val('nickname'));
  set('sex', checked('sex') ?? (f.sex ? 'none' : undefined));
  for (const k of ['age', 'heightCm', 'weightKg', 'goalWeightKg']) set(k, val(k));
  if (form.querySelector('[name="activity"]')) next.activity = checked('activity') ?? null;
  if (form.querySelector('[name="goal"]')) next.goal = checked('goal') ?? null;
  if (form.querySelector('[name="pace"]')) next.pace = checked('pace') || null;
  if (form.querySelector('[name="diet"]')) next.diet = checked('diet') ?? 'general';
  set('dietOther', val('dietOther'));
  if (form.querySelector('[name="allergy"]')) {
    next.allergies = [...$$('input[name="allergy"]:checked', form).map((x) => x.value), ...words(val('allergyOther'))];
  }
  if ($('#avoidList', form)) {
    next.avoid = $$('.avoid-row', form).map((r) => ({ name: $('[data-avoid="name"]', r).value, weeklyLimit: $('[data-avoid="limit"]', r).value }));
  }
  set('stressFoods', val('stressFoods'));
  if (f.kcal) next.targets = { kcal: val('kcal'), protein: val('protein'), snack: val('snack') };
  if (f.thresholds) next.reminders = { enabled: f.remindersOn.checked, thresholds: nums(val('thresholds')), tone: checked('tone') };
  if (f.waitMin) next.stress = { waitMin: val('waitMin'), alternatives: words(val('alternatives')).map((x) => x.slice(0, 40)) };
  return normalizeProfile(next);
}

/** Live behaviour: estimate panel, low-kcal note, avoid rows, conditional fields. */
export function bindProfileForm(form, prev) {
  const paint = () => {
    const p = readProfile(form, prev);
    const est = estimateTargets(p);
    const box = $('#pfEstimate', form);
    if (box) {
      // Only redraw when the text changes, so a click on 「套用估算」 is never lost to a re-render.
      const html = est
        ? `<p class="estimate-line"><span>估算基礎代謝 <b>${est.bmr}</b> · 每日消耗 <b>${est.tdee}</b> kcal</span></p>
           <p class="estimate-line">建議 <b>${est.kcal}</b> kcal · 蛋白質 <b>${est.protein}</b> g · 零食 <b>${est.snack}</b> kcal
             <button type="button" class="chip" data-pf="apply-estimate">套用估算</button></p>`
        : `<p class="estimate-line muted">${bmr(p) === null ? '填好年齡、身高、體重' : '選好活動量'}，就能幫你估算每日熱量與蛋白質。</p>`;
      if (box.dataset.html !== html) {
        box.innerHTML = html;
        box.dataset.html = html;
      }
    }
    const low = $('#pfLow', form);
    if (low) {
      const note = p.goal === 'record' ? '' : lowKcalNote(p, p.targets.kcal);
      low.hidden = !note;
      low.textContent = note;
    }
    const lose = $('[data-pf-show="lose"]', form);
    if (lose) lose.hidden = p.goal !== 'lose';
    if (form.elements.dietOther) form.elements.dietOther.hidden = p.diet !== 'other';
    return est;
  };
  form.addEventListener('input', paint);
  form.addEventListener('change', paint);
  form.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pf]');
    if (!b) return;
    const list = $('#avoidList', form);
    if (b.dataset.pf === 'avoid-add' || b.dataset.pf === 'avoid-suggest') {
      const name = b.dataset.name || '';
      if (name && $$('[data-avoid="name"]', form).some((i) => i.value.trim() === name)) return;
      list.insertAdjacentHTML('beforeend', avoidRow({ name, weeklyLimit: null }));
      if (!name) $('.avoid-row:last-child [data-avoid="name"]', list).focus();
    }
    if (b.dataset.pf === 'avoid-del') b.closest('.avoid-row').remove();
    if (b.dataset.pf === 'apply-estimate') {
      const est = estimateTargets(readProfile(form, prev));
      if (est) {
        form.elements.kcal.value = est.kcal;
        form.elements.protein.value = est.protein;
        form.elements.snack.value = est.snack;
      }
    }
    paint();
  });
  return paint;
}

/**
 * Store the profile in this user's settings. The older top-level fields that the
 * calendar and progress views read (sex, goalWeight, startWeight) follow along.
 */
export async function saveProfile(api, settings, profile) {
  const patch = {
    profile,
    profileId: settings.profileId || newProfileId(),
    goalWeight: profile.goalWeightKg,
  };
  if (profile.sex === 'female' || profile.sex === 'male') patch.sex = profile.sex;
  if (settings.startWeight === undefined || settings.startWeight === null) patch.startWeight = profile.weightKg;
  return api.saveSettings(patch);
}
