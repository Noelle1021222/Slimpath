// Progress: weight & body-fat trend, 84-day habit heatmap, averages.
import { api } from '../api.js';
import { $, $$, esc, toast, countUp, revealOnScroll } from '../ui.js';
import { icon, face } from '../icons.js';
import {
  PHASES, TOTAL_DAYS, CHECKLIST, MOODS, JOY_KINDS, schedule, locate, addDays, diffDays, todayISO, formatShort,
  weekDates, weekStart, weekdayLabel, joyWeek, programMode, formatLong,
} from '../program.js';
import { avgSeries, trendSummary, rateLabel, ADVICE } from '../trend.js';

function trendChart(rows, start, settings, free = false, tr = null, end = addDays(start, TOTAL_DAYS - 1)) {
  const W = 960;
  const H = 340;
  const pad = { l: 56, r: 64, t: 28, b: 50 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const span = Math.max(1, diffDays(end, start));
  const x = (date) => pad.l + (diffDays(date, start) / span) * iw;
  rows = rows.filter((r) => r.date >= start && r.date <= end);

  const ws = rows.filter((r) => r.weight != null);
  const fs = rows.filter((r) => r.body_fat != null);
  const wVals = ws.map((r) => r.weight).concat(settings.goalWeight ?? [], settings.startWeight ?? []);
  if (tr?.projection && !tr.projection.reached && settings.goalWeight) wVals.push(settings.goalWeight);
  if (!wVals.length) wVals.push(60);
  const wMin = Math.floor(Math.min(...wVals) - 1);
  // a range divisible by 4 so the 4 grid steps land on whole kilograms
  const wMax = wMin + Math.ceil((Math.ceil(Math.max(...wVals) + 1) - wMin) / 4) * 4;
  const yW = (v) => pad.t + (1 - (v - wMin) / (wMax - wMin || 1)) * ih;
  const fVals = fs.map((r) => r.body_fat);
  const fMin = Math.floor(Math.min(...fVals, 100) - 1);
  const fMax = Math.ceil(Math.max(...fVals, 0) + 1);
  const yF = (v) => pad.t + (1 - (v - fMin) / (fMax - fMin || 1)) * ih;

  // Smooth path (Catmull-Rom → Bézier)
  const smooth = (pts) => {
    if (pts.length < 2) return '';
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] || p2;
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }
    return d;
  };
  const wPts = ws.map((r) => [x(r.date), yW(r.weight)]);
  const fPts = fs.map((r) => [x(r.date), yF(r.body_fat)]);
  // The 7-day average is the main line; single weigh-ins are faint dots.
  const aPts = avgSeries(ws).map((p) => [x(p.date), yW(p.avg)]);
  const aPath = smooth(aPts);
  const area = aPts.length > 1 ? `${aPath} L${aPts.at(-1)[0]},${pad.t + ih} L${aPts[0][0]},${pad.t + ih} Z` : '';
  // Projection: dashed from today's average toward the goal, clipped to the chart.
  let proj = '';
  if (tr?.projection && !tr.projection.reached && aPts.length) {
    const until = tr.projection.date < end ? tr.projection.date : end;
    const ahead = diffDays(until, tr.ref);
    if (ahead > 0) {
      const v = tr.avg + (tr.rate / 7) * ahead;
      proj = `<path d="M${x(tr.ref).toFixed(1)},${yW(tr.avg).toFixed(1)} L${x(until).toFixed(1)},${yW(v).toFixed(1)}" class="line proj"/>`;
    }
  }

  const bands = free ? '' : schedule(start)
    .map((p) => {
      const x0 = x(p.start);
      const x1 = p.end === addDays(start, TOTAL_DAYS - 1) ? pad.l + iw : x(addDays(p.end, 1));
      return `<rect x="${x0}" y="${pad.t}" width="${x1 - x0}" height="${ih}" fill="${p.color}" opacity=".07"/>
        <text x="${x0 + 10}" y="${pad.t + 18}" class="band-label" fill="${p.color}">${p.name}</text>
        <line x1="${x0}" x2="${x0}" y1="${pad.t}" y2="${pad.t + ih}" class="band-line"/>`;
    })
    .join('');

  const ticks = [];
  const steps = 4;
  for (let i = 0; i <= steps; i++) {
    const v = wMin + ((wMax - wMin) * i) / steps;
    ticks.push(`<g><line x1="${pad.l}" x2="${pad.l + iw}" y1="${yW(v)}" y2="${yW(v)}" class="grid"/><text x="${pad.l - 10}" y="${yW(v) + 4}" text-anchor="end" class="axis">${v.toFixed(Number.isInteger((wMax - wMin) / steps) ? 0 : 1)}</text></g>`);
  }
  if (fs.length) {
    for (let i = 0; i <= steps; i++) {
      const v = fMin + ((fMax - fMin) * i) / steps;
      ticks.push(`<text x="${pad.l + iw + 10}" y="${yF(v) + 4}" class="axis fat">${v.toFixed(fMax - fMin <= 8 ? 1 : 0)}%</text>`);
    }
  }
  const xTicks = (free ? [0, 1, 2, 3, 4, 5, 6].map((i) => Math.round((i * span) / 6)) : [0, 14, 28, 42, 56, 70, 83])
    .map((d) => `<text x="${x(addDays(start, d))}" y="${H - 8}" text-anchor="middle" class="axis">${formatShort(addDays(start, d))}</text>`)
    .join('');

  const goal = settings.goalWeight
    ? `<line x1="${pad.l}" x2="${pad.l + iw}" y1="${yW(settings.goalWeight)}" y2="${yW(settings.goalWeight)}" class="goal"/>
       <text x="${pad.l + iw - 6}" y="${yW(settings.goalWeight) + (tr?.avg != null && tr.avg > settings.goalWeight ? 26 : -10)}" text-anchor="end" class="goal-label">目標 ${settings.goalWeight} kg</text>`
    : '';

  const dots = ws
    .map((r) => `<circle cx="${x(r.date)}" cy="${yW(r.weight)}" r="3" class="pt"><title>${r.date} · ${r.weight} kg</title></circle>`)
    .join('');
  const last = aPts.at(-1);

  return `
  <svg class="trend" viewBox="0 0 ${W} ${H}" role="img" aria-label="體重 7 天平均與體脂趨勢圖">
    <defs><linearGradient id="wfill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--ink)" stop-opacity=".16"/><stop offset="1" stop-color="var(--ink)" stop-opacity="0"/></linearGradient></defs>
    ${bands}${ticks.join('')}${xTicks}${goal}
    ${area ? `<path d="${area}" fill="url(#wfill)"/>` : ''}
    ${fPts.length > 1 ? `<path d="${smooth(fPts)}" class="line fat" pathLength="1"/>` : ''}
    ${dots}
    ${proj}
    ${aPath ? `<path d="${aPath}" class="line weight" pathLength="1"/>` : ''}
    ${last ? `<circle cx="${last[0]}" cy="${last[1]}" r="7" class="pt-last"/>` : ''}
  </svg>`;
}

function trendStrip(tr) {
  const p = tr.projection;
  const projText = !tr.goal ? '<a href="#/settings">設定目標體重</a>'
    : p?.reached ? '已到目標附近'
      : p ? formatLong(p.date) : '—';
  const projSub = !tr.goal ? '有目標才能估算'
    : p?.reached ? `目標 ${tr.goal} kg`
      : p ? `約 ${p.days < 60 ? `${p.days} 天` : `${Math.round(p.days / 7)} 週`}後 · 照目前速度`
        : tr.rate === null ? '資料再多一點就能估算' : '照目前的方向還估不出來';
  return `
    <div class="trend-strip" id="trendStrip">
      <div class="ts-item"><span class="stat-label">7 天平均</span><b>${tr.avg ?? '—'}<small>kg</small></b><span class="muted small">近 7 天量了 ${tr.count} 次</span></div>
      <div class="ts-item"><span class="stat-label">每週變化</span><b class="${tr.advice}">${tr.rate === null ? '—' : `${rateLabel(tr.rate).replace(' kg / 週', '')}<small>kg / 週</small>`}</b><span class="muted small">${tr.ratePct === null ? '近 3 週的走勢' : `約體重的 ${Math.abs(tr.ratePct).toFixed(1)}%`}</span></div>
      <div class="ts-item"><span class="stat-label">預計達標</span><b class="ts-date">${projText}</b><span class="muted small">${projSub}</span></div>
      <p class="ts-advice">${ADVICE[tr.advice]}</p>
    </div>`;
}

// ---------- 這週的快樂時刻 (Monday → Sunday; independent of the 84-day programme) ----------
const rangeLabel = (dates) => `${formatShort(dates[0])}（一）– ${formatShort(dates[6])}（日）`;

function joyWeekMarkup(dates, days, isThisWeek) {
  const total = JOY_KINDS.reduce((n, k) => n + days[k.id].length, 0);
  const body = total
    ? `<ul class="jw-list">
        ${JOY_KINDS.map((k) => {
          const set = new Set(days[k.id]);
          return `
          <li class="jw-row">
            <span class="jw-name">${k.label}</span>
            <span class="jw-count">${set.size ? `<b>${set.size}</b> 天有記下` : ''}</span>
            <span class="jw-days">${dates.map((d) => set.has(d)
              ? `<a class="jw-day is-on" href="#/day/${d}" aria-label="${formatShort(d)} 星期${weekdayLabel(d)}，${k.label}有記下">${weekdayLabel(d)}</a>`
              : `<span class="jw-day" aria-hidden="true">${weekdayLabel(d)}</span>`).join('')}</span>
          </li>`;
        }).join('')}
      </ul>`
    : `<p class="jw-empty">留一個位置，給想記下的時刻。</p>`;
  return `
    <div class="sheet joy-week">
      <header class="block-head inline jw-head">
        <div><p class="eyebrow">This week</p><h2 class="h2">這週的快樂時刻</h2></div>
        <nav class="jw-nav" aria-label="切換週次">
          <button type="button" class="icon-btn" data-week="-7" aria-label="上一週">${icon.left(18)}</button>
          <span class="jw-range">${rangeLabel(dates)}</span>
          <button type="button" class="icon-btn" data-week="7" aria-label="下一週">${icon.right(18)}</button>
          ${isThisWeek ? '' : '<button type="button" class="chip" data-week="now">本週</button>'}
        </nav>
      </header>
      ${body}
    </div>`;
}

function mountJoyWeek(host) {
  let anchor = weekStart(todayISO());
  let token = 0;
  async function load() {
    const t = ++token;
    const dates = weekDates(anchor);
    host.setAttribute('aria-busy', 'true');
    try {
      const rows = await api.joyRange(dates[0], dates[6]);
      if (t !== token) return; // a newer week was requested meanwhile
      host.innerHTML = joyWeekMarkup(dates, joyWeek(rows, dates), anchor === weekStart(todayISO()));
    } catch (err) {
      if (t === token) host.innerHTML = `<div class="sheet joy-week"><p class="jw-empty">這週的紀錄暫時讀不到，稍後再看看。</p></div>`;
    } finally {
      if (t === token) host.removeAttribute('aria-busy');
    }
  }
  host.addEventListener('click', (e) => {
    const b = e.target.closest('[data-week]');
    if (!b) return;
    anchor = b.dataset.week === 'now' ? weekStart(todayISO()) : addDays(anchor, Number(b.dataset.week));
    load().then(() => {
      // keep keyboard focus on the same control after the section re-renders
      const sel = b.dataset.week === 'now' ? '[data-week="-7"]' : `[data-week="${b.dataset.week}"]`;
      host.querySelector(sel)?.focus();
    });
  });
  return load();
}

export async function renderProgress(main, state) {
  const s = state.settings;
  const free = programMode(s) === 'free';
  const today = todayISO();
  // 自由記錄: the last 12 weeks instead of the course's 84 days.
  const start = free ? addDays(today, -(TOTAL_DAYS - 1)) : s.startDate;
  const end = free ? today : addDays(start, TOTAL_DAYS - 1);
  const rows = await api.entries(start, end);
  const byDate = new Map(rows.map((r) => [r.date, r]));

  const ws = rows.filter((r) => r.weight != null);
  const fs = rows.filter((r) => r.body_fat != null);
  const firstW = s.startWeight ?? ws[0]?.weight ?? null;
  const lastW = ws.at(-1)?.weight ?? null;
  const lost = firstW !== null && lastW !== null ? firstW - lastW : null;
  const fatDelta = fs.length > 1 ? fs.at(-1).body_fat - fs[0].body_fat : null;
  const tr = trendSummary(rows, { goal: s.goalWeight, asOf: end < today ? end : today });
  // 自由記錄: fit the chart to the weigh-ins (at least 4 weeks) and leave room
  // for up to 4 weeks of the projection.
  let cStart = start;
  let cEnd = end;
  if (free) {
    const firstDate = rows.find((r) => r.weight != null || r.body_fat != null)?.date ?? today;
    cStart = firstDate < addDays(today, -27) ? firstDate : addDays(today, -27);
    const pj = tr.projection && !tr.projection.reached ? diffDays(tr.projection.date, today) : 0;
    cEnd = addDays(today, Math.max(0, Math.min(28, pj)));
  }
  const showProj = Boolean(tr.projection && !tr.projection.reached && tr.ref < cEnd);
  const toGoal = s.goalWeight && tr.avg !== null ? tr.avg - s.goalWeight : null;
  const firstLogged = rows.map((r) => r.date).sort()[0];
  const elapsed = free
    ? (firstLogged ? Math.min(TOTAL_DAYS, diffDays(today, firstLogged) + 1) : 0)
    : Math.max(0, Math.min(TOTAL_DAYS, diffDays(today, start) + 1));
  const avg = (k) => (rows.length ? rows.reduce((n, r) => n + (r[k] || 0), 0) / rows.length : null);
  const completion = rows.length ? rows.reduce((n, r) => n + r.checklist_done / (r.checklist_total || CHECKLIST.length), 0) / Math.max(elapsed, 1) : 0;
  const moodCounts = Object.fromEntries(MOODS.map((m) => [m.id, rows.filter((r) => r.mood === m.id).length]));
  const moodMax = Math.max(1, ...Object.values(moodCounts));

  const heat = [];
  for (let w = 0; w < 12; w++) {
    const col = [];
    for (let d = 0; d < 7; d++) {
      const date = addDays(start, w * 7 + d);
      const loc = free ? null : locate(start, date);
      const e = byDate.get(date);
      const score = e ? e.checklist_done / (e.checklist_total || CHECKLIST.length) : 0;
      col.push(`<a class="heat-cell ${e ? 'has' : ''} ${date > today ? 'future' : ''} ${date === today ? 'now' : ''}" href="#/day/${date}" style="--c:${loc ? loc.phase.color : 'var(--pen)'};--s:${score.toFixed(2)}" title="${date} · ${e ? `${e.checklist_done}/${e.checklist_total || CHECKLIST.length}` : '未紀錄'}"></a>`);
    }
    heat.push(`<div class="heat-col"><span class="heat-w">W${w + 1}</span>${col.join('')}</div>`);
  }

  main.innerHTML = `
  <section class="wrap prog-hero">
    <div data-reveal>
      <p class="eyebrow">${free ? 'Progress · 最近 12 週' : `Progress · Day ${Math.max(elapsed, 0)} / ${TOTAL_DAYS}`}</p>
      <h1 class="h0">你的進度</h1>
    </div>
    <div class="big-stats" data-reveal>
      <div class="big-stat">
        <span class="stat-label">已減去</span>
        <span class="big-num"><b data-count="${lost !== null ? Math.max(lost, 0) : ''}" data-dec="1">${lost === null ? '—' : Math.max(lost, 0).toFixed(1)}</b><small>kg</small></span>
        <span class="muted">${firstW !== null ? `從 ${firstW} kg 開始` : '輸入體重後開始計算'}</span>
      </div>
      <div class="big-stat">
        <span class="stat-label">體脂變化</span>
        <span class="big-num"><b>${fatDelta === null ? '—' : (fatDelta > 0 ? '+' : '') + fatDelta.toFixed(1)}</b><small>%</small></span>
        <span class="muted">${fs.length ? `最新 ${fs.at(-1).body_fat}%` : '尚無體脂紀錄'}</span>
      </div>
      <div class="big-stat">
        <span class="stat-label">距離目標</span>
        <span class="big-num"><b>${toGoal === null ? '—' : Math.max(toGoal, 0).toFixed(1)}</b><small>kg</small></span>
        <span class="muted">${s.goalWeight ? `目標 ${s.goalWeight} kg · 以 7 天平均計` : '<a href="#/settings">設定目標體重</a>'}</span>
      </div>
      <div class="big-stat">
        <span class="stat-label">檢核達成率</span>
        <span class="big-num"><b data-count="${Math.round(completion * 100)}">${Math.round(completion * 100)}</b><small>%</small></span>
        <span class="muted">${free ? '做到 80% 就很棒' : '團長說：做到 80% 就很棒'}</span>
      </div>
    </div>
  </section>

  <section class="wrap">
    <div class="sheet chart-sheet" data-reveal>
      <header class="block-head inline">
        <div><p class="eyebrow">Trend</p><h2 class="h2">體重與體脂</h2></div>
        <div class="chart-key"><span><i class="k weight"></i>7 天平均</span><span><i class="k dot"></i>每次量的體重</span>${showProj ? '<span><i class="k proj"></i>照目前速度</span>' : ''}<span><i class="k fat"></i>體脂 %</span></div>
      </header>
      ${ws.length ? trendStrip(tr) : ''}
      ${ws.length || fs.length ? trendChart(rows, cStart, s, free, tr, cEnd) : `<div class="chart-empty">${icon.chart(32)}<p>在日誌裡填入體重、體脂，趨勢就會出現在這裡。</p><a class="btn btn-primary" href="#/day/${today}"><span>去記錄</span>${icon.arrow(18)}</a></div>`}
    </div>
  </section>

  <section class="wrap prog-grid">
    <div class="sheet heat-sheet" data-reveal>
      <header class="block-head"><p class="eyebrow">${free ? 'Last 12 weeks' : '84 Days'}</p><h2 class="h2">每日檢核熱度</h2></header>
      <div class="heat">${heat.join('')}</div>
      <div class="heat-legend">${free ? '' : PHASES.map((p) => `<span><i style="background:${p.color}"></i>${p.name}</span>`).join('')}<span class="muted">顏色越深＝完成越多</span></div>
    </div>
    <div class="side-stats">
      <div class="sheet mini" data-reveal>
        <p class="stat-label">平均睡眠</p>
        <p class="mini-num"><b>${avg('sleep_hours') === null ? '—' : avg('sleep_hours').toFixed(1)}</b><small>小時</small></p>
      </div>
      <div class="sheet mini" data-reveal>
        <p class="stat-label">平均飲水</p>
        <p class="mini-num"><b>${avg('water_glasses') === null ? '—' : Math.round(avg('water_glasses') * 250).toLocaleString()}</b><small>ml</small></p>
      </div>
      <div class="sheet mini" data-reveal>
        <p class="stat-label">運動消耗合計</p>
        <p class="mini-num"><b>${rows.reduce((n, r) => n + (r.exercise_kcal || 0), 0).toLocaleString()}</b><small>kcal</small></p>
      </div>
      <div class="sheet mini moods-mini" data-reveal>
        <p class="stat-label">心情分佈</p>
        <div class="mood-bars">
          ${MOODS.map((m) => `<div class="mood-bar" title="${m.zh} ${moodCounts[m.id]} 天"><span class="bar" style="--h:${moodCounts[m.id] / moodMax}"></span>${face(m.id)}<small>${moodCounts[m.id]}</small></div>`).join('')}
        </div>
      </div>
    </div>
  </section>

  <section class="wrap jw-section" id="joyWeek" data-reveal></section>

  <section class="wrap export-row" data-reveal>
    <button class="btn btn-ghost" type="button" id="exportBtn">${icon.download(18)}<span>匯出全部資料（JSON）</span></button>
  </section>`;

  await mountJoyWeek($('#joyWeek', main));
  $('#exportBtn', main).addEventListener('click', () => api.exportAll().catch((err) => toast(err.message, 'error')));
  $$('[data-count]', main).forEach((el) => {
    if (el.dataset.count !== '') countUp(el, Number(el.dataset.count), { decimals: Number(el.dataset.dec || 0) });
  });
  revealOnScroll(main);
}
