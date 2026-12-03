// Shared page behaviour: language, theme, segmented controls, nav state, reveal-on-scroll, tooltip.
const root = document.documentElement
const store = {
  get: (k) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch { /* private mode */ } },
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export const lang = () => (root.dataset.lang === 'en' ? 'en' : 'ko')
export const t = (ko, en) => (lang() === 'en' ? en : ko)

/* ---- Segmented controls: keep the sliding thumb in sync ---------------- */
export function syncSeg(seg) {
  const inputs = [...seg.querySelectorAll('input')]
  const i = Math.max(0, inputs.findIndex((x) => x.checked))
  seg.style.setProperty('--n', inputs.length)
  seg.style.setProperty('--i', i)
}
document.querySelectorAll('.seg').forEach((seg) => {
  if (!seg.querySelector('.thumb')) seg.insertAdjacentHTML('afterbegin', '<span class="thumb" aria-hidden="true"></span>')
  syncSeg(seg)
  seg.addEventListener('change', () => syncSeg(seg))
})

/* ---- Language ---------------------------------------------------------- */
function applyLang(l) {
  root.dataset.lang = l
  root.lang = l
  document.querySelectorAll('[data-label-ko]').forEach((el) => el.setAttribute('aria-label', l === 'en' ? el.dataset.labelEn : el.dataset.labelKo))
  document.querySelectorAll('[data-title-ko]').forEach((el) => { document.title = l === 'en' ? el.dataset.titleEn : el.dataset.titleKo })
  document.querySelectorAll('input[name="lang"]').forEach((x) => { x.checked = x.value === l })
  document.querySelectorAll('.seg').forEach(syncSeg)
  root.dispatchEvent(new CustomEvent('langchange', { detail: l }))
}
document.querySelectorAll('input[name="lang"]').forEach((x) =>
  x.addEventListener('change', () => { if (x.checked) { store.set('lang', x.value); applyLang(x.value) } })
)
applyLang(lang())

/* ---- Theme ------------------------------------------------------------- */
const sysDark = matchMedia('(prefers-color-scheme: dark)')
export const isDark = () => root.dataset.theme ? root.dataset.theme === 'dark' : sysDark.matches
function applyTheme(th) {
  root.dataset.theme = th
  document.querySelectorAll('.theme-btn').forEach((b) => b.setAttribute('aria-pressed', String(th === 'dark')))
  root.dispatchEvent(new CustomEvent('themechange'))
}
if (!root.dataset.theme) root.dataset.theme = sysDark.matches ? 'dark' : 'light'
applyTheme(root.dataset.theme)
document.querySelectorAll('.theme-btn').forEach((b) =>
  b.addEventListener('click', () => {
    const next = isDark() ? 'light' : 'dark'
    store.set('theme', next)
    // Cross-fade the whole page instead of snapping (View Transitions where available)
    if (document.startViewTransition && !reducedMotion()) document.startViewTransition(() => applyTheme(next))
    else applyTheme(next)
  })
)
sysDark.addEventListener('change', (e) => { if (!store.get('theme')) applyTheme(e.matches ? 'dark' : 'light') })

/* ---- Nav hairline once the page scrolls --------------------------------- */
const nav = document.querySelector('.nav')
if (nav) {
  const onScroll = () => nav.classList.toggle('is-stuck', scrollY > 8)
  addEventListener('scroll', onScroll, { passive: true })
  onScroll()
}

/* ---- Reveal on scroll ---------------------------------------------------- */
const io = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target) }
}, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 })
document.querySelectorAll('[data-reveal]').forEach((el) => io.observe(el))

/* ---- Tooltip -------------------------------------------------------------- */
let tipEl
export function tip(html, x, y) {
  if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tip'; tipEl.setAttribute('role', 'presentation'); document.body.append(tipEl) }
  if (html == null) { tipEl.classList.remove('is-on'); return }
  tipEl.innerHTML = html
  const r = tipEl.getBoundingClientRect()
  const px = Math.min(innerWidth - r.width - 12, Math.max(12, x + 14))
  const py = y - r.height - 14 < 8 ? y + 18 : y - r.height - 14
  tipEl.style.left = px + 'px'
  tipEl.style.top = py + 'px'
  tipEl.classList.add('is-on')
}

/* ---- CSS variable reader (for canvas/SVG drawing) ------------------------- */
export function cssVars(names) {
  const cs = getComputedStyle(root)
  const o = {}
  for (const n of names) o[n] = cs.getPropertyValue('--' + n).trim()
  return o
}

/* ---- Mobile menu (a <details>, so it also opens without JS) ---------------- */
document.querySelectorAll('.nav-menu').forEach((m) => {
  const close = () => { if (m.open) m.open = false }
  m.addEventListener('click', (e) => { if (e.target.closest('a')) close() })
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && m.open) { close(); m.querySelector('summary').focus() } })
  document.addEventListener('pointerdown', (e) => { if (!m.contains(e.target)) close() })
  matchMedia('(min-width: 761px)').addEventListener('change', close)
})

/* ---- Disclosure lists: "expand all" toggles ------------------------------ */
document.querySelectorAll('[data-expand]').forEach((btn) => {
  const scope = btn.closest('[data-ledger],[data-declog],[data-tl]')
  const items = () => [...scope.querySelectorAll('details')]
  const label = () => {
    const open = items().every((d) => d.open)
    btn.setAttribute('aria-pressed', String(open))
    btn.innerHTML = open ? '<span lang="ko">모두 접기</span><span lang="en">Collapse all</span>' : '<span lang="ko">모두 펼치기</span><span lang="en">Expand all</span>'
  }
  btn.addEventListener('click', () => { const open = btn.getAttribute('aria-pressed') !== 'true'; items().forEach((d) => { d.open = open }); label() })
  items().forEach((d) => d.addEventListener('toggle', label))
})
