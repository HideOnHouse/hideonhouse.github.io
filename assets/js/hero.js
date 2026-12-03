// Hero: a live, illustrative scoring pipeline.
// Raw events stream in -> collapse into a session sequence -> a feature vector -> a model score -> a risk tier.
// Settled players wait for their label (hollow), then resolve: churned (accent) or retained (cool).
// SYNTHETIC: every player, event and outcome here is generated in the browser.
import { rng, gauss, sigmoid } from './synth.js'
import { reducedMotion, cssVars, t, lang } from './site.js'

const fig = document.getElementById('pipe')
if (fig) init(fig)

function init(fig) {
  const canvas = fig.querySelector('canvas')
  const ctx = canvas.getContext('2d')
  const layer = document.createElement('canvas') // cached settled dots
  const lctx = layer.getContext('2d')
  const stageEls = [...fig.querySelectorAll('[data-u]')]
  const tierEls = [...fig.querySelectorAll('[data-tier]')]
  const card = fig.querySelector('.pipe-card')
  const live = fig.querySelector('.pipe-live')
  const btnPlay = fig.querySelector('[data-act="play"]')
  const btnFollow = fig.querySelector('[data-act="follow"]')
  const R = rng(20251)
  const LOGW = Math.log(3.5)
  let dirty = true, tallyDirty = true

  // ---- Geometry ---------------------------------------------------------------
  const U = { evEnd: 0.3, seq: 0.33, feat: 0.44, gate: 0.6, tierLabel: 0.7, binStart: 0.765, binEnd: 1 }
  const V0 = 0.1, V1 = 0.92
  let W = 0, H = 0, dpr = 1, vertical = false, x0 = 0, x1 = 0, y0 = 0, y1 = 0, pitch = 9, binCols = 1, binRows = 1

  function measure() {
    const r = fig.getBoundingClientRect()
    const plot = fig.querySelector('.pipe-plot').getBoundingClientRect()
    W = r.width; H = r.height
    dpr = Math.min(2, devicePixelRatio || 1)
    for (const c of [canvas, layer]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr) }
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px'
    vertical = W < 720
    U.binStart = vertical ? 0.81 : 0.765
    x0 = plot.left - r.left; x1 = plot.right - r.left; y0 = plot.top - r.top; y1 = plot.bottom - r.top
    pitch = vertical ? 7.5 : 9
    // bin cell size in px
    const lenU = (U.binEnd - U.binStart) * (vertical ? y1 - y0 : x1 - x0)
    const lenV = ((V1 - V0) / 5) * 0.72 * (vertical ? x1 - x0 : y1 - y0)
    binCols = Math.max(1, Math.floor(lenU / pitch))
    binRows = Math.max(1, Math.floor(lenV / pitch))
    placeLabels()
    dirty = true
  }

  // (u,v) -> canvas px. u runs along the pipeline, v across it (v small = high score).
  function P(u, v) {
    if (!vertical) return [x0 + u * (x1 - x0), y0 + v * (y1 - y0)]
    return [x0 + (1 - v) * (x1 - x0), y0 + u * (y1 - y0)]
  }
  const tierV = (k) => V0 + (4 - (k - 1) + 0.5) * ((V1 - V0) / 5) // tier 5 at top
  const laneV = (type) => V0 + 0.05 + type * ((V1 - V0 - 0.1) / 4)
  const scoreV = (s) => V0 + (1 - s) * (V1 - V0)
  function slotUV(tier, slot) {
    const c = slot % binCols, r = Math.floor(slot / binCols)
    const L = vertical ? y1 - y0 : x1 - x0, A = vertical ? x1 - x0 : y1 - y0
    const u = U.binStart + (c * pitch + pitch / 2) / L
    const v = tierV(tier) + ((r - (binRows - 1) / 2) * pitch) / A
    return [u, v]
  }

  function placeLabels() {
    const us = stageEls.map((el) => +el.dataset.u).concat(1)
    stageEls.forEach((el, i) => {
      const u = us[i]
      const [x, y] = P(u, 0)
      if (vertical) { el.style.left = x0 + 'px'; el.style.top = (u === 0 ? y0 - 54 : y - 30) + 'px'; el.style.right = 'auto'; el.style.width = '' }
      else { el.style.left = x + 'px'; el.style.top = '0px'; el.style.width = Math.max(90, (us[i + 1] - u) * (x1 - x0) - 14) + 'px' } // rule spans the column
    })
    const th = fig.querySelector('.pipe-tier-h')
    if (th) { const [x, y] = P(U.tierLabel, V0); th.style.left = x + 'px'; th.style.top = y - 30 + 'px'; th.style.visibility = vertical ? 'hidden' : '' }
    for (const el of tierEls) {
      const k = +el.dataset.tier
      if (vertical) { const [x, y] = P(U.binStart, tierV(k)); el.style.left = x + 'px'; el.style.top = y - 36 + 'px' }
      else { const [x, y] = P(U.tierLabel, tierV(k)); el.style.left = x + 'px'; el.style.top = y + 'px' }
    }
  }

  // ---- Colors -----------------------------------------------------------------
  let C
  const readColors = () => { C = cssVars(['ink', 'ink-2', 'ink-3', 'ink-4', 'line', 'line-2', 'accent', 'cool', 'surface', 'bg']); dirty = true }
  readColors()
  document.documentElement.addEventListener('themechange', () => requestAnimationFrame(readColors))

  // ---- Synthetic players ----------------------------------------------------------
  // Same generator family as the case-study explorer: log-odds per class, class weight 5.
  function makePlayer(id) {
    const churn = R() < 0.11
    const z = churn ? -1.0 + 1.05 * gauss(R) : -3.1 + 1.05 * gauss(R)
    const score = sigmoid(z + LOGW)
    // event mix: high-risk players log in but do less of everything else
    const k = 5 + Math.round(R() * 7 * (1 - score * 0.6))
    const events = []
    for (let i = 0; i < k; i++) {
      const roll = R()
      const type = roll < 0.25 + score * 0.45 ? 0 : roll < 0.62 ? 1 : roll < 0.78 ? 2 : roll < 0.94 ? 3 : 4
      events.push({ type, v0: laneV(type) + (R() - 0.5) * 0.05, d: R() * 1.3, T: 2.6 + R() * 1.0 })
    }
    const feats = Array.from({ length: 7 }, (_, i) => Math.max(0.12, Math.min(1, 0.55 + (i % 2 ? -1 : 1) * (score - 0.4) * 0.8 + gauss(R) * 0.18)))
    const tA = Math.max(...events.map((e) => e.d + e.T))
    return { id, churn, score, tier: tierOf(score), events, feats, lane: 0.2 + R() * 0.6, age: 0, tA, tGate: tA + 1.7, tBin: tA + 2.9, tRes: tA + 2.9 + 1.4 + R() * 2.8, slot: -1, state: 'fly' }
  }

  // percentile cutoffs from a synthetic pool, plus a stable prior for the per-tier churn readout
  const pool = Array.from({ length: 3000 }, (_, i) => makePlayerLite())
  function makePlayerLite() { const churn = R() < 0.11; const z = churn ? -1.0 + 1.05 * gauss(R) : -3.1 + 1.05 * gauss(R); return { churn, score: sigmoid(z + LOGW) } }
  const sorted = pool.map((p) => p.score).sort((a, b) => a - b)
  const cuts = [1, 2, 3, 4].map((q) => sorted[Math.floor((q / 5) * sorted.length)])
  function tierOf(s) { let k = 1; while (k < 5 && s >= cuts[k - 1]) k++; return k }
  const tally = [0, 0, 0, 0, 0, 0].map(() => ({ n: 0, c: 0 }))
  for (const p of pool) { const k = tierOf(p.score); tally[k].n++; tally[k].c += p.churn }

  let nextId = 4000 + Math.floor(R() * 900)
  const flying = []
  const bins = [null, [], [], [], [], []] // per tier: array indexed by slot
  const binOrder = [null, [], [], [], [], []] // FIFO of slots for recycling
  let follow = null, hover = null

  function seedBins() {
    for (let k = 1; k <= 5; k++) { bins[k] = []; binOrder[k] = [] }
    const fill = Math.floor(binCols * binRows * 0.62)
    for (let k = 1; k <= 5; k++) {
      for (let s = 0; s < fill; s++) {
        let p
        do { p = makePlayer(nextId++) } while (p.tier !== k && R() < 0.995)
        p.tier = k
        p.state = 'done'; p.resT = 1; p.slot = s
        bins[k][s] = p; binOrder[k].push(s)
      }
    }
    dirty = true
  }

  function claimSlot(p) {
    const k = p.tier, cap = binCols * binRows
    let slot = -1
    for (let s = 0; s < cap; s++) if (!bins[k][s]) { slot = s; break }
    if (slot < 0) {
      // recycle the oldest settled one with a fade
      const old = binOrder[k].shift()
      const o = bins[k][old]
      if (o) { o.state = 'leave'; o.leaveT = 0; leaving.push(o); if (o === follow) follow = null }
      slot = old
    }
    bins[k][slot] = p
    binOrder[k].push(slot)
    p.slot = slot
    dirty = true
  }
  const leaving = []

  // ---- Simulation -----------------------------------------------------------------
  let spawnAcc = 0
  function step(dt) {
    const rate = vertical ? 2.6 : 4.6 // players per second
    spawnAcc += dt * rate
    while (spawnAcc > 1) { spawnAcc -= 1; flying.push(makePlayer(nextId++)) }
    for (let i = flying.length - 1; i >= 0; i--) {
      const p = flying[i]
      p.age += dt
      if (p.slot < 0 && p.age >= p.tGate + 0.2) claimSlot(p)
      if (p.age >= p.tBin && p.state === 'fly') { p.state = 'wait'; flying.splice(i, 1); dirty = true; if (p === follow) announce(p) }
    }
    for (let k = 1; k <= 5; k++) for (const p of bins[k]) {
      if (!p || p.state === 'fly') continue
      if (p.state === 'wait') { p.age += dt; if (p.age >= p.tRes) { p.state = 'res'; p.resT = 0; tally[p.tier].n++; tally[p.tier].c += p.churn; tallyDirty = true; if (p === follow) announce(p) } }
      else if (p.state === 'res') { p.resT += dt / 0.45; if (p.resT >= 1) { p.resT = 1; p.state = 'done'; dirty = true } }
    }
    for (let i = leaving.length - 1; i >= 0; i--) { leaving[i].leaveT += dt / 0.5; if (leaving[i].leaveT >= 1) leaving.splice(i, 1) }
    if (follow && follow.state === 'fly') {
      const ph = phaseOf(follow)
      if (ph !== follow._ph) { follow._ph = ph; announce(follow) }
    }
  }

  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
  const easeOut = (x) => 1 - Math.pow(1 - x, 3)
  const clamp01 = (x) => Math.max(0, Math.min(1, x))
  function phaseOf(p) {
    if (p.state !== 'fly') return p.state === 'wait' ? 'wait' : 'done'
    if (p.age < p.tA) return 'events'
    if (p.age < p.tA + 0.6) return 'seq'
    if (p.age < p.tGate) return 'feat'
    return 'score'
  }

  // Where is the player's "head" right now (for hit-testing and the card)?
  function headUV(p) {
    if (p.state !== 'fly') return slotUV(p.tier, p.slot)
    const a = p.age
    if (a < p.tA) {
      let su = 0, sv = 0, n = 0
      for (const e of p.events) { const q = evUV(p, e); if (q) { su += q[0]; sv += q[1]; n++ } }
      return n ? [su / n, sv / n] : [-1, p.lane]
    }
    if (a < p.tA + 0.6) { const k = ease((a - p.tA) / 0.6); return [U.seq + (U.feat - U.seq) * k, p.lane] }
    if (a < p.tGate) { const k = ease((a - p.tA - 0.6) / (p.tGate - p.tA - 0.6)); return [U.feat + (U.gate - U.feat) * k, p.lane + (scoreV(p.score) - p.lane) * k] }
    const [tu, tv] = p.slot >= 0 ? slotUV(p.tier, p.slot) : [U.binStart, tierV(p.tier)]
    const k = easeOut(clamp01((a - p.tGate) / (p.tBin - p.tGate)))
    const su = U.gate, sv = scoreV(p.score)
    // gentle arc: travel in u first, then settle in v
    return [su + (tu - su) * k, sv + (tv - sv) * ease(k)]
  }
  const uEdge = () => (vertical ? 0.015 : -24 / (x1 - x0)) // start just outside the plot; fade in over 24px
  function evUV(p, e) {
    const k = (p.age - e.d) / e.T
    if (k < 0) return null
    const kk = clamp01(k)
    const u = uEdge() + (U.seq - uEdge()) * kk
    // ride the event-type lane, then peel off toward the player's session
    const v = e.v0 + (p.lane - e.v0) * ease(clamp01((kk - 0.5) / 0.5))
    return [u, v]
  }

  // ---- Drawing --------------------------------------------------------------------

  const S = (n) => n * dpr

  function drawGuides(g) {
    g.save()
    // event-type lanes: faint rules with a tiny glyph + name at the start
    const names = lang() === 'en' ? ['login', 'play', 'trade', 'progress', 'purchase'] : ['접속', '플레이', '거래', '성장', '결제']
    g.font = `${S(10)}px "JetBrains Mono", "Pretendard Variable", monospace`
    g.textBaseline = 'middle'
    for (let ty = 0; ty < 5; ty++) {
      const [ax, ay] = P(vertical ? -0.012 : 0, laneV(ty)), [bx, by] = P(U.evEnd - 0.1, laneV(ty))
      const grad = g.createLinearGradient(S(ax), S(ay), S(bx), S(by))
      grad.addColorStop(0, C.line); grad.addColorStop(1, 'rgba(0,0,0,0)')
      g.strokeStyle = grad; g.lineWidth = S(1)
      g.beginPath(); g.moveTo(S(ax), S(ay)); g.lineTo(S(bx), S(by)); g.stroke()
    }
    g.strokeStyle = C.line; g.lineWidth = S(1); g.setLineDash([S(2), S(4)])
    for (const u of [U.evEnd, U.feat - 0.04, U.gate - 0.03, U.tierLabel]) {
      const [ax, ay] = P(u, V0 - 0.04), [bx, by] = P(u, V1 + 0.04)
      g.beginPath(); g.moveTo(S(ax), S(ay)); g.lineTo(S(bx), S(by)); g.stroke()
    }
    g.setLineDash([])
    // score gate: a graded rule from high (accent) to low (faint)
    const [gx0, gy0] = P(U.gate, V0), [gx1, gy1] = P(U.gate, V1)
    const grad = g.createLinearGradient(S(gx0), S(gy0), S(gx1), S(gy1))
    grad.addColorStop(0, C.accent); grad.addColorStop(1, C['ink-4'])
    g.strokeStyle = grad; g.lineWidth = S(2); g.lineCap = 'round'
    g.beginPath(); g.moveTo(S(gx0), S(gy0)); g.lineTo(S(gx1), S(gy1)); g.stroke()
    g.lineWidth = S(1); g.strokeStyle = C['ink-4']
    for (let i = 0; i <= 10; i++) {
      const [tx, ty] = P(U.gate, scoreV(i / 10))
      const len = i % 5 === 0 ? 6 : 3
      g.beginPath()
      if (vertical) { g.moveTo(S(tx), S(ty)); g.lineTo(S(tx), S(ty + len)) } else { g.moveTo(S(tx), S(ty)); g.lineTo(S(tx + len), S(ty)) }
      g.stroke()
    }
    g.fillStyle = C['ink-3']; g.font = `${S(10)}px "JetBrains Mono", monospace`
    g.textBaseline = 'middle'
    if (vertical) {
      g.textAlign = 'center'
      for (const s of [0, 1]) { const [tx, ty] = P(U.gate, scoreV(s)); g.textAlign = s ? 'right' : 'left'; g.fillText(s.toFixed(1), S(tx + (s ? 2 : -2)), S(ty - 9)) }
    } else {
      g.textAlign = 'left'
      for (const s of [0, 0.5, 1]) { const [tx, ty] = P(U.gate, scoreV(s)); g.fillText(s.toFixed(1), S(tx + 10), S(ty)) }
    }
    g.restore()
  }

  function drawLaneLabels(g) {
    const names = lang() === 'en' ? ['login', 'play', 'trade', 'progress', 'purchase'] : ['접속', '플레이', '거래', '성장', '결제']
    g.save()
    g.font = `500 ${S(10.5)}px "Pretendard Variable", "JetBrains Mono", sans-serif`
    g.textBaseline = 'middle'
    for (let ty = 0; ty < 5; ty++) {
      const [ax, ay] = P(vertical ? -0.012 : 0, laneV(ty))
      const tw = g.measureText(names[ty]).width / dpr
      const cw = tw + 24, ch = 18
      const cx = vertical ? ax - cw / 2 : ax - 2, cy = vertical ? ay - 26 : ay - 18
      g.fillStyle = C.bg; g.globalAlpha = 0.94
      g.beginPath(); g.roundRect(S(cx), S(cy), S(cw), S(ch), S(4)); g.fill(); g.globalAlpha = 1
      glyph(g, ty, cx + 8, cy + ch / 2, 1.7, C['ink-2'], 1)
      g.fillStyle = C['ink-2']; g.textAlign = 'left'
      g.fillText(names[ty], S(cx + 16), S(cy + ch / 2 + 0.5))
    }
    g.restore()
  }

  function drawSettledLayer() {
    lctx.setTransform(1, 0, 0, 1, 0, 0)
    lctx.clearRect(0, 0, layer.width, layer.height)
    drawGuides(lctx)
    const r = vertical ? 2.2 : 2.6
    for (let k = 1; k <= 5; k++) {
      // faint slot grid so empty capacity reads as "room", not as missing data
      lctx.fillStyle = C.line
      for (let s = 0; s < binCols * binRows; s++) {
        if (bins[k][s] && bins[k][s].state === 'done') continue
        const [x, y] = P(...slotUV(k, s)); lctx.beginPath(); lctx.arc(S(x), S(y), S(0.9), 0, 7); lctx.fill()
      }
      for (const p of bins[k]) {
        if (!p || p.state !== 'done') continue
        const [x, y] = P(...slotUV(k, p.slot))
        lctx.beginPath(); lctx.arc(S(x), S(y), S(r), 0, 7)
        if (p.churn) { lctx.fillStyle = C.accent; lctx.globalAlpha = 1 } else { lctx.fillStyle = C.cool; lctx.globalAlpha = 0.5 }
        lctx.fill(); lctx.globalAlpha = 1
      }
    }
    dirty = false
  }

  function glyph(g, type, x, y, s, color, alpha) {
    g.globalAlpha = alpha; g.fillStyle = color; g.strokeStyle = color; g.lineWidth = S(1.1)
    const X = S(x), Y = S(y), z = S(s)
    g.beginPath()
    switch (type) {
      case 0: g.arc(X, Y, z * 0.9, 0, 7); g.fill(); break // login
      case 1: if (vertical) g.rect(X - z * 0.55, Y - z * 1.8, z * 1.1, z * 3.6); else g.rect(X - z * 1.8, Y - z * 0.55, z * 3.6, z * 1.1); g.fill(); break // match
      case 2: g.moveTo(X, Y - z * 1.4); g.lineTo(X + z * 1.4, Y); g.lineTo(X, Y + z * 1.4); g.lineTo(X - z * 1.4, Y); g.closePath(); g.fill(); break // market
      case 3: g.moveTo(X, Y - z * 1.5); g.lineTo(X + z * 1.35, Y + z * 1.0); g.lineTo(X - z * 1.35, Y + z * 1.0); g.closePath(); g.fill(); break // upgrade
      default: g.arc(X, Y, z * 1.3, 0, 7); g.stroke() // purchase
    }
    g.globalAlpha = 1
  }

  function draw() {
    if (dirty) drawSettledLayer()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(layer, 0, 0)
    const r = vertical ? 2.2 : 2.6
    // resolving + leaving dots
    for (let k = 1; k <= 5; k++) for (const p of bins[k]) {
      if (!p || (p.state !== 'wait' && p.state !== 'res')) continue
      const [x, y] = P(...slotUV(k, p.slot))
      ctx.beginPath(); ctx.arc(S(x), S(y), S(r), 0, 7)
      if (p.state === 'wait') { ctx.strokeStyle = C['ink-3']; ctx.lineWidth = S(1); ctx.stroke() }
      else {
        const e = easeOut(p.resT)
        ctx.beginPath(); ctx.arc(S(x), S(y), S(r * (1 + (1 - e) * 1.6)), 0, 7)
        ctx.fillStyle = p.churn ? C.accent : C.cool; ctx.globalAlpha = p.churn ? 1 : 0.5 + (1 - e) * 0.5; ctx.fill(); ctx.globalAlpha = 1
      }
    }
    for (const p of leaving) {
      const [x, y] = P(...slotUV(p.tier, p.slot))
      ctx.globalAlpha = 1 - p.leaveT; ctx.fillStyle = p.churn ? C.accent : C.cool
      ctx.beginPath(); ctx.arc(S(x), S(y + (vertical ? 0 : 0)), S(r * (1 - p.leaveT * 0.6)), 0, 7); ctx.fill(); ctx.globalAlpha = 1
    }
    // flying players
    for (const p of flying) {
      const isF = p === follow, isH = p === hover
      const strong = isF || isH
      const a = p.age
      if (a < p.tA + 0.1) {
        for (const e of p.events) {
          const q = evUV(p, e); if (!q) continue
          const [x, y] = P(q[0], q[1])
          const fadeIn = clamp01((a - e.d) / 0.4) * (vertical ? 1 : clamp01(q[0] / -uEdge() + 1))
          glyph(ctx, e.type, x, y, strong ? 3 : 2.4, strong ? C.ink : C['ink-2'], (strong ? 1 : 0.7) * fadeIn)
        }
      }
      if (a >= p.tA - 0.05) {
        const [u, v] = headUV(p)
        const [x, y] = P(u, v)
        if (a < p.tGate) {
          // feature vector as a tiny barcode that grows in
          const grow = easeOut(clamp01((a - p.tA) / 0.5))
          const shrink = 1 - ease(clamp01((a - (p.tGate - 0.35)) / 0.35))
          ctx.fillStyle = strong ? C.ink : C['ink-2']
          const n = p.feats.length, gap = 3.4, len = 13
          for (let i = 0; i < n; i++) {
            const off = (i - (n - 1) / 2) * gap * shrink
            const h = len * p.feats[i] * grow * (0.35 + 0.65 * shrink)
            if (vertical) ctx.fillRect(S(x - h / 2), S(y + off - 0.9), S(h), S(1.8))
            else ctx.fillRect(S(x + off - 0.9), S(y - h / 2), S(1.8), S(h))
          }
        } else {
          const k = clamp01((a - p.tGate) / 0.5)
          if (k < 1) { // gate flash
            ctx.strokeStyle = C.accent; ctx.globalAlpha = (1 - k) * 0.8; ctx.lineWidth = S(1)
            const [gx, gy] = P(U.gate, scoreV(p.score))
            ctx.beginPath(); ctx.arc(S(gx), S(gy), S(3 + k * 9), 0, 7); ctx.stroke(); ctx.globalAlpha = 1
          }
          ctx.beginPath(); ctx.arc(S(x), S(y), S(strong ? 3.4 : r), 0, 7)
          ctx.strokeStyle = strong ? C.ink : C['ink-2']; ctx.lineWidth = S(1.2); ctx.stroke()
        }
      }
    }
    // follow / hover ring
    for (const p of [follow, hover]) {
      if (!p) continue
      const [x, y] = P(...headUV(p))
      ctx.strokeStyle = C.accent; ctx.lineWidth = S(1.5)
      ctx.beginPath(); ctx.arc(S(x), S(y), S(p === follow ? 9 : 7), 0, 7); ctx.stroke()
    }
    drawLaneLabels(ctx)
    if (follow) positionCard()
    if (tallyDirty) updateTally()
  }

  // ---- Tier readout -------------------------------------------------------------------
  let lastTally = 0
  function updateTally(force) {
    const now = performance.now()
    if (!force && now - lastTally < 600) return
    lastTally = now; tallyDirty = false
    for (const el of tierEls) {
      const k = +el.dataset.tier
      const rate = tally[k].n ? tally[k].c / tally[k].n : 0
      el.querySelector('.r').textContent = (rate < 0.1 ? (rate * 100).toFixed(1) : Math.round(rate * 100)) + '%'
    }
  }

  // ---- Follow card ------------------------------------------------------------------
  const TYPES = () => lang() === 'en' ? ['login', 'play', 'trade', 'progress', 'purchase'] : ['접속', '플레이', '거래', '성장', '결제']
  function cardHTML(p) {
    const counts = [0, 0, 0, 0, 0]; for (const e of p.events) counts[e.type]++
    const ph = phaseOf(p)
    const phase = {
      events: t('이벤트 수집 중', 'collecting events'),
      seq: t('세션 시퀀스로 묶는 중', 'building the session sequence'),
      feat: t('피처 계산 중', 'computing features'),
      score: t('점수 산출 → 등급 배정', 'scored → assigning tier'),
      wait: t('라벨 대기 (30일 뒤 확정)', 'label pending (known after 30 days)'),
      done: p.churn ? t('실제로 이탈', 'actually churned') : t('유지', 'retained'),
    }[ph === 'done' || p.state === 'res' ? 'done' : ph]
    const showScore = ph === 'score' || ph === 'wait' || ph === 'done'
    const ty = TYPES()
    return `<div class="pc-h"><span class="label">${t('플레이어', 'Player')} #${p.id}</span><button class="pc-x" type="button" aria-label="${t('따라가기 해제', 'Stop following')}">×</button></div>
      <dl>
        <div><dt>${t('이벤트', 'Events')}</dt><dd>${p.events.length} <span class="muted">· ${counts.map((c, i) => c ? `${ty[i]} ${c}` : '').filter(Boolean).join(' · ')}</span></dd></div>
        <div><dt>${t('점수', 'Score')}</dt><dd class="tnum">${showScore ? p.score.toFixed(2) : `<span class="muted">${t('계산 중…', 'computing…')}</span>`}</dd></div>
        <div><dt>${t('등급', 'Tier')}</dt><dd>${showScore ? 'T' + p.tier : `<span class="muted">${t('계산 중…', 'computing…')}</span>`}</dd></div>
      </dl>
      <p class="pc-s ${ph === 'done' || p.state === 'res' ? (p.churn ? 'is-churn' : 'is-stay') : ''}"><span class="dot"></span>${phase}</p>`
  }
  function announce(p) {
    if (!p) return
    card.innerHTML = cardHTML(p)
    card.querySelector('.pc-x').addEventListener('click', unfollow)
    const ph = phaseOf(p)
    live.textContent = ph === 'events' || ph === 'seq' ? '' : `${t('플레이어', 'Player')} ${p.id}: ${card.querySelector('.pc-s').textContent}${ph !== 'events' && ph !== 'seq' && ph !== 'feat' ? `, ${t('점수', 'score')} ${p.score.toFixed(2)}, T${p.tier}` : ''}`
  }
  function positionCard() {
    const [x, y] = P(...headUV(follow))
    const cw = card.offsetWidth, ch = card.offsetHeight
    let cx = x + 24, cy = y - ch / 2
    if (cx + cw > W - 8) cx = x - cw - 24
    cy = Math.max(y0 + 8, Math.min(cy, y1 - ch - 4, H - ch - 8))
    card.style.transform = `translate(${Math.round(Math.max(8, cx))}px, ${Math.round(cy)}px)`
  }
  function doFollow(p) {
    follow = p; p._ph = phaseOf(p)
    card.hidden = false
    announce(p)
    if (!running) draw()
  }
  function unfollow() { follow = null; card.hidden = true; live.textContent = ''; if (!running) draw() }

  // ---- Pointer --------------------------------------------------------------------
  function pick(mx, my) {
    let best = null, bd = 16 * 16
    const test = (p) => { const [x, y] = P(...headUV(p)); const d = (x - mx) ** 2 + (y - my) ** 2; if (d < bd) { bd = d; best = p } }
    for (const p of flying) if (p.age > 0.6) test(p)
    for (let k = 1; k <= 5; k++) for (const p of bins[k]) if (p && p.state !== 'fly') test(p)
    return best
  }
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return
    const r = canvas.getBoundingClientRect()
    hover = pick(e.clientX - r.left, e.clientY - r.top)
    canvas.style.cursor = hover ? 'pointer' : 'default'
    if (!running) draw()
  })
  canvas.addEventListener('pointerleave', () => { hover = null; if (!running) draw() })
  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect()
    const p = pick(e.clientX - r.left, e.clientY - r.top)
    p ? doFollow(p) : unfollow()
  })
  btnFollow.addEventListener('click', () => {
    // newest player that has fully entered the frame
    const p = [...flying].reverse().find((q) => q.age > 0.4 && q.age < q.tA * 0.6) || flying[flying.length - 1]
    if (p) doFollow(p)
  })
  fig.addEventListener('keydown', (e) => { if (e.key === 'Escape' && follow) unfollow() })
  document.documentElement.addEventListener('langchange', () => { dirty = true; if (follow) announce(follow); if (!running) draw() })

  // ---- Loop: runs only while visible, honours reduced motion ---------------------------
  let running = false, raf = 0, last = 0, visible = true, userPaused = reducedMotion()
  function frame(now) {
    const dt = Math.min(1 / 20, (now - last) / 1000 || 0)
    last = now
    step(dt)
    draw()
    raf = requestAnimationFrame(frame)
  }
  function setRunning(on) {
    if (on === running) return
    running = on
    if (on) { last = performance.now(); raf = requestAnimationFrame(frame) } else cancelAnimationFrame(raf)
  }
  const evaluate = () => setRunning(visible && !document.hidden && !userPaused)
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; evaluate() }, { threshold: 0.02 }).observe(fig)
  document.addEventListener('visibilitychange', evaluate)
  function syncPlay() {
    btnPlay.setAttribute('aria-pressed', String(!userPaused))
    btnPlay.classList.toggle('is-cue', userPaused)
    btnPlay.querySelector('.when-playing').hidden = userPaused
    btnPlay.querySelector('.when-paused').hidden = !userPaused
  }
  btnPlay.addEventListener('click', () => { userPaused = !userPaused; syncPlay(); evaluate() })

  new ResizeObserver(() => { const wasV = vertical; measure(); if (wasV !== vertical) seedBins(); draw() }).observe(fig)

  measure()
  seedBins()
  // warm start: fast-forward so the very first frame is already a living system
  for (let i = 0; i < 9 * 30; i++) step(1 / 30)
  updateTally(true)
  draw()
  syncPlay()
  fig.classList.add('is-ready')
  evaluate()
}
