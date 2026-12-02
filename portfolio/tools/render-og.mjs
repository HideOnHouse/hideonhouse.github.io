#!/usr/bin/env node
/**
 * Render the social preview image and touch icon from content.json:
 *   portfolio/assets/og.png               1200x630
 *   portfolio/assets/apple-touch-icon.png 180x180
 *   favicon.ico (repo root)               32x32
 *
 *   node portfolio/tools/render-og.mjs
 *
 * Needs a local Chrome or Edge (set CHROME_PATH if not auto-detected) and
 * network access for the web fonts. Only rerun when the headline changes.
 */
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { launch } from './chrome.mjs'

const PF = fileURLToPath(new URL('..', import.meta.url))
const C = JSON.parse(readFileSync(join(PF, 'content.json'), 'utf8'))
const P = C.profile
const NAME = P.display_name || P.handle
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const host = new URL(C.site.url).host

const og = `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@400;500&display=block">
<style>
*{box-sizing:border-box;margin:0}
html,body{width:1200px;height:630px;overflow:hidden}
body{background:#f3f0e8;color:#16150f;font-family:"Pretendard Variable",Pretendard,sans-serif;position:relative;word-break:keep-all}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgb(22 21 15/.07) 1px,transparent 1px),linear-gradient(90deg,rgb(22 21 15/.07) 1px,transparent 1px);background-size:40px 40px;-webkit-mask-image:radial-gradient(110% 100% at 100% 0%,#000 25%,transparent 70%)}
.wrap{position:absolute;inset:64px 72px 56px}
.top{display:flex;align-items:center;gap:14px;font-weight:700;font-size:26px;letter-spacing:-.01em}
.mark{width:34px;height:34px;border-radius:8px;background:linear-gradient(#f3f0e8,#f3f0e8) 50% 64%/12px 11px no-repeat,#16150f;position:relative}
.mark:after{content:"";position:absolute;right:-5px;top:-5px;width:12px;height:12px;border-radius:50%;background:#c2410c;border:3px solid #f3f0e8}
.eyebrow{margin-left:auto;font:500 18px "JetBrains Mono",monospace;color:#45423a}
h1{margin-top:70px;font-size:58px;line-height:1.22;letter-spacing:-.035em;font-weight:700;max-width:800px}
.en{margin-top:22px;font:italic 400 34px/1.2 "Instrument Serif",serif;color:#45423a;max-width:780px}
.foot{position:absolute;left:0;right:0;bottom:0;display:flex;align-items:flex-end;justify-content:space-between;border-top:2px solid #16150f;padding-top:18px;font:500 19px "JetBrains Mono",monospace;color:#45423a}
.foot b{color:#c2410c;font-weight:500}
svg{position:absolute;right:72px;top:168px}
</style></head><body><div class="grid"></div>
<svg width="250" height="250" viewBox="0 0 250 250" aria-hidden="true">
${[0.18, 0.3, 0.46, 0.66, 0.92].map((v, i) => `<rect x="${i * 50 + 4}" y="${240 - v * 230}" width="34" height="${v * 230}" rx="2" fill="${i === 4 ? 'rgb(194 65 12/.12)' : '#ebe7dc'}" stroke="${i === 4 ? '#c2410c' : '#bfb8a6'}"/>`).join('')}
<polyline points="${[0.18, 0.3, 0.46, 0.66, 0.92].map((v, i) => `${i * 50 + 21},${240 - v * 230 - 12}`).join(' ')}" fill="none" stroke="#c2410c" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
<div class="wrap">
  <div class="top"><span class="mark"></span>${esc(NAME)}<span class="eyebrow">${esc(P.role.en)} · ${esc(P.company)} · ${esc(P.location.en)}</span></div>
  <h1>${esc(C.positioning.headline.ko)}</h1>
  <p class="en">${esc(C.positioning.headline.en)}</p>
  <div class="foot"><span>${esc(host)}</span><span><b>●</b> ${esc(P.links.github.replace(/^https?:\/\//, ''))}</span></div>
</div></body></html>`

const icon = `<!doctype html><html><head><style>html,body{margin:0;width:180px;height:180px;background:#f3f0e8}</style></head><body>
<svg width="180" height="180" viewBox="0 0 64 64"><rect width="64" height="64" fill="#f3f0e8"/><rect x="8" y="12" width="44" height="44" rx="9" fill="#16150f"/><rect x="23" y="33" width="14" height="14" rx="2" fill="#f3f0e8"/><circle cx="50" cy="14" r="7.5" fill="#c2410c" stroke="#f3f0e8" stroke-width="4"/></svg></body></html>`

const ico = `<!doctype html><html><head><style>html,body{margin:0;width:32px;height:32px;background:transparent}</style></head><body>
<svg width="32" height="32" viewBox="0 0 64 64"><rect x="4" y="8" width="52" height="52" rx="11" fill="#16150f"/><rect x="22" y="34" width="16" height="16" rx="2" fill="#f3f0e8"/><circle cx="52" cy="12" r="9" fill="#c2410c" stroke="#f3f0e8" stroke-width="5"/></svg></body></html>`

const tmp = mkdtempSync(join(tmpdir(), 'pf-og-'))
const b = await launch()
try {
  for (const [name, html, w, h] of [['og.png', og, 1200, 630], ['apple-touch-icon.png', icon, 180, 180], ['favicon.ico', ico, 32, 32]]) {
    const f = join(tmp, name + '.html')
    writeFileSync(f, html)
    const p = await b.newPage({ width: w, height: h, colorScheme: 'light' })
    if (name === 'favicon.ico') await p.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } })
    await p.goto(pathToFileURL(f).href, { settle: 1200 })
    const png = await p.screenshot()
    await p.close()
    if (name === 'favicon.ico') {
      // ICO container holding one 32x32 PNG at the site root (/favicon.ico).
      const hdr = Buffer.alloc(22)
      hdr.writeUInt16LE(0, 0); hdr.writeUInt16LE(1, 2); hdr.writeUInt16LE(1, 4)
      hdr.writeUInt8(32, 6); hdr.writeUInt8(32, 7); hdr.writeUInt8(0, 8); hdr.writeUInt8(0, 9)
      hdr.writeUInt16LE(1, 10); hdr.writeUInt16LE(32, 12)
      hdr.writeUInt32LE(png.length, 14); hdr.writeUInt32LE(22, 18)
      writeFileSync(join(PF, '..', 'favicon.ico'), Buffer.concat([hdr, png]))
    } else {
      writeFileSync(join(PF, 'assets', name), png)
    }
    console.log(`✓ ${name}`)
  }
} finally {
  await b.close()
  rmSync(tmp, { recursive: true, force: true })
}
