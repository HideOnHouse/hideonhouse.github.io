// Case page: architecture diagram, iteration scroll-spy, decision deep links, widget loader.
// Everything here enhances markup that is fully readable without JS.
import './site.js'
import './diagram.js'
import { lang } from './site.js'

/* ---- Iterations: the sticky ruler follows the entry you are reading -------- */
const tl = document.querySelector('[data-tl]')
if (tl) {
  const items = [...tl.querySelectorAll('.tl-item')]
  const marks = [...tl.querySelectorAll('.tl-mark')]
  const prog = tl.querySelector('.tl-progress')
  const now = tl.querySelector('.tl-now')
  let cur = -1
  function setCur(i) {
    if (i === cur) return
    cur = i
    items.forEach((el, j) => el.classList.toggle('is-cur', j === i))
    marks.forEach((m, j) => { m.classList.toggle('is-cur', j === i); m.classList.toggle('is-past', j < i); if (j === i) m.setAttribute('aria-current', 'step'); else m.removeAttribute('aria-current') })
    const x = +marks[i].style.getPropertyValue('--x')
    prog.style.transform = `scaleX(${x})`
    now.style.setProperty('--x', Math.min(0.94, Math.max(0.06, x)))
    now.textContent = items[i].querySelector('.tl-when').lastChild.textContent
  }
  const spy = () => {
    const line = innerHeight * 0.45
    let best = 0
    items.forEach((el, j) => { if (el.getBoundingClientRect().top < line) best = j })
    setCur(best)
  }
  addEventListener('scroll', spy, { passive: true })
  spy()
  // Dots that share a month would sit on top of each other: keep at least 14px between them
  const track = tl.querySelector('.tl-track')
  function spread() {
    const w = track.clientWidth
    let last = -Infinity
    marks.map((m) => ({ m, x: +m.style.getPropertyValue('--x') * w })).sort((a, b) => a.x - b.x).forEach(({ m, x }) => {
      const nx = Math.max(x, last + 14)
      m.style.transform = nx > x ? `translateX(${nx - x}px)` : ''
      last = nx
    })
  }
  new ResizeObserver(spread).observe(track)
}

/* ---- Decision log: open the entry a link points at ------------------------- */
function openFromHash() {
  const id = decodeURIComponent(location.hash.slice(1))
  const el = id && document.getElementById(id)
  const d = el && (el.tagName === 'DETAILS' ? el : el.querySelector(':scope > details'))
  if (d) { d.open = true; requestAnimationFrame(() => el.scrollIntoView({ block: 'start' })) }
}
addEventListener('hashchange', openFromHash)
openFromHash()

/* ---- Widgets: mount(root, {lang}) if the module exists, keep the fallback otherwise -- */
document.querySelectorAll('.widget[data-module]').forEach(async (host) => {
  const fallback = host.innerHTML
  let inst = null
  const io = new IntersectionObserver(async (es) => {
    if (!es.some((e) => e.isIntersecting)) return
    io.disconnect()
    try {
      const mod = await import(host.dataset.module)
      host.innerHTML = ''
      inst = (await mod.mount(host, { lang: lang() })) || null
      host.classList.add('is-mounted')
    } catch (err) {
      host.innerHTML = fallback
      host.classList.add('is-failed')
      console.warn(`widget ${host.dataset.widget} failed to mount`, err)
      return
    }
    document.documentElement.addEventListener('langchange', async () => {
      if (inst && typeof inst.setLang === 'function') { inst.setLang(lang()); return }
      try {
        inst?.destroy?.()
        const mod = await import(host.dataset.module)
        host.innerHTML = ''
        inst = (await mod.mount(host, { lang: lang() })) || null
      } catch { host.innerHTML = fallback }
    })
  }, { rootMargin: '400px 0px' })
  io.observe(host)
})
