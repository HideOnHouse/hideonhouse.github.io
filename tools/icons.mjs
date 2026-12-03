// Renders assets/favicon.svg to assets/apple-touch-icon.png (180, opaque) and favicon.ico (16/32/48 PNG entries).
// Needs the local server on 8791.
import { writeFileSync } from 'node:fs'
import { launch } from './chrome.mjs'
const b = await launch()
async function png(size, pad, bg) {
  const p = await b.newPage({ width: size, height: size, dpr: 1, colorScheme: 'light', reducedMotion: 'reduce' })
  const html = `<html><body style="margin:0;width:${size}px;height:${size}px;background:${bg};display:grid;place-items:center"><img src="http://127.0.0.1:8791/assets/favicon.svg" style="width:${size - pad * 2}px;height:${size - pad * 2}px"></body></html>`
  await p.goto('data:text/html,' + encodeURIComponent(html), { settle: 300 })
  const buf = await p.screenshot({})
  await p.close()
  return buf
}
writeFileSync(new URL('../assets/apple-touch-icon.png', import.meta.url), await png(180, 18, '#f4f2ec'))
const sizes = [16, 32, 48]
const imgs = []
for (const s of sizes) imgs.push(await png(s, 0, 'transparent'))
const head = Buffer.alloc(6 + 16 * sizes.length)
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4)
let off = head.length
sizes.forEach((s, i) => {
  const o = 6 + 16 * i
  head.writeUInt8(s, o); head.writeUInt8(s, o + 1); head.writeUInt8(0, o + 2); head.writeUInt8(0, o + 3)
  head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6)
  head.writeUInt32LE(imgs[i].length, o + 8); head.writeUInt32LE(off, o + 12)
  off += imgs[i].length
})
writeFileSync(new URL('../favicon.ico', import.meta.url), Buffer.concat([head, ...imgs]))
await b.close()
console.log('wrote assets/apple-touch-icon.png, favicon.ico')
