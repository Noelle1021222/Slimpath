// First-run wizard: a few questions so the daily budgets fit this person. Every step can be skipped.
import { api } from '../api.js';
import { $, $$, toast, revealOnScroll } from '../ui.js';
import { icon } from '../icons.js';
import { normalizeProfile, estimateTargets } from '../profile.js';
import { todayISO, programMode } from '../program.js';
import { profileSections, readProfile, bindProfileForm, saveProfile } from './profile-form.js';
import { navigate, refreshSettings } from '../app.js';

export async function renderWelcome(main, state) {
  const prev = normalizeProfile(state.settings.profile);
  const sections = profileSections(prev);
  let step = 0;

  main.innerHTML = `
  <section class="wrap welcome">
    <header class="welcome-head" data-reveal>
      <p class="eyebrow">Welcome · 第一次使用</p>
      <h1 class="h1">先認識一下你</h1>
      <p class="muted">幾個問題，讓每日熱量與蛋白質目標符合你自己。每一題都可以不填，之後隨時到「設定」修改。</p>
      <p class="device-note">${icon.sparkle(16)}<span>資料只存在這台裝置的瀏覽器裡，不會上傳。</span></p>
    </header>

    <form class="sheet wizard" id="wizard" novalidate data-reveal>
      <ol class="wizard-steps" aria-label="步驟">
        ${sections.map((s, i) => `<li data-step-dot="${i}"><span>${i + 1}</span><em>${s.title}</em></li>`).join('')}
      </ol>
      ${sections.map((s, i) => `
        <fieldset class="wizard-step" data-step="${i}" aria-label="${s.title}" ${i ? 'hidden' : ''}>
          <header class="block-head"><p class="eyebrow">${s.eyebrow}</p><h2 class="h2">${s.title}</h2></header>
          ${s.html}
        </fieldset>`).join('')}
      <div class="wizard-actions">
        <button type="button" class="btn btn-ghost" id="wzBack">上一步</button>
        <button type="submit" class="btn btn-primary" id="wzNext"><span>下一步</span>${icon.arrow(18)}</button>
      </div>
      <button type="button" class="link-btn wizard-skip" id="wzSkip">先跳過，之後再設定</button>
    </form>
  </section>`;

  const form = $('#wizard', main);
  const paint = bindProfileForm(form, prev);

  const show = (i, scroll = true) => {
    step = i;
    $$('.wizard-step', form).forEach((f) => { f.hidden = Number(f.dataset.step) !== i; });
    $$('[data-step-dot]', form).forEach((d) => {
      const n = Number(d.dataset.stepDot);
      d.classList.toggle('is-current', n === i);
      d.classList.toggle('is-done', n < i);
    });
    $('#wzBack', form).hidden = i === 0;
    const last = i === sections.length - 1;
    $('#wzNext span', form).textContent = last ? '完成' : '下一步';
    // Arriving at the targets with nothing typed yet: start from the estimate.
    if (sections[i].id === 'targets') {
      const f = form.elements;
      const est = estimateTargets(readProfile(form, prev));
      if (est && !f.kcal.value && !f.protein.value && !f.snack.value) {
        f.kcal.value = est.kcal;
        f.protein.value = est.protein;
        f.snack.value = est.snack;
      }
    }
    paint();
    if (scroll) form.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  const finish = async (setup) => {
    const profile = { ...readProfile(form, prev), setup };
    try {
      await saveProfile(api, state.settings, profile);
      await refreshSettings();
      toast(setup === 'done' ? '設定完成 ✦' : '好，之後可以到「設定」補上', 'success');
      navigate(programMode(state.settings) ? `#/day/${todayISO()}` : '#/start');
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (step < sections.length - 1) show(step + 1);
    else finish('done');
  });
  $('#wzBack', form).addEventListener('click', () => show(Math.max(0, step - 1)));
  $('#wzSkip', form).addEventListener('click', () => finish('skipped'));

  show(0, false);
  revealOnScroll(main);
}
