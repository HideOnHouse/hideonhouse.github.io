import { Icon } from './icons.jsx'

// Bottom-sheet settings: theme, font, size, reading mode.
export default function Settings({ s, onClose }) {
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="panel sheet" role="dialog" aria-label="읽기 설정">
        <div className="grip" />
        <h3>읽기 설정</h3>

        <div className="set-row">
          <div className="label">테마</div>
          <div className="segmented">
            {[['light', '종이'], ['dark', '밤'], ['system', '시스템']].map(([v, t]) => (
              <button key={v} className={s.theme === v ? 'on' : ''} onClick={() => s.setTheme(v)}>{t}</button>
            ))}
          </div>
        </div>

        <div className="set-row">
          <div className="label">글꼴</div>
          <div className="segmented">
            {[['batang', '고운바탕'], ['dodum', '고운돋움']].map(([v, t]) => (
              <button key={v} className={s.font === v ? 'on' : ''} onClick={() => s.setFont(v)}>{t}</button>
            ))}
          </div>
        </div>

        <div className="set-row">
          <div className="label">글자 크기</div>
          <div className="stepper">
            <button className="iconbtn" onClick={() => s.stepSize(-1)} aria-label="작게">
              <span style={{ fontFamily: 'var(--font-serif)', fontSize: '0.9rem' }}>가</span>
            </button>
            <div className="val">{s.sizePct}% <small>기준</small></div>
            <button className="iconbtn" onClick={() => s.stepSize(1)} aria-label="크게">
              <span style={{ fontFamily: 'var(--font-serif)', fontSize: '1.3rem' }}>가</span>
            </button>
          </div>
        </div>

        <div className="set-row" style={{ marginBottom: 0 }}>
          <div className="label">읽기 방식</div>
          <div className="segmented">
            {[['scroll', '스크롤'], ['paged', '책장 넘기기']].map(([v, t]) => (
              <button key={v} className={s.mode === v ? 'on' : ''} onClick={() => s.setMode(v)}>{t}</button>
            ))}
          </div>
        </div>

        <button className="iconbtn" onClick={onClose} style={{ position: 'absolute', top: '1.2rem', right: 'var(--step)' }} aria-label="닫기">
          <Icon.Close />
        </button>
      </div>
    </>
  )
}
