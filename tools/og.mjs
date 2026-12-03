// Renders tools/og/index.html (written by build.mjs) to assets/og.png at 1200x630. Needs the local server on 8791.
import { writeFileSync } from 'node:fs'
import { launch } from './chrome.mjs'
const b = await launch()
const p = await b.newPage({ width: 1200, height: 630, dpr: 1, colorScheme: 'light', reducedMotion: 'reduce' })
await p.goto('http://127.0.0.1:8791/tools/og/', { settle: 1500 })
await p.eval("Promise.all([document.fonts.load('500 50px Hahmlet','라벨 정의 측정'),document.fonts.load('500 16px \"JetBrains Mono\"','hide')]).then(()=>new Promise(r=>setTimeout(r,400))).then(()=>document.fonts.check('500 50px Hahmlet','라벨'))")
writeFileSync(new URL('../assets/og.png', import.meta.url), await p.screenshot({}))
await p.close(); await b.close()
console.log('wrote assets/og.png')
