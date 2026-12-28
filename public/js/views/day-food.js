// Day page, food side: today's overview, the food list, the food editor,
// personalised reminders and the 「我壓力大，想吃東西」 pause.
import { $, $$, esc } from '../ui.js';
import { icon } from '../icons.js';
import { FOOD_MEALS, dayTotals, hasGoals, matchAvoid, dueReminders, reminderText, foodsOf } from '../profile.js';
import { addDays, parseISO } from '../program.js';
import { ai, estimateText } from '../ai.js';
import { searchFoods, scaleFood } from '../food-db.js';

export const FOOD_LABEL = Object.fromEntries(FOOD_MEALS.map((m) => [m.id, m.label]));
const fmt = (n) => Math.round(n).toLocaleString();

/** A sensible meal for "log something now". */
export function guessMeal(now = new Date()) {
  const h = now.getHours();
  if (h >= 5 && h < 10) return 'breakfast';
  if (h >= 11 && h < 14) return 'lunch';
  if (h >= 17 && h < 21) return 'dinner';
  return 'snack';
}

/** Monday–Sunday of the week that holds `date`. */
export function weekOf(date) {
  const mon = addDays(date, -((parseISO(date).getDay() + 6) % 7));
  return [mon, addDays(mon, 6)];
}

// ---------- overview ----------

function meter({ label, value, target, unit, foot, tone = '' }) {
  const pct = target ? Math.min(100, (value / target) * 100) : 0;
  return `
    <div class="ov-meter ${tone}">
      <p class="ov-label">${label}</p>
      <p class="ov-num"><b>${fmt(value)}</b>${target ? `<span>/ ${fmt(target)}</span>` : ''}<small>${unit}</small></p>
      ${target ? `<div class="ov-bar" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"><i style="width:${pct}%"></i></div>` : ''}
      <p class="ov-foot">${foot}</p>
    </div>`;
}

export function overviewMarkup(entry, prof) {
  const t = dayTotals(entry);
  const goals = hasGoals(prof);
  const { kcal, protein, snack } = prof.targets;
  const near = Math.min(...prof.reminders.thresholds.filter((x) => x < 100), 100) / 100;
  let meters;
  if (!goals) {
    meters = [
      meter({ label: '今日熱量', value: t.kcal, unit: 'kcal', foot: '今日合計' }),
      meter({ label: '蛋白質', value: t.protein, unit: 'g', foot: '今日合計' }),
      meter({ label: '零食', value: t.snack, unit: 'kcal', foot: '今日合計' }),
    ];
  } else {
    const kLeft = kcal ? kcal - t.kcal : null;
    const sLeft = snack ? snack - t.snack : null;
    const pGap = protein ? protein - t.protein : null;
    meters = [
      meter({
        label: '今日熱量', value: t.kcal, target: kcal, unit: 'kcal',
        tone: kcal && t.kcal > kcal ? 'is-over' : kcal && t.kcal >= kcal * near ? 'is-near' : '',
        foot: kLeft === null ? '今日合計' : kLeft >= 0 ? `還可以吃 <b>${fmt(kLeft)}</b> kcal` : `超過今日額度 <b>${fmt(-kLeft)}</b> kcal`,
      }),
      meter({
        label: '蛋白質', value: t.protein, target: protein, unit: 'g', tone: protein && pGap <= 0 ? 'is-good' : '',
        foot: pGap === null ? '今日合計' : pGap > 0 ? `還差 <b>${fmt(pGap)}</b> g` : '今天的蛋白質達標了 ✦',
      }),
      meter({
        label: '零食額度', value: t.snack, target: snack, unit: 'kcal',
        tone: snack && t.snack > snack ? 'is-over' : snack && t.snack >= snack * near ? 'is-near' : '',
        foot: sLeft === null ? '今日合計' : sLeft >= 0 ? `還有 <b>${fmt(sLeft)}</b> kcal` : `超過 <b>${fmt(-sLeft)}</b> kcal`,
      }),
    ];
  }
  const note = prof.goal === 'record'
    ? '<p class="ov-note">只記錄模式：只看總數，不比較額度，也不會跳提醒。</p>'
    : !goals ? '<p class="ov-note">還沒有每日目標。<a class="link-btn" href="#/settings">到設定填寫或估算</a></p>' : '';
  return `<div class="ov-meters">${meters.join('')}</div>${note}`;
}

// ---------- food list ----------

/** This week's count per avoid item: other days (fetched once) + today's live list. */
export function weekAvoidCounts(otherDays, entry, avoid) {
  const counts = { ...otherDays };
  for (const a of avoid) counts[a.name] ??= 0;
  for (const f of foodsOf(entry)) {
    const hit = matchAvoid(f.name, avoid);
    if (hit) counts[hit.name]++;
  }
  return counts;
}

const avoidBadge = (hit, n) => {
  const over = hit.weeklyLimit !== null && n > hit.weeklyLimit;
  return `<span class="avoid-badge ${over ? 'is-over' : ''}">想少吃 · 本週 ${n} 次${hit.weeklyLimit !== null ? `（上限 ${hit.weeklyLimit}）` : ''}</span>`;
};

export function foodListMarkup(entry, prof, counts) {
  const foods = foodsOf(entry);
  if (!foods.length) {
    return '<p class="food-empty">還沒有記錄。按「＋記一筆」，或在下方上傳餐點照片讓 AI 估算。</p>';
  }
  return FOOD_MEALS.filter((m) => foods.some((f) => f.meal === m.id)).map((m) => {
    const list = foods.filter((f) => f.meal === m.id);
    const sum = list.reduce((a, f) => a + (Number(f.kcal) || 0), 0);
    return `
      <div class="food-group">
        <p class="food-group-head"><span>${m.label}</span><small>${fmt(sum)} kcal</small></p>
        <ul class="food-list">${list.map((f) => {
          const hit = matchAvoid(f.name, prof.avoid);
          return `
          <li class="food" data-food="${f.id}">
            <div class="food-main">
              <p class="food-name">${esc(f.name || '（未命名）')}${f.portion ? `<small>${esc(f.portion)}</small>` : ''}</p>
              <p class="food-meta">${f.source === 'ai' ? '<span class="est-tag">估算</span>' : ''}${hit ? avoidBadge(hit, counts[hit.name] ?? 0) : ''}</p>
            </div>
            <p class="food-num"><b>${f.kcal === '' ? '—' : fmt(f.kcal)}</b><small>kcal</small><span>蛋白質 ${f.protein === '' ? '—' : fmt(f.protein)} g</span></p>
            <div class="food-acts">
              <button type="button" class="icon-btn subtle" data-action="food-edit" data-id="${f.id}" aria-label="編輯 ${esc(f.name)}">${icon.edit(16)}</button>
              <button type="button" class="icon-btn subtle" data-action="food-del" data-id="${f.id}" aria-label="刪除 ${esc(f.name)}">${icon.close(16)}</button>
            </div>
          </li>`;
        }).join('')}</ul>
      </div>`;
  }).join('');
}

// ---------- food editor ----------

export const foodDialogMarkup = () => `
  <dialog class="sheet-dialog" id="foodDlg" aria-labelledby="foodDlgTitle">
    <form class="dlg-card" id="foodForm" novalidate>
      <header class="composer-head">
        <div><p class="eyebrow">Log food</p><h3 class="h3" id="foodDlgTitle">記一筆</h3></div>
        <button type="button" class="icon-btn subtle" data-fd="cancel" aria-label="取消">${icon.close(18)}</button>
      </header>
      <p class="dlg-note" id="foodDlgNote" hidden></p>
      <div class="meal-pick" role="radiogroup" aria-label="餐別">
        ${FOOD_MEALS.map((m) => `<label class="choice"><input type="radio" name="fmeal" value="${m.id}" /><span>${m.label}</span></label>`).join('')}
      </div>
      <div class="food-lookup">
        <label class="field-label" for="foodQuery">用文字找熱量</label>
        <div class="lookup-row">
          <input class="input" id="foodQuery" type="search" placeholder="例如：榛果可可 一杯、雞腿便當" enterkeyhint="search" autocomplete="off" maxlength="200" />
          <button type="button" class="btn btn-primary btn-sm" data-fd="lookup">${icon.sparkle(16)}<span>查熱量</span></button>
        </div>
        <ul class="lookup-hits" id="foodHits" hidden></ul>
        <p class="lookup-note" id="foodLookupNote" hidden></p>
      </div>
      <ul class="food-rows" id="foodRows"></ul>
      <button type="button" class="chip" data-fd="add">${icon.plus(16)}<span>再加一項</span></button>
      <p class="food-sum" id="foodSum"></p>
      <div class="composer-actions">
        <button type="button" class="btn btn-ghost" data-fd="cancel">取消</button>
        <button type="submit" class="btn btn-primary" id="foodSave">記錄</button>
      </div>
    </form>
  </dialog>`;

const rowMarkup = (f) => `
  <li class="food-row" data-id="${esc(f.id || '')}" data-source="${f.source === 'ai' ? 'ai' : 'manual'}">
    <div class="food-row-top">
      <input class="input" type="text" name="name" value="${esc(f.name || '')}" placeholder="吃了什麼，例如：燒仙草" maxlength="60" aria-label="食物名稱" />
      <button type="button" class="icon-btn subtle" data-fd="del-row" aria-label="移除這一項">${icon.close(16)}</button>
    </div>
    <div class="food-row-nums">
      <input class="input" type="text" name="portion" value="${esc(f.portion || '')}" placeholder="份量，例如：一碗" maxlength="40" aria-label="份量" />
      <label class="num-in"><input class="input" type="number" name="kcal" inputmode="numeric" min="0" step="10" value="${esc(f.kcal ?? '')}" placeholder="熱量" aria-label="熱量" /><span>kcal</span></label>
      <label class="num-in"><input class="input" type="number" name="protein" inputmode="decimal" min="0" step="1" value="${esc(f.protein ?? '')}" placeholder="蛋白質" aria-label="蛋白質克數" /><span>g</span></label>
    </div>
    <p class="food-row-flag">${f.source === 'ai' ? '<span class="est-tag">估算值</span>' : ''}<span data-flag></span></p>
  </li>`;

/**
 * Open the editor. Resolves to { meal, rows } on save (rows may be empty = remove all) or null.
 * `weekCount(name)` gives this week's count of an avoid item, not counting the rows being edited.
 */
export function openFoodEditor(root, { meal, rows, title = '記一筆', note = '', saveLabel = '記錄', prof, weekCount, history }) {
  const dlg = $('#foodDlg', root);
  const form = $('#foodForm', dlg);
  const list = $('#foodRows', dlg);
  $('#foodDlgTitle', dlg).textContent = title;
  $('#foodDlgNote', dlg).textContent = note;
  $('#foodDlgNote', dlg).hidden = !note;
  $('#foodSave', dlg).textContent = saveLabel;
  $$('input[name="fmeal"]', dlg).forEach((r) => { r.checked = r.value === meal; });
  list.innerHTML = (rows.length ? rows : [{}]).map(rowMarkup).join('');

  // ----- text lookup: own past entries + common foods instantly, Claude for the rest -----
  const query = $('#foodQuery', dlg);
  const hitsBox = $('#foodHits', dlg);
  const lookNote = $('#foodLookupNote', dlg);
  const lookBtn = $('[data-fd="lookup"]', dlg);
  let past = [];
  let hits = [];
  let busy = false;
  query.value = '';
  hitsBox.hidden = true;
  lookNote.hidden = true;
  const setNote = (html) => { lookNote.innerHTML = html; lookNote.hidden = !html; };
  function showHits() {
    hits = searchFoods(query.value, past).map((f) => scaleFood(f, query.value));
    hitsBox.innerHTML = hits.map((f, i) => `
      <li><button type="button" class="lookup-hit" data-fd="pick" data-i="${i}">
        <span class="hit-name">${esc(f.name)}<small>${esc(f.portion || '')}</small></span>
        <span class="hit-num"><b>${fmt(f.kcal)}</b> kcal${f.protein === '' ? '' : ` · 蛋白質 ${fmt(f.protein)} g`}</span>
        <span class="hit-src ${f.from}">${f.from === 'mine' ? '你記過' : '常見份量'}</span>
      </button></li>`).join('');
    hitsBox.hidden = !hits.length;
  }
  Promise.resolve(history?.()).then((h) => { past = Array.isArray(h) ? h : []; if (query.value) showHits(); }).catch(() => {});
  // Put looked-up foods into the rows: fill an empty row first, otherwise append.
  function addRows(items, source) {
    for (const it of items) {
      const blank = $$('.food-row', list).find((li) => !$('[name="name"]', li).value.trim() && !$('[name="kcal"]', li).value);
      const html = rowMarkup({ name: it.name, portion: it.portion, kcal: it.kcal, protein: it.protein, source });
      if (blank) blank.outerHTML = html;
      else list.insertAdjacentHTML('beforeend', html);
    }
    query.value = '';
    hitsBox.hidden = true;
    paint();
  }
  async function lookup() {
    const text = query.value.trim();
    if (!text || busy) return;
    if (!ai.ready()) {
      setNote(hits.length
        ? '從上面的清單點一個就會填進去。想讓清單裡沒有的也能估算，到<a href="#/settings">設定</a>貼上 Claude API 金鑰。'
        : '常見清單裡找不到。可以直接在下面填數字，或到<a href="#/settings">設定</a>貼上 Claude API 金鑰，讓它幫你估算。');
      return;
    }
    busy = true;
    lookBtn.disabled = true;
    $('span', lookBtn).textContent = '查詢中…';
    setNote('');
    try {
      const res = await estimateText(text);
      if (!res.items.length) setNote('找不到對應的食物，換個說法再試試。');
      else {
        addRows(res.items, 'ai');
        setNote(`${icon.sparkle(14)}<span>Claude 估算${res.note ? `：${esc(res.note)}` : ''}。數字可以直接改。</span>`);
      }
    } catch (err) {
      setNote(esc(err.message || '查詢失敗'));
    } finally {
      busy = false;
      lookBtn.disabled = false;
      $('span', lookBtn).textContent = '查熱量';
    }
  }

  const read = () => $$('.food-row', list).map((li) => ({
    id: li.dataset.id || undefined,
    source: li.dataset.source,
    name: $('[name="name"]', li).value.trim(),
    portion: $('[name="portion"]', li).value.trim(),
    kcal: $('[name="kcal"]', li).value,
    protein: $('[name="protein"]', li).value,
  }));
  const paint = () => {
    const seen = {};
    let kcal = 0;
    let protein = 0;
    for (const li of $$('.food-row', list)) {
      const name = $('[name="name"]', li).value;
      kcal += Number($('[name="kcal"]', li).value) || 0;
      protein += Number($('[name="protein"]', li).value) || 0;
      const hit = matchAvoid(name, prof.avoid);
      const flag = $('[data-flag]', li);
      if (!hit) {
        flag.innerHTML = '';
        continue;
      }
      seen[hit.name] = (seen[hit.name] || 0) + 1;
      const n = weekCount(hit.name) + seen[hit.name];
      const over = hit.weeklyLimit !== null && n > hit.weeklyLimit;
      flag.innerHTML = `<span class="avoid-badge ${over ? 'is-over' : ''}">在想少吃清單上 · 這是本週第 ${n} 次${hit.weeklyLimit !== null ? `（上限 ${hit.weeklyLimit}）` : ''}</span>${over ? '<small>超過自己定的上限了。還是可以記錄，看長期就好。</small>' : ''}`;
    }
    $('#foodSum', dlg).innerHTML = `合計 <b>${fmt(kcal)}</b> kcal · 蛋白質 <b>${fmt(protein)}</b> g`;
  };

  return new Promise((resolve) => {
    const done = (value) => {
      form.oninput = form.onclick = form.onsubmit = dlg.oncancel = dlg.onclick = query.onkeydown = null;
      if (dlg.open) dlg.close();
      resolve(value);
    };
    form.oninput = (e) => {
      if (e.target === query) { showHits(); setNote(''); return; }
      paint();
    };
    query.onkeydown = (e) => {
      if (e.key !== 'Enter' || e.isComposing) return; // Enter picks a 注音 candidate while composing
      e.preventDefault(); // don't submit the whole form
      lookup();
    };
    form.onclick = (e) => {
      const act = e.target.closest('[data-fd]')?.dataset.fd;
      if (act === 'cancel') done(null);
      if (act === 'lookup') lookup();
      if (act === 'pick') {
        const f = hits[Number(e.target.closest('[data-fd]').dataset.i)];
        if (f) addRows([{ name: f.name, portion: f.portion, kcal: f.kcal, protein: f.protein }], 'manual');
      }
      if (act === 'add') {
        list.insertAdjacentHTML('beforeend', rowMarkup({}));
        $('.food-row:last-child [name="name"]', list).focus();
        paint();
      }
      if (act === 'del-row') {
        e.target.closest('.food-row').remove();
        paint();
      }
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      const picked = $('input[name="fmeal"]:checked', dlg)?.value || meal;
      done({ meal: picked, rows: read().filter((r) => r.name || r.kcal !== '') });
    };
    dlg.oncancel = (e) => {
      e.preventDefault();
      done(null);
    };
    dlg.onclick = (e) => { if (e.target === dlg) done(null); };
    paint();
    dlg.showModal();
    if (!rows.length) $('[name="name"]', list).focus();
  });
}

// ---------- reminders (fire once per key per day, on this device) ----------

export function reminderStore(profileId, date) {
  const prefix = `slimpath.reminders.${profileId || 'local'}.`;
  const key = prefix + date;
  let st = { fired: [], muted: false };
  try {
    st = { ...st, ...JSON.parse(localStorage.getItem(key) || '{}') };
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(prefix) && k !== key) localStorage.removeItem(k); // yesterday's state resets
    }
  } catch {
    /* storage blocked: reminders still work for this page view */
  }
  const save = () => {
    try { localStorage.setItem(key, JSON.stringify(st)); } catch { /* ignore */ }
  };
  return {
    has: (k) => st.fired.includes(k),
    get muted() { return st.muted; },
    fire(keys) { st.fired = [...new Set([...st.fired, ...keys])]; save(); },
    mute() { st.muted = true; save(); },
  };
}

/** The one reminder to show now (most important first), or null. Marks it as fired. */
export function nextReminder(prof, entry, store, now = new Date()) {
  if (store.muted) return null;
  const due = dueReminders(prof, dayTotals(entry), { now }).filter((r) => !store.has(r.key));
  if (!due.length) return null;
  const top = due.sort((a, b) => b.rank - a.rank)[0];
  // A higher calorie step covers the lower ones, so those never pop up afterwards.
  const kcalKeys = top.key.startsWith('kcal-') ? due.filter((r) => r.key.startsWith('kcal-')).map((r) => r.key) : [];
  store.fire([top.key, ...kcalKeys]);
  return { type: top.type, text: reminderText(top.type, prof.reminders.tone, top.ctx) };
}

// ---------- 我壓力大，想吃東西 ----------

const STRESS_KEY = 'slimpath.stress';
const readStress = () => {
  try { return JSON.parse(localStorage.getItem(STRESS_KEY) || 'null'); } catch { return null; }
};
const writeStress = (v) => {
  try {
    if (v) localStorage.setItem(STRESS_KEY, JSON.stringify(v));
    else localStorage.removeItem(STRESS_KEY);
  } catch { /* ignore */ }
};

export const stressDialogMarkup = (prof) => `
  <dialog class="sheet-dialog stress-dlg" id="stressDlg" aria-labelledby="stressTitle">
    <div class="dlg-card">
      <header class="composer-head">
        <div><p class="eyebrow">Pause</p><h3 class="h3" id="stressTitle">先暫停一下</h3></div>
        <button type="button" class="icon-btn subtle" data-st="cancel" aria-label="關閉">${icon.close(18)}</button>
      </header>
      <div class="stress-wait" id="stressWait">
        <div class="stress-clock" id="stressClock" style="--p:0"><b id="stressTime">--:--</b><small>倒數</small></div>
        <p class="stress-lede">想吃是很正常的反應。先等 <b>${prof.stress.waitMin}</b> 分鐘，這段時間可以試試：</p>
        <div class="alt-chips">${prof.stress.alternatives.map((a) => `<button type="button" class="chip" data-alt="${esc(a)}" aria-pressed="false">${esc(a)}</button>`).join('')}</div>
        ${prof.stressFoods ? `<p class="muted small">你說過壓力大時容易想吃：${esc(prof.stressFoods)}。</p>` : ''}
        <button type="button" class="link-btn" data-st="early">我好了，直接決定</button>
      </div>
      <div class="stress-ask" id="stressAsk" hidden>
        <h3 class="h2">還想吃嗎？</h3>
        <p class="muted">選哪個都可以。你已經停下來想過了，這就很好。</p>
        <div class="stress-choices">
          <button type="button" class="btn btn-primary" data-st="eat">吃一小份並記錄</button>
          <button type="button" class="btn btn-ghost" data-st="skip">不吃了</button>
          <button type="button" class="btn btn-ghost" data-st="wait">再等一下</button>
        </div>
      </div>
    </div>
  </dialog>`;

/**
 * Run the pause. The countdown end time is kept in localStorage, so a reload resumes it.
 * `onDone({ outcome, tried, startedAt, waitMin })` gets 'ate' | 'skipped'.
 */
export function runStress(root, prof, date, { resume = false, onDone }) {
  const dlg = $('#stressDlg', root);
  const waitMs = prof.stress.waitMin * 60_000;
  let st = readStress();
  if (!resume || !st || st.date !== date) {
    st = { date, startedAt: new Date().toISOString(), endsAt: Date.now() + waitMs, tried: [] };
    writeStress(st);
  }
  let timer = null;
  const stop = () => { clearInterval(timer); timer = null; };
  const ask = () => {
    stop();
    $('#stressWait', dlg).hidden = true;
    $('#stressAsk', dlg).hidden = false;
  };
  const tick = () => {
    if (!dlg.isConnected) return stop();
    const left = Math.max(0, st.endsAt - Date.now());
    const s = Math.ceil(left / 1000);
    $('#stressTime', dlg).textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    $('#stressClock', dlg).style.setProperty('--p', String(1 - left / waitMs));
    if (left <= 0) ask();
  };
  const wait = () => {
    $('#stressWait', dlg).hidden = false;
    $('#stressAsk', dlg).hidden = true;
    $$('[data-alt]', dlg).forEach((b) => b.setAttribute('aria-pressed', String(st.tried.includes(b.dataset.alt))));
    tick();
    if (st.endsAt > Date.now()) timer = setInterval(tick, 1000);
  };
  const finish = (outcome) => {
    stop();
    writeStress(null);
    dlg.onclick = dlg.oncancel = null;
    if (dlg.open) dlg.close();
    if (outcome) onDone({ outcome, tried: st.tried, startedAt: st.startedAt, waitMin: prof.stress.waitMin });
  };
  dlg.onclick = (e) => {
    const alt = e.target.closest('[data-alt]');
    if (alt) {
      const a = alt.dataset.alt;
      st.tried = st.tried.includes(a) ? st.tried.filter((x) => x !== a) : [...st.tried, a];
      alt.setAttribute('aria-pressed', String(st.tried.includes(a)));
      writeStress(st);
      return;
    }
    const act = e.target.closest('[data-st]')?.dataset.st;
    if (act === 'cancel') finish(null);
    if (act === 'early') {
      st.endsAt = Date.now();
      writeStress(st);
      ask();
    }
    if (act === 'eat') finish('ate');
    if (act === 'skip') finish('skipped');
    if (act === 'wait') {
      st.endsAt = Date.now() + waitMs;
      writeStress(st);
      wait();
    }
  };
  dlg.oncancel = (e) => {
    e.preventDefault();
    finish(null);
  };
  dlg.showModal();
  wait();
}

/** A pause left running on this date (e.g. the page was reloaded), recent enough to resume. */
export function pendingStress(date) {
  const st = readStress();
  if (!st || st.date !== date) return false;
  if (Date.now() - st.endsAt > 2 * 3600_000) {
    writeStress(null);
    return false;
  }
  return true;
}
