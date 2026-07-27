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

  // Restore scroll position once.
  useEffect(() => {
    const p = getProgress(book.slug)
    if (p?.mode === 'scroll' && p.y) {
      requestAnimationFrame(() => window.scrollTo(0, p.y))
    } else if (p?.chapter) {
      requestAnimationFrame(() => document.getElementById(`ch-${p.chapter}`)?.scrollIntoView())
    }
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

/* ---------------- Paged mode ---------------- */
function PagedBody({ book, parsed, tocOpen, setTocOpen, settings }) {
  const proseRef = useRef(null)
  const [page, setPage] = useState(0)
  const [pages, setPages] = useState(1)
  const [pageW, setPageW] = useState(0)

  const measure = useCallback(() => {
    const el = proseRef.current
    if (!el) return
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0
    const w = el.clientWidth + gap
    setPageW(w)
    const total = Math.max(1, Math.round(el.scrollWidth / w))
    setPages(total)
  }, [])

  useEffect(() => {
    // Wait for fonts/layout, then measure.
    const t = setTimeout(measure, 60)
    window.addEventListener('resize', measure)
    if (document.fonts?.ready) document.fonts.ready.then(measure)
    return () => { clearTimeout(t); window.removeEventListener('resize', measure) }
  }, [measure, parsed, settings.sizeIdx, settings.font])

  // Restore page once measured.
  useEffect(() => {
    const p = getProgress(book.slug)
    if (p?.mode === 'paged' && p.page && pages > 1) {
      setPage(Math.min(p.page, pages - 1))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages])

  useEffect(() => {
    saveProgress(book.slug, { pct: pages > 1 ? page / (pages - 1) : 0, page, mode: 'paged' })
  }, [page, pages, book.slug])

  const go = useCallback((d) => setPage((p) => Math.min(Math.max(p + d, 0), pages - 1)), [pages])

  // Keyboard + swipe.
  useEffect(() => {
    const key = (e) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1) }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [go])

  const touch = useRef(null)
  const onTouchStart = (e) => { touch.current = e.touches[0].clientX }
  const onTouchEnd = (e) => {
    if (touch.current == null) return
    const dx = e.changedTouches[0].clientX - touch.current
    if (Math.abs(dx) > 45) go(dx < 0 ? 1 : -1)
    touch.current = null
  }
  const onTap = (e) => {
    // tap right third → next, left third → prev
    const x = e.clientX / window.innerWidth
    if (x > 0.66) go(1)
    else if (x < 0.34) go(-1)
  }

  const jump = useCallback((i) => {
    setTocOpen(false)
    const target = document.getElementById(`ch-${i}`)
    if (target && pageW) {
      const offset = target.offsetLeft
      setPage(Math.round(offset / pageW))
    }
  }, [pageW, setTocOpen])

  const currentChapter = useMemo(() => {
    if (!pageW) return 0
    const secs = proseRef.current?.querySelectorAll('.chapter') || []
    let cur = 0
    secs.forEach((s, i) => { if (Math.floor(s.offsetLeft / pageW) <= page) cur = i })
    return cur
  }, [page, pageW])

  return (
    <div
      className="reader paged"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onClick={onTap}
      style={{ '--page-h': '78dvh' }}
    >
      <div className="wrap">
        <div
          className="prose"
          ref={proseRef}
          style={{ transform: `translateX(-${page * pageW}px)` }}
        >
          {/* First "page" head inlined for paged mode */}
          <PagedHead book={book} />
          <Chapters parsed={parsed} />
        </div>
      </div>

      <div className="pager" onClick={(e) => e.stopPropagation()}>
        <button className="iconbtn" onClick={() => go(-1)} disabled={page === 0} style={{ transform: 'scaleX(-1)' }} aria-label="이전"><Icon.Chevron /></button>
        <span className="count">{page + 1} / {pages}</span>
        <button className="iconbtn" onClick={() => go(1)} disabled={page >= pages - 1} aria-label="다음"><Icon.Chevron /></button>
      </div>

      {tocOpen && <Toc parsed={parsed} current={currentChapter} onJump={jump} onClose={() => setTocOpen(false)} />}
    </div>
  )
}

function PagedHead({ book }) {
  return (
    <div style={{ breakInside: 'avoid' }}>
      {book.author && <div className="r-author" style={{ textAlign: 'center' }}>{book.author}</div>}
      <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '2.4rem', textAlign: 'center', margin: '0.6rem 0 2rem' }}>{book.title}</h1>
    </div>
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
