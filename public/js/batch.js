// 批次壓日期: pick many meal photos in order, stamp date + meal in the top-left,
// starting from a chosen date and cycling through the chosen meals.
// Nothing is uploaded or stored; only the label settings are remembered.
import { $, $$, esc, toast } from './ui.js';
import { icon } from './icons.js';
import { todayISO, formatShort } from './program.js';
import { MEALS, ALL_MEALS, labelOf, assign } from './batch-order.js';
import { LABEL_COLORS, LABEL_BGS, NO_BG, DEFAULT_LABEL_COLOR, contrast, textFor, stampText, decodeImage, renderStamped, saveFiles } from './stamp.js';

const PREFS_KEY = 'slimpath.batch';
const THUMB = 560;

function loadPrefs() {
  let p = {};
  try { p = JSON.parse(localStorage.getItem(PREFS_KEY)) || {}; } catch { /* ignore */ }
  const meals = MEALS.map((m) => m.id).filter((id) => (p.meals ?? MEALS.map((m) => m.id)).includes(id));
  return {
    meals: meals.length ? meals : MEALS.map((m) => m.id),
    first: p.first,
    color: p.color || DEFAULT_LABEL_COLOR,
    bg: p.bg || NO_BG,
  };
}
const prefs = loadPrefs();
const savePrefs = () => {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* private mode */ }
};
const state = { start: todayISO(), first: prefs.meals.includes(prefs.first) ? prefs.first : prefs.meals[0], items: [], busy: false, results: null };
let nextId = 1;

const main = $('#main');
const style = () => ({ color: prefs.color, bg: prefs.bg });
const textOf = (it) => stampText(it.date, labelOf(it.meal));
const shortOf = (it) => `${formatShort(it.date)} ${labelOf(it.meal)}`;

function swatches() {
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  return `
    <div class="swatch-row"><span class="swatch-title">字色</span><div class="swatches" role="radiogroup" aria-label="字的顏色">
      ${LABEL_COLORS.map((c) => `<button type="button" class="swatch-btn" role="radio" data-color="${c.id}" style="--sw:${c.id}" aria-label="${c.label}" aria-checked="${same(c.id, prefs.color)}"></button>`).join('')}
    </div></div>
    <div class="swatch-row"><span class="swatch-title">底色</span><div class="swatches" role="radiogroup" aria-label="文字底色">
      <button type="button" class="swatch-btn swatch-square swatch-none" role="radio" data-bg="${NO_BG}" aria-label="不加底色" aria-checked="${prefs.bg === NO_BG}"></button>
      ${LABEL_BGS.map((c) => `<button type="button" class="swatch-btn swatch-square" role="radio" data-bg="${c.id}" style="--sw:${c.id}" aria-label="${c.label}底" aria-checked="${same(c.id, prefs.bg)}"></button>`).join('')}
    </div></div>`;
}

function setupMarkup() {
  return `
  <section class="batch-hero">
    <p class="eyebrow">Batch stamp</p>
    <h1 class="h1">批次壓日期</h1>
    <p class="muted">照順序選好照片，從開始日期起依序壓上「日期＋餐別」在左上角，例如 <b id="btSample"></b>。照片只在這台裝置處理，不會上傳，也不會存起來。</p>
  </section>

  <section class="sheet batch-setup">
    <div class="bt-grid">
      <label class="field"><span class="field-label">開始日期</span>
        <input class="input" type="date" id="btStart" value="${state.start}" required /></label>
      <fieldset class="field"><legend class="field-label">每天要壓的餐</legend>
        <div class="bt-meals">
          ${MEALS.map((m) => `<label class="bt-check"><input type="checkbox" name="meals" value="${m.id}" ${prefs.meals.includes(m.id) ? 'checked' : ''} /><span>${m.label}</span></label>`).join('')}
        </div>
      </fieldset>
      <fieldset class="field"><legend class="field-label">第一張是</legend>
        <span class="seg" id="btFirst">
          ${MEALS.filter((m) => prefs.meals.includes(m.id)).map((m) => `<label><input type="radio" name="first" value="${m.id}" ${state.first === m.id ? 'checked' : ''} /><span>${m.label}</span></label>`).join('')}
        </span>
      </fieldset>
    </div>
    <p class="bt-order" id="btOrder"></p>
    <div class="bt-style">${swatches()}</div>
  </section>

  <section class="batch-photos">
    <div class="bt-pick">
      <label class="btn btn-primary file-btn"><input type="file" accept="image/*" multiple id="btFiles" />${icon.camera(18)}<span>依序選照片</span></label>
      <button type="button" class="btn btn-ghost" id="btClear" hidden>清空重來</button>
    </div>
    <p class="muted small">依照你點選的順序排列。同一餐拍了兩張以上，在第二張勾「<b>跟上一張同一餐</b>」；某餐沒拍或日期不對，點那張照片修改。後面都會自動接著排。</p>
    <ol class="bt-list" id="btList"></ol>
  </section>

  <div class="bt-bar" id="btBar" hidden>
    <p id="btSummary"></p>
    <button type="button" class="btn btn-primary" id="btGo">${icon.check(18)}<span>壓上日期</span></button>
  </div>

  <dialog class="sheet-dialog" id="btDlg" aria-labelledby="btDlgTitle">
    <form class="dlg-card" id="btForm" method="dialog">
      <header class="composer-head">
        <div><p class="eyebrow">Photo</p><h3 class="h3" id="btDlgTitle">修改這張</h3></div>
        <button type="button" class="icon-btn subtle" data-dlg="cancel" aria-label="取消">${icon.close(18)}</button>
      </header>
      <canvas class="bt-dlg-canvas" id="btDlgCanvas"></canvas>
      <label class="field"><span class="field-label">日期</span><input class="input" type="date" name="date" required /></label>
      <fieldset class="field"><legend class="field-label">餐別</legend>
        <span class="seg">${ALL_MEALS.map((m) => `<label><input type="radio" name="meal" value="${m.id}" /><span>${m.label}</span></label>`).join('')}</span>
      </fieldset>
      <p class="muted small">改好之後，後面的照片會從這張接著排。點心不佔餐次。</p>
      <div class="btn-row">
        <button type="submit" class="btn btn-primary" value="ok">套用</button>
        <button type="button" class="btn btn-ghost" data-dlg="auto" id="btAuto">改回自動</button>
      </div>
    </form>
  </dialog>`;
}

function resultsMarkup(files, urls, labels) {
  return `
  <section class="batch-hero">
    <p class="eyebrow">Done</p>
    <h1 class="h1">壓好了，共 ${files.length} 張</h1>
    <p class="muted">點「分享」可以直接傳到 LINE 群組，或選「儲存影像」存到相簿。也可以長按每張照片儲存。</p>
    <div class="btn-row">
      <button type="button" class="btn btn-primary" id="btShare">${icon.download(18)}<span>${matchMedia('(pointer: coarse)').matches ? '分享／存到相簿' : '全部下載'}</span></button>
      <button type="button" class="btn btn-ghost" id="btBack">${icon.left(18)}<span>回去修改</span></button>
    </div>
  </section>
  <ol class="bt-list bt-done">
    ${files.map((f, i) => `<li><img src="${urls[i]}" alt="${esc(labels[i])}" loading="lazy" /><span>${i + 1}</span></li>`).join('')}
  </ol>
  <p class="bt-again"><button type="button" class="btn btn-ghost" id="btNew">${icon.plus(18)}<span>再壓一批</span></button></p>`;
}

function paintOrder() {
  $('#btSample').textContent = stampText(state.start, labelOf(state.first));
  const seq = MEALS.filter((m) => prefs.meals.includes(m.id)).map((m) => m.label);
  const firstIdx = Math.max(0, MEALS.filter((m) => prefs.meals.includes(m.id)).findIndex((m) => m.id === state.first));
  const rot = [...seq.slice(firstIdx), ...seq.slice(0, firstIdx)];
  const sample = [...rot, ...seq].slice(0, Math.max(4, seq.length + 2));
  $('#btOrder').innerHTML = `順序：${sample.map((s) => `<span>${s}</span>`).join('→')}…（${seq.length === 1 ? '每張換一天' : `每 ${seq.length} 張換一天`}）`;
}

function drawItem(li, it) {
  renderStamped(it.thumb, textOf(it), style(), { maxSide: THUMB, canvas: $('canvas', li) });
}

function paintList() {
  assign(state.items, { start: state.start, first: state.first, meals: prefs.meals });
  const list = $('#btList');
  list.innerHTML = state.items.map((it, i) => `
    <li class="bt-item" data-id="${it.id}">
      <button type="button" class="bt-thumb" data-act="edit" aria-label="第 ${i + 1} 張，${esc(textOf(it))}，點一下修改">
        <canvas></canvas><span class="bt-n">${i + 1}</span>${it.fix ? '<span class="bt-fix">手動</span>' : i > 0 && it.same ? '<span class="bt-fix is-same">同一餐</span>' : ''}
      </button>
      <div class="bt-ctrl">
        <span class="bt-cap">${esc(shortOf(it))}</span>
        <button type="button" class="icon-btn subtle" data-act="left" aria-label="往前移" ${i === 0 ? 'disabled' : ''}>${icon.left(16)}</button>
        <button type="button" class="icon-btn subtle" data-act="right" aria-label="往後移" ${i === state.items.length - 1 ? 'disabled' : ''}>${icon.right(16)}</button>
        <button type="button" class="icon-btn subtle" data-act="del" aria-label="移除這張">${icon.close(16)}</button>
      </div>
      ${i > 0 ? `<label class="bt-same"><input type="checkbox" data-act="same" ${it.same && !it.fix ? 'checked' : ''} /><span>跟上一張同一餐</span></label>` : ''}
    </li>`).join('');
  $$('.bt-item', list).forEach((li, i) => drawItem(li, state.items[i]));
  const n = state.items.length;
  $('#btBar').hidden = n === 0;
  $('#btClear').hidden = n === 0;
  if (n) {
    const a = state.items[0];
    const b = state.items[n - 1];
    $('#btSummary').innerHTML = `<b>${n}</b> 張 · ${esc(shortOf(a))}${n > 1 ? ` → ${esc(shortOf(b))}` : ''}`;
  }
}

function repaintThumbs() {
  $$('.bt-item').forEach((li, i) => drawItem(li, state.items[i]));
}

// Safari keeps canvas memory until a canvas is shrunk to 0×0.
function freeThumb(it) {
  if (it.thumb) it.thumb.width = it.thumb.height = 0;
}

async function addFiles(files) {
  const btn = $('.bt-pick .file-btn span');
  const label = btn.textContent;
  let bad = 0;
  for (let i = 0; i < files.length; i++) {
    btn.textContent = `讀取中 ${i + 1}/${files.length}`;
    try {
      const full = await decodeImage(files[i]);
      const s = Math.min(1, THUMB / Math.max(full.width, full.height));
      // Draw the preview on a small canvas: iPhone Safari ignores createImageBitmap's
      // resize options and gives back a blank image.
      const thumb = document.createElement('canvas');
      thumb.width = Math.max(1, Math.round(full.width * s));
      thumb.height = Math.max(1, Math.round(full.height * s));
      const tctx = thumb.getContext('2d');
      tctx.imageSmoothingQuality = 'high';
      tctx.drawImage(full, 0, 0, thumb.width, thumb.height);
      full.close?.();
      state.items.push({ id: nextId++, file: files[i], thumb, fix: null });
    } catch {
      bad++;
    }
  }
  btn.textContent = label;
  if (bad) toast(`有 ${bad} 張讀不到（請改用 JPG／PNG）`, 'error');
  paintList();
}

function openEdit(it) {
  const dlg = $('#btDlg');
  const form = $('#btForm');
  form.date.value = it.date;
  form.meal.value = it.meal;
  $('#btAuto').hidden = !it.fix;
  const canvas = $('#btDlgCanvas');
  const draw = () => renderStamped(it.thumb, stampText(form.date.value || it.date, labelOf(form.meal.value)), style(), { maxSide: THUMB, canvas });
  draw();
  form.oninput = draw;
  form.onsubmit = (e) => {
    e.preventDefault();
    if (!form.date.value) return form.date.reportValidity();
    it.fix = { date: form.date.value, meal: form.meal.value };
    it.same = false;
    dlg.close();
    paintList();
  };
  dlg.onclick = (e) => {
    const act = e.target.closest('[data-dlg]')?.dataset.dlg;
    if (act === 'auto') { it.fix = null; dlg.close(); paintList(); }
    if (act === 'cancel' || e.target === dlg) dlg.close();
  };
  dlg.showModal();
}

async function run() {
  if (state.busy || !state.items.length) return;
  state.busy = true;
  const go = $('#btGo');
  go.disabled = true;
  const span = $('span', go);
  const files = [];
  // One canvas for every photo: iPhone Safari runs out of canvas memory if each gets its own.
  const work = document.createElement('canvas');
  try {
    await document.fonts?.load('700 40px "Noto Sans TC"', '0123456789.（）一二三四五六日早午晚餐點心').catch(() => {});
    for (let i = 0; i < state.items.length; i++) {
      span.textContent = `處理中 ${i + 1}/${state.items.length}`;
      const it = state.items[i];
      const bmp = await decodeImage(it.file);
      renderStamped(bmp, textOf(it), style(), { canvas: work });
      bmp.close?.();
      const blob = await new Promise((res, rej) => work.toBlob((b) => (b ? res(b) : rej(new Error('圖片處理失敗'))), 'image/jpeg', 0.88));
      // ASCII file names: some browsers drop non-ASCII download names
      files.push(new File([blob], `${it.date}_${String(i + 1).padStart(2, '0')}_${it.meal}.jpg`, { type: 'image/jpeg' }));
    }
  } catch (err) {
    toast(err.message || '處理失敗', 'error');
    go.disabled = false;
    span.textContent = '壓上日期';
    state.busy = false;
    return;
  } finally {
    work.width = work.height = 0;
  }
  state.busy = false;
  showResults(files);
}

function showResults(files) {
  const urls = files.map((f) => URL.createObjectURL(f));
  state.results = { files, urls };
  main.innerHTML = resultsMarkup(files, urls, state.items.map(textOf));
  window.scrollTo({ top: 0 });
  // A fresh tap is needed for the share sheet (iPhone refuses it after a long task).
  $('#btShare').onclick = () => saveFiles(files).catch((err) => toast(err.message, 'error'));
  $('#btBack').onclick = () => { dropResults(); renderSetup(true); };
  $('#btNew').onclick = () => {
    dropResults();
    state.items.forEach(freeThumb);
    state.items = [];
    renderSetup();
  };
}

function dropResults() {
  state.results?.urls.forEach((u) => URL.revokeObjectURL(u));
  state.results = null;
}

function renderSetup(keep = false) {
  main.innerHTML = setupMarkup();
  paintOrder();
  if (keep || state.items.length) paintList();

  $('#btStart').addEventListener('change', (e) => {
    if (!e.target.value) return;
    state.start = e.target.value;
    paintOrder();
    paintList();
  });
  $$('[name="meals"]').forEach((cb) => cb.addEventListener('change', () => {
    const picked = $$('[name="meals"]:checked').map((c) => c.value);
    if (!picked.length) { cb.checked = true; toast('至少要選一餐'); return; }
    prefs.meals = picked;
    if (!picked.includes(state.first)) state.first = picked[0];
    prefs.first = state.first;
    savePrefs();
    $('#btFirst').innerHTML = MEALS.filter((m) => picked.includes(m.id)).map((m) => `<label><input type="radio" name="first" value="${m.id}" ${state.first === m.id ? 'checked' : ''} /><span>${m.label}</span></label>`).join('');
    paintOrder();
    paintList();
  }));
  $('#btFirst').addEventListener('change', (e) => {
    state.first = e.target.value;
    prefs.first = state.first;
    savePrefs();
    paintOrder();
    paintList();
  });
  $('.bt-style').addEventListener('click', (e) => {
    const c = e.target.closest('[data-color]');
    const b = e.target.closest('[data-bg]');
    if (!c && !b) return;
    if (c) prefs.color = c.dataset.color;
    if (b) {
      prefs.bg = b.dataset.bg;
      if (prefs.bg !== NO_BG && contrast(prefs.color, prefs.bg) < 2.2) prefs.color = textFor(prefs.bg);
    }
    savePrefs();
    $$('[data-color]').forEach((x) => x.setAttribute('aria-checked', String(x.dataset.color === prefs.color)));
    $$('[data-bg]').forEach((x) => x.setAttribute('aria-checked', String(x.dataset.bg === prefs.bg)));
    repaintThumbs();
  });
  $('#btFiles').addEventListener('change', async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    if (files.length) await addFiles(files);
  });
  $('#btClear').addEventListener('click', () => {
    if (!confirm('清空所有已選的照片？')) return;
    state.items.forEach(freeThumb);
    state.items = [];
    paintList();
  });
  $('#btList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const id = Number(btn.closest('.bt-item').dataset.id);
    const i = state.items.findIndex((it) => it.id === id);
    const act = btn.dataset.act;
    if (act === 'same') {
      state.items[i].same = btn.checked;
      if (btn.checked) state.items[i].fix = null;
      paintList();
      $(`.bt-item[data-id="${id}"] [data-act="same"]`)?.focus();
      return;
    }
    if (act === 'edit') return openEdit(state.items[i]);
    if (act === 'del') {
      freeThumb(state.items[i]);
      state.items.splice(i, 1);
    }
    if (act === 'left' && i > 0) [state.items[i - 1], state.items[i]] = [state.items[i], state.items[i - 1]];
    if (act === 'right' && i < state.items.length - 1) [state.items[i + 1], state.items[i]] = [state.items[i], state.items[i + 1]];
    paintList();
    // keep focus on the moved photo's same control
    const li = $(`.bt-item[data-id="${id}"]`);
    (li && $(`[data-act="${act}"]:not([disabled])`, li))?.focus();
  });
  $('#btGo').addEventListener('click', run);
}

if (main) renderSetup();
