// Settings: profile, reschedule, export, reset.
import { api, auth, isLocal } from '../api.js';
import { $, esc, toast, revealOnScroll } from '../ui.js';
import { icon } from '../icons.js';
import { ai, AI_MODELS } from '../ai.js';
import { schedule, formatLong } from '../program.js';
import { navigate, refreshSettings } from '../app.js';

export async function renderSettings(main, state) {
  const s = state.settings;
  const phases = schedule(s.startDate);

  main.innerHTML = `
  <section class="wrap settings">
    <header data-reveal>
      <p class="eyebrow">Settings</p>
      <h1 class="h0">設定</h1>
    </header>

    <div class="settings-grid">
      <div class="sheet" data-reveal>
        <header class="block-head"><p class="eyebrow">Schedule</p><h2 class="h2">目前的計畫</h2></header>
        <ul class="sched">
          ${phases.map((p) => `<li style="--c:${p.color}"><span class="sched-name">${p.name}</span><span class="muted">${formatLong(p.start)}<br/>→ ${formatLong(p.end)}</span></li>`).join('')}
        </ul>
        <a class="btn btn-ghost" href="#/start">${icon.calendar(18)}<span>更改開始日</span></a>
      </div>

      <form class="sheet" id="profile" data-reveal>
        <header class="block-head"><p class="eyebrow">Profile</p><h2 class="h2">個人資料</h2></header>
        <label class="field">
          <span class="field-label">性別</span>
          <span class="seg">
            <label><input type="radio" name="sex" value="female" ${s.sex !== 'male' ? 'checked' : ''}/><span>女生</span></label>
            <label><input type="radio" name="sex" value="male" ${s.sex === 'male' ? 'checked' : ''}/><span>男生</span></label>
          </span>
        </label>
        <div class="field-row two">
          <label class="field"><span class="field-label">起始體重 <small>kg</small></span>
            <input class="input" type="number" step="0.1" name="startWeight" value="${esc(s.startWeight ?? '')}" placeholder="—" /></label>
          <label class="field"><span class="field-label">目標體重 <small>kg</small></span>
            <input class="input" type="number" step="0.1" name="goalWeight" value="${esc(s.goalWeight ?? '')}" placeholder="—" /></label>
        </div>
        <button class="btn btn-primary" type="submit"><span>儲存</span>${icon.check(18)}</button>
      </form>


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
        <header class="block-head"><p class="eyebrow">Data</p><h2 class="h2">資料</h2></header>
        <p class="account-email">${icon.sparkle(16)}<span>本機模式</span></p>
        <p class="muted small">紀錄和照片只存在這個瀏覽器裡，不會上傳，也不會在其他裝置出現。清除瀏覽器的網站資料會一起刪掉，記得不時匯出備份。</p>
        <div class="btn-row">
          <button class="btn btn-ghost" type="button" id="exportBtn">${icon.download(18)}<span>匯出備份（JSON）</span></button>
        </div>` : `
        <header class="block-head"><p class="eyebrow">Account</p><h2 class="h2">帳號與資料</h2></header>
        <p class="account-email">${icon.sparkle(16)}<span>${esc(state.session?.user?.email || '')}</span></p>
        <p class="muted small">紀錄與照片都存在你的 Supabase 雲端資料庫，只有登入這個帳號才看得到。</p>
        <div class="btn-row">
          <button class="btn btn-ghost" type="button" id="exportBtn">${icon.download(18)}<span>匯出 JSON</span></button>
          <button class="btn btn-ghost" type="button" id="signOutBtn">登出</button>
        </div>`}
        <hr class="rule" />
        <button class="btn btn-danger" type="button" id="resetBtn">重設計畫</button>
        <p class="muted small">重設只會清除開始日，已記錄的每日資料仍保留在資料庫中。</p>
      </div>
    </div>
  </section>`;

  $('#profile', main).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    const n = (v) => (v === '' ? null : Number(v));
    try {
      await api.saveSettings({ sex: f.sex.value, startWeight: n(f.startWeight.value), goalWeight: n(f.goalWeight.value) });
      await refreshSettings();
      toast('已儲存', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  });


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
  $('#signOutBtn', main)?.addEventListener('click', async () => {
    await auth.signOut();
    location.hash = '#/';
  });

  $('#resetBtn', main).addEventListener('click', async () => {
    if (!confirm('確定要重設計畫嗎？每日紀錄不會被刪除。')) return;
    await api.saveSettings({ startDate: null });
    await refreshSettings();
    navigate('#/');
  });

  revealOnScroll(main);
}
