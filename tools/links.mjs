// Checks every root-relative href/src (and #anchor) in the generated pages, plus sitemap URLs.
import { readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const pages = ['index.html', '404.html', ...JSON.parse(readFileSync(join(ROOT, 'data/content-v2.json'), 'utf8')).case_studies.map((c) => `work/${c.id}/index.html`)]
const fileFor = (p) => { p = p.split('?')[0]; return join(ROOT, p.endsWith('/') ? p + 'index.html' : p) }
const ids = (f) => new Set([...readFileSync(f, 'utf8').matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))
let bad = 0, n = 0
for (const pg of pages) {
  const html = readFileSync(join(ROOT, pg), 'utf8'), own = ids(join(ROOT, pg))
  for (const [, , u] of html.matchAll(/(href|src|data-module)="([^"]+)"/g)) {
    if (/^(https?:|mailto:)/.test(u)) continue
    n++
    const [path, hash] = u.split('#')
    const f = path ? fileFor(path) : join(ROOT, pg)
    if (!existsSync(f)) { bad++; console.log('MISSING', pg, u); continue }
    if (hash && !(path ? ids(f) : own).has(hash)) { bad++; console.log('NO ANCHOR', pg, u) }
  }
}
const sm = readFileSync(join(ROOT, 'sitemap.xml'), 'utf8')
for (const [, u] of sm.matchAll(/<loc>https:\/\/hideonhouse\.github\.io([^<]*)<\/loc>/g)) { n++; if (!existsSync(fileFor(u))) { bad++; console.log('SITEMAP MISSING', u) } }
console.log(`checked ${n} links, ${bad} broken`)
