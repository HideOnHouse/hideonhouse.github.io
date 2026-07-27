import { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { parseBook } from '../lib/book.js'
import { getProgress, saveProgress } from '../lib/store.js'
import { Icon } from './icons.jsx'

export default function Reader({ book, settings, onExit, onOpenSettings }) {
  const [raw, setRaw] = useState(null)
  const [err, setErr] = useState(false)
  const [tocOpen, setTocOpen] = useState(false)

  useEffect(() => {
    let alive = true
    setRaw(null); setErr(false)
    fetch(`${import.meta.env.BASE_URL}${book.file}`)
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.text() })
      .then((t) => { if (alive) setRaw(t) })
      .catch(() => { if (alive) setErr(true) })
    return () => { alive = false }
  }, [book.file])

  const parsed = useMemo(() => (raw ? parseBook(raw) : null), [raw])

  if (err) return <ReaderShell book={book} onExit={onExit} onOpenSettings={onOpenSettings}><div className="empty">글을 불러오지 못했습니다.</div></ReaderShell>
  if (!parsed) return <ReaderShell book={book} onExit={onExit} onOpenSettings={onOpenSettings}><div className="spinner" /></ReaderShell>

  return (
    <ReaderShell
      book={book}
      onExit={onExit}
      onOpenSettings={onOpenSettings}
      onOpenToc={() => setTocOpen(true)}
    >
      {settings.mode === 'paged' ? (
        <PagedBody book={book} parsed={parsed} tocOpen={tocOpen} setTocOpen={setTocOpen} settings={settings} />
      ) : (
        <ScrollBody book={book} parsed={parsed} tocOpen={tocOpen} setTocOpen={setTocOpen} />
      )}
    </ReaderShell>
  )
}

function ReaderShell({ book, children, onExit, onOpenSettings, onOpenToc }) {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const fn = () => setScrolled(window.scrollY > 8)
    window.addEventListener('scroll', fn, { passive: true })
    return () => window.removeEventListener('scroll', fn)
  }, [])
  return (
    <>
      <div className={`topbar ${scrolled ? 'scrolled' : ''}`}>
        <button className="iconbtn" onClick={onExit} aria-label="책방으로"><Icon.Back /></button>
        {onOpenToc && <button className="iconbtn" onClick={onOpenToc} aria-label="목차"><Icon.List /></button>}
        <div className="spacer" />
        <span className="back-row" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{book.title}</span>
        <div className="spacer" />
        <button className="iconbtn" onClick={onOpenSettings} aria-label="읽기 설정"><Icon.Aa /></button>
      </div>
      {children}
    </>
  )
}

function Head({ book }) {
  return (
    <header className="reader-head fadein">
      {book.author && <div className="r-author">{book.author}</div>}
      <h1>{book.title}</h1>
      {book.epigraph && <div className="r-epi">“{book.epigraph}”</div>}
    </header>
  )
}

function Chapters({ parsed }) {
  return parsed.chapters.map((c, i) => (
    <section className="chapter" id={`ch-${i}`} key={i}>
      {c.label && <span className="chapter-no">{c.label}</span>}
      <div dangerouslySetInnerHTML={{ __html: c.html }} />
    </section>
  ))
}

/* ---------------- Scroll mode ---------------- */
function ScrollBody({ book, parsed, tocOpen, setTocOpen }) {
  const rootRef = useRef(null)
  const [progress, setProgress] = useState(0)
  const [current, setCurrent] = useState(0)

  // Reading progress + current chapter tracking.
  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement
      const max = doc.scrollHeight - doc.clientHeight
      const pct = max > 0 ? Math.min(window.scrollY / max, 1) : 0
      setProgress(pct)
      // find current chapter
      const secs = rootRef.current?.querySelectorAll('.chapter') || []
      let cur = 0
      secs.forEach((s, i) => { if (s.getBoundingClientRect().top < window.innerHeight * 0.4) cur = i })
      setCurrent(cur)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => window.removeEventListener('scroll', onScroll)
  }, [parsed])

  // Debounced save.
  useEffect(() => {
    const id = setTimeout(() => saveProgress(book.slug, { pct: progress, chapter: current, y: window.scrollY, mode: 'scroll' }), 400)
    return () => clearTimeout(id)
  }, [progress, current, book.slug])

  // Restore scroll position once. Handles cross-mode: if the last session was
  // paged, land at the same relative point via saved pct.
  useEffect(() => {
    const p = getProgress(book.slug)
    if (!p) return
    const restore = () => {
      if (p.mode === 'scroll' && p.y) {
        window.scrollTo(0, p.y)
      } else if (typeof p.pct === 'number' && p.pct > 0) {
        const doc = document.documentElement
        window.scrollTo(0, p.pct * (doc.scrollHeight - doc.clientHeight))
      } else if (p.chapter) {
        document.getElementById(`ch-${p.chapter}`)?.scrollIntoView()
      }
    }
    // Wait for fonts/layout so scrollHeight is final.
    requestAnimationFrame(() => requestAnimationFrame(restore))
    if (document.fonts?.ready) document.fonts.ready.then(restore)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Reveal-on-scroll for paragraphs.
  useEffect(() => {
    const ps = rootRef.current?.querySelectorAll('.chapter p') || []
    if (!('IntersectionObserver' in window)) { ps.forEach((p) => p.classList.add('seen')); return }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('seen'); io.unobserve(e.target) } })
    }, { rootMargin: '0px 0px -12% 0px' })
    ps.forEach((p) => io.observe(p))
    return () => io.disconnect()
  }, [parsed])

  const jump = useCallback((i) => {
    setTocOpen(false)
    document.getElementById(`ch-${i}`)?.scrollIntoView({ behavior: 'smooth' })
  }, [setTocOpen])

  return (
    <div className="reader reveal" ref={rootRef}>
      <div className="readbar" style={{ width: `${progress * 100}%` }} />
      <div className="wrap">
        <Head book={book} />
        <div className="prose"><Chapters parsed={parsed} /></div>
      </div>
      {tocOpen && <Toc parsed={parsed} current={current} onJump={jump} onClose={() => setTocOpen(false)} />}
    </div>
  )
}

/* ---------------- Paged mode ----------------
   A fixed-size window (.paged-viewport) frames the prose, which is laid out
   in CSS columns exactly one viewport-width wide. Turning a page slides the
   prose left by one column width — a real page turn. Page width is measured
   from the live element so column width and the translate always agree
   (the previous fixed 544px column caused clipping on phones). */
function PagedBody({ book, parsed, tocOpen, setTocOpen, settings }) {
  const viewportRef = useRef(null)
  const proseRef = useRef(null)
  const [page, setPage] = useState(0)
  const [pages, setPages] = useState(1)
  const [stride, setStride] = useState(0) // real per-page slide distance (px)
  const restored = useRef(false)

  // Set the column width to the viewport's inner width, then measure the REAL
  // column stride from the rendered layout. The browser's used column width can
  // differ from the requested column-width (it distributes slack), so computing
  // stride as colW+gap drifts a few px per page and clips text. Reading the
  // actual distance between consecutive column boxes keeps the slide exact.
  const measure = useCallback(() => {
    const vp = viewportRef.current
    const el = proseRef.current
    if (!vp || !el) return
    const cs = getComputedStyle(vp)
    const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight)
    const inner = vp.clientWidth - padX
    const g = Math.round(Math.min(Math.max(inner * 0.11, 24), 56))
    el.style.setProperty('--col-w', `${inner}px`)
    el.style.setProperty('--col-gap', `${g}px`)

    // Column start positions, transform-independent (both offsets carry the
    // same translate). Distinct lefts == one per column; even spacing == stride.
    const base = el.getBoundingClientRect().left
    const kids = el.querySelectorAll('p, .chapter-no, h1, .paged-head')
    const lefts = [...new Set([...kids].map((k) => Math.round(k.getBoundingClientRect().left - base)))].sort((a, b) => a - b)
    let st = inner + g // fallback
    if (lefts.length >= 2) {
      const diffs = lefts.slice(1).map((v, i) => v - lefts[i]).filter((d) => d > 4)
      diffs.sort((a, b) => a - b)
      if (diffs.length) st = diffs[Math.floor(diffs.length / 2)] // median gap = stride
    }
    const maxLeft = lefts.length ? lefts[lefts.length - 1] : 0
    const total = Math.max(1, Math.round(maxLeft / st) + 1)
    setStride(st)
    setPages(total)
    return { stride: st, total }
  }, [])

  // Re-measure on layout-affecting changes. Wait for fonts so wrapping is final.
  useEffect(() => {
    restored.current = false
    let raf = requestAnimationFrame(() => requestAnimationFrame(measure))
    const onResize = () => measure()
    window.addEventListener('resize', onResize)
    if (document.fonts?.ready) document.fonts.ready.then(() => measure())
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', onResize) }
  }, [measure, parsed, settings.sizeIdx, settings.font])

  // Restore saved page once we know how many there are (run once per book).
  useEffect(() => {
    if (restored.current || pages <= 1 || !stride) return
    restored.current = true
    const p = getProgress(book.slug)
    if (p?.mode === 'paged' && p.page) setPage(Math.min(p.page, pages - 1))
    else if (p?.pct) setPage(Math.round(p.pct * (pages - 1)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages, stride])

  // Persist progress (also readable by scroll mode via pct).
  useEffect(() => {
    saveProgress(book.slug, { pct: pages > 1 ? page / (pages - 1) : 0, page, mode: 'paged' })
  }, [page, pages, book.slug])

  const go = useCallback((d) => {
    setPage((p) => Math.min(Math.max(p + d, 0), pages - 1))
  }, [pages])

  // Keyboard.
  useEffect(() => {
    const key = (e) => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); go(1) }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(-1) }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [go])

  // Swipe (horizontal) — ignore mostly-vertical drags.
  const touch = useRef(null)
  const onTouchStart = (e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }
  const onTouchEnd = (e) => {
    if (!touch.current) return
    const dx = e.changedTouches[0].clientX - touch.current.x
    const dy = e.changedTouches[0].clientY - touch.current.y
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1)
    touch.current = null
  }
  // Tap zones: right third → next, left third → prev, middle → nothing.
  const onTap = (e) => {
    const x = e.clientX / window.innerWidth
    if (x > 0.68) go(1)
    else if (x < 0.32) go(-1)
  }

  const jump = useCallback((i) => {
    setTocOpen(false)
    const target = document.getElementById(`ch-${i}`)
    if (target && stride) setPage(Math.round(target.offsetLeft / stride))
  }, [stride, setTocOpen])

  const currentChapter = useMemo(() => {
    if (!stride) return 0
    const secs = proseRef.current?.querySelectorAll('.chapter') || []
    let cur = 0
    secs.forEach((s, i) => { if (Math.round(s.offsetLeft / stride) <= page) cur = i })
    return cur
  }, [page, stride])

  const pct = pages > 1 ? (page / (pages - 1)) * 100 : 0

  return (
    <div
      className="reader paged"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onClick={onTap}
    >
      <div className="paged-viewport" ref={viewportRef}>
        <div
          className="prose"
          ref={proseRef}
          style={{ transform: `translate3d(-${page * stride}px, 0, 0)` }}
        >
          <PagedHead book={book} />
          <Chapters parsed={parsed} />
        </div>
      </div>

      <div className="pager" onClick={(e) => e.stopPropagation()}>
        <button className="iconbtn" onClick={() => go(-1)} disabled={page === 0} style={{ transform: 'scaleX(-1)' }} aria-label="이전"><Icon.Chevron /></button>
        <div className="pager-mid">
          <span className="count">{page + 1} / {pages}</span>
          <span className="track"><i style={{ width: `${pct}%` }} /></span>
        </div>
        <button className="iconbtn" onClick={() => go(1)} disabled={page >= pages - 1} aria-label="다음"><Icon.Chevron /></button>
      </div>

      {tocOpen && <Toc parsed={parsed} current={currentChapter} onJump={jump} onClose={() => setTocOpen(false)} />}
    </div>
  )
}

function PagedHead({ book }) {
  return (
    <header className="paged-head" style={{ breakInside: 'avoid-column' }}>
      {book.author && <div className="r-author">{book.author}</div>}
      <h1>{book.title}</h1>
      {book.epigraph && <div className="r-epi">“{book.epigraph}”</div>}
    </header>
  )
}

/* ---------------- TOC panel ---------------- */
function Toc({ parsed, current, onJump, onClose }) {
  return (
    <div onClick={(e) => e.stopPropagation()}>
      <div className="scrim" onClick={onClose} />
      <nav className="panel toc" aria-label="목차">
        <div className="back-row" style={{ marginBottom: '1rem', justifyContent: 'space-between' }}>
          <h3 style={{ margin: 0 }}>목차</h3>
          <button className="iconbtn" onClick={onClose} aria-label="닫기"><Icon.Close /></button>
        </div>
        {parsed.chapters.map((c, i) => (
          <button key={i} className={`toc-item ${i === current ? 'current' : ''}`} onClick={() => onJump(i)}>
            <span className="n">{c.label || i + 1}</span>
            <span className="t">{firstLine(c.html)}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}

function firstLine(html) {
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  return text.length > 22 ? text.slice(0, 22) + '…' : text
}
