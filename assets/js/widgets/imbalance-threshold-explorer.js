// Class weight and cut lines on imbalanced data.
// ILLUSTRATIVE ONLY: 4,000 seeded synthetic samples; negatives ~ Beta(2.2, 5), positives ~ Beta(4, 3).
// A class weight w is approximated as a prior shift: logit(s) + ln(w). Arbitrary defaults; no real data.
// Contract: mount(root, { lang }) replaces root's fallback content and returns { destroy, setLang }.
import { rng, gauss, sigmoid } from '../synth.js'
import { tip } from '../site.js'

const N = 4000
const SNAP = { none: null, F1: 1, F2: 2, 'F0.8': 0.8 }

/* ---- synthetic pools (pure) ------------------------------------------------ */
function gamma(r, a) { // Marsaglia–Tsang
  if (a < 1) return gamma(r, a + 1) * Math.pow(r(), 1 / a)
  const d = a - 1 / 3, c = 1 / Math.sqrt(9 * d)
  for (;;) {
    let x, v
    do { x = gauss(r); v = 1 + c * x } while (v <= 0)
    v = v * v * v
    const u = r()
    if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v
  }
}
const beta = (r, a, b) => { const x = gamma(r, a), y = gamma(r, b); return x / (x + y) }
let POOLS
function pools() {
  if (POOLS) return POOLS
  const r = rng(42)
  const neg = new Float64Array(N), pos = new Float64Array(N)
  for (let i = 0; i < N; i++) { neg[i] = beta(r, 2.2, 5); pos[i] = beta(r, 4, 3) }
  return (POOLS = { neg, pos })
}
const logit = (p) => Math.log(Math.max(1e-6, p) / Math.max(1e-6, 1 - p))

/** Scores for a base rate and weight: the first n·rate positives and n·(1-rate) negatives of the pools. */
export function sample(rate, w) {
  const { neg, pos } = pools()
  const np = Math.round(N * rate), nn = N - np, lw = Math.log(w)
  const sp = new Float64Array(np), sn = new Float64Array(nn)
  for (let i = 0; i < np; i++) sp[i] = sigmoid(logit(pos[i]) + lw)
  for (let i = 0; i < nn; i++) sn[i] = sigmoid(logit(neg[i]) + lw)
  return { sp, sn }
}
export function metrics({ sp, sn }, t) {
  let tp = 0, fp = 0
  for (const s of sp) if (s >= t) tp++
  for (const s of sn) if (s >= t) fp++
  const fn = sp.length - tp, tn = sn.length - fp
  const precision = tp + fp ? tp / (tp + fp) : 0, recall = sp.length ? tp / sp.length : 0
  const fb = (b) => (precision + recall ? ((1 + b * b) * precision * recall) / (b * b * precision + recall) : 0)
  return { tp, fp, fn, tn, accuracy: (tp + tn) / (sp.length + sn.length), precision, recall, f1: fb(1), f2: fb(2), f08: fb(0.8) }
}
export function bestT(S, b) {
  let best = { v: -1, t: 0.5 }
  for (let k = 5; k <= 95; k++) { const m = metrics(S, k / 100); const v = b === 1 ? m.f1 : b === 2 ? m.f2 : m.f08; if (v > best.v + 1e-9) best = { v, t: k / 100 } }
  return best.t
}

/* ---- view ---------------------------------------------------------------- */
const LL = (ko, en) => `<span lang="ko">${ko}</span><span lang="en">${en}</span>`
const pct = (v) => Math.round(v * 100) + '%'

export function mount(root, { lang = 'ko' } = {}) {
  let L = lang
  const st = { rate: 0.1, w: 3, t: 0.5, snap: 'none' }
  const uid = 'itx' + Math.random().toString(36).slice(2, 7)
  const slider = (id, ko, en, min, max, step, v, fmt) => `
    <div class="ctl itx-ctl" data-k="${id}">
      <label class="ctl-l" for="${uid}-${id}">${LL(ko, en)}</label>
      <div class="range"><span class="bubble" aria-hidden="true">${fmt(v)}</span><input type="range" id="${uid}-${id}" min="${min}" max="${max}" step="${step}" value="${v}"><div class="ticks" aria-hidden="true"><span>${fmt(min)}</span><span>${fmt(max)}</span></div></div>
    </div>`
  const fRate = (v) => pct(+v), fW = (v) => '×' + (+v).toFixed(+v % 1 ? 1 : 0), fT = (v) => (+v).toFixed(2)
  root.innerHTML = `
  <div class="itx">
    <div class="itx-top">
      <div class="itx-ctls">
        ${slider('rate', '양성(이탈) 비율', 'Positive (churn) rate', 0.02, 0.3, 0.01, st.rate, fRate)}
        ${slider('w', '양성 클래스 가중치', 'Positive-class weight', 1, 15, 0.5, st.w, fW)}
        ${slider('t', '판정 기준선', 'Decision threshold', 0.05, 0.95, 0.01, st.t, fT)}
        <div class="ctl ctl-row">
          <span class="ctl-l" id="${uid}-snap-l">${LL('기준선 맞추기', 'Snap threshold to')}</span>
          <fieldset class="seg" aria-labelledby="${uid}-snap-l">
            ${Object.keys(SNAP).map((k) => `<input type="radio" name="${uid}-snap" id="${uid}-s-${k.replace('.', '')}" value="${k}"${k === 'none' ? ' checked' : ''}><label for="${uid}-s-${k.replace('.', '')}">${k === 'none' ? LL('없음', 'None') : k}</label>`).join('')}
          </fieldset>
        </div>
      </div>
      <div class="itx-cm">
        <p class="itx-h">${LL('혼동 행렬', 'Confusion matrix')} <span class="muted mono">n = ${N.toLocaleString('en')}</span></p>
        <div class="cm">
          <span></span><span class="cm-h">${LL('예측 양성', 'Pred. positive')}</span><span class="cm-h">${LL('예측 음성', 'Pred. negative')}</span>
          <span class="cm-h cm-r">${LL('실제 양성', 'Actual positive')}</span><b class="cm-c is-tp" data-c="tp"></b><b class="cm-c is-fn" data-c="fn"></b>
          <span class="cm-h cm-r">${LL('실제 음성', 'Actual negative')}</span><b class="cm-c is-fp" data-c="fp"></b><b class="cm-c is-tn" data-c="tn"></b>
        </div>
      </div>
    </div>
    <p class="itx-insight"><span class="xi-mark" aria-hidden="true"></span><span class="itx-say"></span></p>
    <div class="itx-main">
      <figure class="itx-hist"><figcaption><span class="xc-t">${LL('점수 분포와 기준선', 'Scores and the threshold')}</span><span class="xc-s">${LL('위: 음성 · 아래: 양성 · 같은 축척', 'top: negatives · bottom: positives · same scale')}</span></figcaption><div class="itx-plot"></div></figure>
      <figure class="itx-bars"><figcaption><span class="xc-t">${LL('지표', 'Metrics')}</span><span class="xc-s">${LL('현재 기준선 기준', 'at the current threshold')}</span></figcaption><dl class="itx-m"></dl></figure>
    </div>
    <p class="sr-only" aria-live="polite"></p>
  </div>`
  const $ = (s) => root.querySelector(s)
  const inputs = { rate: $(`#${uid}-rate`), w: $(`#${uid}-w`), t: $(`#${uid}-t`) }
  const fmts = { rate: fRate, w: fW, t: fT }
  const plot = $('.itx-plot'), bars = $('.itx-m'), say = $('.itx-say'), live = $('[aria-live]')
  const seg = $('.seg')
  if (!seg.querySelector('.thumb')) seg.insertAdjacentHTML('afterbegin', '<span class="thumb" aria-hidden="true"></span>')
  const syncSeg = () => { const ins = [...seg.querySelectorAll('input')]; seg.style.setProperty('--n', ins.length); seg.style.setProperty('--i', Math.max(0, ins.findIndex((x) => x.checked))) }
  syncSeg()

  let S = sample(st.rate, st.w), lines = {}
  function recompute() { S = sample(st.rate, st.w); lines = { F2: bestT(S, 2), 'F0.8': bestT(S, 0.8), F1: bestT(S, 1) } }
  function syncRange(k) {
    const el = inputs[k], box = el.closest('.range'), f = (+el.value - +el.min) / (+el.max - +el.min)
    box.style.setProperty('--p', f * 100 + '%'); box.style.setProperty('--f', f)
    box.querySelector('.bubble').textContent = fmts[k](st[k])
    el.setAttribute('aria-valuetext', fmts[k](st[k]))
  }

  function hist(w) {
    const H = 230, m = { l: 8, r: 8, t: 26, b: 22 }, iw = w - m.l - m.r, mid = m.t + (H - m.t - m.b) / 2, half = (H - m.t - m.b) / 2 - 4
    const B = 40, cn = new Array(B).fill(0), cp = new Array(B).fill(0)
    for (const s of S.sn) cn[Math.min(B - 1, Math.floor(s * B))]++
    for (const s of S.sp) cp[Math.min(B - 1, Math.floor(s * B))]++
    const mx = Math.max(...cn, ...cp, 1), bw = iw / B, x = (v) => m.l + v * iw
    let g = ''
    for (let i = 0; i < B; i++) {
      const on = (i + 0.5) / B >= st.t
      const hn = (cn[i] / mx) * half, hp = (cp[i] / mx) * half
      g += `<g class="itx-bin" data-tip="${(i / B).toFixed(3)}–${((i + 1) / B).toFixed(3)}<br>${L === 'en' ? 'negatives' : '음성'} ${cn[i]} · ${L === 'en' ? 'positives' : '양성'} ${cp[i]}">
        <rect class="itx-n${on ? ' is-on' : ''}" x="${x(i / B) + 0.5}" y="${mid - hn - 1}" width="${Math.max(0.5, bw - 1)}" height="${hn}"/>
        <rect class="itx-p${on ? ' is-on' : ''}" x="${x(i / B) + 0.5}" y="${mid + 1}" width="${Math.max(0.5, bw - 1)}" height="${hp}"/>
        <rect class="x-hit" x="${x(i / B)}" y="${m.t}" width="${bw}" height="${H - m.t - m.b}"/></g>`
    }
    const tx = x(st.t)
    const cut = (k, cls) => { const lx = x(lines[k]); return `<line class="itx-cut ${cls}" x1="${lx}" x2="${lx}" y1="${m.t - 4}" y2="${H - m.b}"/><text class="itx-cut-t ${cls}" x="${lx}" y="${H - m.b + 14}" text-anchor="middle">${k}</text>` }
    return `<svg class="x-svg" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" role="img" aria-label="${L === 'en' ? 'Histogram of synthetic scores by class, with the threshold' : '클래스별 합성 점수 분포와 기준선'}">
      <rect class="x-flag" x="${tx}" y="${m.t}" width="${Math.max(0, m.l + iw - tx)}" height="${H - m.t - m.b}"/>
      <line class="x-axis" x1="${m.l}" x2="${m.l + iw}" y1="${mid}" y2="${mid}"/>
      ${g}
      ${cut('F2', 'is-f2')}${cut('F0.8', 'is-f08')}
      <line class="x-thr" x1="${tx}" x2="${tx}" y1="${m.t - 10}" y2="${H - m.b}"/>
      <text class="x-thr-t" x="${Math.min(m.l + iw - 4, Math.max(m.l + 4, tx))}" y="${m.t - 14}" text-anchor="${tx > m.l + iw - 60 ? 'end' : tx < m.l + 60 ? 'start' : 'middle'}">t = ${st.t.toFixed(2)}</text>
      <text class="x-tick" x="${m.l}" y="${H - m.b + 14}">0</text><text class="x-tick" x="${m.l + iw}" y="${H - m.b + 14}" text-anchor="end">1</text>
      <text class="x-lab" x="${m.l + 2}" y="${m.t + 10}">${L === 'en' ? 'negatives' : '음성'} ${S.sn.length.toLocaleString('en')}</text>
      <text class="x-lab" x="${m.l + 2}" y="${H - m.b - 6}">${L === 'en' ? 'positives' : '양성'} ${S.sp.length.toLocaleString('en')}</text>
    </svg>`
  }

  function render() {
    const c = metrics(S, st.t)
    plot.innerHTML = hist(Math.max(260, Math.floor(plot.clientWidth)))
    for (const k of ['tp', 'fn', 'fp', 'tn']) { const el = root.querySelector(`[data-c="${k}"]`); el.textContent = c[k].toLocaleString('en'); el.style.setProperty('--a', (c[k] / N).toFixed(3)) }
    const rows = [['accuracy', '정확도', 'Accuracy'], ['precision', '정밀도', 'Precision'], ['recall', '재현율', 'Recall'], ['f1', 'F1', 'F1'], ['f2', 'F2', 'F2'], ['f08', 'F0.8', 'F0.8']]
    bars.innerHTML = rows.map(([k, ko, en]) => `<div class="itx-r is-${k}"><dt>${LL(ko, en)}</dt><dd><span class="itx-bar"><i style="transform:scaleX(${c[k].toFixed(3)})"></i></span><span class="v mono">${k.startsWith('f') ? c[k].toFixed(2) : pct(c[k])}</span></dd></div>`).join('')
    // one plain-language observation
    const allNeg = 1 - st.rate
    let ko, en
    if (c.recall < 0.35 && c.accuracy >= allNeg - 0.03) { ko = `정확도는 ${pct(c.accuracy)}인데 양성의 ${pct(1 - c.recall)}를 놓칩니다. 모두 음성이라고 답해도 정확도는 ${pct(allNeg)}입니다.`; en = `Accuracy is ${pct(c.accuracy)}, yet ${pct(1 - c.recall)} of positives are missed. Answering 'negative' for everyone already scores ${pct(allNeg)}.` }
    else if (Math.abs(lines.F2 - lines['F0.8']) >= 0.05) { ko = `F2 기준선(${lines.F2.toFixed(2)})과 F0.8 기준선(${lines['F0.8'].toFixed(2)})이 다른 곳을 가리킵니다. 놓치면 안 되는 대상과 확실한 대상을 고르는 선은 같지 않습니다.`; en = `The F2 line (${lines.F2.toFixed(2)}) and the F0.8 line (${lines['F0.8'].toFixed(2)}) land in different places: the line for who must not be missed is not the line for who is certain.` }
    else { ko = `기준선 ${st.t.toFixed(2)}에서 경보 ${(c.tp + c.fp).toLocaleString('en')}건 중 ${pct(c.precision)}가 실제 양성입니다.`; en = `At ${st.t.toFixed(2)}, ${pct(c.precision)} of ${(c.tp + c.fp).toLocaleString('en')} alerts are true positives.` }
    say.innerHTML = LL(ko, en)
    return c
  }
  let timer = 0
  function announce(c) {
    clearTimeout(timer)
    timer = setTimeout(() => {
      live.textContent = L === 'en'
        ? `Rate ${pct(st.rate)}, weight ${fW(st.w)}, threshold ${st.t.toFixed(2)}: accuracy ${pct(c.accuracy)}, precision ${pct(c.precision)}, recall ${pct(c.recall)}, F1 ${c.f1.toFixed(2)}.`
        : `양성 비율 ${pct(st.rate)}, 가중치 ${fW(st.w)}, 기준선 ${st.t.toFixed(2)}: 정확도 ${pct(c.accuracy)}, 정밀도 ${pct(c.precision)}, 재현율 ${pct(c.recall)}, F1 ${c.f1.toFixed(2)}.`
    }, 450)
  }
  function applySnap() {
    if (st.snap === 'none') return
    st.t = lines[st.snap]; inputs.t.value = st.t; syncRange('t')
  }
  let raf = 0
  const update = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; announce(render()) }) }

  for (const k of ['rate', 'w']) inputs[k].addEventListener('input', () => { st[k] = +inputs[k].value; syncRange(k); recompute(); applySnap(); update() })
  inputs.t.addEventListener('input', () => {
    st.t = +inputs.t.value; syncRange('t')
    if (st.snap !== 'none') { st.snap = 'none'; seg.querySelector('input[value="none"]').checked = true; syncSeg() }
    update()
  })
  seg.addEventListener('change', (e) => { st.snap = e.target.value; syncSeg(); applySnap(); update() })

  const onMove = (e) => {
    const g = e.target.closest('[data-tip]')
    root.querySelectorAll('.itx-bin.is-hot').forEach((x) => x !== g && x.classList.remove('is-hot'))
    if (g) { g.classList.add('is-hot'); tip(g.dataset.tip, e.clientX, e.clientY) } else tip(null)
  }
  const onLeave = () => { tip(null); root.querySelectorAll('.itx-bin.is-hot').forEach((x) => x.classList.remove('is-hot')) }
  plot.addEventListener('pointermove', onMove); plot.addEventListener('pointerleave', onLeave)
  const ro = new ResizeObserver(update); ro.observe(plot)

  recompute(); for (const k of ['rate', 'w', 't']) syncRange(k); render()
  return {
    setLang(l) { L = l; update() },
    destroy() { ro.disconnect(); clearTimeout(timer); cancelAnimationFrame(raf); tip(null); root.innerHTML = '' },
  }
}
