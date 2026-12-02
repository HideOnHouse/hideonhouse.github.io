/**
 * Minimal headless Chrome/Edge driver over the DevTools protocol.
 * Zero dependencies: uses Node's built-in WebSocket (Node >= 22).
 * Used by render-og.mjs; handy for local checks too.
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean)

export function findChrome() {
  const p = CANDIDATES.find((c) => existsSync(c))
  if (!p) throw new Error('No Chrome/Edge found. Set CHROME_PATH.')
  return p
}

export async function launch({ userDataDir } = {}) {
  const dir = userDataDir ?? mkdtempSync(join(tmpdir(), 'pf-chrome-'))
  const proc = spawn(
    findChrome(),
    ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--force-color-profile=srgb', 'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'] }
  )
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = ''
    const to = setTimeout(() => reject(new Error('Chrome did not start')), 20000)
    proc.stderr.on('data', (d) => {
      buf += d
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/)
      if (m) { clearTimeout(to); resolve(m[1]) }
    })
  })
  const ws = new WebSocket(wsUrl)
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })
  let id = 0
  const pending = new Map()
  const listeners = new Set()
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data)
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result)
    } else {
      for (const l of listeners) l(msg)
    }
  }
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const mid = ++id
      pending.set(mid, { resolve, reject })
      ws.send(JSON.stringify({ id: mid, method, params, sessionId }))
    })

  async function newPage({ width = 1280, height = 800, dpr = 1, mobile = false, colorScheme, reducedMotion } = {}) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
    const s = (m, p) => send(m, p, sessionId)
    const events = []
    const on = (fn) => { const l = (msg) => msg.sessionId === sessionId && fn(msg); listeners.add(l); return () => listeners.delete(l) }
    on((msg) => events.push(msg))
    await s('Page.enable')
    await s('Runtime.enable')
    await s('Log.enable')
    await s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile })
    const features = []
    if (colorScheme) features.push({ name: 'prefers-color-scheme', value: colorScheme })
    if (reducedMotion) features.push({ name: 'prefers-reduced-motion', value: reducedMotion })
    if (features.length) await s('Emulation.setEmulatedMedia', { features })
    return {
      send: s,
      events,
      async goto(url, { settle = 600 } = {}) {
        const done = new Promise((r) => { const off = on((m) => { if (m.method === 'Page.loadEventFired') { off(); r() } }) })
        await s('Page.navigate', { url })
        await done
        await s('Runtime.evaluate', { expression: 'document.fonts ? document.fonts.ready.then(()=>1) : 1', awaitPromise: true })
        await new Promise((r) => setTimeout(r, settle))
      },
      async eval(expression) {
        const r = await s('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
        return r.result.value
      },
      async screenshot({ fullPage = false, clip } = {}) {
        let c = clip
        if (fullPage) {
          const { cssContentSize } = await s('Page.getLayoutMetrics')
          c = { x: 0, y: 0, width: width, height: Math.ceil(cssContentSize.height), scale: 1 }
        }
        const { data } = await s('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !!fullPage, ...(c ? { clip: c } : {}) })
        return Buffer.from(data, 'base64')
      },
      close: () => send('Target.closeTarget', { targetId }),
    }
  }

  async function close() {
    try { await send('Browser.close') } catch { /* already gone */ }
    ws.close()
    await new Promise((r) => setTimeout(r, 300))
    proc.kill()
    if (!userDataDir) try { rmSync(dir, { recursive: true, force: true }) } catch { /* locked */ }
  }
  return { newPage, close }
}
