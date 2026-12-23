// Settings: personal profile & targets, reminders, schedule, AI key, backup (export / import), reset.
import { api, auth, isLocal } from '../api.js';
import { $, esc, toast, revealOnScroll } from '../ui.js';
import { icon } from '../icons.js';
import { ai, AI_MODELS } from '../ai.js';
import { schedule, formatLong, programMode, TOTAL_DAYS } from '../program.js';
import { navigate, refreshSettings } from '../app.js';
import { normalizeProfile } from '../profile.js';
import { profileSections, readProfile, bindProfileForm, saveProfile } from './profile-form.js';
import { installHelpMarkup, bindInstallHelp, onInstallChange } from '../pwa.js';

export async function renderSettings(main, state) {
  const s = state.settings;
  const free = programMode(s) === 'free';
  const phases = free ? [] : schedule(s.startDate);
  const prof = normalizeProfile(s.profile);

  main.innerHTML = `
  <section class="wrap settings">
    <header data-reveal>
      <p class="eyebrow">Settings</p>
      <h1 class="h0">設定</h1>
    </header>

    <form class="settings-profile" id="profile" novalidate autocomplete="off">
      <div class="profile-grid">
        ${profileSections(prof, { all: true }).map((sec) => `
          <fieldset class="sheet profile-sec" data-sec="${sec.id}" aria-label="${sec.title}" data-reveal>
            <header class="block-head"><p class="eyebrow">${sec.eyebrow}</p><h2 class="h2">${sec.title}</h2></header>
            ${sec.html}
          </fieldset>`).join('')}
      </div>
      <div class="profile-save">
        <span class="muted small" id="profileState">修改後記得儲存</span>
        <button class="btn btn-primary" type="submit"><span>儲存個人設定</span>${icon.check(18)}</button>
      </div>
    </form>

    <div class="settings-grid">
      <div class="sheet" data-reveal>
        <header class="block-head"><p class="eyebrow">Mode</p><h2 class="h2">使用方式</h2></header>
        ${free ? `
        <p class="account-email">${icon.leaf(16)}<span>自由記錄</span></p>
        <p class="muted small">不跟任何課程，依照你自己的目標記錄與提醒。有參加醬汁計劃的話，可以改成跟著課程走，行事曆會排入三個階段。</p>
        <div class="btn-row"><a class="btn btn-ghost" href="#/start">${icon.calendar(18)}<span>改成跟著醬汁計劃</span></a></div>` : `
        <p class="account-email">${icon.calendar(16)}<span>跟著醬汁計劃（${TOTAL_DAYS} 天）</span></p>
        <ul class="sched">
          ${phases.map((p) => `<li style="--c:${p.color}"><span class="sched-name">${p.name}</span><span class="muted">${formatLong(p.start)}<br/>→ ${formatLong(p.end)}</span></li>`).join('')}
        </ul>
        <div class="btn-row">
          <a class="btn btn-ghost" href="#/start">${icon.calendar(18)}<span>更改開始日</span></a>
          <button class="btn btn-ghost" type="button" id="toFreeBtn">${icon.leaf(18)}<span>改成自由記錄</span></button>
        </div>`}
      </div>

      <div class="sheet" data-reveal>
        <header class="block-head"><p class="eyebrow">Batch stamp</p><h2 class="h2">批次壓日期</h2></header>
        <p class="muted small">一次選好多張餐點照片，從你設定的日期開始，依序壓上日期和早餐／午餐／晚餐，再一次分享到群組。照片不會上傳，也不會存進日誌。</p>
        <div class="btn-row"><a class="btn btn-ghost" href="batch.html">${icon.camera(18)}<span>打開批次壓日期</span></a></div>
      </div>

      <div class="sheet" id="installCard" data-reveal>
        <header class="block-head"><p class="eyebrow">App</p><h2 class="h2">加到主畫面</h2></header>
        <p class="muted small">像 App 一樣從主畫面一點就開、全螢幕使用，沒有網路也能記錄（照片估熱量除外）。</p>
        <div class="install-help" id="installHelp"></div>
        <p class="muted small">iPhone 上，從主畫面開啟還能避免 Safari 在一段時間沒用後自動清掉網站資料。資料一樣只存在這台裝置，記得偶爾匯出備份。</p>
      </div>

      <form class="sheet ai-settings" id="aiForm" data-reveal autocomplete="off">
        <header class="block-head"><p class="eyebrow">AI estimate</p><h2 class="h2">照片估熱量</h2></header>
        <p class="muted small">上傳餐點照片後，用 Claude 估算熱量和份量，你看過再決定要不要填入。需要你自己的 Claude API 金鑰（在 Claude Console 建立，依用量付費）。</p>
        <p class="account-email" id="aiStatus"></p>
        <label class="field"><span class="field-label">API 金鑰</span>
          <input class="input" type="password" name="key" placeholder="sk-ant-…" autocomplete="off" spellcheck="false" autocapitalize="off" /></label>
        <fieldset class="field">
          <legend class="field-label">模型</legend>
          <span class="seg">
            ${AI_MODELS.map((m) => `<label><input type="radio" name="model" value="${m.id}" ${ai.model() === m.id ? 'checked' : ''}/><span>${m.label}<small>${m.note}</small></span></label>`).join('')}
          </span>
        </fieldset>
        <label class="check-line"><input type="checkbox" name="auto" ${ai.auto() ? 'checked' : ''}/><span>上傳照片後自動估算</span></label>
        <div class="btn-row">
          <button class="btn btn-primary" type="submit"><span>儲存</span>${icon.check(18)}</button>
          <button class="btn btn-ghost" type="button" id="aiRemove">移除金鑰</button>
        </div>
        <p class="muted small">金鑰只存在這台裝置的瀏覽器，不會進入日誌、備份檔或資料庫；估算時照片會傳送給 Anthropic。建議在 Console 設定每月花費上限。</p>
      </form>
      <div class="sheet" data-reveal>
        ${isLocal ? `
        <header class="block-head"><p class="eyebrow">Data</p><h2 class="h2">資料與備份</h2></header>
        <p class="device-note">${icon.sparkle(16)}<span>資料只存在這台裝置的瀏覽器</span></p>
        <p class="muted small">個人設定、每日紀錄和照片都只存在這個瀏覽器裡，不會上傳，也不會出現在其他裝置。<b>換手機、換瀏覽器，或清除瀏覽器資料時，資料可能會遺失。</b>請不時匯出備份；換裝置時，在新裝置匯入同一個檔案即可。</p>
        <div class="btn-row">
          <button class="btn btn-ghost" type="button" id="exportBtn">${icon.download(18)}<span>匯出備份（JSON）</span></button>
          <label class="btn btn-ghost file-btn"><input type="file" accept="application/json,.json" id="importFile" />${icon.plus(18)}<span>匯入備份</span></label>
        </div>
        <p class="muted small">匯入會用備份檔<b>取代</b>這台裝置上目前的所有資料。備份檔不含 API 金鑰。        </div>` : `
        <header class="block-head"><p class="eyebrow">Account</p><h2 class="h2">帳號與資料</h2></header>
        <p class="account-email">${icon.sparkle(16)}<span>${esc(state.session?.user?.email || '')}</span></p>
        <p class="muted small">紀錄與照片都存在你的 Supabase 雲端資料庫，只有登入這個帳號才看得到。</p>
        <div class="btn-row">
          <button class="btn btn-ghost" type="button" id="exportBtn">${icon.download(18)}<span>匯出 JSON</span></button>
          <button class="btn btn-ghost" type="button" id="signOutBtn">登出</button>
        </div>`}
      </div>
    </div>
  </section>`;

  const pform = $('#profile', main);
  bindProfileForm(pform, prof);
  pform.addEventListener('input', () => { $('#profileState', main).textContent = '有尚未儲存的修改'; });
  pform.addEventListener('submit', async (e) => {
    e.preventDefault();
    const next = { ...readProfile(pform, prof), setup: prof.setup || 'done' };
    try {
      await saveProfile(api, state.settings, next);
      await refreshSettings();
      $('#profileState', main).textContent = '已儲存';
      toast('個人設定已儲存', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  });


  const paintInstall = () => { $('#installHelp', main).innerHTML = installHelpMarkup(); };
  paintInstall();
  bindInstallHelp($('#installHelp', main), paintInstall);
  const offInstall = onInstallChange(() => (main.contains($('#installHelp', main)) ? paintInstall() : offInstall()));

  const paintAi = () => {
    const k = ai.key();
    $('#aiStatus', main).innerHTML = k
      ? `${icon.sparkle(16)}<span>已開啟 · 金鑰 …${esc(k.slice(-4))}</span>`
      : `${icon.sparkle(16)}<span>尚未開啟</span>`;
    $('#aiRemove', main).hidden = !k;
  };
  paintAi();
  $('#aiForm', main).addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    const key = f.key.value.trim();
    if (key && !key.startsWith('sk-ant-')) return toast('金鑰應該以 sk-ant- 開頭', 'error');
    if (key) ai.setKey(key);
    ai.setModel(f.model.value);
    ai.setAuto(f.auto.checked);
    f.key.value = '';
    paintAi();
    toast(ai.ready() ? '已儲存' : '已儲存（尚未貼上金鑰）', 'success');
  });
  $('#aiRemove', main).addEventListener('click', () => {
    if (!confirm('從這台裝置移除 API 金鑰？')) return;
    ai.setKey('');
    paintAi();
    toast('已移除', 'success');
  });

  $('#exportBtn', main).addEventListener('click', () => api.exportAll().catch((err) => toast(err.message, 'error')));
  $('#importFile', main)?.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    let payload;
    try {
      payload = JSON.parse(await file.text());
    } catch {
      return toast('讀不到這個檔案，請選 Slimpath 匯出的 JSON 備份', 'error');
    }
    const n = Array.isArray(payload?.entries) ? payload.entries.length : 0;
    if (!confirm(`用這個備份（${n} 天的紀錄）取代這台裝置上目前的所有資料？此動作無法復原，建議先匯出目前的資料。`)) return;
    try {
      const res = await api.importAll(payload);
      await refreshSettings();
      toast(`已匯入 ${res.entries} 天紀錄、${res.photos} 張照片`, 'success');
      navigate('#/settings');
    } catch (err) {
      toast(err.message || '匯入失敗', 'error');
    }
  });
  $('#signOutBtn', main)?.addEventListener('click', async () => {
    await auth.signOut();
    location.hash = '#/';
  });

  $('#toFreeBtn', main)?.addEventListener('click', async () => {
    if (!confirm('改成自由記錄？行事曆不再顯示三個階段，課程的檢核和規則也會隱藏。已記錄的資料都會保留，之後也可以再改回來。')) return;
    try {
      await api.saveSettings({ program: 'free' });
      await refreshSettings();
      toast('已改成自由記錄', 'success');
      navigate('#/settings');
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  revealOnScroll(main);
}
