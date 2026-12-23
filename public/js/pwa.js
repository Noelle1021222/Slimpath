// Home-screen install + offline support.
import { $, esc, toast } from './ui.js';
import { icon } from './icons.js';

const TIP_KEY = 'slimpath.installTip'; // { visits, dismissed }
let deferred = null; // Chromium's beforeinstallprompt event
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());

export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ua = () => navigator.userAgent || '';
export const isIOS = () => /iphone|ipad|ipod/i.test(ua()) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// LINE / Facebook / Instagram open links in their own browser, which can't add to the home screen.
export const inAppBrowser = () => {
  const u = ua();
  if (/\bLine\//i.test(u)) return 'LINE';
  if (/FBAN|FBAV|FB_IAB/i.test(u)) return 'Facebook';
  if (/Instagram/i.test(u)) return 'Instagram';
  return null;
};
export const canPrompt = () => Boolean(deferred);
export const onInstallChange = (fn) => (listeners.add(fn), () => listeners.delete(fn));

export async function promptInstall() {
  if (!deferred) return null;
  const ev = deferred;
  deferred = null;
  ev.prompt();
  const { outcome } = await ev.userChoice.catch(() => ({ outcome: 'dismissed' }));
  notify();
  return outcome;
}

/** Instructions for this device, as markup (used by settings and the install sheet). */
export function installHelpMarkup() {
  if (isStandalone()) {
    return `<p class="install-ok">${icon.check(18)}<span>已經從主畫面開啟。沒有網路時也能打開、照常記錄。</span></p>`;
  }
  const app = inAppBrowser();
  if (app) {
    return `<ol class="install-steps">
      <li>你現在是在 <b>${esc(app)}</b> 裡開啟，這裡沒辦法加到主畫面。</li>
      <li>點右上或右下的選單（<b>⋯</b> 或 <b>↗</b>），選「<b>用瀏覽器開啟</b>」（iPhone 選 Safari）。</li>
      <li>在瀏覽器裡再照著這裡的步驟加到主畫面。</li>
    </ol>
    <button type="button" class="btn btn-ghost" data-pwa="copy"><span>複製網址</span></button>`;
  }
  if (canPrompt()) {
    return `<button type="button" class="btn btn-primary" data-pwa="install">${icon.plus(18)}<span>安裝到這台裝置</span></button>`;
  }
  if (isIOS()) {
    return `<ol class="install-steps">
      <li>用 <b>Safari</b> 開啟這個網頁。</li>
      <li>點下方的「<b>分享</b>」按鈕（方框加向上箭頭）。</li>
      <li>往下滑，點「<b>加入主畫面</b>」，再點「<b>新增</b>」。</li>
    </ol>`;
  }
  return `<ol class="install-steps">
    <li>打開瀏覽器右上角的選單（<b>⋮</b>）。</li>
    <li>點「<b>安裝應用程式</b>」或「<b>加到主畫面</b>」。</li>
  </ol>`;
}

/** Wire the buttons inside installHelpMarkup(). */
export function bindInstallHelp(host, repaint) {
  host.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-pwa]');
    if (!b) return;
    if (b.dataset.pwa === 'install') {
      const outcome = await promptInstall();
      if (outcome === 'accepted') toast('安裝好了，從主畫面打開就可以', 'success');
      repaint?.();
    }
    if (b.dataset.pwa === 'copy') {
      const url = location.href.split('#')[0];
      try {
        await navigator.clipboard.writeText(url);
        toast('已複製網址，到瀏覽器貼上開啟', 'success');
      } catch {
        prompt('複製這個網址，到瀏覽器開啟：', url);
      }
    }
  });
}

function readTip() {
  try { return JSON.parse(localStorage.getItem(TIP_KEY)) || {}; } catch { return {}; }
}
function writeTip(v) {
  try { localStorage.setItem(TIP_KEY, JSON.stringify(v)); } catch { /* private mode */ }
}

/** A small, dismissible nudge on phones from the second visit on. */
function maybeShowTip() {
  const tip = readTip();
  tip.visits = (tip.visits || 0) + 1;
  writeTip(tip);
  const phone = matchMedia('(pointer: coarse)').matches && matchMedia('(max-width: 900px)').matches;
  if (!phone || isStandalone() || tip.dismissed || tip.visits < 2 || $('#installTip')) return;

  const bar = document.createElement('div');
  bar.className = 'install-tip';
  bar.id = 'installTip';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', '加到主畫面');
  bar.innerHTML = `
    <img src="icons/icon-192.png" alt="" width="36" height="36" />
    <p><b>加到主畫面</b><span>打開更快，沒網路也能記</span></p>
    <button type="button" class="btn btn-primary btn-sm" data-tip="how">怎麼加</button>
    <button type="button" class="icon-btn subtle" data-tip="close" aria-label="不用了">${icon.close(16)}</button>`;
  document.body.append(bar);

  const dlg = document.createElement('dialog');
  dlg.className = 'sheet-dialog';
  dlg.id = 'installDlg';
  dlg.setAttribute('aria-labelledby', 'installDlgTitle');
  const paint = () => {
    dlg.innerHTML = `<div class="dlg-card">
      <header class="composer-head">
        <div><p class="eyebrow">Install</p><h3 class="h3" id="installDlgTitle">加到主畫面</h3></div>
        <button type="button" class="icon-btn subtle" data-tip="dlg-close" aria-label="關閉">${icon.close(18)}</button>
      </header>
      <div class="install-help">${installHelpMarkup()}</div>
      <p class="muted small">加到主畫面後，資料一樣只存在這台裝置。</p>
    </div>`;
  };
  paint();
  document.body.append(dlg);
  bindInstallHelp(dlg, () => { paint(); if (isStandalone()) dlg.close(); });
  const dismiss = () => {
    writeTip({ ...readTip(), dismissed: true });
    bar.remove();
  };
  bar.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tip]')?.dataset.tip;
    if (t === 'close') dismiss();
    if (t === 'how') {
      if (canPrompt()) {
        promptInstall().then((o) => { if (o === 'accepted') dismiss(); });
      } else {
        paint();
        dlg.showModal();
      }
    }
  });
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg || e.target.closest('[data-tip="dlg-close"]')) dlg.close();
  });
  listeners.add(() => { if (isStandalone()) dismiss(); });
}

export function initPwa() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // show our own button instead of the browser's mini-bar
    deferred = e;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    writeTip({ ...readTip(), dismissed: true });
    $('#installTip')?.remove();
    notify();
  });
  window.addEventListener('offline', () => toast('目前離線。紀錄照常存在這台裝置，照片估算要等連上網路。'));
  window.addEventListener('online', () => toast('已重新連上網路', 'success'));

  // Ask the browser not to clear this site's data under storage pressure.
  // Installed apps get this without a prompt; elsewhere we don't ask (Firefox would show a dialog).
  if (isStandalone()) navigator.storage?.persist?.().catch(() => {});

  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || local)) {
    window.addEventListener('load', async () => {
      try {
        await navigator.serviceWorker.register('./sw.js');
        const reg = await navigator.serviceWorker.ready;
        // Hand over everything this page already loaded, so the next visit works offline.
        const urls = [location.href.split('#')[0], ...performance.getEntriesByType('resource').map((r) => r.name)];
        reg.active?.postMessage({ type: 'cache-urls', urls });
      } catch (err) {
        console.warn('service worker', err);
      }
    });
  }
  setTimeout(maybeShowTip, 2500);
}
