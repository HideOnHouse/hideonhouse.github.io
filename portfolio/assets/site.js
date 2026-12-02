// HideOnHouse portfolio: progressive enhancement only.
// Content is fully rendered in the HTML; this adds the language/theme toggles,
// scroll reveals and the active-section indicators.

const root = document.documentElement
const LANG_KEY = 'portfolio.lang'
const THEME_KEY = 'portfolio.theme'
const store = {
  get(k) { try { return localStorage.getItem(k) } catch { return null } },
  set(k, v) { try { localStorage.setItem(k, v) } catch { /* private mode */ } },
}

/* ---------- language ---------- */
function applyLang(lang, { persist = false } = {}) {
  root.setAttribute('data-lang', lang)
  root.lang = lang
  const title = root.dataset[lang === 'en' ? 'titleEn' : 'titleKo']
  if (title) document.title = title
  const desc = root.dataset[lang === 'en' ? 'descEn' : 'descKo']
  const meta = document.querySelector('meta[name="description"]')
  if (desc && meta) meta.setAttribute('content', desc)
  for (const el of document.querySelectorAll('[data-aria-ko]')) {
    el.setAttribute('aria-label', lang === 'en' ? el.dataset.ariaEn : el.dataset.ariaKo)
  }
  for (const b of document.querySelectorAll('[data-set-lang]')) {
    b.setAttribute('aria-pressed', String(b.dataset.setLang === lang))
  }
  if (persist) {
    store.set(LANG_KEY, lang)
    // Keep a shared ?lang= link honest: drop it once the visitor chooses.
    const url = new URL(location.href)
    if (url.searchParams.has('lang')) {
      url.searchParams.delete('lang')
      history.replaceState(history.state, '', url.pathname + url.search + url.hash)
    }
  }
}
applyLang(root.getAttribute('data-lang') === 'en' ? 'en' : 'ko')
for (const b of document.querySelectorAll('[data-set-lang]')) {
  b.addEventListener('click', () => applyLang(b.dataset.setLang, { persist: true }))
}

/* ---------- theme ---------- */
const mq = matchMedia('(prefers-color-scheme: dark)')
const effectiveTheme = () => root.getAttribute('data-theme') || (mq.matches ? 'dark' : 'light')
const THEME_LABEL = {
  ko: { dark: '밝은 테마로 전환', light: '어두운 테마로 전환' },
  en: { dark: 'Switch to light theme', light: 'Switch to dark theme' },
}
function syncThemeUi() {
  const theme = effectiveTheme()
  const dark = theme === 'dark'
  for (const b of document.querySelectorAll('[data-theme-toggle]')) {
    b.dataset.ariaKo = THEME_LABEL.ko[theme]
    b.dataset.ariaEn = THEME_LABEL.en[theme]
    b.setAttribute('aria-label', THEME_LABEL[root.lang === 'en' ? 'en' : 'ko'][theme])
  }
  // Explicit choice overrides the media-scoped theme-color tags.
  if (root.hasAttribute('data-theme')) {
    for (const m of document.querySelectorAll('meta[name="theme-color"]')) {
      m.setAttribute('content', dark ? '#0f0f0d' : '#f3f0e8')
    }
  }
}
for (const b of document.querySelectorAll('[data-theme-toggle]')) {
  b.addEventListener('click', () => {
    const next = effectiveTheme() === 'dark' ? 'light' : 'dark'
    root.setAttribute('data-theme', next)
    store.set(THEME_KEY, next)
    syncThemeUi()
  })
}
mq.addEventListener?.('change', syncThemeUi)
syncThemeUi()

/* ---------- masthead border once scrolled ---------- */
const mast = document.querySelector('.mast')
if (mast) {
  const onScroll = () => mast.classList.toggle('is-stuck', scrollY > 8)
  addEventListener('scroll', onScroll, { passive: true })
  onScroll()
}

/* ---------- reveal on scroll ---------- */
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
const reveals = document.querySelectorAll('.reveal')
if ('IntersectionObserver' in window && !reduce && reveals.length) {
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          e.target.classList.add('is-in')
          io.unobserve(e.target)
        }
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.05 }
  )
  // Anything already on screen (or above it, e.g. after a hash jump) shows at once.
  const vh = innerHeight
  reveals.forEach((el, i) => {
    const r = el.getBoundingClientRect()
    if (r.top < vh * 0.92) {
      el.style.transitionDelay = `${Math.min(i, 6) * 60}ms`
      requestAnimationFrame(() => el.classList.add('is-in'))
    } else {
      io.observe(el)
    }
  })
  root.classList.add('reveal-ready')
} else {
  reveals.forEach((el) => el.classList.add('is-in'))
}

/* ---------- active section in nav / table of contents ---------- */
function spy(linkSelector) {
  const links = [...document.querySelectorAll(linkSelector)]
  const map = new Map()
  for (const a of links) {
    const id = decodeURIComponent(a.hash.slice(1))
    const sec = id && document.getElementById(id)
    if (sec) map.set(sec, a)
  }
  if (!map.size || !('IntersectionObserver' in window)) return
  const visible = new Set()
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) e.isIntersecting ? visible.add(e.target) : visible.delete(e.target)
      const first = [...map.keys()].find((s) => visible.has(s))
      for (const [s, a] of map) {
        const on = s === first
        a.classList.toggle('is-active', on)
        on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')
      }
    },
    { rootMargin: '-35% 0px -55% 0px' }
  )
  map.forEach((_, s) => io.observe(s))
}
spy('.is-home .mast__nav a')
spy('.toc a')
