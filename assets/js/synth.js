/**
 * Synthetic population + metrics for the threshold / class-weight explorer.
 * ILLUSTRATIVE ONLY: seeded random data, not the production model or its metrics.
 * Pure functions, no DOM: imported by the browser and by tools/build.mjs (no-JS fallback).
 */

/** mulberry32: small, fast, deterministic PRNG */
export function rng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function gauss(r) {
  const u = 1 - r()
  const v = r()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

export const sigmoid = (x) => 1 / (1 + Math.exp(-x))

/**
 * Two overlapping latent log-odds distributions. Churners are the rarer class.
 * Returns typed arrays: z (base log-odds) and y (1 = churned).
 */
export function population({ n = 6000, base = 0.12, seed = 7 } = {}) {
  const r = rng(seed)
  const z = new Float64Array(n)
  const y = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    const churn = r() < base
    y[i] = churn ? 1 : 0
    z[i] = churn ? -1.0 + 1.05 * gauss(r) : -3.1 + 1.05 * gauss(r)
  }
  return { z, y, n }
}

/** Positive-class weight w modelled as a log-odds shift of ln(w): ranking is unchanged, scores move. */
export function scores(pop, w) {
  const s = new Float64Array(pop.n)
  const shift = Math.log(w)
  for (let i = 0; i < pop.n; i++) s[i] = sigmoid(pop.z[i] + shift)
  return s
}

export function confusion(pop, s, t) {
  let tp = 0, fp = 0, fn = 0, tn = 0
  for (let i = 0; i < pop.n; i++) {
    const p = s[i] >= t
    if (p) pop.y[i] ? tp++ : fp++
    else pop.y[i] ? fn++ : tn++
  }
  const precision = tp + fp ? tp / (tp + fp) : 1
  const recall = tp + fn ? tp / (tp + fn) : 0
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0
  const accuracy = (tp + tn) / pop.n
  return { tp, fp, fn, tn, precision, recall, f1, accuracy, flagged: (tp + fp) / pop.n }
}

/** PR curve sampled on a fixed threshold grid (ranking is weight-invariant, so the curve is too). */
export function prCurve(pop, s, steps = 120) {
  const pts = []
  for (let k = 0; k <= steps; k++) {
    const t = k / steps
    const c = confusion(pop, s, t)
    if (c.tp + c.fp === 0) continue
    pts.push({ t, precision: c.precision, recall: c.recall })
  }
  return pts
}

/** Histogram of scores per class on [0,1]. */
export function histogram(pop, s, bins = 40) {
  const neg = new Array(bins).fill(0)
  const pos = new Array(bins).fill(0)
  for (let i = 0; i < pop.n; i++) {
    const b = Math.min(bins - 1, Math.floor(s[i] * bins))
    pop.y[i] ? pos[b]++ : neg[b]++
  }
  return { neg, pos, bins }
}

/**
 * Five risk tiers.
 * fixed: equal-width probability bins [0,.2),[.2,.4)...
 * percentile: equal-population quintiles of the current scores.
 */
export function tiers(pop, s, scheme) {
  const k = 5
  let cut
  if (scheme === 'percentile') {
    const sorted = Float64Array.from(s).sort()
    cut = [1, 2, 3, 4].map((q) => sorted[Math.floor((q / k) * pop.n)])
  } else {
    cut = [0.2, 0.4, 0.6, 0.8]
  }
  const size = new Array(k).fill(0)
  const churn = new Array(k).fill(0)
  for (let i = 0; i < pop.n; i++) {
    let b = 0
    while (b < 4 && s[i] >= cut[b]) b++
    size[b]++
    churn[b] += pop.y[i]
  }
  return {
    cut,
    rows: size.map((n, i) => ({ tier: i + 1, n, share: n / pop.n, rate: n ? churn[i] / n : null })),
  }
}

export function compute(pop, { w, t, scheme }) {
  const s = scores(pop, w)
  return {
    w, t, scheme,
    conf: confusion(pop, s, t),
    pr: prCurve(pop, s),
    hist: histogram(pop, s),
    tiers: tiers(pop, s, scheme),
  }
}
