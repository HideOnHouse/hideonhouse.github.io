// Batch vs real-time parity simulator.
// ILLUSTRATIVE ONLY: 20 seeded synthetic users, a toy logistic model and a quantile transform
// fitted on synthetic data. Unrelated to the real features, model or bug frequencies.
// Contract: mount(root, { lang }) replaces root's fallback content and returns { destroy, setLang }.
import { rng, gauss, sigmoid } from '../synth.js'

/* ------------------------------------------------------------------------ */
/* Synthetic data + toy model (pure)                                         */
/* ------------------------------------------------------------------------ */
// Six count-like features, log-normal. pn = NULL probability (overall ≈ 15%; concentrated
// in the two features that are usually missing for light users). w = toy logistic weight.
const FEATS = [
  { mu: 2.4, sd: 0.7, w: -1.4, pn: 0.04 },   // sessions, 7d
  { mu: 2.6, sd: 0.5, w: -1.12, pn: 0.04 },  // active days, 28d
  { mu: 1.0, sd: 0.9, w: -0.7, pn: 0.42 },   // purchases, 28d
  { mu: 2.3, sd: 0.6, w: 1.96, pn: 0.04 },   // days since last visit
  { mu: 3.2, sd: 0.4, w: -0.56, pn: 0.04 },  // minutes per session
  { mu: 1.4, sd: 0.9, w: -0.56, pn: 0.32 },  // social actions, 7d
]
const BIAS = 0.1
const FIXED_CUTS = [0.2, 0.4, 0.6, 0.8]
export const FLAGS = ['null_bug', 'quantile_bug', 'bucket_bug', 'date_shift']

function draw(r, f, z) { return Math.round(Math.exp(f.mu + f.sd * (0.75 * z + 0.66 * gauss(r)))) }

let MODEL
export function model() {
  if (MODEL) return MODEL
  const r = rng(7)
  // Training sample: the quantile transform and the tier percentiles are fitted on it (NULL → 0).
  const ref = []
  for (let i = 0; i < 3000; i++) { const z = gauss(r); ref.push(FEATS.map((f) => (r() < f.pn ? null : draw(r, f, z)))) }
  const sorted = FEATS.map((_, j) => ref.map((x) => x[j] ?? 0).sort((a, b) => a - b))
  const raw = FEATS.map((_, j) => ref.map((x) => x[j]).filter((v) => v != null))
  const mn = raw.map((s) => Math.min(...s)), mx = raw.map((s) => Math.max(...s))
  const rank = (s, v, le) => { let lo = 0, hi = s.length; while (lo < hi) { const m = (lo + hi) >> 1; (le ? s[m] <= v : s[m] < v) ? (lo = m + 1) : (hi = m) } return lo }
  const quant = (j, v) => (rank(sorted[j], v, 0) + rank(sorted[j], v, 1)) / 2 / sorted[j].length // mid-rank CDF
  // The 20 users: today's features, and yesterday's (for the one-day shift)
  const users = []
  for (let i = 0; i < 20; i++) {
    const z = gauss(r)
    const today = FEATS.map((f) => (r() < f.pn ? null : draw(r, f, z)))
    const prev = today.map((v, j) => (v == null ? null : j === 3 ? Math.max(0, v - 1) : Math.max(0, Math.round(v * Math.exp(0.08 * gauss(r))))))
    users.push({ id: i + 1, today, prev })
  }
  const score = (x, fl = {}) => {
    let s = BIAS
    x.forEach((v, j) => {
      let t
      if (v == null && fl.null_bug) t = 0.5 // NULL passes through; the runtime falls back to the median
      else {
        const u = v ?? 0 // training rule: fill 0
        t = fl.quantile_bug ? Math.max(0, Math.min(1, (u - mn[j]) / (mx[j] - mn[j]))) : quant(j, u)
      }
      s += FEATS[j].w * (t - 0.5) * 2
    })
    return sigmoid(s)
  }
  const rs = ref.map((x) => score(x)).sort((a, b) => a - b)
  const pcut = [1, 2, 3, 4].map((k) => rs[Math.floor((k / 5) * rs.length)])
  MODEL = { users, score, pcut, nulls: users.reduce((a, u) => a + u.today.filter((v) => v == null).length, 0) }
  return MODEL
}

const tierOf = (s, cut) => { let b = 0; while (b < 4 && s >= cut[b]) b++; return b + 1 }

export function simulate(fl) {
  const m = model()
  const ocut = fl.bucket_bug ? FIXED_CUTS : m.pcut
  const rows = m.users.map((u) => {
    const b = m.score(u.today), o = m.score(fl.date_shift ? u.prev : u.today, fl)
    const tb = tierOf(b, m.pcut), to = tierOf(o, ocut)
    return { id: u.id, b, o, d: o - b, tb, to, flip: tb !== to }
  })
  const flips = rows.filter((x) => x.flip).length
  const ad = rows.map((x) => Math.abs(x.d))
  const maxI = ad.indexOf(Math.max(...ad))
  return { rows, flips, rate: flips / rows.length, mean: ad.reduce((a, b) => a + b, 0) / rows.length, max: ad[maxI], maxRow: rows[maxI], ocut, pcut: m.pcut }
}

/* ------------------------------------------------------------------------ */
/* Copy                                                                      */
/* ------------------------------------------------------------------------ */
const S = {
  ko: {
    legend: '온라인 경로에만 넣을 차이',
    sub: '배치 경로는 학습 시 전처리 그대로입니다. 모델 가중치는 양쪽이 같습니다.',
    null_bug: '온라인: NULL 그대로 통과 (배치는 0으로 채움)',
    quantile_bug: '온라인: quantile 변환 대신 단순 min-max',
    bucket_bug: '온라인: 백분위 대신 고정 구간으로 등급',
    date_shift: '온라인: 피처가 하루 밀림',
    solo: (n) => `단독 ${n}`,
    soloSr: (n) => `(이것만 켜면 20명 중 ${n}명 뒤집힘)`,
    all: '모두 켜기', reset: '초기화',
    flip: '등급이 뒤집힌 비율', of: (n, N) => `${N}명 중 ${n}명`,
    mean: '평균 |점수 차이|', max: '최대 |점수 차이|',
    tableT: '같은 유저 · 같은 날짜 diff', tableS: '유저 20명',
    lgB: '배치', lgO: '온라인', lgCut: '배치 등급 경계', lgOCut: '온라인 경계(고정)',
    sort: '정렬', byId: '유저 순', byDiff: '뒤집힘 먼저',
    cap: '유저별 배치 점수, 온라인 점수, 차이, 등급 일치 여부',
    region: '유저별 비교 표',
    h: ['유저', '배치', '온라인', '차이', '점수 0 — 1', '등급', '상태'],
    ok: '일치', bad: '뒤집힘',
    chip: '예시 · 합성 데이터',
    caption: '설명용 예시입니다. 합성 데이터이며 실제 서비스의 값이 아닙니다. 고정 시드(7)로 만든 유저 20명, 피처 6개(로그정규, 약 15% NULL), 장난감 로지스틱 모델과 합성 데이터에 맞춘 quantile 변환입니다. NULL 통과는 학습 중앙값(변환 후 0.5)으로, 하루 밀림은 전날 값으로 근사했습니다.',
    i0: '지금은 두 경로가 같은 전처리를 씁니다. 20명 모두 점수 차이 0, 등급 일치. 위의 차이를 하나씩 켜 보세요.',
    iBucket: (n) => `점수는 소수점까지 같습니다(차이 0.00). 등급 경계만 달라도 20명 중 ${n}명의 등급이 바뀝니다. 점수만 비교하는 테스트로는 잡히지 않습니다.`,
    iQuiet: (m) => `점수는 평균 ${m} 움직였지만 경계를 넘은 유저는 없습니다. 경계 근처 유저가 들어오면 언제든 뒤집힙니다.`,
    iOne: (n, p, id, d) => `모델 가중치는 그대로인데 전처리 하나가 달라 20명 중 ${n}명(${p})의 등급이 뒤집혔습니다. 가장 큰 차이는 ${id}, ${d}.`,
    iMany: (k, n, p, sum) => `차이 ${k}개가 함께 켜져 20명 중 ${n}명(${p})이 뒤집혔습니다.${n === sum ? '' : ` 하나씩 켰을 때를 더한 ${sum}명과 다릅니다. 같은 유저에 겹치거나 서로 상쇄되기 때문입니다.`} 그래서 하나씩 고치고 매번 같은 diff를 다시 돌렸습니다.`,
    live: (k, n, p, m) => `온라인 차이 ${k}개 켜짐. 등급 뒤집힘 20명 중 ${n}명(${p}), 평균 점수 차이 ${m}.`,
    sorted: (b) => (b ? '뒤집힌 유저를 먼저, 그다음 차이가 큰 순으로 정렬했습니다.' : '유저 순으로 정렬했습니다.'),
  },
  en: {
    legend: 'Differences in the online path only',
    sub: 'The batch path keeps training-time preprocessing. Model weights are identical on both sides.',
    null_bug: 'Online: pass NULL through (batch fills 0)',
    quantile_bug: 'Online: naive min-max instead of the fitted quantile transform',
    bucket_bug: 'Online: fixed cut-offs instead of percentile tiers',
    date_shift: 'Online: features shifted by one day',
    solo: (n) => `alone ${n}`,
    soloSr: (n) => `(on its own, flips ${n} of 20)`,
    all: 'Turn all on', reset: 'Reset',
    flip: 'Tier flip rate', of: (n, N) => `${n} of ${N} users`,
    mean: 'Mean |score diff|', max: 'Max |score diff|',
    tableT: 'Same user, same day diff', tableS: '20 users',
    lgB: 'batch', lgO: 'online', lgCut: 'batch cut-offs', lgOCut: 'online cut-offs (fixed)',
    sort: 'Sort', byId: 'By user', byDiff: 'Flips first',
    cap: 'Batch score, online score, difference and tier match per user',
    region: 'Per-user comparison table',
    h: ['User', 'Batch', 'Online', 'Diff', 'Score 0 — 1', 'Tier', 'Status'],
    ok: 'match', bad: 'flipped',
    chip: 'Illustrative · synthetic data',
    caption: 'Illustrative only. Synthetic data, not values from the real service. 20 users with 6 features from a fixed seed (7), log-normal with about 15% NULL; a toy logistic model and a quantile transform fitted on the synthetic data. NULL pass-through is modelled as the training median (0.5 after the transform); the one-day shift uses the previous day’s values.',
    i0: 'Both paths use the same preprocessing right now: all 20 users have a score diff of 0 and matching tiers. Switch the differences on one at a time.',
    iBucket: (n) => `The scores are identical to the last decimal (diff 0.00). Different cut-offs alone move ${n} of 20 users to another tier. A test that compares scores only would never see it.`,
    iQuiet: (m) => `Scores moved by ${m} on average, but nobody crossed a tier boundary. Any user near a cut-off would flip.`,
    iOne: (n, p, id, d) => `The model weights are unchanged, yet one preprocessing difference flips ${n} of 20 users (${p}). Largest gap: ${id}, ${d}.`,
    iMany: (k, n, p, sum) => `With ${k} differences on, ${n} of 20 users flip (${p}).${n === sum ? '' : ` That is not the ${sum} you get by adding them up one at a time: they overlap on the same users or cancel out.`} So each was fixed on its own, with the same diff re-run every time.`,
    live: (k, n, p, m) => `${k} online difference${k === 1 ? '' : 's'} on. Tier flips: ${n} of 20 (${p}); mean score diff ${m}.`,
    sorted: (b) => (b ? 'Sorted with flipped users first, then by largest difference.' : 'Sorted by user.'),
  },
}

/* ------------------------------------------------------------------------ */
/* View                                                                      */
/* ------------------------------------------------------------------------ */
const f2 = (x) => x.toFixed(2)
const pct = (x) => Math.round(x * 100) + '%'
const sgn = (d) => (Math.abs(d) < 0.005 ? '0.00' : (d > 0 ? '+' : '−') + Math.abs(d).toFixed(2))
const uid = (id) => 'U-' + String(id).padStart(2, '0')
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
let seq = 0

function ensureCSS() {
  const href = new URL('../../css/widgets/parity-simulator.css', import.meta.url).href
  if ([...document.querySelectorAll('link[rel="stylesheet"]')].some((l) => l.href === href)) return
  const l = document.createElement('link')
  l.rel = 'stylesheet'; l.href = href
  document.head.append(l)
}

export function mount(root, { lang = 'ko' } = {}) {
  ensureCSS()
  const id = 'ps' + ++seq
  const st = { lang: lang === 'en' ? 'en' : 'ko', sort: 'id', fl: Object.fromEntries(FLAGS.map((k) => [k, false])) }
  const solo = Object.fromEntries(FLAGS.map((k) => [k, simulate({ [k]: true }).flips]))
  const m = model()

  const el = document.createElement('div')
  el.className = 'ps card'
  el.innerHTML = `
  <div class="ps-top">
    <fieldset class="ps-ctl">
      <legend class="ps-leg" data-t="legend"></legend>
      <p class="ps-sub" data-t="sub"></p>
      <div class="ps-sws">
        ${FLAGS.map((k) => `<label class="switch ps-sw"><input type="checkbox" role="switch" data-flag="${k}"><span class="track" aria-hidden="true"></span><span class="ps-sw-t"><span data-t="${k}"></span> <span class="sr-only" data-solo-sr="${k}"></span></span><span class="ps-solo mono" aria-hidden="true" data-solo="${k}"></span></label>`).join('')}
      </div>
      <div class="ps-actions">
        <button class="btn is-small" type="button" data-act="all"><span data-t="all"></span></button>
        <button class="btn is-small is-ghost" type="button" data-act="reset"><span data-t="reset"></span></button>
      </div>
    </fieldset>
    <dl class="ps-ro">
      <div class="ps-r is-main"><dt data-t="flip"></dt><dd><span class="ps-v tnum" data-ro="rate">0%</span><span class="ps-of mono" data-ro="of"></span><span class="ps-bar"><i data-bar="rate"></i></span></dd></div>
      <div class="ps-r"><dt data-t="mean"></dt><dd><span class="ps-v is-sm tnum" data-ro="mean">0.00</span><span class="ps-bar"><i data-bar="mean"></i></span></dd></div>
      <div class="ps-r"><dt data-t="max"></dt><dd><span class="ps-v is-sm tnum" data-ro="max">0.00</span><span class="ps-bar"><i data-bar="max"></i></span></dd></div>
    </dl>
  </div>
  <p class="ps-insight"><span class="ps-mark" aria-hidden="true"></span><span data-insight></span></p>
  <div class="ps-head">
    <div class="ps-head-t"><span class="ps-tt" data-t="tableT"></span><span class="ps-ts mono" data-t="tableS"></span></div>
    <div class="ps-head-r">
      <span class="ps-lg" aria-hidden="true"><span class="ps-lg-i"><i class="ps-dot is-b"></i><span data-t="lgB"></span></span><span class="ps-lg-i"><i class="ps-dot is-o"></i><span data-t="lgO"></span></span><span class="ps-lg-i"><i class="ps-cutk"></i><span data-t="lgCut"></span></span><span class="ps-lg-i is-ocut"><i class="ps-cutk is-o"></i><span data-t="lgOCut"></span></span></span>
      <fieldset class="seg is-small ps-seg" aria-labelledby="${id}-sort-l"><span class="sr-only" id="${id}-sort-l" data-t="sort"></span>
        <span class="thumb" aria-hidden="true"></span>
        <input type="radio" name="${id}-sort" id="${id}-s-id" value="id" checked><label for="${id}-s-id" data-t="byId"></label>
        <input type="radio" name="${id}-sort" id="${id}-s-d" value="diff"><label for="${id}-s-d" data-t="byDiff"></label>
      </fieldset>
    </div>
  </div>
  <div class="ps-scroll" role="region" tabindex="0" data-label="region">
    <table class="ps-table">
      <caption class="sr-only" data-t="cap"></caption>
      <thead><tr>
        <th scope="col" class="c-id" data-h="0"></th><th scope="col" class="c-n c-num" data-h="1"></th><th scope="col" class="c-n c-num" data-h="2"></th><th scope="col" class="c-n" data-h="3"></th>
        <th scope="col" class="c-db"><span data-h="4" class="sr-only"></span><span class="ps-axis" aria-hidden="true"><span>0</span><span>.5</span><span>1</span></span></th>
        <th scope="col" class="c-t" data-h="5"></th><th scope="col" class="c-s" data-h="6"></th>
      </tr></thead>
      <tbody></tbody>
    </table>
  </div>
  <div class="ps-foot"><p class="ps-cap"><span class="chip is-quiet is-mono" data-t="chip"></span> <span data-t="caption"></span></p></div>
  <p class="sr-only" id="${id}-live" aria-live="polite"></p>`

  const $ = (s) => el.querySelector(s)
  const $$ = (s) => [...el.querySelectorAll(s)]
  const tbody = $('tbody'), live = $(`#${id}-live`), scroll = $('.ps-scroll'), seg = $('.ps-seg')

  // Rows are created once and keyed by user, so sorting can animate (FLIP).
  const cutLines = (cls) => [0, 1, 2, 3].map((i) => `<i class="${cls}" data-c="${i}"></i>`).join('')
  const rowEls = new Map()
  for (const u of m.users) {
    const tr = document.createElement('tr')
    tr.innerHTML = `<th scope="row" class="c-id mono">${uid(u.id)}</th><td class="c-n c-num mono" data-c="b"></td><td class="c-n c-num mono" data-c="o"></td><td class="c-n mono" data-c="d"></td>
      <td class="c-db" aria-hidden="true"><span class="ps-db">${cutLines('ps-cut')}${cutLines('ps-ocut')}<i class="ps-gap"></i><i class="ps-dot is-b"></i><i class="ps-dot is-o"></i></span></td>
      <td class="c-t mono" data-c="t"></td><td class="c-s" data-c="s"></td>`
    rowEls.set(u.id, tr)
    tbody.append(tr)
  }

  /* ---- Text (language) ---- */
  function applyText() {
    const L = S[st.lang]
    $$('[data-t]').forEach((n) => { const v = L[n.dataset.t]; if (typeof v === 'string') n.textContent = v })
    $$('[data-h]').forEach((n) => { n.textContent = L.h[+n.dataset.h] })
    $$('[data-solo]').forEach((n) => { n.textContent = L.solo(solo[n.dataset.solo]) })
    $$('[data-solo-sr]').forEach((n) => { n.textContent = L.soloSr(solo[n.dataset.soloSr]) })
    scroll.setAttribute('aria-label', L.region)
    // Region tags, never plain "ko"/"en": site.css hides [lang="ko"|"en"] by html[data-lang]
    el.setAttribute('lang', st.lang === 'en' ? 'en-US' : 'ko-KR')
  }

  /* ---- Numbers with a short count-up (only on screen, never under reduced motion) ---- */
  let visible = true
  const shown = { rate: 0, mean: 0, max: 0 }
  let numRaf = 0
  function setNumbers(r) {
    const target = { rate: r.rate, mean: r.mean, max: r.max }
    const paint = (v) => {
      $('[data-ro="rate"]').textContent = pct(v.rate)
      $('[data-ro="mean"]').textContent = f2(v.mean)
      $('[data-ro="max"]').textContent = f2(v.max)
    }
    cancelAnimationFrame(numRaf)
    if (!visible || reduced() || document.hidden) { Object.assign(shown, target); paint(shown); return }
    const from = { ...shown }, t0 = performance.now(), dur = 420
    const tick = (now) => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3)
      for (const key in target) shown[key] = from[key] + (target[key] - from[key]) * e
      paint(shown)
      if (k < 1) numRaf = requestAnimationFrame(tick)
    }
    numRaf = requestAnimationFrame(tick)
  }

  /* ---- Render ---- */
  let res
  function render() {
    res = simulate(st.fl)
    const L = S[st.lang]
    $('[data-ro="of"]').textContent = L.of(res.flips, res.rows.length)
    $('[data-bar="rate"]').style.transform = `scaleX(${res.rate})`
    $('[data-bar="mean"]').style.transform = `scaleX(${Math.min(1, res.mean / 0.5)})`
    $('[data-bar="max"]').style.transform = `scaleX(${Math.min(1, res.max / 0.5)})`
    setNumbers(res)
    el.classList.toggle('has-flips', res.flips > 0)

    for (const r of res.rows) {
      const tr = rowEls.get(r.id)
      tr.classList.toggle('is-flip', r.flip)
      tr.querySelector('[data-c="b"]').textContent = f2(r.b)
      tr.querySelector('[data-c="o"]').textContent = f2(r.o)
      const dc = tr.querySelector('[data-c="d"]')
      dc.textContent = sgn(r.d)
      dc.classList.toggle('is-zero', Math.abs(r.d) < 0.005)
      tr.querySelector('[data-c="t"]').innerHTML = r.flip
        ? `<span class="ps-tb">T${r.tb}</span><span class="ps-arr" aria-hidden="true">→</span><span class="sr-only"> → </span><b class="ps-to">T${r.to}</b>`
        : `<span class="ps-tb">T${r.tb}</span>`
      tr.querySelector('[data-c="s"]').innerHTML = r.flip
        ? `<span class="ps-st is-bad"><i aria-hidden="true">≠</i><span class="ps-st-t">${L.bad}</span></span>`
        : `<span class="ps-st"><i aria-hidden="true">=</i><span class="ps-st-t">${L.ok}</span></span>`
      const db = tr.querySelector('.ps-db')
      const lo = Math.min(r.b, r.o), hi = Math.max(r.b, r.o)
      db.querySelector('.ps-dot.is-b').style.left = r.b * 100 + '%'
      db.querySelector('.ps-dot.is-o').style.left = r.o * 100 + '%'
      const gap = db.querySelector('.ps-gap')
      gap.style.left = lo * 100 + '%'; gap.style.width = (hi - lo) * 100 + '%'
      db.querySelectorAll('.ps-cut').forEach((c, i) => { c.style.left = res.pcut[i] * 100 + '%' })
      db.querySelectorAll('.ps-ocut').forEach((c, i) => { c.style.left = res.ocut[i] * 100 + '%' })
    }
    order()
    $('[data-insight]').textContent = insight()
  }

  function insight() {
    const L = S[st.lang]
    const on = FLAGS.filter((k) => st.fl[k])
    if (!on.length) return L.i0
    if (res.mean < 0.0005) return L.iBucket(res.flips)
    if (!res.flips) return L.iQuiet(f2(res.mean))
    if (on.length === 1) return L.iOne(res.flips, pct(res.rate), uid(res.maxRow.id), sgn(res.maxRow.d))
    return L.iMany(on.length, res.flips, pct(res.rate), on.reduce((a, k) => a + solo[k], 0))
  }

  /* ---- Sorting with FLIP ---- */
  function order() {
    const rows = res.rows.slice()
    if (st.sort === 'diff') rows.sort((a, b) => (b.flip - a.flip) || (Math.abs(b.d) - Math.abs(a.d)) || (a.id - b.id))
    const want = rows.map((r) => r.id)
    const cur = [...tbody.children].map((tr) => +tr.firstElementChild.textContent.slice(2))
    want.forEach((uidN, i) => rowEls.get(uidN).style.setProperty('--r', i))
    if (want.join() === cur.join()) return
    const animate = visible && !reduced() && !document.hidden
    const before = animate ? new Map(want.map((k) => [k, rowEls.get(k).getBoundingClientRect().top])) : null
    for (const k of want) tbody.append(rowEls.get(k))
    if (!animate) return
    for (const k of want) {
      const tr = rowEls.get(k), dy = before.get(k) - tr.getBoundingClientRect().top
      if (!dy) continue
      tr.style.transition = 'none'; tr.style.transform = `translateY(${dy}px)`
    }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      for (const k of want) { const tr = rowEls.get(k); tr.style.transition = ''; tr.style.transform = '' }
    }))
  }

  /* ---- Live region: announce once input settles ---- */
  let liveTimer = 0
  function announce(extra = '') {
    clearTimeout(liveTimer)
    liveTimer = setTimeout(() => {
      const L = S[st.lang], k = FLAGS.filter((f) => st.fl[f]).length
      live.textContent = (extra ? extra + ' ' : '') + L.live(k, res.flips, pct(res.rate), f2(res.mean))
    }, 450)
  }

  /* ---- Controls ---- */
  const boxes = $$('input[data-flag]')
  boxes.forEach((b) => b.addEventListener('change', () => { st.fl[b.dataset.flag] = b.checked; render(); announce() }))
  function setAll(v) { boxes.forEach((b) => { b.checked = v; st.fl[b.dataset.flag] = v }); render(); announce() }
  $('[data-act="all"]').addEventListener('click', () => setAll(true))
  $('[data-act="reset"]').addEventListener('click', () => {
    setAll(false)
    const r0 = $(`#${id}-s-id`); if (!r0.checked) { r0.checked = true; st.sort = 'id'; syncSeg(); order() }
  })
  function syncSeg() {
    const inputs = [...seg.querySelectorAll('input')]
    seg.style.setProperty('--n', inputs.length)
    seg.style.setProperty('--i', Math.max(0, inputs.findIndex((x) => x.checked)))
  }
  seg.addEventListener('change', (e) => {
    if (!e.target.checked) return
    st.sort = e.target.value; syncSeg(); order()
    announce(S[st.lang].sorted(st.sort === 'diff'))
  })

  /* ---- Pause motion offscreen / in background tabs ---- */
  const io = new IntersectionObserver((es) => { for (const e of es) { visible = e.isIntersecting; el.classList.toggle('is-paused', !visible) } })
  io.observe(el)
  const onVis = () => el.classList.toggle('is-hidden', document.hidden)
  document.addEventListener('visibilitychange', onVis)

  /* ---- Language: site.js dispatches `langchange` on <html> (detail = 'ko' | 'en'), not bubbling.
     Capture on document catches that and a dispatch on document with detail { lang }. ---- */
  function setLang(l) {
    const next = l === 'en' ? 'en' : 'ko'
    if (next === st.lang) return
    st.lang = next; applyText(); render()
  }
  const onLang = (e) => setLang((e.detail && e.detail.lang) || e.detail || document.documentElement.dataset.lang)
  document.addEventListener('langchange', onLang, true)

  applyText()
  syncSeg()
  root.replaceChildren(el)
  root.classList.add('is-live')
  render()

  return {
    setLang,
    destroy() {
      io.disconnect(); clearTimeout(liveTimer); cancelAnimationFrame(numRaf)
      document.removeEventListener('langchange', onLang, true)
      document.removeEventListener('visibilitychange', onVis)
    },
  }
}
