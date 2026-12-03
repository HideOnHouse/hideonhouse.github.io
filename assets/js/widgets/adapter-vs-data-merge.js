// Widget: merge the adapters, or merge the data? A 2D toy latent space.
// ILLUSTRATIVE ONLY: seeded synthetic geometry, not any real model's weights or latent space.
import { rng, gauss } from '../synth.js'
import { tip, syncSeg } from '../site.js'

/* ==========================================================================
   Model (pure): three task directions, base queries near the origin, regions
   ========================================================================== */
const SEED = 3
const N = 90            // test queries per task
const BLOB_N = 70       // region texture samples per task
const BLOB_SD = 0.35
const EPS = 0.28        // how far the base model alone moves a query toward its task
const QSD = 0.07        // spread of base queries
const R = 1.3           // region centres sit at this radius
const R0 = 0.5         // inside this disc the answer is "no task" (base-model territory)
const VIEW = { x0: -1.95, x1: 1.95, y0: -0.8, y1: 2.05 }
const TASKS = ['A', 'B', 'C']

function buildModel() {
  const r = rng(SEED), deg = Math.PI / 180
  const th0 = (-10 + (r() - 0.5) * 10) * deg
  const th = [th0, th0 + (100 + (r() - 0.5) * 10) * deg, th0 + (148 + (r() - 0.5) * 10) * deg]
  const u = th.map((t) => [Math.cos(t), Math.sin(t)])
  const C = u.map((v) => [R * v[0], R * v[1]])
  const Q = u.map((v) => Array.from({ length: N }, () => [EPS * v[0] + QSD * gauss(r), EPS * v[1] + QSD * gauss(r)]))
  const blobs = C.map((c) => Array.from({ length: BLOB_N }, () => [c[0] + BLOB_SD * gauss(r), c[1] + BLOB_SD * gauss(r)]))
  const D = u.map((v) => [(R - EPS) * v[0], (R - EPS) * v[1]]) // adapter j alone at size 1 carries a task-j query to its region
  // Joint training: one affine map (least squares) from every base query to its own task's centre
  const rows = []
  Q.forEach((qs, k) => qs.forEach((p) => rows.push([p[0], p[1], 1, k])))
  const XtX = [0, 1, 2].map((i) => [0, 1, 2].map((j) => rows.reduce((s, x) => s + x[i] * x[j], 0)))
  const M = [0, 1].map((o) => solve3(XtX, [0, 1, 2].map((i) => rows.reduce((s, x) => s + x[i] * C[x[3]][o], 0))))
  return { th, u, C, Q, blobs, D, M }
}

function solve3(A, v) {
  const a = A.map((row, i) => [...row, v[i]])
  for (let i = 0; i < 3; i++) {
    let m = i
    for (let j = i + 1; j < 3; j++) if (Math.abs(a[j][i]) > Math.abs(a[m][i])) m = j
    ;[a[i], a[m]] = [a[m], a[i]]
    for (let j = 0; j < 3; j++) if (j !== i) { const f = a[j][i] / a[i][i]; for (let c = i; c < 4; c++) a[j][c] -= f * a[i][c] }
  }
  return a.map((row, i) => row[3] / row[i])
}

/** Region a point lands in: 0..2, or -1 for "no task" (inside the base disc). Regions are angular sectors. */
function land(md, p) {
  if (Math.hypot(p[0], p[1]) < R0) return -1
  let best = -1, bd = Infinity
  md.C.forEach((c, k) => { const d = Math.hypot(p[0] - c[0], p[1] - c[1]); if (d < bd) { bd = d; best = k } })
  return best
}

function shiftOf(md, w, s) {
  const sh = [0, 0]
  w.forEach((wj, j) => { sh[0] += s * wj * md.D[j][0]; sh[1] += s * wj * md.D[j][1] })
  return sh
}

/** Where each query of task k ends up under the current merge. */
function outputs(md, st, k) {
  if (st.mode === 'joint') {
    const lam = Math.min(1, st.s), M = md.M
    return md.Q[k].map((p) => {
      const f = [M[0][0] * p[0] + M[0][1] * p[1] + M[0][2], M[1][0] * p[0] + M[1][1] * p[1] + M[1][2]]
      return [p[0] + lam * (f[0] - p[0]), p[1] + lam * (f[1] - p[1])]
    })
  }
  const sh = shiftOf(md, st.w, st.s)
  return md.Q[k].map((p) => [p[0] + sh[0], p[1] + sh[1]])
}

function stats(md, st, k) {
  const out = outputs(md, st, k)
  const where = out.map((p) => land(md, p))
  const by = [0, 0, 0], n = where.length
  let none = 0
  for (const l of where) l < 0 ? none++ : by[l]++
  const hit = by[k] / n
  const leakTo = by.map((c, j) => (j === k ? 0 : c / n))
  return { out, where, hit, none: none / n, leak: leakTo.reduce((a, b) => a + b, 0), leakTo }
}

function allStats(md, st) {
  const per = TASKS.map((_, k) => stats(md, st, k))
  return { per, avg: per.reduce((a, b) => a + b.hit, 0) / 3 }
}

/** Best weights for all three tasks at a given size (grid on the slider step). */
function bestWeights(md, s) {
  let best = { v: -1, w: [0.33, 0.33, 0.33] }
  const g = 20
  for (let a = 0; a <= g; a++) for (let b = 0; b <= g; b++) for (let c = 0; c <= g; c++) {
    const w = [a / g, b / g, c / g]
    const sh = shiftOf(md, w, s)
    let v = 0
    for (let k = 0; k < 3; k++) for (const p of md.Q[k]) if (land(md, [p[0] + sh[0], p[1] + sh[1]]) === k) v++
    const tot = a + b + c
    if (v > best.v || (v === best.v && tot < best.tot)) best = { v, w, tot }
  }
  return { w: best.w, avg: best.v / (3 * N) }
}

/* ==========================================================================
   Strings
   ========================================================================== */
const pct = (x) => Math.round(x * 100) + '%'
const f2 = (x) => x.toFixed(2)
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

const STR = {
  ko: {
    mode: '병합 방식', sum: '어댑터 가중합', joint: '공동 학습',
    query: '테스트 질의', task: (k) => `태스크 ${k}`,
    scale: '기본 모델 대비 어댑터 크기', weights: '어댑터 가중치', wLabel: (k) => `어댑터 ${k} 가중치`,
    jointNote: '공동 학습은 세 태스크의 데이터를 합쳐 어댑터 하나를 학습하므로 나눌 가중치가 없습니다.',
    best: '세 태스크에 최선인 가중치', reset: '초기화',
    hit: '정답 영역 도착', leak: '다른 태스크 영역', none: '어느 영역에도 못 미침', avg: '세 태스크 평균 적중',
    plotT: '잠재 공간 (장난감)', plotS: (k) => `점 = 태스크 ${k} 질의 ${N}개`,
    plotAria: (k, m) => `2차원 장난감 잠재 공간. ${m}, 태스크 ${k} 질의가 도착한 위치`,
    barsT: '태스크별 적중', barsS: '막대 = 현재 방식 · 눈금 = 다른 방식',
    barsAria: '태스크별 정답 영역 도착 비율',
    cmpT: '세 태스크 평균 적중', cmpSum: '가중합 · 지금 가중치', cmpBest: '가중합 · 가장 좋은 가중치', cmpJoint: '공동 학습 · 어댑터 1개',
    base: '기본 모델', baseZone: '태스크 없음', region: (k) => `태스크 ${k}`,
    adapter: (k) => `어댑터 ${k}`, sumVec: '합', jointVec: '어댑터 1개',
    pause: '움직임 일시정지', play: '움직임 재생',
    lgHit: '정답 영역', lgLeak: '다른 태스크 영역', lgNone: '못 미침',
    chip: '예시 · 합성 데이터',
    cap: `개념을 보여주는 장난감 예시입니다. 실제 모델의 잠재 공간이 아닙니다. 고정 시드(3), 태스크당 질의 ${N}개. 가중합은 어댑터 벡터의 합으로, 공동 학습은 세 태스크를 함께 맞춘 하나의 선형 변환(최소제곱)으로 그렸습니다.`,
    table: '표로 보기', tTask: '질의', tHit: '정답 영역', tLeak: '다른 영역', tNone: '못 미침', tOther: (m) => `${m}일 때 정답`,
    tipRegion: (k, n) => `<span class=k>영역</span> <b>태스크 ${k}</b><br>여기 도착한 질의 <b>${n}</b>개`,
    tipAdapter: (k, w, len) => `<span class=k>어댑터 ${k}</span><br>가중치 <b>${w}</b> · 길이 <b>${len}</b>`,
    tipSum: (len) => `<span class=k>더한 결과</span><br>모든 질의에 같은 벡터 · 길이 <b>${len}</b>`,
    tipBar: (k, a, b, ma, mb) => `<span class=k>태스크 ${k}</span><br>${ma} <b>${a}</b> · ${mb} <b>${b}</b>`,
    live: (st, s, k) => `${st.mode === 'sum' ? '어댑터 가중합' : '공동 학습'}, 크기 ×${st.s.toFixed(1)}${st.mode === 'sum' ? `, 가중치 ${st.w.map(f2).join(' / ')}` : ''}. 태스크 ${k} 질의: 정답 영역 ${pct(s.hit)}, 다른 태스크 영역 ${pct(s.leak)}, 못 미침 ${pct(s.none)}. 세 태스크 평균 적중 ${pct(s.avg)}.`,
  },
  en: {
    mode: 'Merge method', sum: 'Adapter sum', joint: 'Joint training',
    query: 'Test query', task: (k) => `Task ${k}`,
    scale: 'Adapter size relative to the base', weights: 'Adapter weights', wLabel: (k) => `Adapter ${k} weight`,
    jointNote: 'Joint training merges the three tasks’ data and trains one adapter, so there are no weights to split.',
    best: 'Best weights for all three', reset: 'Reset',
    hit: 'Lands in its own region', leak: 'Lands in another task’s', none: 'Reaches no region', avg: 'Average hit, all three tasks',
    plotT: 'Latent space (toy)', plotS: (k) => `dots = ${N} task-${k} queries`,
    plotAria: (k, m) => `2D toy latent space. ${m}: where task-${k} queries land`,
    barsT: 'Hit rate per task', barsS: 'bar = current method · tick = the other',
    barsAria: 'Share of queries landing in their own region, per task',
    cmpT: 'Average hit, all three tasks', cmpSum: 'Adapter sum · these weights', cmpBest: 'Adapter sum · best weights', cmpJoint: 'Joint training · one adapter',
    base: 'Base model', baseZone: 'no task', region: (k) => `Task ${k}`,
    adapter: (k) => `Adapter ${k}`, sumVec: 'sum', jointVec: 'one adapter',
    pause: 'Pause motion', play: 'Play motion',
    lgHit: 'own region', lgLeak: 'another task’s region', lgNone: 'no region',
    chip: 'Illustrative · synthetic data',
    cap: `A conceptual toy for illustration. Not a real model’s latent space. Fixed seed (3), ${N} queries per task. Adapter sum is drawn as a vector sum; joint training as one linear map fitted to all three tasks at once (least squares).`,
    table: 'View as table', tTask: 'Query', tHit: 'Own region', tLeak: 'Other region', tNone: 'No region', tOther: (m) => `Own region with ${m.toLowerCase()}`,
    tipRegion: (k, n) => `<span class=k>Region</span> <b>Task ${k}</b><br>queries landing here <b>${n}</b>`,
    tipAdapter: (k, w, len) => `<span class=k>Adapter ${k}</span><br>weight <b>${w}</b> · length <b>${len}</b>`,
    tipSum: (len) => `<span class=k>The sum</span><br>same vector for every query · length <b>${len}</b>`,
    tipBar: (k, a, b, ma, mb) => `<span class=k>Task ${k}</span><br>${ma} <b>${a}</b> · ${mb} <b>${b}</b>`,
    live: (st, s, k) => `${st.mode === 'sum' ? 'Adapter sum' : 'Joint training'}, size ×${st.s.toFixed(1)}${st.mode === 'sum' ? `, weights ${st.w.map(f2).join(' / ')}` : ''}. Task-${k} queries: own region ${pct(s.hit)}, another task’s region ${pct(s.leak)}, no region ${pct(s.none)}. Average hit across the three tasks ${pct(s.avg)}.`,
  },
}

function insight(md, st, cur, S, lang) {
  const k = st.q, K = TASKS[k], s = cur.per[k]
  const en = lang === 'en'
  if (st.mode === 'joint') {
    if (s.hit < 0.6)
      return en
        ? `At ×${st.s.toFixed(1)} the single adapter is too small to carry queries out of the base model’s territory: ${pct(s.none)} reach no region. Joint training still needs enough capacity.`
        : `×${st.s.toFixed(1)}에서는 어댑터 하나가 너무 작아 질의를 기본 모델 근처에서 꺼내지 못합니다: ${pct(s.none)}가 어느 영역에도 닿지 못합니다. 공동 학습도 크기는 충분해야 합니다.`
    return en
      ? `One adapter trained on the merged data moves each query toward its own task, so the three regions stay apart: ${pct(cur.avg)} average hit across all three tasks.`
      : `합친 데이터로 학습한 어댑터 하나가 질의마다 제 태스크 쪽으로 옮기므로 세 영역이 분리된 채 유지됩니다: 세 태스크 평균 적중 ${pct(cur.avg)}.`
  }
  // adapter sum
  if (s.leak >= 0.4) {
    const j = s.leakTo.indexOf(Math.max(...s.leakTo)), J = TASKS[j]
    return en
      ? `${pct(s.leak)} of task-${K} queries land in another task’s region (mostly task ${J}). The sum adds the same vector to every query, and the larger the adapters, the harder the other adapters’ share pulls.`
      : `태스크 ${K} 질의의 ${pct(s.leak)}가 다른 태스크 영역에 떨어집니다(주로 태스크 ${J}). 가중합은 모든 질의에 같은 벡터를 더하므로, 어댑터가 클수록 다른 어댑터의 몫이 질의를 더 세게 끌고 갑니다.`
  }
  if (s.none >= 0.5)
    return en
      ? `${pct(s.none)} of task-${K} queries reach no region: split across the weights, each adapter is too weak to carry its query there.`
      : `태스크 ${K} 질의의 ${pct(s.none)}가 어느 영역에도 닿지 못합니다. 가중치로 나뉜 만큼 각 어댑터가 약해져 질의를 끝까지 옮기지 못합니다.`
  if (s.hit >= 0.7 && cur.avg < 0.8)
    return en
      ? `Task ${K} works here, yet the average hit across all three tasks is ${pct(cur.avg)}. Because the sum is the same for every query, fixing one task pushes another out.`
      : `태스크 ${K}는 맞지만 세 태스크 평균 적중은 ${pct(cur.avg)}입니다. 더한 벡터가 모든 질의에 같으니 한 태스크를 맞추면 다른 태스크가 밀려납니다.`
  return en
    ? `Try the weights: some mixes fix one task, but in this toy no mix of the three adapters gets every task right at once.`
    : `가중치를 바꿔 보세요. 한 태스크를 맞추는 조합은 있어도, 이 예시에서 세 태스크를 한꺼번에 맞추는 조합은 없습니다.`
}

/* ==========================================================================
   SVG renderers (strings). Colours come from classes in the widget CSS.
   ========================================================================== */
function geom(w) {
  const pad = 8
  const k = (w - pad * 2) / (VIEW.x1 - VIEW.x0)
  const h = Math.round(k * (VIEW.y1 - VIEW.y0) + pad * 2)
  const X = (x) => pad + (x - VIEW.x0) * k
  const Y = (y) => pad + (VIEW.y1 - y) * k
  return { w, h, k, X, Y, pad }
}

/** Radial clamp toward the origin: regions are sectors, so the region is preserved. */
function clampView(p) {
  const m = 0.06
  let f = 1
  if (p[0] > VIEW.x1 - m) f = Math.min(f, (VIEW.x1 - m) / p[0])
  if (p[0] < VIEW.x0 + m) f = Math.min(f, (VIEW.x0 + m) / p[0])
  if (p[1] > VIEW.y1 - m) f = Math.min(f, (VIEW.y1 - m) / p[1])
  if (p[1] < VIEW.y0 + m) f = Math.min(f, (VIEW.y0 + m) / p[1])
  return f < 1 ? [p[0] * f, p[1] * f, true] : p
}

/** Sector polygon of region k, clipped to the view: half-planes closer to C[k] than to the others. */
function sector(md, k) {
  let poly = [[VIEW.x0, VIEW.y0], [VIEW.x1, VIEW.y0], [VIEW.x1, VIEW.y1], [VIEW.x0, VIEW.y1]]
  const ck = md.C[k]
  for (let j = 0; j < 3; j++) {
    if (j === k) continue
    const cj = md.C[j]
    const n = [cj[0] - ck[0], cj[1] - ck[1]] // inside if n·p <= n·mid
    const c = n[0] * (ck[0] + cj[0]) / 2 + n[1] * (ck[1] + cj[1]) / 2
    const inside = (p) => n[0] * p[0] + n[1] * p[1] <= c + 1e-9
    const out = []
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length]
      const ia = inside(a), ib = inside(b)
      if (ia) out.push(a)
      if (ia !== ib) {
        const da = n[0] * a[0] + n[1] * a[1] - c, db = n[0] * b[0] + n[1] * b[1] - c
        const t = da / (da - db)
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
      }
    }
    poly = out
  }
  return poly
}

function arrow(x1, y1, x2, y2, cls, head = 7, attrs = '') {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy)
  if (len < 2) return ''
  const ux = dx / len, uy = dy / len
  const hb = Math.min(head, len * 0.6)
  const bx = x2 - ux * hb, by = y2 - uy * hb
  const px = -uy * hb * 0.5, py = ux * hb * 0.5
  return `<g class="${cls}" ${attrs}><line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}"/><path d="M${x2.toFixed(1)} ${y2.toFixed(1)}L${(bx + px).toFixed(1)} ${(by + py).toFixed(1)}L${(bx - px).toFixed(1)} ${(by - py).toFixed(1)}Z"/></g>`
}

function staticSVG(md, st, cur, G, S) {
  const { X, Y, k: sc } = G
  const q = st.q
  const s = cur.per[q]
  const counts = [0, 0, 0]
  s.where.forEach((l) => { if (l >= 0) counts[l]++ })
  let o = ''
  // regions: sectors (what is counted), with a blob of training-like samples as texture
  for (let r = 0; r < 3; r++) {
    const poly = sector(md, r)
    o += `<g class="avm-reg ${r === q ? 'is-target' : ''}" data-tip="${esc(S.tipRegion(TASKS[r], counts[r]))}"><path class="avm-sector" d="${poly.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('')}Z"/>`
    o += md.blobs[r].filter((p) => p[0] > VIEW.x0 + 0.03 && p[0] < VIEW.x1 - 0.03 && p[1] > VIEW.y0 + 0.03 && p[1] < VIEW.y1 - 0.03).map((p) => `<circle class="avm-blob" cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="1.6"/>`).join('')
    o += `</g>`
  }
  // sector boundaries (rays from the disc edge)
  for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) {
    const ca = md.C[a], cb = md.C[b]
    const mid = [(ca[0] + cb[0]) / 2, (ca[1] + cb[1]) / 2], ml = Math.hypot(mid[0], mid[1])
    if (ml < 1e-6) continue
    const d = [mid[0] / ml, mid[1] / ml]
    // only draw if the bisector actually separates a and b from the third centre
    const c3 = md.C[3 - a - b]
    const dc = (p) => Math.hypot(p[0] - ca[0], p[1] - ca[1])
    const far = [d[0] * 5, d[1] * 5]
    if (Math.hypot(far[0] - c3[0], far[1] - c3[1]) < dc(far)) continue
    const end = clampView([d[0] * 6, d[1] * 6])
    o += `<line class="avm-bound" x1="${X(d[0] * R0).toFixed(1)}" y1="${Y(d[1] * R0).toFixed(1)}" x2="${X(end[0]).toFixed(1)}" y2="${Y(end[1]).toFixed(1)}"/>`
  }
  // base disc: "no task"
  o += `<circle class="avm-disc" cx="${X(0)}" cy="${Y(0)}" r="${(R0 * sc).toFixed(1)}"/>`
  o += `<text class="avm-disc-t" x="${X(0)}" y="${(Y(0) + R0 * sc - 7).toFixed(1)}" text-anchor="middle">${S.baseZone}</text>`
  // region labels
  for (let r = 0; r < 3; r++) {
    const u = md.u[r], lp = clampView([u[0] * (R + 0.5), u[1] * (R + 0.5)])
    const lx = Math.min(G.w - G.pad - 26, Math.max(G.pad + 26, X(lp[0]))), ly = Math.min(G.h - G.pad - 8, Math.max(G.pad + 14, Y(lp[1]) + 4))
    o += `<text class="avm-reg-t ${r === q ? 'is-target' : ''}" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle">${S.region(TASKS[r])}</text>`
  }
  // adapters
  const O = [X(0), Y(0)]
  if (st.mode === 'sum') {
    let acc = [0, 0], chain1 = null
    for (let j = 0; j < 3; j++) {
      const v = [st.s * st.w[j] * md.D[j][0], st.s * st.w[j] * md.D[j][1]]
      // tip-to-tail so the sum reads as a path
      const a = clampView(acc), b = clampView([acc[0] + v[0], acc[1] + v[1]])
      const len = Math.hypot(v[0], v[1])
      o += arrow(X(a[0]), Y(a[1]), X(b[0]), Y(b[1]), 'avm-ad', 6, `data-tip="${esc(S.tipAdapter(TASKS[j], f2(st.w[j]), len.toFixed(2)))}"`)
      if (len * sc > 30) {
        const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], nrm = [-(b[1] - a[1]), b[0] - a[0]], nl = Math.hypot(nrm[0], nrm[1]) || 1
        o += `<text class="avm-ad-t" x="${(X(m[0]) + (nrm[0] / nl) * 10).toFixed(1)}" y="${(Y(m[1]) - (nrm[1] / nl) * 10 + 3).toFixed(1)}" text-anchor="middle">${TASKS[j]}</text>`
      }
      acc = [acc[0] + v[0], acc[1] + v[1]]
      if (j === 1) chain1 = acc.slice()
    }
    const e = clampView(acc), len = Math.hypot(acc[0], acc[1])
    o += arrow(O[0], O[1], X(e[0]), Y(e[1]), 'avm-sum', 9, `data-tip="${esc(S.tipSum(len.toFixed(2)))}"`)
    if (len * sc > 26) {
      // label beside the middle of the sum arrow, on the side away from the adapter chain
      const mx = (O[0] + X(e[0])) / 2, my = (O[1] + Y(e[1])) / 2, dx = X(e[0]) - O[0], dy = Y(e[1]) - O[1], dl = Math.hypot(dx, dy)
      const c1 = clampView(chain1), tx = X(c1[0]) - mx, ty = Y(c1[1]) - my
      let nx = -dy / dl, ny = dx / dl
      if (nx * tx + ny * ty > 0) { nx = -nx; ny = -ny }
      o += `<text class="avm-sum-t" x="${(mx + nx * 13).toFixed(1)}" y="${(my + ny * 13 + 4).toFixed(1)}" text-anchor="middle">${S.sumVec}</text>`
    }
  } else {
    // one adapter, a different move per task: centroid of base queries → centroid of outputs
    for (let r = 0; r < 3; r++) {
      const outs = outputs(md, st, r), qs = md.Q[r]
      const a = qs.reduce((m, p) => [m[0] + p[0] / N, m[1] + p[1] / N], [0, 0])
      const b = outs.reduce((m, p) => [m[0] + p[0] / N, m[1] + p[1] / N], [0, 0])
      const bb = clampView(b)
      o += arrow(X(a[0]), Y(a[1]), X(bb[0]), Y(bb[1]), `avm-jt ${r === q ? 'is-q' : ''}`, 7)
    }
  }
  o += `<circle class="avm-origin" cx="${O[0]}" cy="${O[1]}" r="3.5"/>`
  o += `<text class="avm-origin-t" x="${O[0] - 7}" y="${O[1] + 15}" text-anchor="end">${S.base}</text>`
  return o
}

const SHAPES = {
  hit: '<circle r="3.4"/>',
  leak: '<path d="M0 -4.6L4.6 0L0 4.6L-4.6 0Z"/>',
  none: '<circle r="3"/>',
}
const outcome = (l, k) => (l === k ? 'hit' : l < 0 ? 'none' : 'leak')

function barsSVG(md, st, cur, other, w, S) {
  const rowH = 46, top = 6, h = top + rowH * 3 + 18
  const lab = 54, rpad = 44
  const pw = Math.max(60, w - lab - rpad)
  const X = (v) => lab + v * pw
  const mCur = st.mode === 'sum' ? S.sum : S.joint, mOth = st.mode === 'sum' ? S.joint : S.sum
  let o = `<svg class="avm-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(S.barsAria)}">`
  for (const g of [0, 0.5, 1]) o += `<line class="avm-grid" x1="${X(g)}" x2="${X(g)}" y1="${top}" y2="${top + rowH * 3}"/><text class="avm-tick" x="${X(g)}" y="${h - 4}" text-anchor="${g === 0 ? 'start' : g === 1 ? 'end' : 'middle'}">${pct(g)}</text>`
  TASKS.forEach((K, r) => {
    const y = top + r * rowH + 12, a = cur.per[r].hit, b = other.per[r].hit
    const tipTxt = S.tipBar(K, pct(a), pct(b), mCur, mOth)
    o += `<g class="avm-row ${r === st.q ? 'is-q' : ''}" data-tip="${esc(tipTxt)}"><rect class="avm-hit" x="0" y="${y - 12}" width="${w}" height="${rowH}"/>`
    o += `<text class="avm-row-t" x="0" y="${y + 9}">${S.task(K)}</text>`
    o += `<rect class="avm-track" x="${X(0)}" y="${y}" width="${pw}" height="12" rx="2"/>`
    o += `<rect class="avm-bar ${st.mode}" x="${X(0)}" y="${y}" width="${Math.max(a > 0 ? 2 : 0, a * pw).toFixed(1)}" height="12" rx="2"/>`
    o += `<line class="avm-other" x1="${X(b).toFixed(1)}" x2="${X(b).toFixed(1)}" y1="${y - 4}" y2="${y + 16}"/>`
    o += `<text class="avm-val" x="${w}" y="${y + 10}" text-anchor="end">${pct(a)}</text></g>`
  })
  return o + `</svg>`
}

function tableHTML(st, cur, other, S) {
  const mOth = st.mode === 'sum' ? S.joint : S.sum
  const head = `<tr><th scope="col">${S.tTask}</th><th scope="col">${S.tHit}</th><th scope="col">${S.tLeak}</th><th scope="col">${S.tNone}</th><th scope="col">${S.tOther(mOth)}</th></tr>`
  const body = cur.per.map((p, r) => `<tr><th scope="row">${S.task(TASKS[r])}</th><td>${pct(p.hit)}</td><td>${pct(p.leak)}</td><td>${pct(p.none)}</td><td>${pct(other.per[r].hit)}</td></tr>`).join('')
  return `<table class="avm-table"><thead>${head}</thead><tbody>${body}</tbody></table>`
}

/* ==========================================================================
   Mount
   ========================================================================== */
let uidN = 0
const DEFAULTS = { mode: 'sum', w: [0.33, 0.33, 0.33], s: 1.2, q: 0 }

function ensureCSS() {
  const href = new URL('../../css/widgets/adapter-vs-data-merge.css', import.meta.url).href
  if (![...document.querySelectorAll('link[rel="stylesheet"]')].some((l) => l.href === href)) {
    const l = document.createElement('link')
    l.rel = 'stylesheet'; l.href = href
    document.head.append(l)
  }
}

const icon = {
  pause: '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="4" y="3" width="2.6" height="10" rx="1"/><rect x="9.4" y="3" width="2.6" height="10" rx="1"/></svg>',
  play: '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M5 3.2v9.6a.6.6 0 0 0 .9.5l7.6-4.8a.6.6 0 0 0 0-1L5.9 2.7a.6.6 0 0 0-.9.5Z"/></svg>',
}

export function mount(root, { lang = 'ko' } = {}) {
  ensureCSS()
  const md = buildModel()
  const id = 'avm' + ++uidN
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  const state = { ...DEFAULTS, w: DEFAULTS.w.slice(), lang: lang === 'en' ? 'en' : 'ko' }
  const S = () => STR[state.lang]

  const range = (key, min, max, step, val, extra = '') =>
    `<div class="range" data-range="${key}"><span class="bubble" aria-hidden="true"></span><input type="range" id="${id}-${key}" min="${min}" max="${max}" step="${step}" value="${val}" ${extra}><div class="ticks" aria-hidden="true"><span>${min}</span><span>${max === 2 ? '1' : '.5'}</span><span>${max}</span></div></div>`

  root.classList.add('avm', 'card')
  root.innerHTML = `
  <div class="avm-top">
    <div class="avm-controls">
      <div class="avm-ctl avm-row">
        <span class="avm-l" id="${id}-mode-l" data-t="mode"></span>
        <fieldset class="seg" aria-labelledby="${id}-mode-l">
          <span class="thumb" aria-hidden="true"></span>
          <input type="radio" name="${id}-mode" id="${id}-m-sum" value="sum" checked><label for="${id}-m-sum" data-t="sum"></label>
          <input type="radio" name="${id}-mode" id="${id}-m-joint" value="joint"><label for="${id}-m-joint" data-t="joint"></label>
        </fieldset>
      </div>
      <div class="avm-ctl avm-row">
        <span class="avm-l" id="${id}-q-l" data-t="query"></span>
        <fieldset class="seg" aria-labelledby="${id}-q-l">
          <span class="thumb" aria-hidden="true"></span>
          ${TASKS.map((K, i) => `<input type="radio" name="${id}-q" id="${id}-q-${i}" value="${i}" ${i === 0 ? 'checked' : ''}><label for="${id}-q-${i}" data-task="${K}"></label>`).join('')}
        </fieldset>
      </div>
      <div class="avm-ctl">
        <label class="avm-l" for="${id}-s" data-t="scale"></label>
        ${range('s', 0.1, 2, 0.1, 1.2)}
      </div>
      <fieldset class="avm-ws">
        <legend class="avm-l" data-t="weights"></legend>
        <div class="avm-wgrid">
          ${TASKS.map((K, j) => `<div class="avm-ctl"><label class="avm-wl" for="${id}-w${j}" data-wl="${K}"></label>${range('w' + j, 0, 1, 0.05, 0.33)}</div>`).join('')}
        </div>
        <p class="avm-note" data-t="jointNote"></p>
      </fieldset>
      <div class="avm-actions">
        <button class="btn is-small" type="button" data-act="best" data-t="best"></button>
        <button class="btn is-small is-ghost" type="button" data-act="reset" data-t="reset"></button>
      </div>
    </div>
    <dl class="avm-ro">
      <div class="avm-r" data-ro="hit"><dt data-t="hit"></dt><dd><span class="v"></span><span class="bar"><i></i></span></dd></div>
      <div class="avm-r" data-ro="leak"><dt data-t="leak"></dt><dd><span class="v"></span><span class="bar"><i></i></span></dd></div>
      <div class="avm-r" data-ro="none"><dt data-t="none"></dt><dd><span class="v"></span><span class="bar"><i></i></span></dd></div>
      <div class="avm-r" data-ro="avg"><dt data-t="avg"></dt><dd><span class="v"></span><span class="bar"><i></i></span></dd></div>
    </dl>
    <p class="avm-insight"><span class="avm-mark" aria-hidden="true"></span><span data-insight></span></p>
  </div>
  <div class="avm-charts">
    <figure class="avm-fig avm-fig-plot">
      <figcaption><span class="avm-ft" data-t="plotT"></span><span class="avm-fs"><span data-plots></span><button class="icon-btn avm-play" type="button" aria-pressed="false"></button></span></figcaption>
      <div class="avm-plot" data-plot></div>
      <ul class="avm-legend" aria-hidden="true">
        <li><svg viewBox="-6 -6 12 12" class="avm-lg hit">${SHAPES.hit}</svg><span data-t="lgHit"></span></li>
        <li><svg viewBox="-6 -6 12 12" class="avm-lg leak">${SHAPES.leak}</svg><span data-t="lgLeak"></span></li>
        <li><svg viewBox="-6 -6 12 12" class="avm-lg none">${SHAPES.none}</svg><span data-t="lgNone"></span></li>
      </ul>
    </figure>
    <figure class="avm-fig avm-fig-bars">
      <figcaption><span class="avm-ft" data-t="barsT"></span><span class="avm-fs" data-t="barsS"></span></figcaption>
      <div class="avm-bars" data-bars></div>
      <div class="avm-cmp"><p class="avm-cmp-t" data-t="cmpT"></p><dl data-cmp></dl></div>
    </figure>
  </div>
  <div class="avm-foot">
    <p class="avm-cap"><span class="chip is-quiet is-mono" data-t="chip"></span> <span data-t="cap"></span></p>
    <details class="avm-tablewrap"><summary><span class="avm-tw" aria-hidden="true"></span><span data-t="table"></span></summary><div data-table></div></details>
  </div>
  <p class="sr-only" aria-live="polite" data-live></p>`

  const $ = (s) => root.querySelector(s)
  const segs = [...root.querySelectorAll('.seg')]
  const sIn = $(`#${id}-s`), wIns = [0, 1, 2].map((j) => $(`#${id}-w${j}`))
  const wsField = $('.avm-ws'), bestBtn = $('[data-act="best"]'), playBtn = $('.avm-play')
  const plotEl = $('[data-plot]'), barsEl = $('[data-bars]'), live = $('[data-live]')
  sIn.value = state.s; wIns.forEach((x, j) => (x.value = state.w[j]))

  /* ---- text ---------------------------------------------------------- */
  function paintText() {
    const s = S()
    root.querySelectorAll('[data-t]').forEach((el) => { const v = s[el.dataset.t]; if (typeof v === 'string') el.textContent = v })
    root.querySelectorAll('[data-task]').forEach((el) => (el.textContent = s.task(el.dataset.task)))
    root.querySelectorAll('[data-wl]').forEach((el) => (el.textContent = s.wLabel(el.dataset.wl)))
    $('[data-plots]').textContent = s.plotS(TASKS[state.q])
    syncPlayBtn()
    segs.forEach(syncSeg)
  }

  /* ---- sliders ------------------------------------------------------- */
  function syncRange(input, v, text) {
    const box = input.closest('.range'), min = +input.min, max = +input.max
    const f = (v - min) / (max - min)
    box.style.setProperty('--p', f * 100 + '%')
    box.style.setProperty('--f', f)
    box.querySelector('.bubble').textContent = text
    input.setAttribute('aria-valuetext', text)
  }
  const syncAllRanges = () => {
    syncRange(sIn, state.s, '×' + state.s.toFixed(1))
    wIns.forEach((x, j) => syncRange(x, state.w[j], f2(state.w[j])))
  }

  /* ---- geometry + dots ----------------------------------------------- */
  let G = null, svg = null, gStatic = null, dots = [], disp = [], cur = null, other = null
  let ends = [], starts = [], kinds = []
  function buildPlot() {
    const w = Math.max(260, Math.floor(plotEl.clientWidth))
    if (G && G.w === w) return false
    G = geom(w)
    plotEl.innerHTML = `<svg class="avm-svg" width="${G.w}" height="${G.h}" viewBox="0 0 ${G.w} ${G.h}" role="img"><g data-static></g><g class="avm-dots" aria-hidden="true">${Array.from({ length: N }, () => '<g class="avm-dot"></g>').join('')}</g></svg>`
    svg = plotEl.firstElementChild
    gStatic = svg.querySelector('[data-static]')
    dots = [...svg.querySelectorAll('.avm-dot')]
    kinds = new Array(N).fill('')
    disp = []
    return true
  }

  function computeTargets() {
    const q = state.q, s = cur.per[q]
    ends = s.out.map((p) => { const c = clampView(p); return [G.X(c[0]), G.Y(c[1])] })
    starts = md.Q[q].map((p) => [G.X(p[0]), G.Y(p[1])])
    s.where.forEach((l, i) => {
      const kd = outcome(l, q)
      if (kinds[i] !== kd) { kinds[i] = kd; dots[i].setAttribute('class', 'avm-dot ' + kd); dots[i].innerHTML = SHAPES[kd] }
    })
  }

  function drawDots(alpha = 1) {
    for (let i = 0; i < N; i++) {
      const p = disp[i]
      dots[i].setAttribute('transform', `translate(${p[0].toFixed(1)} ${p[1].toFixed(1)})`)
    }
    svg.querySelector('.avm-dots').style.opacity = alpha
  }

  /* ---- render -------------------------------------------------------- */
  function render(fromChange = true) {
    const sizeChanged = buildPlot()
    const s = S()
    cur = allStats(md, state)
    other = allStats(md, { ...state, mode: state.mode === 'sum' ? 'joint' : 'sum' })
    gStatic.innerHTML = staticSVG(md, state, cur, G, s)
    svg.setAttribute('aria-label', s.plotAria(TASKS[state.q], state.mode === 'sum' ? s.sum : s.joint))
    computeTargets()
    if (sizeChanged || !disp.length) { disp = ends.map((p) => p.slice()); drawDots() }
    else if (fromChange) retarget()
    barsEl.innerHTML = barsSVG(md, state, cur, other, Math.max(220, Math.floor(barsEl.clientWidth)), s)
    $('[data-table]').innerHTML = tableHTML(state, cur, other, s)
    const bw = bestCache.get(state.s) ?? bestCache.set(state.s, bestWeights(md, state.s)).get(state.s)
    const sumAvg = state.mode === 'sum' ? cur.avg : other.avg, jointAvg = state.mode === 'joint' ? cur.avg : other.avg
    $('[data-cmp]').innerHTML = [['cmpSum', sumAvg, state.mode === 'sum'], ['cmpBest', bw.avg, false], ['cmpJoint', jointAvg, state.mode === 'joint']]
      .map(([k, v, on]) => `<div class="${on ? 'is-on' : ''} ${k === 'cmpJoint' ? 'is-joint' : ''}"><dt>${s[k]}</dt><dd><span class="v">${pct(v)}</span><span class="bar"><i style="transform:scaleX(${v})"></i></span></dd></div>`).join('')
    const pq = cur.per[state.q]
    const ro = { hit: pq.hit, leak: pq.leak, none: pq.none, avg: cur.avg }
    for (const k in ro) {
      const el = root.querySelector(`[data-ro="${k}"]`)
      el.querySelector('.v').textContent = pct(ro[k])
      el.querySelector('.bar i').style.transform = `scaleX(${ro[k]})`
    }
    $('[data-insight]').textContent = insight(md, state, cur, s, state.lang)
    $('[data-plots]').textContent = s.plotS(TASKS[state.q])
    wsField.disabled = state.mode === 'joint'
    root.classList.toggle('is-joint', state.mode === 'joint')
    bestBtn.disabled = state.mode === 'joint'
  }

  const bestCache = new Map()
  let raf = 0
  const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render() }) }

  /* ---- live region: on settle, user input only ------------------------- */
  let liveTimer = 0
  function announce() {
    clearTimeout(liveTimer)
    liveTimer = setTimeout(() => {
      const pq = cur.per[state.q]
      live.textContent = S().live(state, { ...pq, avg: cur.avg }, TASKS[state.q])
    }, 450)
  }

  /* ---- motion: queries travel from the base to where the merge sends them -- */
  const TRAVEL = 1100, HOLD = 2600, TWEEN = 480
  const anim = { phase: 'hold', t0: 0, from: null }
  let loopRaf = 0, inView = false, userPaused = reduced()
  const canRun = () => inView && !document.hidden && !userPaused
  const easeIO = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2)
  const easeOut = (k) => 1 - Math.pow(1 - k, 3)
  let frames = 0
  function frame(now) {
    loopRaf = 0
    frames++
    if (!anim.t0) anim.t0 = now
    const el = now - anim.t0
    if (anim.phase === 'travel') {
      const k = Math.min(1, el / TRAVEL), e = easeIO(k)
      disp = ends.map((p, i) => [starts[i][0] + (p[0] - starts[i][0]) * e, starts[i][1] + (p[1] - starts[i][1]) * e])
      drawDots(Math.min(1, k * 5))
      if (k >= 1) { anim.phase = 'hold'; anim.t0 = now }
    } else if (anim.phase === 'tween') {
      const k = Math.min(1, el / TWEEN), e = easeOut(k)
      disp = ends.map((p, i) => [anim.from[i][0] + (p[0] - anim.from[i][0]) * e, anim.from[i][1] + (p[1] - anim.from[i][1]) * e])
      drawDots()
      if (k >= 1) { anim.phase = 'hold'; anim.t0 = now }
    } else if (el > HOLD) { anim.phase = 'travel'; anim.t0 = now }
    if (canRun() || anim.phase === 'tween') loopRaf = requestAnimationFrame(frame)
  }
  function start() { if (!loopRaf && canRun()) { anim.t0 = 0; loopRaf = requestAnimationFrame(frame) } }
  function stop() { if (loopRaf) cancelAnimationFrame(loopRaf); loopRaf = 0; if (anim.phase !== 'hold') { anim.phase = 'hold'; disp = ends.map((p) => p.slice()); drawDots() } }
  function retarget() {
    if (reduced() || !inView) { anim.phase = 'hold'; disp = ends.map((p) => p.slice()); drawDots(); return }
    anim.from = disp.map((p) => p.slice()); anim.phase = 'tween'; anim.t0 = 0
    if (!loopRaf) loopRaf = requestAnimationFrame(frame)
  }
  function syncPlayBtn() {
    const s = S()
    playBtn.innerHTML = userPaused ? icon.play : icon.pause
    playBtn.setAttribute('aria-label', userPaused ? s.play : s.pause)
    playBtn.setAttribute('aria-pressed', String(userPaused))
  }
  playBtn.addEventListener('click', () => {
    userPaused = !userPaused
    syncPlayBtn()
    if (userPaused) stop()
    else { anim.phase = 'travel'; anim.t0 = 0; if (!loopRaf) loopRaf = requestAnimationFrame(frame) }
  })
  const io = new IntersectionObserver((es) => { for (const e of es) { inView = e.isIntersecting; inView ? start() : stop() } }, { threshold: 0.05 })
  io.observe(plotEl)
  const onVis = () => (document.hidden ? stop() : start())
  document.addEventListener('visibilitychange', onVis)
  const mq = matchMedia('(prefers-reduced-motion: reduce)')
  const onMq = () => { if (mq.matches) { userPaused = true; stop() } syncPlayBtn() }
  mq.addEventListener('change', onMq)

  /* ---- controls ------------------------------------------------------ */
  segs.forEach((seg) => seg.addEventListener('change', () => syncSeg(seg)))
  root.querySelectorAll(`input[name="${id}-mode"]`).forEach((r) => r.addEventListener('change', () => { if (r.checked) { state.mode = r.value; schedule(); announce() } }))
  root.querySelectorAll(`input[name="${id}-q"]`).forEach((r) => r.addEventListener('change', () => { if (r.checked) { state.q = +r.value; schedule(); announce() } }))
  sIn.addEventListener('input', () => { state.s = Math.round(+sIn.value * 10) / 10; syncAllRanges(); schedule(); announce() })
  wIns.forEach((x, j) => x.addEventListener('input', () => { state.w[j] = Math.round(+x.value * 100) / 100; syncAllRanges(); schedule(); announce() }))

  let wTween = 0
  function animateWeights(target, then) {
    cancelAnimationFrame(wTween)
    const from = state.w.slice(), dur = reduced() ? 0 : 520
    let t0 = 0
    const tick = (now) => {
      if (!t0) t0 = now
      const k = dur ? Math.min(1, (now - t0) / dur) : 1, e = easeOut(k)
      state.w = from.map((f, j) => Math.round((f + (target[j] - f) * e) * 100) / 100)
      wIns.forEach((x, j) => (x.value = state.w[j]))
      syncAllRanges(); render()
      if (k < 1) wTween = requestAnimationFrame(tick)
      else { if (then) then(); announce() }
    }
    wTween = requestAnimationFrame(tick)
  }
  bestBtn.addEventListener('click', () => animateWeights(bestWeights(md, state.s).w))
  $('[data-act="reset"]').addEventListener('click', () => {
    const setRadio = (name, v) => { const r = root.querySelector(`input[name="${name}"][value="${v}"]`); r.checked = true }
    setRadio(`${id}-mode`, DEFAULTS.mode); setRadio(`${id}-q`, DEFAULTS.q)
    state.mode = DEFAULTS.mode; state.q = DEFAULTS.q; state.s = DEFAULTS.s
    sIn.value = state.s
    segs.forEach(syncSeg)
    animateWeights(DEFAULTS.w)
  })

  // tooltips by delegation, as in the explorer
  const clearHot = () => root.querySelectorAll('.is-hot').forEach((x) => x.classList.remove('is-hot'))
  root.addEventListener('pointermove', (e) => {
    const g = e.target.closest('[data-tip]')
    if (g && root.contains(g)) { tip(g.dataset.tip, e.clientX, e.clientY); root.querySelectorAll('.is-hot').forEach((x) => x !== g && x.classList.remove('is-hot')); g.classList.add('is-hot') }
    else { tip(null); clearHot() }
  })
  root.addEventListener('pointerleave', () => { tip(null); clearHot() })

  // language + resize
  const onLang = (e) => { state.lang = e.detail === 'en' ? 'en' : 'ko'; paintText(); render(false) }
  document.documentElement.addEventListener('langchange', onLang)
  const ro = new ResizeObserver(() => { if (G && Math.floor(plotEl.clientWidth) !== G.w) schedule() ; else if (barsEl.firstElementChild && Math.floor(barsEl.clientWidth) !== +barsEl.firstElementChild.getAttribute('width')) schedule() })
  ro.observe(root)

  paintText()
  syncAllRanges()
  render()
  root.classList.add('is-live')

  return {
    destroy() {
      io.disconnect(); ro.disconnect(); stop()
      document.removeEventListener('visibilitychange', onVis)
      mq.removeEventListener('change', onMq)
      document.documentElement.removeEventListener('langchange', onLang)
    },
    _debug: { frames: () => frames, state },
  }
}
