// Assigned-vs-exposed estimator: why the assigned-group comparison (ITT) was the primary analysis.
// ILLUSTRATIVE ONLY: seeded synthetic players, not a real experiment, its groups, rates or effects.
// Contract: mount(root, { lang }) replaces root's fallback content. No external libraries.
import { rng, gauss, sigmoid } from '../synth.js'

/* ==========================================================================
   Simulation (pure, no DOM)
   ========================================================================== */
export const PARAMS = { seed: 2026, n: 20000, split: 0.5, base_logit: -0.3, engagement_coef: 0.9 }

// Eligibility gate on exposure only (never on retention or on who is analysed).
// P(eligible) = sigmoid(a + b·e). Coefficients are arbitrary, like everything else here.
export const FILTERS = {
  'none': null,
  'app-installed': [1.4, 0.4],
  'marketing-opt-in': [-0.4, 0.3],
  'reached-session-end': [0.2, 1.6],
}
export const DEFAULTS = { effect: 0, sel: 1.5, rate: 0.4, filter: 'reached-session-end' }

const E_MIN = -3.5, E_MAX = 3.5, BINS = 28

/** Every per-player random number is drawn once, in a fixed order: sliders only move thresholds. */
export function population({ seed = PARAMS.seed, n = PARAMS.n } = {}) {
  const r = rng(seed)
  const e = new Float64Array(n), base = new Float64Array(n)
  const arm = new Uint8Array(n)
  const uX = new Float64Array(n), uY = new Float64Array(n), uEl = new Float64Array(n)
  const bin = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    e[i] = gauss(r)
    arm[i] = r() < PARAMS.split ? 1 : 0
    uX[i] = r(); uY[i] = r(); uEl[i] = r()
    base[i] = sigmoid(PARAMS.base_logit + PARAMS.engagement_coef * e[i])
    bin[i] = Math.max(0, Math.min(BINS - 1, Math.floor(((e[i] - E_MIN) / (E_MAX - E_MIN)) * BINS)))
  }
  return { n, e, base, arm, uX, uY, uEl, bin }
}

const diff = (y1, n1, y0, n0) => {
  const p1 = n1 ? y1 / n1 : 0, p0 = n0 ? y0 / n0 : 0
  const se = Math.sqrt((n1 ? (p1 * (1 - p1)) / n1 : 0) + (n0 ? (p0 * (1 - p0)) / n0 : 0))
  return { d: (p1 - p0) * 100, se: se * 100, p1, p0 }
}

export function simulate(pop, { effect, sel, rate, filter }) {
  const g = FILTERS[filter] || null
  const eff = effect / 100
  let nT = 0, yT = 0, nC = 0, yC = 0, nE = 0, yE = 0, nU = 0, yU = 0, nUT = 0, yUT = 0
  let sE = 0, sU = 0, nEl = 0
  const hT = new Array(BINS).fill(0), hX = new Array(BINS).fill(0), hC = new Array(BINS).fill(0)
  const elB = new Array(BINS).fill(0), nB = new Array(BINS).fill(0)
  for (let i = 0; i < pop.n; i++) {
    const e = pop.e[i]
    const pEl = g ? sigmoid(g[0] + g[1] * e) : 1
    const b = pop.bin[i]
    elB[b] += pEl; nB[b]++
    let x = 0
    if (pop.arm[i]) {
      const elig = pop.uEl[i] < pEl
      if (elig) nEl++
      x = elig && pop.uX[i] < rate * sigmoid(sel * e) ? 1 : 0
    }
    const p = Math.min(1, Math.max(0, pop.base[i] + (x ? eff : 0)))
    const y = pop.uY[i] < p ? 1 : 0
    if (pop.arm[i]) {
      nT++; yT += y; hT[b]++
      if (x) hX[b]++
      else { nUT++; yUT += y }
    } else { nC++; yC += y; hC[b]++ }
    if (x) { nE++; yE += y; sE += e } else { nU++; yU += y; sU += e }
  }
  const naive = diff(yE, nE, yU, nU)
  const itt = diff(yT, nT, yC, nC)
  const share = nT ? nE / nT : 0
  const cace = share > 0 ? { d: itt.d / share, se: itt.se / share } : { d: NaN, se: NaN }
  return {
    effect, sel, rate, filter,
    naive, itt, cace, share, eligShare: nT ? nEl / nT : 0,
    nT, nC, nE, nU,
    ret: { exposed: nE ? yE / nE : 0, unexposedT: nUT ? yUT / nUT : 0, control: nC ? yC / nC : 0, treat: nT ? yT / nT : 0 },
    meanE: { exposed: nE ? sE / nE : 0, unexposed: nU ? sU / nU : 0 },
    hist: { hT, hX, hC, elig: elB.map((s, i) => (nB[i] ? s / nB[i] : 0)), bins: BINS, min: E_MIN, max: E_MAX },
  }
}

/* ==========================================================================
   Strings
   ========================================================================== */
const S = {
  ko: {
    title: '배정군 vs 노출군 추정기',
    decision: '노출군 비교가 아니라 배정된 그룹 비교(ITT)를 주 분석으로 삼은 이유',
    effect: '실제 효과 (리텐션 포인트)',
    sel: '노출과 참여도의 연관 강도',
    rate: '실험군 노출 비율',
    filter: '도달 조건',
    filters: { 'none': '없음', 'app-installed': '앱 설치', 'marketing-opt-in': '마케팅 수신 동의', 'reached-session-end': '세션 종료 도달' },
    zero: '실제 효과를 0으로',
    reset: '초기화',
    naive: '노출 vs 비노출', naiveLong: '노출군 vs 비노출군 단순 비교',
    itt: '배정 기준 ITT', ittLong: '배정 기준 ITT (실험군 전체 vs 대조군 전체)',
    cace: '순응자 추정', caceLong: '순응자 추정 (ITT ÷ 실제 노출 비율)',
    share: '실제 노출 비율',
    shareSub: (s) => `도달 조건 통과 ${s}`,
    meterNote: '막대 길이 = 실제 효과와의 거리',
    pt: 'pt',
    ci: '95% 신뢰구간',
    truth: '실제 효과',
    bias: '선택 편향',
    forestT: '세 가지 추정치',
    forestS: '리텐션 차이(pt) · 막대는 95% 신뢰구간',
    groupsT: '그룹별 리텐션',
    groupsS: '같은 사람들, 다른 비교',
    gExposed: '노출', gUnexp: '실험군 미노출', gControl: '대조군', gTreat: '실험군 전체',
    distT: '잠재 참여도 분포',
    distS: '위: 실험군(진한 부분이 노출) · 아래: 대조군',
    distAxis: '참여도 e →',
    treatArm: '실험군 ↑', controlArm: '대조군 ↓',
    eligStrip: '도달 조건 통과율',
    meanExp: '노출 평균', meanUnexp: '비노출 평균',
    players: '명',
    retention: '리텐션',
    caption: '설명용 예시입니다. 합성 데이터이며 실제 실험 결과가 아닙니다.',
    chip: '예시 · 합성 데이터',
    gen: '고정 시드(2026)로 합성 플레이어 20,000명을 만들고 50:50으로 배정합니다. 잠재 참여도 e ~ N(0,1). 노출 확률 = 노출 비율 × 시그모이드(선택 강도 × e), 리텐션 확률 = 시그모이드(-0.3 + 0.9 × e) + 노출 시 실제 효과. 모든 계수와 기본값은 임의로 정했으며 실제 실험의 그룹 크기, 비율, 효과와 무관합니다.',
    genFilter: '도달 조건은 노출에만 적용되는 관문이며(통과 확률 = 시그모이드(a + b × e)), 그 계수도 임의값입니다.',
    table: '표로 보기',
    thEst: '추정', thVal: '값 (pt)', thCI: '95% 신뢰구간', thN: '비교 인원',
    thGroup: '그룹', thRet: '리텐션', thSize: '인원',
    clipped: '범위 밖',
    live: (st, f) => `실제 효과 ${sg(st.effect)}pt, 연관 강도 ${st.sel.toFixed(1)}, 노출 비율 ${pc(st.rate)}, 도달 조건 ${f}: 단순 비교 ${sg1(st.naive.d)}pt, ITT ${sg1(st.itt.d)}pt, 순응자 추정 ${sg1(st.cace.d)}pt. 실제 노출 ${pc(st.share)}.`,
  },
  en: {
    title: 'Assigned versus exposed estimator',
    decision: 'Why the assigned-group comparison (ITT), not the exposed-versus-unexposed one, was the primary analysis',
    effect: 'True effect (retention points)',
    sel: 'How strongly exposure depends on engagement',
    rate: 'Share of the experiment group exposed',
    filter: 'Eligibility filter',
    filters: { 'none': 'None', 'app-installed': 'App installed', 'marketing-opt-in': 'Marketing opt-in', 'reached-session-end': 'Reached session end' },
    zero: 'Set true effect to 0',
    reset: 'Reset',
    naive: 'Exposed vs unexposed', naiveLong: 'Naive exposed versus unexposed',
    itt: 'ITT by assignment', ittLong: 'ITT by assignment (whole experiment group vs whole control)',
    cace: 'Complier estimate', caceLong: 'Complier estimate (ITT ÷ realised exposure share)',
    share: 'Realised exposure',
    shareSub: (s) => `${s} pass the filter`,
    meterNote: 'bar length = distance from the true effect',
    pt: 'pt',
    ci: '95% CI',
    truth: 'True effect',
    bias: 'Selection bias',
    forestT: 'Three estimates',
    forestS: 'retention difference (pt) · bars are 95% CIs',
    groupsT: 'Retention by group',
    groupsS: 'same people, different comparisons',
    gExposed: 'Exposed', gUnexp: 'Not exposed', gControl: 'Control', gTreat: 'Experiment',
    distT: 'Latent engagement',
    distS: 'top: experiment group (dark = exposed) · bottom: control',
    distAxis: 'engagement e →',
    treatArm: 'Experiment ↑', controlArm: 'Control ↓',
    eligStrip: 'pass the filter',
    meanExp: 'exposed mean', meanUnexp: 'unexposed mean',
    players: '',
    retention: 'Retention',
    caption: 'Illustrative only. Synthetic data, not real experiment results.',
    chip: 'Illustrative · synthetic data',
    gen: '20,000 synthetic players from a fixed seed (2026), assigned 50:50. Latent engagement e ~ N(0,1). Exposure probability = exposure rate × sigmoid(selection strength × e); retention probability = sigmoid(-0.3 + 0.9 × e) plus the true effect if exposed. All coefficients and defaults are arbitrary and unrelated to the real experiments\' group sizes, rates or effects.',
    genFilter: 'The eligibility filter gates exposure only (pass probability = sigmoid(a + b × e)); its coefficients are arbitrary too.',
    table: 'View as table',
    thEst: 'Estimate', thVal: 'Value (pt)', thCI: '95% CI', thN: 'Compared',
    thGroup: 'Group', thRet: 'Retention', thSize: 'Players',
    clipped: 'off scale',
    live: (st, f) => `True effect ${sg(st.effect)} pt, selection strength ${st.sel.toFixed(1)}, exposure rate ${pc(st.rate)}, filter ${f}: naive ${sg1(st.naive.d)} pt, ITT ${sg1(st.itt.d)} pt, complier ${sg1(st.cace.d)} pt. Realised exposure ${pc(st.share)}.`,
  },
}

const sg = (x) => (Math.abs(x) < 0.05 ? '0' : (x > 0 ? '+' : '−') + Math.abs(x).toFixed(1))
const sg1 = (x) => (!isFinite(x) ? '—' : (x > 0.049 ? '+' : x < -0.049 ? '−' : '') + Math.abs(x).toFixed(1))
const pc = (x) => Math.round(x * 100) + '%'
const fmtN = (n) => n.toLocaleString('en-US')
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

function insight(st, L, lang) {
  const ko = lang !== 'en'
  const bias = st.naive.d - st.effect
  const ittCoversZero = Math.abs(st.itt.d) < 1.96 * st.itt.se
  const strongGate = st.filter === 'reached-session-end'
  if (st.share < 0.12)
    return ko
      ? `실제로 노출된 사람이 실험군의 ${pc(st.share)}뿐이라 ITT(${sg1(st.itt.d)}pt)는 크게 희석되고, 순응자 추정은 신뢰구간이 ±${st.cace.se * 1.96 > 99 ? '99+' : (st.cace.se * 1.96).toFixed(0)}pt로 넓어집니다.`
      : `Only ${pc(st.share)} of the experiment group was actually exposed, so ITT (${sg1(st.itt.d)} pt) is heavily diluted and the complier estimate's CI widens to ±${st.cace.se * 1.96 > 99 ? '99+' : (st.cace.se * 1.96).toFixed(0)} pt.`
  if (st.sel < 0.35 && !strongGate && Math.abs(bias) < 2.5)
    return ko
      ? `노출이 참여도와 거의 무관하면 단순 비교(${sg1(st.naive.d)}pt)도 실제 효과(${sg(st.effect)}pt)에 가깝습니다. 편향은 노출이 '누구에게' 일어나는지에서 생깁니다.`
      : `When exposure barely depends on engagement, even the naive comparison (${sg1(st.naive.d)} pt) lands near the true effect (${sg(st.effect)} pt). The bias comes from who gets exposed.`
  if (st.sel < 0.35 && strongGate)
    return ko
      ? `연관 강도를 0 가까이 내려도 '세션 종료 도달' 조건이 활발한 사람만 남기므로 단순 비교는 여전히 ${sg1(bias)}pt 치우칩니다. ITT는 이 조건의 영향을 받지 않습니다.`
      : `Even with selection strength near 0, the 'reached session end' filter keeps only active players, so the naive comparison is still off by ${sg1(bias)} pt. ITT is untouched by the filter.`
  if (Math.abs(st.effect) < 0.25)
    return ko
      ? `실제 효과는 0인데 단순 비교는 ${sg1(st.naive.d)}pt의 '효과'를 보입니다. 노출된 사람이 원래 더 활발하기 때문입니다. ITT는 ${sg1(st.itt.d)}pt${ittCoversZero ? '로 신뢰구간이 0을 포함합니다' : '입니다'}.`
      : `The true effect is 0, yet the naive comparison shows a ${sg1(st.naive.d)} pt "effect": exposed players were more active to begin with. ITT reads ${sg1(st.itt.d)} pt${ittCoversZero ? ', and its CI covers 0' : ''}.`
  const half = (st.cace.se * 1.96).toFixed(1)
  const covers = Math.abs(st.cace.d - st.effect) <= st.cace.se * 1.96
  return ko
    ? `단순 비교는 실제 효과보다 ${sg1(bias)}pt 치우쳤습니다. ITT(${sg1(st.itt.d)}pt)는 노출 비율 ${pc(st.share)}만큼 희석되지만 선택의 영향이 없고, 순응자 추정(${sg1(st.cace.d)}pt, ±${half})${covers ? `의 신뢰구간은 실제 효과 ${sg(st.effect)}pt를 포함합니다` : `은 표본 잡음으로 실제 효과 ${sg(st.effect)}pt에서 벗어나 있습니다`}.`
    : `The naive comparison is off by ${sg1(bias)} pt. ITT (${sg1(st.itt.d)} pt) is diluted by the ${pc(st.share)} exposure share but free of selection, and the complier estimate (${sg1(st.cace.d)} pt, ±${half}) ${covers ? `has a CI that covers the true ${sg(st.effect)} pt` : `misses the true ${sg(st.effect)} pt through sampling noise`}.`
}

/* ==========================================================================
   Renderers (pure SVG strings; colours come from CSS classes)
   ========================================================================== */
const X_MIN = -10, X_MAX = 35

function forestSVG(st, w, L) {
  const narrow = w < 520
  const rowH = narrow ? 58 : 58
  const m = { l: 8, r: narrow ? 12 : 16, t: 40, b: 30 }
  const h = m.t + rowH * 3 + m.b
  const pw = w - m.l - m.r
  const X = (v) => m.l + ((Math.max(X_MIN, Math.min(X_MAX, v)) - X_MIN) / (X_MAX - X_MIN)) * pw
  let o = `<svg class="ave-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(L.forestT + ': ' + L.naive + ' ' + sg1(st.naive.d) + ', ITT ' + sg1(st.itt.d) + ', ' + L.cace + ' ' + sg1(st.cace.d))}">`
  // grid
  const step = narrow ? 10 : 5
  for (let v = X_MIN; v <= X_MAX; v += step) {
    o += `<line class="${v === 0 ? 'ave-zero' : 'ave-grid'}" x1="${X(v)}" x2="${X(v)}" y1="${m.t - 6}" y2="${h - m.b + 4}"/>`
    o += `<text class="ave-tick" x="${X(v)}" y="${h - 10}" text-anchor="${v === X_MIN ? 'start' : v === X_MAX ? 'end' : 'middle'}">${v > 0 ? '+' + v : v < 0 ? '−' + -v : 0}</text>`
  }
  // true effect
  const tx = X(st.effect)
  o += `<line class="ave-truth" x1="${tx}" x2="${tx}" y1="${m.t - 14}" y2="${h - m.b + 4}"/>`
  const ta = tx > w - 120 ? 'end' : tx < 120 ? 'start' : 'middle'
  o += `<text class="ave-truth-t" x="${tx + (ta === 'start' ? -2 : ta === 'end' ? 2 : 0)}" y="${m.t - 20}" text-anchor="${ta}">${L.truth} ${sg(st.effect)}</text>`
  const rows = [
    ['naive', L.naive, st.naive, 'is-naive'],
    ['itt', L.itt, st.itt, 'is-itt'],
    ['cace', L.cace, st.cace, 'is-cace'],
  ]
  rows.forEach(([k, label, est, cls], i) => {
    const y = m.t + rowH * i + rowH * 0.66
    const lo = est.d - 1.96 * est.se, hi = est.d + 1.96 * est.se
    const tip = `<b>${esc(label)}</b><br>${sg1(est.d)} pt<br><span class=k>${L.ci}</span> ${isFinite(lo) ? sg1(lo) + ' … ' + sg1(hi) : '—'}` +
      (k === 'naive' ? `<br><span class=k>${L.bias}</span> ${sg1(est.d - st.effect)} pt` : '')
    o += `<g class="ave-row ${cls}" data-tip="${esc(tip)}">`
    o += `<rect class="ave-hit" x="0" y="${m.t + rowH * i}" width="${w}" height="${rowH}"/>`
    // bias band on the naive row
    if (k === 'naive' && Math.abs(est.d - st.effect) > 0.3) {
      const a = Math.min(X(est.d), tx), b = Math.max(X(est.d), tx)
      o += `<rect class="ave-band" x="${a}" y="${y - 9}" width="${Math.max(0, b - a)}" height="18" rx="3"/>`
    }
    o += `<text class="ave-row-t" x="${m.l}" y="${y - 20}">${esc(label)}</text>`
    if (isFinite(est.d)) {
      const xl = X(lo), xh = X(hi)
      o += `<line class="ave-ci" x1="${xl}" x2="${xh}" y1="${y}" y2="${y}"/>`
      o += lo < X_MIN ? `<path class="ave-cap-arrow" d="M${xl + 6} ${y - 4}L${xl} ${y}L${xl + 6} ${y + 4}"/>` : `<line class="ave-cap" x1="${xl}" x2="${xl}" y1="${y - 5}" y2="${y + 5}"/>`
      o += hi > X_MAX ? `<path class="ave-cap-arrow" d="M${xh - 6} ${y - 4}L${xh} ${y}L${xh - 6} ${y + 4}"/>` : `<line class="ave-cap" x1="${xh}" x2="${xh}" y1="${y - 5}" y2="${y + 5}"/>`
      const off = est.d > X_MAX || est.d < X_MIN
      const px = X(est.d)
      if (!off) o += `<circle class="ave-pt" cx="${px}" cy="${y}" r="${k === 'naive' ? 6 : 5}"/>`
      // value label on the whisker's line: after the CI if there is room, else before it, else above the point
      const txt = `${sg1(est.d)}${off ? ' · ' + L.clipped : ''}`
      const need = txt.length * 7 + 10
      if (w - m.r - xh > need) o += `<text class="ave-val" x="${xh + 8}" y="${y + 4}">${txt}</text>`
      else if (xl - m.l > need) o += `<text class="ave-val" x="${xl - 8}" y="${y + 4}" text-anchor="end">${txt}</text>`
      else o += `<text class="ave-val ave-halo" x="${w - m.r}" y="${y - 20}" text-anchor="end">${txt}</text>`
    }
    o += `</g>`
  })
  return o + `</svg>`
}

function groupsSVG(st, w, L) {
  const h = w < 420 ? 184 : 238
  const m = { l: 4, r: 4, t: 26, b: 40 }
  const pw = w - m.l - m.r, ph = h - m.t - m.b
  const g = [
    ['exposed', L.gExposed, st.ret.exposed, st.nE, 'is-exp'],
    ['unexp', L.gUnexp, st.ret.unexposedT, st.nT - st.nE, 'is-unexp'],
    ['treat', L.gTreat, st.ret.treat, st.nT, 'is-treat'],
    ['control', L.gControl, st.ret.control, st.nC, 'is-ctrl'],
  ]
  const gap = Math.max(8, pw * 0.06)
  const bw = (pw - gap * 3) / 4
  let o = `<svg class="ave-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(L.groupsT + ': ' + g.map((r) => r[1] + ' ' + pc(r[2])).join(', '))}">`
  g.forEach(([k, label, v, n, cls], i) => {
    const x = m.l + i * (bw + gap)
    const bh = Math.max(1, v * ph)
    const tip = `<b>${esc(label)}</b><br>${L.retention} ${pc(v)}<br><span class=k>n</span> ${fmtN(n)}`
    o += `<g class="ave-gbar ${cls}" data-tip="${esc(tip)}"><rect class="ave-hit" x="${x}" y="${m.t - 20}" width="${bw}" height="${ph + 20}"/>`
    o += `<rect class="ave-gfill" x="${x}" y="${m.t + ph - bh}" width="${bw}" height="${bh}" rx="3"/>`
    o += `<text class="ave-val" x="${x + bw / 2}" y="${m.t + ph - bh - 6}" text-anchor="middle">${pc(v)}</text>`
    // two-line label for narrow bars
    const words = label.split(' ')
    if (bw < 70 && words.length > 1) {
      o += `<text class="ave-glab" x="${x + bw / 2}" y="${h - 22}" text-anchor="middle">${esc(words[0])}</text><text class="ave-glab" x="${x + bw / 2}" y="${h - 9}" text-anchor="middle">${esc(words.slice(1).join(' '))}</text>`
    } else o += `<text class="ave-glab" x="${x + bw / 2}" y="${h - 16}" text-anchor="middle">${esc(label)}</text>`
    o += `</g>`
  })
  // bracket: the naive comparison (exposed vs not-exposed) and the ITT (experiment vs control)
  o += `<line class="ave-axis" x1="${m.l}" x2="${w - m.r}" y1="${m.t + ph + 0.5}" y2="${m.t + ph + 0.5}"/>`
  return o + `</svg>`
}

function distSVG(st, w, L) {
  const narrow = w < 520
  const h = narrow ? 230 : 250
  const m = { l: 6, r: 6, t: 30, b: 42 }
  const stripH = 8
  const pw = w - m.l - m.r, ph = h - m.t - m.b - stripH - 10
  const mid = m.t + ph * 0.56
  const { hT, hX, hC, elig, bins, min, max } = st.hist
  const mx = Math.max(...hT, ...hC) || 1
  const upH = mid - m.t - 2, dnH = m.t + ph - mid - 2
  const scale = Math.max(upH, dnH)
  const bw = pw / bins
  const X = (e) => m.l + ((e - min) / (max - min)) * pw
  let o = `<svg class="ave-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(L.distT + '. ' + L.meanExp + ' e = ' + st.meanE.exposed.toFixed(2) + ', ' + L.meanUnexp + ' e = ' + st.meanE.unexposed.toFixed(2))}">`
  for (let i = 0; i < bins; i++) {
    const x = m.l + i * bw + 0.5
    const lo = min + (i / bins) * (max - min), hi = min + ((i + 1) / bins) * (max - min)
    const t = (hT[i] / mx) * scale, xx = (hX[i] / mx) * scale, c = (hC[i] / mx) * scale
    const tip = `<span class=k>e</span> <b>${lo.toFixed(2)} … ${hi.toFixed(2)}</b><br>${L.gTreat} <b>${fmtN(hT[i])}</b> · ${L.gExposed} <b>${hT[i] ? pc(hX[i] / hT[i]) : '—'}</b><br>${L.gControl} <b>${fmtN(hC[i])}</b><br><span class=k>${L.eligStrip}</span> <b>${pc(elig[i])}</b>`
    o += `<g class="ave-bin" data-tip="${esc(tip)}"><rect class="ave-hit" x="${x - 0.5}" y="${m.t}" width="${bw}" height="${ph + stripH + 12}"/>`
    if (t > 0.2) o += `<rect class="ave-t" x="${x}" y="${mid - 1 - Math.min(upH, t)}" width="${Math.max(1, bw - 1.5)}" height="${Math.min(upH, t)}" rx="1"/>`
    if (xx > 0.2) o += `<rect class="ave-x" x="${x}" y="${mid - 1 - Math.min(upH, xx)}" width="${Math.max(1, bw - 1.5)}" height="${Math.min(upH, xx)}" rx="1"/>`
    if (c > 0.2) o += `<rect class="ave-c" x="${x}" y="${mid + 1}" width="${Math.max(1, bw - 1.5)}" height="${Math.min(dnH, c)}" rx="1"/>`
    o += `<rect class="ave-el" x="${x}" y="${m.t + ph + 8}" width="${Math.max(1, bw - 1.5)}" height="${stripH}" rx="1.5" style="opacity:${(0.08 + 0.92 * elig[i]).toFixed(3)}"/>`
    o += `</g>`
  }
  o += `<line class="ave-axis" x1="${m.l}" x2="${w - m.r}" y1="${mid}" y2="${mid}"/>`
  // means: where the exposed and unexposed players sit
  const ex = X(st.meanE.exposed), ux = X(st.meanE.unexposed)
  const close = Math.abs(ex - ux) < 110
  o += `<line class="ave-mean is-exp" x1="${ex}" x2="${ex}" y1="${m.t - 3}" y2="${mid}"/>`
  o += `<line class="ave-mean" x1="${ux}" x2="${ux}" y1="${m.t - 3}" y2="${mid}"/>`
  const eAnchor = close ? 'start' : 'middle', uAnchor = close ? 'end' : 'middle'
  o += `<text class="ave-mean-t is-exp" x="${ex + (close ? 4 : 0)}" y="${m.t - 12}" text-anchor="${eAnchor}">${L.meanExp} ${st.meanE.exposed.toFixed(2)}</text>`
  o += `<text class="ave-mean-t" x="${ux - (close ? 4 : 0)}" y="${m.t - 12}" text-anchor="${uAnchor}">${L.meanUnexp} ${st.meanE.unexposed.toFixed(2)}</text>`
  o += `<text class="ave-lab" x="${m.l + 2}" y="${m.t + 12}">${L.treatArm}</text>`
  o += `<text class="ave-lab" x="${m.l + 2}" y="${m.t + ph - 4}">${L.controlArm}</text>`
  o += `<text class="ave-lab" x="${w - m.r - 2}" y="${m.t + ph + 4}" text-anchor="end">${L.eligStrip} ↓</text>`
  for (const v of [-3, -2, -1, 0, 1, 2, 3]) {
    if (narrow && Math.abs(v) % 2 === 1 && v !== 1 && v !== -1) continue
    o += `<text class="ave-tick" x="${X(v)}" y="${h - 14}" text-anchor="middle">${v > 0 ? '+' + v : v < 0 ? '−' + -v : 0}</text>`
  }
  o += `<text class="ave-axis-t" x="${w - m.r}" y="${h - 1}" text-anchor="end">${L.distAxis}</text>`
  return o + `</svg>`
}

function tableHTML(st, L) {
  const row = (label, est, n) => {
    const lo = est.d - 1.96 * est.se, hi = est.d + 1.96 * est.se
    return `<tr><th scope="row">${esc(label)}</th><td>${sg1(est.d)}</td><td>${isFinite(lo) ? sg1(lo) + ' … ' + sg1(hi) : '—'}</td><td>${n}</td></tr>`
  }
  const est = `<table class="ave-table"><thead><tr><th scope="col">${L.thEst}</th><th scope="col">${L.thVal}</th><th scope="col">${L.thCI}</th><th scope="col">${L.thN}</th></tr></thead><tbody>` +
    `<tr><th scope="row">${L.truth}</th><td>${sg(st.effect)}</td><td>—</td><td>—</td></tr>` +
    row(L.naiveLong, st.naive, `${fmtN(st.nE)} / ${fmtN(st.nU)}`) +
    row(L.ittLong, st.itt, `${fmtN(st.nT)} / ${fmtN(st.nC)}`) +
    row(L.caceLong, st.cace, `${fmtN(st.nT)} / ${fmtN(st.nC)}`) +
    `</tbody></table>`
  const grp = `<table class="ave-table"><thead><tr><th scope="col">${L.thGroup}</th><th scope="col">${L.thRet}</th><th scope="col">${L.thSize}</th></tr></thead><tbody>` +
    [[L.gExposed, st.ret.exposed, st.nE], [L.gUnexp, st.ret.unexposedT, st.nT - st.nE], [L.gTreat, st.ret.treat, st.nT], [L.gControl, st.ret.control, st.nC]]
      .map(([a, r, n]) => `<tr><th scope="row">${esc(a)}</th><td>${pc(r)}</td><td>${fmtN(n)}</td></tr>`).join('') +
    `</tbody></table>`
  return est + grp
}

/* ==========================================================================
   Mount
   ========================================================================== */
const SLIDERS = [
  { id: 'effect', min: -5, max: 10, step: 0.5, ticks: [-5, 0, 5, 10], fmt: (v) => sg(v), tick: (v) => (v > 0 ? '+' + v : v < 0 ? '−' + -v : '0'), vt: (v, l) => (l === 'en' ? `${sg(v)} retention points` : `${sg(v)} 리텐션 포인트`) },
  { id: 'sel', min: 0, max: 3, step: 0.1, ticks: [0, 1, 2, 3], fmt: (v) => v.toFixed(1), tick: (v) => String(v), vt: (v) => v.toFixed(1) },
  { id: 'rate', min: 0.05, max: 1, step: 0.05, ticks: [0.05, 0.25, 0.5, 0.75, 1], fmt: (v) => pc(v), tick: (v) => pc(v), vt: (v) => pc(v) },
]
const FILTER_KEYS = Object.keys(FILTERS)
let uid = 0
let cssDone = false
let tipEl

function showTip(html, x, y) {
  if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tip'; tipEl.setAttribute('role', 'presentation'); document.body.append(tipEl) }
  if (html == null) { tipEl.classList.remove('is-on'); return }
  tipEl.innerHTML = html
  const r = tipEl.getBoundingClientRect()
  tipEl.style.left = Math.min(innerWidth - r.width - 12, Math.max(12, x + 14)) + 'px'
  tipEl.style.top = (y - r.height - 14 < 8 ? y + 18 : y - r.height - 14) + 'px'
  tipEl.classList.add('is-on')
}

export function mount(root, opts = {}) {
  if (!cssDone && !document.querySelector('link[data-ave-css]')) {
    const l = document.createElement('link')
    l.rel = 'stylesheet'; l.href = new URL('../../css/widgets/assigned-vs-exposed.css', import.meta.url).href
    l.dataset.aveCss = ''
    document.head.append(l)
  }
  cssDone = true
  const html = document.documentElement
  const getLang = () => {
    const v = typeof opts.lang === 'function' ? opts.lang() : opts.lang
    return (v || html.dataset.lang || html.lang) === 'en' ? 'en' : 'ko'
  }
  let lang = getLang()
  const id = 'ave' + ++uid
  const pop = population()
  const state = { ...DEFAULTS }
  const rm = matchMedia('(prefers-reduced-motion: reduce)')
  let st = simulate(pop, state)
  let els = {}
  let visible = true, dirty = false

  root.classList.add('ave', 'card')
  root.setAttribute('role', 'group')

  function shell() {
    const L = S[lang]
    const openTable = root.querySelector('.ave-tablewrap')?.open
    root.setAttribute('aria-label', L.title)
    const ctl = SLIDERS.map((s) => {
      const v = state[s.id], f = (v - s.min) / (s.max - s.min)
      const ticks = s.ticks.map((t) => `<span style="--f:${(t - s.min) / (s.max - s.min)}">${s.tick(t)}</span>`).join('')
      return `<div class="ave-ctl"><label class="ave-ctl-l" for="${id}-${s.id}">${L[s.id]}</label>` +
        `<div class="range ave-range${s.min < 0 ? ' is-signed' : ''}" style="--p:${f * 100}%;--f:${f}"><span class="bubble" aria-hidden="true">${s.fmt(v)}</span>` +
        `<input type="range" id="${id}-${s.id}" data-k="${s.id}" min="${s.min}" max="${s.max}" step="${s.step}" value="${v}" aria-valuetext="${esc(s.vt(v, lang))}">` +
        `<div class="ticks ave-ticks" aria-hidden="true">${ticks}</div></div></div>`
    }).join('')
    const seg = `<div class="ave-ctl"><span class="ave-ctl-l" id="${id}-fl">${L.filter}</span>` +
      `<fieldset class="seg ave-seg" aria-labelledby="${id}-fl"><span class="thumb" aria-hidden="true"></span>` +
      FILTER_KEYS.map((k, i) => `<input type="radio" name="${id}-filter" id="${id}-f${i}" value="${k}"${state.filter === k ? ' checked' : ''}><label for="${id}-f${i}">${L.filters[k]}</label>`).join('') +
      `</fieldset></div>`
    const ro = (k, label) => `<div class="ave-ro" data-ro="${k}"><dt>${label}</dt><dd><span class="v tnum"></span><span class="ci mono"></span><span class="bar"><i></i></span></dd></div>`
    root.innerHTML =
      `<div class="ave-top">` +
        `<div class="ave-controls">${ctl}${seg}` +
          `<div class="ave-actions"><button class="btn is-small" type="button" data-act="zero">${L.zero}</button><button class="btn is-small is-ghost" type="button" data-act="reset">${L.reset}</button></div>` +
        `</div>` +
        `<div class="ave-side"><dl class="ave-ros">${ro('naive', L.naive)}${ro('itt', L.itt)}${ro('cace', L.cace)}${ro('share', L.share)}</dl><p class="ave-ro-note">${L.meterNote}</p><p class="ave-insight"><span class="ave-mark" aria-hidden="true"></span><span data-el="insight"></span></p></div>` +
      `</div>` +
      `<div class="ave-charts">` +
        `<figure class="ave-fig ave-fig-forest"><figcaption><span class="ave-fig-t">${L.forestT}</span><span class="ave-fig-s">${L.forestS}</span></figcaption><div class="ave-plot" data-el="forest"></div></figure>` +
        `<figure class="ave-fig ave-fig-groups"><figcaption><span class="ave-fig-t">${L.groupsT}</span><span class="ave-fig-s">${L.groupsS}</span></figcaption><div class="ave-plot" data-el="groups"></div></figure>` +
        `<figure class="ave-fig ave-fig-dist"><figcaption><span class="ave-fig-t">${L.distT}</span><span class="ave-fig-s">${L.distS}</span></figcaption><div class="ave-plot" data-el="dist"></div></figure>` +
      `</div>` +
      `<div class="ave-foot">` +
        `<p class="ave-cap"><span class="chip is-quiet is-mono">${L.chip}</span> ${L.caption} <span class="ave-gen">${L.gen} ${L.genFilter}</span></p>` +
        `<details class="ave-tablewrap"${openTable ? ' open' : ''}><summary><span class="tw-x" aria-hidden="true"></span>${L.table}</summary><div data-el="table"></div></details>` +
      `</div>` +
      `<p class="sr-only" aria-live="polite" data-el="live"></p>`
    els = {
      insight: root.querySelector('[data-el="insight"]'), forest: root.querySelector('[data-el="forest"]'),
      groups: root.querySelector('[data-el="groups"]'), dist: root.querySelector('[data-el="dist"]'),
      table: root.querySelector('[data-el="table"]'), live: root.querySelector('[data-el="live"]'),
      seg: root.querySelector('.ave-seg'),
      ranges: [...root.querySelectorAll('input[type="range"]')],
    }
    syncSeg()
    els.ranges.forEach(syncRange)
    wire()
  }

  function syncSeg() {
    const i = Math.max(0, FILTER_KEYS.indexOf(state.filter))
    els.seg.style.setProperty('--n', FILTER_KEYS.length)
    els.seg.style.setProperty('--i', i)
    els.seg.style.setProperty('--c', i % 2)
    els.seg.style.setProperty('--r', Math.floor(i / 2))
  }

  function syncRange(input) {
    const s = SLIDERS.find((x) => x.id === input.dataset.k)
    const v = state[s.id]
    input.value = v
    const f = (v - s.min) / (s.max - s.min)
    const box = input.closest('.range')
    box.style.setProperty('--p', f * 100 + '%')
    box.style.setProperty('--f', f)
    if (s.min < 0) {
      const z = (0 - s.min) / (s.max - s.min)
      box.style.setProperty('--lo', Math.min(z, f) * 100 + '%')
      box.style.setProperty('--hi', Math.max(z, f) * 100 + '%')
    }
    box.querySelector('.bubble').textContent = s.fmt(v)
    input.setAttribute('aria-valuetext', s.vt(v, lang))
  }

  function render() {
    if (!visible) { dirty = true; return }
    dirty = false
    const L = S[lang]
    const wd = (el) => Math.max(260, Math.floor(el.clientWidth))
    els.forest.innerHTML = forestSVG(st, wd(els.forest), L)
    els.groups.innerHTML = groupsSVG(st, wd(els.groups), L)
    els.dist.innerHTML = distSVG(st, wd(els.dist), L)
    els.table.innerHTML = tableHTML(st, L)
    els.insight.textContent = insight(st, L, lang)
    const span = X_MAX - X_MIN
    for (const k of ['naive', 'itt', 'cace']) {
      const el = root.querySelector(`[data-ro="${k}"]`), est = st[k]
      el.querySelector('.v').textContent = sg1(est.d)
      const half = est.se * 1.96
      el.querySelector('.ci').textContent = isFinite(half) ? `± ${half > 99 ? '99+' : half.toFixed(1)}` : ''
      // meter: distance from the true effect, on the forest's scale (how wrong is this number?)
      el.querySelector('.bar i').style.transform = `scaleX(${Math.min(1, Math.abs(est.d - st.effect) / (span / 2))})`
    }
    const sh = root.querySelector('[data-ro="share"]')
    sh.querySelector('.v').textContent = pc(st.share)
    sh.querySelector('.ci').textContent = L.shareSub(pc(st.eligShare))
    sh.querySelector('.bar i').style.transform = `scaleX(${st.share})`
  }

  let raf = 0
  const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render() }) }
  const recompute = () => { st = simulate(pop, state); schedule() }

  let liveTimer = 0
  function announce() {
    clearTimeout(liveTimer)
    liveTimer = setTimeout(() => {
      const L = S[lang]
      if (els.live) els.live.textContent = L.live(st, L.filters[state.filter])
    }, 450)
  }

  // Tween sliders to a target (instant under reduced motion or offscreen)
  let tween = 0
  function animateTo(target) {
    cancelAnimationFrame(tween)
    const from = { ...state }, t0 = performance.now()
    const dur = rm.matches || !visible || document.hidden ? 0 : 560
    state.filter = target.filter
    root.querySelectorAll(`input[name="${id}-filter"]`).forEach((r) => { r.checked = r.value === state.filter })
    syncSeg()
    const tick = (now) => {
      const k = dur ? Math.min(1, (now - t0) / dur) : 1
      const e = 1 - Math.pow(1 - k, 3)
      for (const s of SLIDERS) {
        const v = from[s.id] + (target[s.id] - from[s.id]) * e
        state[s.id] = k < 1 ? v : target[s.id]
      }
      state.effect = Math.round(state.effect * 10) / 10
      state.sel = Math.round(state.sel * 100) / 100
      state.rate = Math.round(state.rate * 1000) / 1000
      els.ranges.forEach(syncRange)
      st = simulate(pop, state)
      render()
      if (k < 1) tween = requestAnimationFrame(tick)
      else announce()
    }
    if (dur) tween = requestAnimationFrame(tick)
    else tick(t0)
  }

  function wire() {
    els.ranges.forEach((input) => input.addEventListener('input', () => {
      cancelAnimationFrame(tween)
      state[input.dataset.k] = +input.value
      syncRange(input); recompute(); announce()
    }))
    root.querySelectorAll(`input[name="${id}-filter"]`).forEach((r) => r.addEventListener('change', () => {
      if (!r.checked) return
      state.filter = r.value; syncSeg(); recompute(); announce()
    }))
    root.querySelector('[data-act="zero"]').addEventListener('click', () => animateTo({ ...state, effect: 0 }))
    root.querySelector('[data-act="reset"]').addEventListener('click', () => animateTo({ ...DEFAULTS }))
  }

  // Tooltips by delegation over the charts
  const clearHot = (keep) => root.querySelectorAll('.is-hot').forEach((x) => x !== keep && x.classList.remove('is-hot'))
  root.addEventListener('pointermove', (e) => {
    const g = e.target.closest?.('[data-tip]')
    if (g && root.contains(g)) { showTip(g.dataset.tip, e.clientX, e.clientY); clearHot(g); g.classList.add('is-hot') }
    else { showTip(null); clearHot() }
  })
  root.addEventListener('pointerleave', () => { showTip(null); clearHot() })

  // Pause offscreen: skip chart work while out of view, catch up on return
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      for (const en of entries) {
        visible = en.isIntersecting
        if (visible && dirty) schedule()
      }
    }, { rootMargin: '200px 0px' }).observe(root)
  }
  new ResizeObserver(schedule).observe(root)
  html.addEventListener('langchange', (e) => {
    const next = e.detail === 'en' || e.detail === 'ko' ? e.detail : getLang()
    if (next === lang) return
    lang = next
    shell(); render()
  })

  shell()
  const wasVisible = visible
  visible = true
  render() // first paint is synchronous, even offscreen
  visible = wasVisible
  root.classList.add('is-live')
  return { state, get result() { return st } }
}
