// Always-on cluster vs on-demand batch: monthly cost against utilisation, plus a 24-hour timeline.
// ILLUSTRATIVE ONLY: deterministic formula + seeded job schedule, all costs in arbitrary relative units.
// Contract: mount(root, { lang }) replaces root's fallback content.
import { rng } from '../synth.js'
import { tip } from '../site.js'

const UNIT_PRICE = 1
const DAYS = 30
const DEFAULTS = { jobs: 6, minutes: 45, startup: 4, nodes: 2, ratio: 1 }
const L = (lang, ko, en) => (lang === 'en' ? en : ko)
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
const pct = (x) => Math.round(x * 100) + '%'
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const hhmm = (h) => { const m = Math.round(((h % 24) + 24) % 24 * 60) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') }

const CONTROLS = [
  { id: 'jobs', ko: '하루 작업 수', en: 'Jobs per day', min: 1, max: 48, step: 1, ticks: [1, 12, 24, 36, 48] },
  { id: 'minutes', ko: '작업당 실행 시간(분)', en: 'Minutes per job', min: 5, max: 240, step: 5, ticks: [5, 60, 120, 180, 240] },
  { id: 'startup', ko: '온디맨드 시작 지연(분)', en: 'On-demand start-up overhead (minutes)', min: 0, max: 15, step: 1, ticks: [0, 5, 10, 15] },
  { id: 'nodes', ko: '상시 클러스터 노드 수', en: 'Always-on cluster nodes', min: 1, max: 8, step: 1, ticks: [1, 2, 3, 4, 5, 6, 7, 8] },
  { id: 'ratio', ko: '온디맨드 인스턴스 시간당 단가 (상시 대비)', en: 'On-demand hourly price (relative to always-on)', min: 0.5, max: 2, step: 0.05, ticks: [0.5, 1, 1.5, 2] },
]

function fmtVal(id, v, lang, long = false) {
  if (id === 'minutes' || id === 'startup') return long ? v + L(lang, '분', v === 1 ? ' minute' : ' minutes') : v + L(lang, '분', ' min')
  if (id === 'ratio') return '×' + v.toFixed(2)
  if (id === 'nodes') return long ? v + L(lang, '대', v === 1 ? ' node' : ' nodes') : String(v)
  if (id === 'jobs') return long ? v + L(lang, '건', v === 1 ? ' job' : ' jobs') : String(v)
  return String(v)
}
const tickTxt = (id, v) => (id === 'ratio' ? '×' + v : String(v))

/* ---- Model ------------------------------------------------------------- */
export function model(s) {
  const run = s.minutes / 60, up = s.startup / 60
  const capacity = s.nodes * 24 // node-hours per day
  const busy = s.jobs * run // hours of real work per day
  const util = busy / capacity
  const alwaysOn = s.nodes * 24 * DAYS * UNIT_PRICE
  const billedOD = s.jobs * (run + up) // instance-hours per day, start-up included
  const onDemand = billedOD * DAYS * s.ratio * UNIT_PRICE
  const k = s.ratio * (1 + s.startup / s.minutes) // on-demand cost per unit of utilisation, relative to always-on
  const breakEven = 1 / k // utilisation where both cost the same
  const jobsBE = (s.nodes * 24 * 60) / (s.ratio * (s.minutes + s.startup))
  return { ...s, run, up, capacity, busy, util, alwaysOn, billedOD, onDemand, k, breakEven, jobsBE, over: util > 1 }
}

/* Intervals on a 24h circle: does [a,b) collide with any interval in list? */
function pieces(a, b) {
  const len = Math.min(24, b - a); a = ((a % 24) + 24) % 24
  return a + len <= 24 ? [[a, a + len]] : [[a, 24], [0, a + len - 24]]
}
const hit = (list, a, b) => pieces(a, b).some(([x, y]) => list.some(([p, q]) => x < q - 1e-9 && p < y - 1e-9))

/** Seeded daily schedule. Always-on: each job on a free node (queued if none). On-demand: an instance per job. */
export function schedule(m) {
  const r = rng(1009 + m.jobs * 31)
  const gap = 24 / m.jobs
  const starts = Array.from({ length: m.jobs }, (_, i) => i * gap + gap * 0.5 + (r() - 0.5) * gap * 0.5)
  // always-on
  const nodes = Array.from({ length: m.nodes }, () => [])
  const ao = []
  for (let i = 0; i < m.jobs; i++) {
    let t = starts[i], placed = false
    for (let d = 0; d < 24 && !placed; d += 1 / 12) {
      for (let n = 0; n < m.nodes; n++) {
        if (!hit(nodes[n], t + d, t + d + m.run)) { nodes[n].push(...pieces(t + d, t + d + m.run)); ao.push({ i, n, a: t + d, b: t + d + m.run, wait: d }); placed = true; break }
      }
    }
    if (!placed) { const n = i % m.nodes; ao.push({ i, n, a: t, b: t + m.run, wait: 0, overflow: true }) }
  }
  // on-demand
  const rows = []
  const od = []
  for (let i = 0; i < m.jobs; i++) {
    const a = starts[i], b = a + m.up + m.run
    let row = rows.findIndex((list) => !hit(list, a, b))
    if (row < 0) { rows.push([]); row = rows.length - 1 }
    rows[row].push(...pieces(a, b))
    od.push({ i, row, a, s: a + m.up, b })
  }
  return { ao, od, odRows: Math.max(1, rows.length), starts }
}

/* ---- Renderers (pure strings) ------------------------------------------ */
function costSVG(m, w, lang) {
  const h = w < 480 ? 220 : 252
  const mg = { l: 44, r: w < 480 ? 12 : 18, t: 30, b: 34 }
  const pw = w - mg.l - mg.r, ph = h - mg.t - mg.b
  const yMax = niceMax(Math.max(m.alwaysOn, m.alwaysOn * m.k) * 1.08)
  const X = (u) => mg.l + Math.min(1, u) * pw, Y = (c) => mg.t + (1 - c / yMax) * ph
  const odAt = (u) => m.alwaysOn * m.k * u
  let o = `<svg class="aod-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(L(lang, `가동률에 따른 월 비용: 상시 ${fmt(m.alwaysOn, lang)}, 현재 온디맨드 ${fmt(m.onDemand, lang)} 상대 단위`, `Monthly cost against utilisation: always-on ${fmt(m.alwaysOn, lang)}, on-demand now ${fmt(m.onDemand, lang)} relative units`))}">`
  // region where on-demand wins
  const be = m.breakEven
  o += `<rect class="aod-win" x="${X(0)}" y="${mg.t}" width="${X(Math.min(1, be)) - X(0)}" height="${ph}" rx="3"/>`
  // grid + y ticks
  for (const g of [0, 0.5, 1]) {
    o += `<line class="aod-grid" x1="${mg.l}" x2="${w - mg.r}" y1="${Y(g * yMax)}" y2="${Y(g * yMax)}"/>`
    o += `<text class="aod-tick" x="${mg.l - 6}" y="${Y(g * yMax) + 3}" text-anchor="end">${fmt(g * yMax, lang)}</text>`
  }
  for (const u of [0, 0.25, 0.5, 0.75, 1]) o += `<text class="aod-tick" x="${X(u)}" y="${h - 16}" text-anchor="${u === 0 ? 'start' : u === 1 ? 'end' : 'middle'}">${pct(u)}</text>`
  o += `<text class="aod-axis-t" x="${X(1)}" y="${h - 2}" text-anchor="end">${L(lang, '클러스터 가동률 →', 'Cluster utilisation →')}</text>`
  o += `<text class="aod-axis-t" x="${mg.l - 6}" y="${mg.t - 16}" text-anchor="start">↑ ${L(lang, '월 비용 (상대 단위)', 'Monthly cost (relative units)')}</text>`
  // lines
  o += `<line class="aod-l-ao" x1="${X(0)}" x2="${X(1)}" y1="${Y(m.alwaysOn)}" y2="${Y(m.alwaysOn)}"/>`
  o += `<line class="aod-l-od" x1="${X(0)}" x2="${X(1)}" y1="${Y(0)}" y2="${Y(odAt(1))}"/>`
  // direct labels, placed away from the current-point and break-even markers
  const odEnd = odAt(1), odAbove = odEnd >= m.alwaysOn
  // always-on label goes in the widest free stretch of its line (between the axis ends, the current point and break-even)
  const stops = [X(0), X(1)]
  if (!m.over) stops.push(X(m.util))
  if (be <= 1) stops.push(X(be))
  stops.sort((p, q) => p - q)
  let gx = X(0.5), gw = 0
  for (let i = 1; i < stops.length; i++) if (stops[i] - stops[i - 1] > gw) { gw = stops[i] - stops[i - 1]; gx = (stops[i] + stops[i - 1]) / 2 }
  const aoClose = odAbove && Y(m.alwaysOn) - Y(odEnd) < 22 && gx > X(0.7)
  o += `<text class="aod-dl aod-dl-ao" x="${gx}" y="${Y(m.alwaysOn) + (aoClose ? 16 : -7)}" text-anchor="middle">${L(lang, '상시 클러스터', 'Always-on')}</text>`
  o += `<text class="aod-dl aod-dl-od" x="${X(1) - 4}" y="${Y(odEnd) + (odAbove ? -8 : 16)}" text-anchor="end">${L(lang, '온디맨드', 'On-demand')}</text>`
  // break-even
  if (be <= 1) {
    const bx = X(be)
    o += `<line class="aod-be" x1="${bx}" x2="${bx}" y1="${mg.t - 4}" y2="${mg.t + ph}"/>`
    o += `<circle class="aod-be-dot" cx="${bx}" cy="${Y(m.alwaysOn)}" r="3.5"/>`
    const anchor = be > 0.8 ? 'end' : be < 0.15 ? 'start' : 'middle'
    o += `<text class="aod-be-t" x="${bx}" y="${mg.t - 8}" text-anchor="${anchor}">${L(lang, '손익분기', 'break-even')} ${pct(be)}</text>`
  } else {
    o += `<text class="aod-be-t is-off" x="${X(1)}" y="${mg.t - 8}" text-anchor="end">${L(lang, '손익분기 없음 (100% 초과)', 'no break-even below 100%')} →</text>`
  }
  // current operating point
  const u = m.util, cx = X(u)
  const yOD = Y(Math.min(yMax, m.over ? odAt(1) : m.onDemand)), yAO = Y(m.alwaysOn)
  o += `<line class="aod-now" x1="${cx}" x2="${cx}" y1="${mg.t}" y2="${mg.t + ph}"/>`
  o += `<line class="aod-gap" x1="${cx}" x2="${cx}" y1="${yAO}" y2="${yOD}"/>`
  o += `<circle class="aod-ao-dot" cx="${cx}" cy="${yAO}" r="4.5"/>`
  const tipTxt = `<span class=k>${L(lang, '가동률', 'Utilisation')}</span> <b>${pct(u)}</b>${m.over ? ' ' + L(lang, '(용량 초과)', '(over capacity)') : ''}<br>${L(lang, '상시', 'Always-on')} <b>${fmt(m.alwaysOn, lang)}</b> · ${L(lang, '온디맨드', 'On-demand')} <b>${fmt(m.onDemand, lang)}</b>`
  o += `<g class="aod-op" data-tip="${esc(tipTxt)}"><circle class="aod-op-ring" cx="${cx}" cy="${yOD}" r="10"/><circle class="aod-op-dot" cx="${cx}" cy="${yOD}" r="5"/></g>`
  const nowLabel = m.over ? L(lang, `현재 ${pct(u)} · 용량 초과`, `now ${pct(u)} · over capacity`) : L(lang, `현재 ${pct(u)}`, `now ${pct(u)}`)
  const nAnchor = u > 0.6 || m.over ? 'end' : 'start'
  const ny = yAO > mg.t + 40 ? mg.t + 12 : yAO + 20
  o += `<text class="aod-now-t" x="${cx + (nAnchor === 'end' ? -13 : 13)}" y="${ny}" text-anchor="${nAnchor}">${nowLabel}</text>`
  // hover band for the crosshair readout
  o += `<rect class="aod-hit" data-hover="cost" x="${mg.l}" y="${mg.t}" width="${pw}" height="${ph}"/>`
  o += `<g class="aod-xh" aria-hidden="true"><line x1="0" x2="0" y1="${mg.t}" y2="${mg.t + ph}"/></g>`
  return o + `</svg>`
}

function timelineSVG(m, sch, w, lang, uid) {
  const narrow = w < 480
  const mg = { l: 2, r: 2, t: 4, b: 22 }
  const pw = w - mg.l - mg.r
  const X = (h) => mg.l + (h / 24) * pw
  const aoH = narrow ? 12 : 18, aoGap = 4
  const odRowH = Math.max(5, Math.min(narrow ? 12 : 16, Math.floor(56 / sch.odRows)))
  const odH = Math.max(narrow ? 14 : 18, sch.odRows * odRowH + (sch.odRows - 1) * 2)
  const labH = 18
  const aoTop = mg.t + labH, aoBlock = m.nodes * aoH + (m.nodes - 1) * aoGap
  const odTop = aoTop + aoBlock + 22 + labH
  const h = odTop + odH + mg.b
  let o = `<svg class="aod-svg aod-tl" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(L(lang, `24시간 타임라인: 상시 노드 ${m.nodes}대가 하루 종일 켜져 있고 그중 ${pct(Math.min(1, m.util))}만 작업, 온디맨드는 작업이 도는 ${fmtH(m.billedOD, lang)}만 과금`, `24-hour timeline: ${m.nodes} always-on node(s) run all day and are busy ${pct(Math.min(1, m.util))} of it; on-demand bills only the ${fmtH(m.billedOD, lang)} jobs run`))}">`
  o += `<defs><pattern id="${uid}-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" class="aod-idle-bg"/><line x1="0" y1="0" x2="0" y2="6" class="aod-idle-ln"/></pattern></defs>`
  // hour grid
  for (let hr = 0; hr <= 24; hr += narrow ? 6 : 3) {
    o += `<line class="aod-grid" x1="${X(hr)}" x2="${X(hr)}" y1="${aoTop - 4}" y2="${odTop + odH + 4}"/>`
    o += `<text class="aod-tick" x="${X(hr)}" y="${h - 6}" text-anchor="${hr === 0 ? 'start' : hr === 24 ? 'end' : 'middle'}">${String(hr).padStart(2, '0')}${hr % 6 ? '' : ':00'}</text>`
  }
  let labels = ''
  // always-on lanes
  const idleShare = Math.max(0, 1 - Math.min(1, m.util))
  labels += `<text class="aod-lane-t" x="${mg.l}" y="${aoTop - 7}">${L(lang, `상시 클러스터 · 노드 ${m.nodes}대 · 24시간 과금`, `Always-on · ${m.nodes} node${m.nodes > 1 ? 's' : ''} · billed 24h`)}</text>`
  labels += `<text class="aod-lane-s" x="${w - mg.r}" y="${aoTop - 7}" text-anchor="end">${m.over ? L(lang, '용량 초과 · 대기열', 'over capacity · queue') : L(lang, `유휴 ${pct(idleShare)}`, `idle ${pct(idleShare)}`)}</text>`
  for (let n = 0; n < m.nodes; n++) {
    const y = aoTop + n * (aoH + aoGap)
    o += `<rect class="aod-idle" x="${X(0)}" y="${y}" width="${pw}" height="${aoH}" rx="2" fill="url(#${uid}-hatch)"/>`
  }
  for (const j of sch.ao) {
    const y = aoTop + j.n * (aoH + aoGap)
    for (const [a, b] of pieces(j.a, j.b)) {
      const tipTxt = `${L(lang, '작업', 'Job')} <b>${j.i + 1}</b> · ${L(lang, '노드', 'node')} <b>${j.n + 1}</b><br><b>${hhmm(j.a)}–${hhmm(j.b)}</b>${j.wait > 0.01 ? ` · ${L(lang, '대기', 'queued')} <b>${Math.round(j.wait * 60)}${L(lang, '분', 'm')}</b>` : ''}`
      o += `<rect class="aod-busy${j.overflow ? ' is-over' : ''}" data-tip="${esc(tipTxt)}" x="${X(a)}" y="${y}" width="${Math.max(1.5, X(b) - X(a))}" height="${aoH}" rx="2"/>`
    }
  }
  // on-demand lane
  labels += `<text class="aod-lane-t" x="${mg.l}" y="${odTop - 7}">${L(lang, '온디맨드 · 작업이 있을 때만 과금', 'On-demand · billed only while jobs run')}</text>`
  labels += `<text class="aod-lane-s" x="${w - mg.r}" y="${odTop - 7}" text-anchor="end">${L(lang, `최대 ${sch.odRows}대 동시`, `peak ${sch.odRows} at once`)}</text>`
  o += `<rect class="aod-zero" x="${X(0)}" y="${odTop}" width="${pw}" height="${odH}" rx="2"/>`
  for (const j of sch.od) {
    const y = odTop + j.row * (odRowH + 2) + (sch.odRows === 1 ? (odH - odRowH) / 2 : 0)
    const tipTxt = `${L(lang, '작업', 'Job')} <b>${j.i + 1}</b> · ${L(lang, '인스턴스', 'instance')}<br>${L(lang, '시작 지연', 'start-up')} <b>${hhmm(j.a)}–${hhmm(j.s)}</b><br>${L(lang, '실행', 'running')} <b>${hhmm(j.s)}–${hhmm(j.b)}</b>`
    o += `<g data-tip="${esc(tipTxt)}">`
    for (const [a, b] of pieces(j.a, j.s)) if (b - a > 0) o += `<rect class="aod-up" x="${X(a)}" y="${y}" width="${Math.max(1, X(b) - X(a))}" height="${odRowH}" rx="1.5"/>`
    for (const [a, b] of pieces(j.s, j.b)) o += `<rect class="aod-run" x="${X(a)}" y="${y}" width="${Math.max(1.5, X(b) - X(a))}" height="${odRowH}" rx="1.5"/>`
    o += `</g>`
  }
  // playhead
  o += `<g class="aod-ph" aria-hidden="true"><line x1="0" x2="0" y1="${aoTop - 3}" y2="${odTop + odH + 3}"/><circle cx="0" cy="${aoTop - 3}" r="3"/></g>` + labels
  return { svg: o + `</svg>`, X, w }
}

function billedHTML(m, lang) {
  const max = Math.max(m.capacity, m.billedOD)
  const w = (h) => (h / max) * 100 + '%'
  const busyAO = Math.min(m.busy, m.capacity)
  const row = (k, segs, v) => `<div class="aod-b"><dt>${k}</dt><dd><span class="aod-b-bar">${segs}</span><span class="aod-b-v">${v}</span></dd></div>`
  return row(L(lang, '상시 · 하루 과금', 'Always-on · billed/day'), `<i class="b-busy" style="width:${w(busyAO)}"></i><i class="b-idle" style="width:${w(m.capacity - busyAO)}"></i>`, fmtH(m.capacity, lang))
    + row(L(lang, '온디맨드 · 하루 과금', 'On-demand · billed/day'), `<i class="b-run" style="width:${w(m.busy)}"></i><i class="b-up" style="width:${w(m.billedOD - m.busy)}"></i>`, fmtH(m.billedOD, lang))
}

function tableHTML(m, lang) {
  const row = (k, a, b) => `<tr><th scope="row">${k}</th><td>${a}</td><td>${b}</td></tr>`
  return `<table class="aod-table"><thead><tr><th scope="col"></th><th scope="col">${L(lang, '상시 클러스터', 'Always-on')}</th><th scope="col">${L(lang, '온디맨드', 'On-demand')}</th></tr></thead><tbody>`
    + row(L(lang, '하루 과금 시간', 'Billed hours / day'), fmtH(m.capacity, lang), fmtH(m.billedOD, lang))
    + row(L(lang, '그중 실제 작업', 'of which real work'), fmtH(Math.min(m.busy, m.capacity), lang), fmtH(m.busy, lang))
    + row(L(lang, '시간당 단가', 'Hourly price'), '×1.00', '×' + m.ratio.toFixed(2))
    + row(L(lang, '월 비용 (상대 단위)', 'Monthly cost (relative)'), fmt(m.alwaysOn, lang), fmt(m.onDemand, lang))
    + `</tbody></table><p class="aod-tnote">${L(lang, '손익분기 가동률', 'Break-even utilisation')} <b>${m.breakEven <= 1 ? pct(m.breakEven) : L(lang, '없음 (100% 초과)', 'none (above 100%)')}</b> · ${L(lang, '하루 작업 수로', 'in jobs per day')} <b>${m.jobsBE.toFixed(1)}</b></p>`
}

function insight(m, lang) {
  const diff = m.onDemand / m.alwaysOn
  const startupShare = m.startup / m.minutes
  const su = startupShare >= 0.2 ? L(lang, ` 시작 지연이 실행 시간의 ${pct(startupShare)}라 짧은 작업일수록 이 오버헤드가 커집니다.`, ` Start-up is ${pct(startupShare)} of the runtime, so the shorter the job, the more this overhead weighs.`) : ''
  if (m.over)
    return L(lang, `작업량이 상시 노드 ${m.nodes}대 용량의 ${pct(m.util)}입니다. 상시 클러스터로는 하루 안에 끝나지 않아 대기열이 쌓이고, 온디맨드는 필요한 만큼 병렬로 띄웁니다(최대 ${'{peak}'}대).`, `The work is ${pct(m.util)} of what ${m.nodes} always-on node(s) can do. The cluster can't finish it within the day and jobs queue; on-demand simply runs them in parallel (up to {peak} at once).`)
  if (Math.abs(1 - diff) < 0.04)
    return L(lang, `가동률 ${pct(m.util)}에서 두 방식의 비용이 거의 같습니다(손익분기 ${pct(m.breakEven)}). 이 근처에서는 비용보다 운영 부담과 안정성으로 고르게 됩니다.`, `At ${pct(m.util)} utilisation the two cost about the same (break-even ${pct(m.breakEven)}). Near here, the choice comes down to operational load and reliability, not cost.`)
  if (diff < 1) {
    const tail = m.breakEven > 1
      ? L(lang, ' 이 단가와 지연에서는 클러스터를 100% 채워도 온디맨드가 더 쌉니다.', ' At this price and start-up, on-demand stays cheaper even at 100% utilisation.')
      : L(lang, ` 하루 작업이 약 ${Math.ceil(m.jobsBE)}건을 넘어야 상시 클러스터가 유리해집니다.`, ` Jobs per day would need to pass about ${Math.ceil(m.jobsBE)} before always-on wins.`)
    return L(lang, `상시 클러스터는 하루의 ${pct(1 - m.util)}를 놀면서도 과금됩니다. 온디맨드가 ${pct(1 - diff)} 저렴합니다.`, `The always-on cluster sits idle ${pct(1 - m.util)} of the day and is billed for all of it. On-demand is ${pct(1 - diff)} cheaper.`) + tail + su
  }
  return L(lang, `가동률 ${pct(m.util)}로 손익분기(${pct(m.breakEven)})를 넘었습니다. 작업이 거의 쉬지 않고 돌면 상시 클러스터가 ${pct(1 - 1 / diff)} 저렴합니다.`, `At ${pct(m.util)} utilisation you are past break-even (${pct(m.breakEven)}). When jobs run almost continuously, always-on is ${pct(1 - 1 / diff)} cheaper.`) + su
}

let fmtCache = {}
function fmt(v, lang) { const f = fmtCache[lang] || (fmtCache[lang] = new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'ko-KR', { maximumFractionDigits: 0 })); return f.format(v) }
function fmtH(h, lang) { return (h < 10 ? h.toFixed(1) : Math.round(h)) + L(lang, '시간', 'h') }
function niceMax(v) { const p = Math.pow(10, Math.floor(Math.log10(v))); for (const k of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (k * p >= v) return k * p; return 10 * p }

/* ---- Stylesheet (idempotent) -------------------------------------------- */
function ensureCSS() {
  const href = new URL('../../css/widgets/always-on-vs-on-demand.css', import.meta.url).href
  if ([...document.querySelectorAll('link[rel="stylesheet"]')].some((l) => l.href === href)) return
  const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = href; document.head.append(link)
}

/* ---- Markup ------------------------------------------------------------- */
const ICON_PLAY = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 2.8v10.4L13 8z" fill="currentColor"/></svg>'
const ICON_PAUSE = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="2.8" width="3" height="10.4" rx="1" fill="currentColor"/><rect x="9.5" y="2.8" width="3" height="10.4" rx="1" fill="currentColor"/></svg>'

function shell(uid, lang) {
  const ctl = CONTROLS.map((c) => `
      <div class="aod-ctl" data-c="${c.id}">
        <label class="aod-ctl-l" for="${uid}-${c.id}">${L(lang, c.ko, c.en)}</label>
        <div class="range"><span class="bubble" aria-hidden="true"></span><input type="range" id="${uid}-${c.id}" min="${c.min}" max="${c.max}" step="${c.step}"><div class="ticks" aria-hidden="true">${c.ticks.map((t) => `<span>${tickTxt(c.id, t)}</span>`).join('')}</div></div>
      </div>`).join('')
  return `
  <div class="aod card">
    <div class="aod-top">
      <div class="aod-controls">${ctl}
        <div class="aod-actions">
          <button class="btn is-small" type="button" data-act="play"></button>
          <button class="btn is-small is-ghost" type="button" data-act="reset">${L(lang, '초기화', 'Reset')}</button>
        </div>
      </div>
      <dl class="aod-ro">
        <div class="aod-r" data-ro="ao"><dt>${L(lang, '상시 클러스터 · 월', 'Always-on · month')}</dt><dd><span class="v"></span><span class="bar"><i></i></span></dd></div>
        <div class="aod-r" data-ro="od"><dt>${L(lang, '온디맨드 · 월', 'On-demand · month')}</dt><dd><span class="v"></span><span class="bar"><i></i></span></dd></div>
        <div class="aod-r" data-ro="util"><dt>${L(lang, '클러스터 가동률', 'Cluster utilisation')}</dt><dd><span class="v"></span><span class="bar"><i></i></span></dd></div>
        <div class="aod-r" data-ro="be"><dt>${L(lang, '손익분기 가동률', 'Break-even utilisation')}</dt><dd><span class="v"></span><span class="bar"><i></i></span></dd></div>
      </dl>
    </div>
    <p class="aod-insight"><span class="aod-mark" aria-hidden="true"></span><span data-insight></span></p>
    <div class="aod-charts">
      <figure class="aod-fig aod-fig-cost"><figcaption><span class="aod-ft">${L(lang, '가동률에 따른 월 비용', 'Monthly cost by utilisation')}</span><span class="aod-fs">${L(lang, '음영 = 온디맨드가 저렴한 구간', 'shaded = on-demand is cheaper')}</span></figcaption><div class="aod-plot" data-plot="cost"></div></figure>
      <figure class="aod-fig aod-fig-tl"><figcaption><span class="aod-ft">${L(lang, '하루 24시간', 'One day, 24 hours')}</span><span class="aod-fs aod-clock" aria-hidden="true"></span></figcaption>
        <div class="aod-legend" aria-hidden="true"><span><i class="lg-busy"></i>${L(lang, '작업 중', 'busy')}</span><span><i class="lg-idle"></i>${L(lang, '유휴 (그래도 과금)', 'idle (still billed)')}</span><span><i class="lg-up"></i>${L(lang, '시작 지연', 'start-up')}</span><span><i class="lg-run"></i>${L(lang, '온디맨드 실행', 'on-demand run')}</span></div>
        <div class="aod-plot" data-plot="tl"></div>
        <dl class="aod-billed" data-billed></dl></figure>
    </div>
    <div class="aod-foot">
      <p class="aod-cap"><span class="chip is-quiet is-mono">${L(lang, '예시 · 합성 데이터', 'Illustrative · synthetic data')}</span> ${L(lang, '설명용 예시입니다. 상대 단위의 합성 값이며 실제 비용이 아닙니다.', 'Illustrative only. Synthetic values in relative units, not real costs.')} ${L(lang, '상시 = 노드 수 × 24시간 × 30일 × 단가 1. 온디맨드 = 작업 수 × (실행 + 시작 지연) × 30일 × 단가 비율. 작업 시각은 시드 고정 난수로 배치했습니다.', 'Always-on = nodes × 24h × 30 days × unit price 1. On-demand = jobs × (runtime + start-up) × 30 days × price ratio. Job start times are placed with a seeded random generator.')}</p>
      <details class="aod-tablewrap"><summary><span class="aod-tw-x" aria-hidden="true"></span>${L(lang, '표로 보기', 'View as table')}</summary><div data-table></div></details>
    </div>
    <p class="sr-only" aria-live="polite" data-live></p>
  </div>`
}

/* ---- Mount -------------------------------------------------------------- */
let uidN = 0
export function mount(root, { lang: initLang } = {}) {
  ensureCSS()
  const uid = 'aod' + ++uidN
  const state = { ...DEFAULTS, lang: initLang === 'en' ? 'en' : 'ko', playing: false, head: 0 }
  let m, sch, tl, liveTimer = 0, raf = 0, loop = 0, last = 0, visible = false
  let $ = () => null

  function build() {
    const active = document.activeElement && root.contains(document.activeElement) ? document.activeElement : null
    const focusKey = active && (active.dataset.act || active.id?.replace(uid + '-', ''))
    const openTable = root.querySelector('.aod-tablewrap')?.open
    const tmp = document.createElement('div')
    tmp.innerHTML = shell(uid, state.lang)
    const node = tmp.firstElementChild
    $ = (s) => node.querySelector(s)
    for (const c of CONTROLS) {
      const input = node.querySelector(`#${uid}-${c.id}`)
      input.value = state[c.id]
      input.addEventListener('input', () => {
        state[c.id] = c.id === 'ratio' ? Math.round(+input.value * 100) / 100 : +input.value
        syncRange(c); render(); announce() // synchronous: input events are already frame-paced
      })
    }
    node.querySelector('[data-act="play"]').addEventListener('click', () => setPlaying(!state.playing, true))
    node.querySelector('[data-act="reset"]').addEventListener('click', reset)
    root.replaceChildren(node)
    if (openTable) $('.aod-tablewrap').open = true
    for (const c of CONTROLS) syncRange(c)
    syncPlayBtn()
    render()
    if (focusKey) (root.querySelector(`[data-act="${focusKey}"]`) || root.querySelector(`#${uid}-${focusKey}`))?.focus()
  }

  function syncRange(c) {
    const input = $(`#${uid}-${c.id}`), box = input.closest('.range')
    const v = state[c.id], f = (v - c.min) / (c.max - c.min)
    box.style.setProperty('--p', f * 100 + '%'); box.style.setProperty('--f', f)
    box.querySelector('.bubble').textContent = fmtVal(c.id, v, state.lang)
    input.setAttribute('aria-valuetext', fmtVal(c.id, v, state.lang, true))
  }

  function render() {
    const lang = state.lang
    m = model(state); sch = schedule(m)
    const costEl = $('[data-plot="cost"]'), tlEl = $('[data-plot="tl"]')
    const wd = (el) => Math.max(260, Math.floor(el.clientWidth))
    costEl.innerHTML = costSVG(m, wd(costEl), lang)
    tl = timelineSVG(m, sch, wd(tlEl), lang, uid)
    tlEl.innerHTML = tl.svg
    $('[data-table]').innerHTML = tableHTML(m, lang)
    $('[data-billed]').innerHTML = billedHTML(m, lang)
    const top = Math.max(m.alwaysOn, m.onDemand)
    const ro = (k, txt, f) => { const el = $(`[data-ro="${k}"]`); el.querySelector('.v').textContent = txt; el.querySelector('.bar i').style.transform = `scaleX(${Math.max(0, Math.min(1, f))})` }
    ro('ao', fmt(m.alwaysOn, lang), m.alwaysOn / top)
    ro('od', fmt(m.onDemand, lang), m.onDemand / top)
    ro('util', pct(m.util), m.util)
    ro('be', m.breakEven <= 1 ? pct(m.breakEven) : '>100%', m.breakEven)
    $('[data-ro="ao"]').classList.toggle('is-win', m.alwaysOn < m.onDemand && !m.over)
    $('[data-ro="od"]').classList.toggle('is-win', m.onDemand <= m.alwaysOn || m.over)
    $('[data-ro="util"]').classList.toggle('is-over', m.over)
    $('[data-insight]').textContent = insight(m, lang).replace('{peak}', sch.odRows)
    drawHead()
  }

  let pending = 0
  const schedule_ = () => { if (!pending) pending = requestAnimationFrame(() => { pending = 0; render() }) }

  function announce() {
    clearTimeout(liveTimer)
    liveTimer = setTimeout(() => {
      const l = state.lang, m = model(state)
      $('[data-live]').textContent = L(l,
        `하루 작업 ${m.jobs}건, ${m.minutes}분, 시작 지연 ${m.startup}분, 노드 ${m.nodes}대, 단가 ×${m.ratio.toFixed(2)}: 월 비용 상시 ${fmt(m.alwaysOn, l)}, 온디맨드 ${fmt(m.onDemand, l)} 상대 단위. 가동률 ${pct(m.util)}, 손익분기 ${m.breakEven <= 1 ? pct(m.breakEven) : '100% 초과'}.`,
        `${m.jobs} jobs a day, ${m.minutes} min each, ${m.startup} min start-up, ${m.nodes} node(s), price ×${m.ratio.toFixed(2)}: monthly cost always-on ${fmt(m.alwaysOn, l)}, on-demand ${fmt(m.onDemand, l)} relative units. Utilisation ${pct(m.util)}, break-even ${m.breakEven <= 1 ? pct(m.breakEven) : 'above 100%'}.`)
    }, 450)
  }

  /* playhead: sweeps the day so idle vs billed time reads as time, not just area */
  function drawHead() {
    const g = root.querySelector('.aod-ph'), clock = root.querySelector('.aod-clock')
    if (!g || !tl) return
    g.setAttribute('transform', `translate(${tl.X(state.head)},0)`)
    const h = state.head
    const inside = (a, b) => pieces(a, b).some(([x, y]) => h >= x && h < y)
    const aoBusy = new Set(sch.ao.filter((j) => inside(j.a, j.b)).map((j) => j.n)).size
    const odOn = sch.od.filter((j) => inside(j.a, j.b)).length
    clock.textContent = L(state.lang, `${hhmm(h)} · 상시 ${m.nodes}대 켜짐(작업 ${aoBusy}) · 온디맨드 ${odOn}대`, `${hhmm(h)} · always-on ${m.nodes} up (${aoBusy} busy) · on-demand ${odOn}`)
  }
  function frame(now) {
    loop = 0
    if (!state.playing || !visible || document.hidden) { last = 0; return }
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0
    last = now
    state.head = (state.head + dt * (24 / 18)) % 24 // one day in 18 s
    drawHead()
    loop = requestAnimationFrame(frame)
  }
  const kick = () => { if (!loop && state.playing && visible && !document.hidden) { last = 0; loop = requestAnimationFrame(frame) } }
  function setPlaying(p) { state.playing = p; syncPlayBtn(); kick() }
  function syncPlayBtn() {
    const b = $('[data-act="play"]'); if (!b) return
    b.innerHTML = (state.playing ? ICON_PAUSE : ICON_PLAY) + `<span>${state.playing ? L(state.lang, '시간 멈추기', 'Pause clock') : L(state.lang, '하루 재생', 'Play the day')}</span>`
    b.setAttribute('aria-pressed', String(state.playing))
  }

  function reset() {
    Object.assign(state, DEFAULTS)
    for (const c of CONTROLS) { $(`#${uid}-${c.id}`).value = state[c.id]; syncRange(c) }
    render(); announce()
  }

  // hover: crosshair on the cost chart, tooltips on marks
  root.addEventListener('pointermove', (e) => {
    const g = e.target.closest('[data-tip]')
    const band = e.target.closest('[data-hover="cost"]')
    const xh = root.querySelector('.aod-xh')
    if (band && m) {
      const svg = band.ownerSVGElement, r = svg.getBoundingClientRect(), bx = +band.getAttribute('x'), bw = +band.getAttribute('width')
      const sx = (e.clientX - r.left) * (svg.viewBox.baseVal.width / r.width)
      const u = Math.max(0, Math.min(1, (sx - bx) / bw))
      xh.setAttribute('transform', `translate(${sx},0)`); xh.classList.add('is-on')
      const od = m.alwaysOn * m.k * u
      tip(`<span class=k>${L(state.lang, '가동률', 'Utilisation')}</span> <b>${pct(u)}</b><br>${L(state.lang, '상시', 'Always-on')} <b>${fmt(m.alwaysOn, state.lang)}</b> · ${L(state.lang, '온디맨드', 'On-demand')} <b>${fmt(od, state.lang)}</b>`, e.clientX, e.clientY)
      return
    }
    xh?.classList.remove('is-on')
    if (g && root.contains(g)) {
      tip(g.dataset.tip, e.clientX, e.clientY)
      root.querySelectorAll('.is-hot').forEach((x) => x !== g && x.classList.remove('is-hot'))
      g.classList.add('is-hot')
    } else { tip(null); root.querySelectorAll('.is-hot').forEach((x) => x.classList.remove('is-hot')) }
  })
  root.addEventListener('pointerleave', () => { tip(null); root.querySelector('.aod-xh')?.classList.remove('is-on'); root.querySelectorAll('.is-hot').forEach((x) => x.classList.remove('is-hot')) })

  // lifecycle: pause offscreen / hidden tab, re-render on resize and language change
  new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) kick() }, { threshold: 0.05 }).observe(root)
  document.addEventListener('visibilitychange', kick)
  let lastW = 0
  new ResizeObserver(() => { const w = root.clientWidth; if (w !== lastW) { lastW = w; schedule_() } }).observe(root)
  document.documentElement.addEventListener('langchange', (e) => {
    const l = e.detail === 'en' ? 'en' : 'ko'
    if (l !== state.lang) { state.lang = l; build() }
  })

  build()
  root.classList.add('is-live')
  if (!reduced()) setPlaying(true)
  return { model: () => m }
}
