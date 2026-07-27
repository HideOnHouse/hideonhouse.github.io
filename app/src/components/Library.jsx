import { getProgress } from '../lib/store.js'

export default function Library({ books, onOpen }) {
  return (
    <div className="wrap">
      <header className="lib-hero rise">
        <div className="kicker">주간 책방</div>
        <h1>책방</h1>
        <p>매주 한 편의 글을 조용히 들이는 곳. 서두르지 않고, 마음으로 읽습니다.</p>
      </header>

      {books.length === 0 ? (
        <div className="empty">아직 책이 없습니다.</div>
      ) : (
        <div className="shelf">
          {books.map((b, i) => (
            <BookCard key={b.slug} b={b} idx={i} onOpen={() => onOpen(b)} />
          ))}
        </div>
      )}
    </div>
  )
}

function BookCard({ b, idx, onOpen }) {
  const prog = getProgress(b.slug)
  const pct = prog?.pct ? Math.round(prog.pct * 100) : 0
  return (
    <button className="card rise" style={{ animationDelay: `${0.05 * idx + 0.1}s` }} onClick={onOpen}>
      <div className="cover" style={{ background: b.cover }}>
        <span className="spine" />
        <div className="ct">
          <div className="c-title">{b.title}</div>
        </div>
        {b.epigraph && <div className="c-epi">{b.epigraph}</div>}
      </div>
      <div className="meta">
        <div className="m-title">{b.title}</div>
        <div className="m-sub">
          {b.author}
          {b.author && ' · '}
          {b.chapters ? `${b.chapters}장` : ''} · 약 {b.minutes}분
        </div>
        {pct > 0 && (
          <span className="progress-chip">
            <span className="bar"><i style={{ width: `${pct}%` }} /></span>
            {pct}%
          </span>
        )}
      </div>
    </button>
  )
}
