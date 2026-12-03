// Architecture diagram: progressive enhancement of a lane-grouped node list.
// Layout comes from CSS (lanes = columns on wide screens, stacked on narrow); this module
// draws edges from the live layout, reveals on scroll, explains nodes on hover/focus/tap,
// and runs small "data packets" along edges while visible.
import { reducedMotion, lang } from './site.js'

document.querySelectorAll('[data-arch]').forEach(init)

function init(root) {
  const stage = root.querySelector('.arch-stage')
  const nodes = [...root.querySelectorAll('.arch-node')]
  const byId = Object.fromEntries(nodes.map((n) => [n.dataset.id, n]))
  const edges = JSON.parse(root.querySelector('script[type="application/json"]').textContent)
  const panel = root.querySelector('.arch-panel')
  const panelDefault = panel.innerHTML
  const NS = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('class', 'arch-edges'); svg.setAttribute('aria-hidden', 'true')
  stage.prepend(svg)
  nodes.forEach((n, i) => n.style.setProperty('--i', i))
  const lanesOf = (id) => byId[id].closest('.arch-lane')

  let paths = [], packets = [], packetsG, labelsG
  let narrow = false

  // Orthogonal routing. Every edge runs in a lane gutter on its own track, enters and leaves
  // its cards through spread-out ports, and never crosses a card. Narrow screens draw only
  // the straight drops between consecutive nodes of a lane; other links become chips on the card.
  function rounded(pts, r) {
    let d = `M${pts[0][0]} ${pts[0][1]}`
    for (let i = 1; i < pts.length - 1; i++) {
      const [px, py] = pts[i - 1], [x, y] = pts[i], [nx, ny] = pts[i + 1]
      const r1 = Math.min(r, Math.hypot(x - px, y - py) / 2, Math.hypot(nx - x, ny - y) / 2)
      const ax = x - Math.sign(x - px) * r1, ay = y - Math.sign(y - py) * r1
      const bx = x + Math.sign(nx - x) * r1, by = y + Math.sign(ny - y) * r1
      d += ` L${ax} ${ay} Q${x} ${y} ${bx} ${by}`
    }
    const [lx, ly] = pts[pts.length - 1]
    return d + ` L${lx} ${ly}`
  }
  function layout() {
    narrow = getComputedStyle(stage).getPropertyValue('--narrow').trim() === '1'
    const sr = stage.getBoundingClientRect()
    svg.setAttribute('width', sr.width); svg.setAttribute('height', sr.height)
    svg.setAttribute('viewBox', `0 0 ${sr.width} ${sr.height}`)
    const box = (id) => { const r = byId[id].querySelector('.an-btn').getBoundingClientRect(); return { x: r.left - sr.left, y: r.top - sr.top, w: r.width, h: r.height } }
    const laneEls = [...root.querySelectorAll('.arch-lane')]
    const lr = laneEls.map((l) => { const r = l.getBoundingClientRect(); return { l: r.left - sr.left, r: r.right - sr.left } })
    const nL = laneEls.length
    const laneNodes = laneEls.map((l) => [...l.querySelectorAll('.arch-node')].map((n) => n.dataset.id))
    const pos = {}
    laneNodes.forEach((ids, li) => ids.forEach((id, ni) => { pos[id] = { li, ni } }))
    svg.textContent = ''

    // 1. classify every edge
    const plan = edges.map((e) => {
      const A = pos[e.from], B = pos[e.to]
      if (A.li === B.li && Math.abs(A.ni - B.ni) === 1) return { e, kind: B.ni > A.ni ? 'down' : 'up' }
      if (narrow) return { e, kind: 'chip' }
      if (A.li === B.li) { const g = A.li < nL - 1 ? A.li : A.li - 1; return { e, kind: 'side', g, sa: A.li < nL - 1 ? 'R' : 'L', sb: A.li < nL - 1 ? 'R' : 'L' } }
      if (B.li === A.li + 1) return { e, kind: 'cross', g: A.li, sa: 'R', sb: 'L' }
      if (B.li === A.li - 1) return { e, kind: 'cross', g: B.li, sa: 'L', sb: 'R' }
      return { e, kind: 'bus', g: B.li > A.li ? A.li : A.li - 1, g2: B.li > A.li ? B.li - 1 : B.li, sa: B.li > A.li ? 'R' : 'L', sb: B.li > A.li ? 'L' : 'R' }
    })
    // 2. ports: spread the edges leaving/entering each card side along its height
    const ports = {}
    const addPort = (id, side, p, other) => { (ports[id + side] ||= []).push({ p, other }) }
    plan.forEach((p) => { if (p.sa) { addPort(p.e.from, p.sa, p, p.e.to); addPort(p.e.to, p.sb, p, p.e.from) } })
    const portY = {}
    for (const k in ports) {
      const list = ports[k].sort((a, b) => box(a.other).y - box(b.other).y)
      const id = k.slice(0, -1), B = box(id)
      list.forEach((q, i) => { portY[k + '|' + plan.indexOf(q.p) + '|' + (q.other)] = B.y + (B.h * (i + 1)) / (list.length + 1) })
    }
    const py = (id, side, p, other) => portY[id + side + '|' + plan.indexOf(p) + '|' + other]
    // 3. tracks: each gutter gets evenly spaced vertical tracks
    const gutters = {}
    plan.forEach((p) => { if (p.g !== undefined) (gutters[p.g] ||= []).push(p); if (p.g2 !== undefined && p.g2 !== p.g) (gutters[p.g2] ||= []).push(p) })
    const trackX = new Map()
    for (const g in gutters) {
      const L0 = lr[+g].r, L1 = lr[+g + 1] ? lr[+g + 1].l : lr[+g].r + 40
      const list = gutters[g].sort((a, b) => box(a.e.to).y - box(b.e.to).y)
      const m = list.length, span = Math.max(0, (L1 - L0) - 20), step = m > 1 ? Math.min(9, span / (m - 1)) : 0
      list.forEach((p, i) => trackX.set(p.e.from + '>' + p.e.to + '@' + g, (L0 + L1) / 2 + (i - (m - 1) / 2) * step))
    }
    let busN = 0
    paths = []
    plan.forEach((p, i) => {
      if (p.kind === 'chip') return
      const e = p.e, A = box(e.from), B = box(e.to)
      let d
      if (p.kind === 'down' || p.kind === 'up') {
        const x = narrow ? A.x + 22 : A.x + A.w / 2 + (p.kind === 'up' ? 16 : 0)
        d = p.kind === 'down' ? `M${x} ${A.y + A.h} L${x} ${B.y}` : `M${x} ${A.y} L${x} ${B.y + B.h}`
      } else {
        const ax = p.sa === 'R' ? A.x + A.w : A.x, bx = p.sb === 'R' ? B.x + B.w : B.x
        const ay = py(e.from, p.sa, p, e.to), by = py(e.to, p.sb, p, e.from)
        const tx = trackX.get(e.from + '>' + e.to + '@' + p.g)
        if (p.kind === 'bus') {
          const tx2 = trackX.get(e.from + '>' + e.to + '@' + p.g2), yb = sr.height + 12 + busN++ * 7
          d = rounded([[ax, ay], [tx, ay], [tx, yb], [tx2, yb], [tx2, by], [bx, by]], 6)
        } else d = rounded([[ax, ay], [tx, ay], [tx, by], [bx, by]], 6)
      }
      const el = document.createElementNS(NS, 'path')
      el.setAttribute('d', d); el.setAttribute('pathLength', '1')
      el.setAttribute('class', 'arch-edge'); el.style.setProperty('--i', i)
      svg.append(el)
      const len = el.getTotalLength()
      const end = el.getPointAtLength(len), pre = el.getPointAtLength(Math.max(0, len - 5))
      const ang = Math.atan2(end.y - pre.y, end.x - pre.x), s = 5
      const head = document.createElementNS(NS, 'path')
      head.setAttribute('d', `M${end.x - s * Math.cos(ang - 0.5)} ${end.y - s * Math.sin(ang - 0.5)} L${end.x} ${end.y} L${end.x - s * Math.cos(ang + 0.5)} ${end.y - s * Math.sin(ang + 0.5)}`)
      head.setAttribute('class', 'arch-head'); head.style.setProperty('--i', i)
      svg.append(head)
      paths.push({ el, head, len, e, phase: (i * 0.37) % 1 })
    })
    labelsG = document.createElementNS(NS, 'g'); svg.append(labelsG)
    packetsG = document.createElementNS(NS, 'g'); svg.append(packetsG)
    packets = paths.map((p) => {
      const c = document.createElementNS(NS, 'circle')
      c.setAttribute('r', '2.4'); c.setAttribute('class', 'arch-packet'); c.setAttribute('opacity', '0')
      packetsG.append(c)
      return { p, c }
    })
    if (active) setActive(active, true)
  }

  // ---- Hover / focus / tap explanation ----------------------------------------------
  let active = null
  const L = (o) => (o ? o[lang()] ?? o.ko : '')
  function setActive(id, silent) {
    active = id
    root.classList.toggle('has-active', !!id)
    const rel = new Set(id ? [id] : [])
    labelsG && (labelsG.textContent = '')
    for (const p of paths) {
      const hot = !!id && (p.e.from === id || p.e.to === id)
      p.el.classList.toggle('is-hot', hot); p.head.classList.toggle('is-hot', hot)
      if (hot) {
        rel.add(p.e.from); rel.add(p.e.to)
        // edge labels are listed in the panel; drawn on the canvas they collide with nodes
      }
    }
    nodes.forEach((n) => { n.classList.toggle('is-rel', rel.has(n.dataset.id)); n.classList.toggle('is-active', n.dataset.id === id) })
    if (silent) return
    if (!id) { panel.innerHTML = panelDefault; return }
    const n = byId[id]
    // build-time markup carrying both [lang] spans; CSS shows the active language
    const name = (x) => byId[x].querySelector('.an-t').innerHTML
    const ins = edges.filter((e) => e.to === id).map((e) => `<li><span class="ap-dir">←</span>${name(e.from)}${e.label ? ` <span class="muted">· ${esc(L(e.label))}</span>` : ''}</li>`)
    const outs = edges.filter((e) => e.from === id).map((e) => `<li><span class="ap-dir">→</span>${name(e.to)}${e.label ? ` <span class="muted">· ${esc(L(e.label))}</span>` : ''}</li>`)
    const lane = lanesOf(id).querySelector('.arch-lane-h').innerHTML
    panel.innerHTML = `<p class="label"><span class="n">${n.querySelector('.an-k').textContent}</span> ${lane}</p>
      <h3>${n.querySelector('.an-full').innerHTML}</h3>
      <p class="ap-own"><span class="own-dot" data-owner="${n.dataset.owner}"></span>${n.querySelector('.an-own').innerHTML}${n.querySelector('.an-note') ? ' · ' + n.querySelector('.an-note').innerHTML : ''}</p>
      <ul class="ap-io mono">${ins.join('')}${outs.join('')}</ul>`
    panel.classList.remove('is-swap'); void panel.offsetWidth; panel.classList.add('is-swap')
  }
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
  nodes.forEach((n) => {
    const b = n.querySelector('.an-btn')
    b.addEventListener('mouseenter', () => setActive(n.dataset.id))
    b.addEventListener('focus', () => setActive(n.dataset.id))
    b.addEventListener('click', () => setActive(n.dataset.id))
  })
  stage.addEventListener('mouseleave', () => { if (!stage.contains(document.activeElement)) setActive(null) })
  root.addEventListener('focusout', (e) => { if (!root.contains(e.relatedTarget)) setActive(null) })
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { setActive(null); document.activeElement.blur?.() }
    if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key) && e.target.closest('.an-btn')) {
      e.preventDefault()
      const i = nodes.findIndex((n) => n.contains(e.target))
      const j = (i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + nodes.length) % nodes.length
      nodes[j].querySelector('.an-btn').focus()
    }
  })
  document.documentElement.addEventListener('langchange', () => { const a = active; requestAnimationFrame(() => { layout(); if (a) setActive(a) }) })

  // ---- Reveal + packets ------------------------------------------------------------
  let visible = false, raf = 0, drawn = false, t0 = 0
  new IntersectionObserver((es) => {
    for (const e of es) {
      visible = e.isIntersecting
      if (visible && !drawn) { drawn = true; root.classList.add('is-drawn') }
      loop()
    }
  }, { threshold: 0.15 }).observe(root)
  document.addEventListener('visibilitychange', loop)
  function loop() {
    const on = visible && drawn && !document.hidden && !reducedMotion()
    if (on && !raf) { t0 = performance.now(); raf = requestAnimationFrame(tick) }
    if (!on && raf) { cancelAnimationFrame(raf); raf = 0 }
  }
  function tick(now) {
    const el = (now - t0) / 1000
    for (const { p, c } of packets) {
      if (el < 1.6) { c.setAttribute('opacity', 0); continue }
      const k = ((el - 1.6) * 0.3 + p.phase) % 1
      const pt = p.el.getPointAtLength(k * p.len)
      c.setAttribute('cx', pt.x); c.setAttribute('cy', pt.y)
      const dim = active && !(p.e.from === active || p.e.to === active)
      c.setAttribute('opacity', Math.min(1, Math.min(k, 1 - k) * 8) * (dim ? 0.2 : 1))
    }
    raf = requestAnimationFrame(tick)
  }

  new ResizeObserver(() => layout()).observe(stage)
  document.fonts?.ready.then(layout)
  layout()
  root.classList.add('is-ready')
}
