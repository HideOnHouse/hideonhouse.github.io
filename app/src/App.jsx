import { useEffect, useState, useCallback } from 'react'
import Library from './components/Library.jsx'
import Reader from './components/Reader.jsx'
import Settings from './components/Settings.jsx'
import { useSettings } from './lib/store.js'

export default function App() {
  const settings = useSettings()
  const [books, setBooks] = useState(null)
  const [current, setCurrent] = useState(null) // book object or null
  const [showSettings, setShowSettings] = useState(false)

  // Load manifest.
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}books/books.json`)
      .then((r) => r.json())
      .then((d) => setBooks(d.books || []))
      .catch(() => setBooks([]))
  }, [])

  // Route via hash so back button works: #/book-slug
  const openBook = useCallback((b) => {
    setCurrent(b)
    history.pushState({ slug: b.slug }, '', `#/${b.slug}`)
    window.scrollTo(0, 0)
  }, [])

  const exit = useCallback(() => {
    setCurrent(null)
    if (location.hash) history.pushState({}, '', location.pathname)
    window.scrollTo(0, 0)
  }, [])

  // Sync with hash (deep link + back/forward).
  useEffect(() => {
    if (!books) return
    const sync = () => {
      const m = location.hash.match(/^#\/(.+)$/)
      const b = m ? books.find((x) => x.slug === decodeURIComponent(m[1])) : null
      setCurrent(b || null)
    }
    sync()
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [books])

  if (books === null) return <div className="spinner" />

  return (
    <>
      {current ? (
        <Reader
          book={current}
          settings={settings}
          onExit={exit}
          onOpenSettings={() => setShowSettings(true)}
        />
      ) : (
        <>
          <div className="topbar">
            <span className="brand">책방</span>
            <div className="spacer" />
            <button className="iconbtn" onClick={() => setShowSettings(true)} aria-label="설정">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                <path d="M3 18L7.5 6l4.5 12M4.3 14h6.4" />
                <path d="M20.5 18v-6.2a2.3 2.3 0 00-4.3-1.1M16.2 15.4c0 1.4 1 2.2 2.2 2.2s2.1-.8 2.1-2.2c0-1.3-1.2-1.6-2.4-1.7-1-.1-1.9-.4-1.9-1.4" />
              </svg>
            </button>
          </div>
          <Library books={books} onOpen={openBook} />
        </>
      )}

      {showSettings && <Settings s={settings} onClose={() => setShowSettings(false)} />}
    </>
  )
}
