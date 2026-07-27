// Tiny localStorage-backed settings + reading progress.
import { useEffect, useState, useCallback } from 'react'

const KEY = {
  theme: 'reader.theme', // 'system' | 'light' | 'dark'
  font: 'reader.font', // 'batang' | 'dodum'
  size: 'reader.size', // number (rem base steps)
  mode: 'reader.mode', // 'scroll' | 'paged'
}

const FONTS = {
  batang: "'Gowun Batang', 'Nanum Myeongjo', serif",
  dodum: "'Gowun Dodum', system-ui, sans-serif",
}

const SIZES = [1.0, 1.0625, 1.125, 1.1875, 1.25, 1.375, 1.5] // rem

export function useSettings() {
  const [theme, setThemeState] = useState(() => localStorage.getItem(KEY.theme) || 'system')
  const [font, setFontState] = useState(() => localStorage.getItem(KEY.font) || 'batang')
  const [sizeIdx, setSizeIdx] = useState(() => {
    const v = parseInt(localStorage.getItem(KEY.size) ?? '2', 10)
    return Number.isFinite(v) ? Math.min(Math.max(v, 0), SIZES.length - 1) : 2
  })
  const [mode, setModeState] = useState(() => localStorage.getItem(KEY.mode) || 'scroll')

  // Apply theme to <html>.
  const applyTheme = useCallback((t) => {
    const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [])

  useEffect(() => {
    applyTheme(theme)
    if (theme !== 'system') return
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const fn = () => applyTheme('system')
    mq.addEventListener('change', fn)
    return () => mq.removeEventListener('change', fn)
  }, [theme, applyTheme])

  // Apply type variables.
  useEffect(() => {
    const root = document.documentElement.style
    root.setProperty('--reader-font', FONTS[font] || FONTS.batang)
    root.setProperty('--reader-size', `${SIZES[sizeIdx]}rem`)
  }, [font, sizeIdx])

  const setTheme = (t) => { setThemeState(t); localStorage.setItem(KEY.theme, t) }
  const setFont = (f) => { setFontState(f); localStorage.setItem(KEY.font, f) }
  const setMode = (m) => { setModeState(m); localStorage.setItem(KEY.mode, m) }
  const stepSize = (d) => setSizeIdx((i) => {
    const n = Math.min(Math.max(i + d, 0), SIZES.length - 1)
    localStorage.setItem(KEY.size, String(n))
    return n
  })

  return {
    theme, setTheme,
    font, setFont,
    sizeIdx, stepSize, sizePct: Math.round(SIZES[sizeIdx] / SIZES[2] * 100),
    mode, setMode,
  }
}

// --- Per-book reading progress ---
const progressKey = (slug) => `reader.progress.${slug}`

export function getProgress(slug) {
  try {
    return JSON.parse(localStorage.getItem(progressKey(slug))) || null
  } catch { return null }
}

export function saveProgress(slug, data) {
  try { localStorage.setItem(progressKey(slug), JSON.stringify(data)) } catch {}
}
