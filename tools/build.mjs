// Generates the static, bilingual (KO default + EN) site from data/content-v2.json.
// Output is plain HTML that reads fine without JS; JS only enhances it.
// Pages: /, /work/<id>/ (x6), /404.html, /sitemap.xml, /robots.txt.  Usage: node tools/build.mjs
// All internal links are root-absolute ("/…") so the 404 page works at any depth.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const content = JSON.parse(readFileSync(join(ROOT, 'data/content-v2.json'), 'utf8'))
const SITE = content.site.url.replace(/\/$/, '')
const P = content.profile, POS = content.positioning
const CASES = content.case_studies
const NAME = P.display_name || P.handle

/* ---- helpers ------------------------------------------------------------ */
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const txt = (o) => (typeof o === 'string' ? { ko: o, en: o } : o)
/** inline bilingual text */
const L = (o) => { o = txt(o); return o.ko === o.en ? esc(o.ko) : `<span lang="ko">${esc(o.ko)}</span><span lang="en">${esc(o.en)}</span>` }
/** block-level bilingual element */
const B = (tag, o, attrs = '') => { o = txt(o); return `<${tag} lang="ko"${attrs}>${esc(o.ko)}</${tag}><${tag} lang="en"${attrs}>${esc(o.en)}</${tag}>` }
const ym = (s) => (s === 'present' ? null : s.replace('-', '.'))
const period = (p) => `${ym(p.start)} — ${p.end === 'present' ? L({ ko: '현재', en: 'now' }) : ym(p.end)}`
const lab = (ko, en) => `data-label-ko="${esc(ko)}" data-label-en="${esc(en)}" aria-label="${esc(ko)}"`
const n2 = (i) => String(i).padStart(2, '0')
const idx = (n, ko, en) => `<p class="label idx"><span class="n">${n}</span> ${L({ ko, en })}</p>`
const caseNo = (id) => CASES.findIndex((c) => c.id === id) + 1
/** split "Title: detail" or "Title (detail)" into a title and a sub-line */
function split(s) {
  let m = s.match(/^(.+?):\s+(.+)$/)
  if (m) return [m[1], m[2]]
  m = s.match(/^(.+?)\s+\((.+)\)$/)
  if (m) return [m[1], m[2]]
  return [s, '']
}
const splitL = (o) => { const k = split(o.ko), e = split(o.en); return [{ ko: k[0], en: e[0] }, k[1] || e[1] ? { ko: k[1], en: e[1] } : null] }
const ymNum = (s) => { const m = String(s).match(/(\d{4})-(\d{2})/); return m ? +m[1] + (+m[2] - 1) / 12 : null }
const widgetFile = (id, ext) => existsSync(join(ROOT, `assets/${ext}/widgets/${id}.${ext}`))

const OWN = {
  me: { ko: '직접', en: 'Mine', long: { ko: '직접 구축', en: 'Built by me' } },
  shared: { ko: '공동', en: 'Shared', long: { ko: '다른 팀과 공동', en: 'Built with another team' } },
  other: { ko: '다른 팀', en: 'Other team', long: { ko: '다른 팀 소유', en: 'Owned by another team' } },
  preexisting: { ko: '기존', en: 'Pre-existing', long: { ko: '기존 구성 요소', en: 'Pre-existing' } },
}

const icons = {
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><g class="sun"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.7 4.7l1.6 1.6M17.7 17.7l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.7 19.3l1.6-1.6M17.7 6.3l1.6-1.6"/></g><path class="moon" d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>',
  arrow: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h10M9 4l4 4-4 4"/></svg>',
  ext: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 11 11 5M6 5h5v5"/></svg>',
  pause: '<svg viewBox="0 0 16 16" fill="currentColor"><rect x="4" y="3" width="2.6" height="10" rx="1"/><rect x="9.4" y="3" width="2.6" height="10" rx="1"/></svg>',
  play: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M5 3.2v9.6a.6.6 0 0 0 .9.5l7.6-4.8a.6.6 0 0 0 0-1L5.9 2.7a.6.6 0 0 0-.9.5Z"/></svg>',
  target: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="5.5"/><circle cx="8" cy="8" r="1.6" fill="currentColor" stroke="none"/></svg>',
  menu: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path class="m1" d="M3.5 7h13"/><path class="m2" d="M3.5 13h13"/></svg>',
  gh: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/></svg>',
}
const brandMark = `<svg class="brand-mark" viewBox="0 0 24 24" aria-hidden="true"><rect class="bm-box" x="1" y="1" width="22" height="22" rx="6"/><path class="bm-cut" d="M23 9.5V17a6 6 0 0 1-6 6H8.6Z"/></svg>`

const OG_ALT = `${NAME} · ML 엔지니어 카드. 문구 "라벨 정의부터 실시간 서빙, 장애 대응까지. 측정한 근거로 결정합니다."와 이탈·구매 예측 파이프라인 구성도 축소판.`

/* ---- head / nav / footer -------------------------------------------------- */
function head({ title, desc, path, css = [], noindex = false, type = 'website' }) {
  const url = SITE + path
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title.ko)}</title>
<meta name="description" content="${esc(desc.ko)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">`}
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="${esc(NAME)}">
<meta property="og:title" content="${esc(title.ko)}">
<meta property="og:description" content="${esc(desc.ko)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/assets/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(OG_ALT)}">
<meta property="og:locale" content="ko_KR">
<meta property="og:locale:alternate" content="en_US">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title.ko)}">
<meta name="twitter:description" content="${esc(desc.ko)}">
<meta name="twitter:image" content="${SITE}/assets/og.png">
<meta name="twitter:image:alt" content="${esc(OG_ALT)}">
<meta name="theme-color" content="#f4f2ec" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0d0d0c" media="(prefers-color-scheme: dark)">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<script>(function(){var d=document.documentElement;d.classList.add('js');try{var q=new URLSearchParams(location.search),th=q.get('theme')||localStorage.getItem('theme'),l=q.get('lang')||localStorage.getItem('lang');if(th==='dark'||th==='light')d.dataset.theme=th;if(l==='en'||l==='ko'){d.dataset.lang=l;d.lang=l}}catch(e){}})()</script>
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hahmlet:wght@300..700&family=JetBrains+Mono:wght@400;500;600&display=swap">
<link rel="stylesheet" href="/assets/css/tokens.css">
<link rel="stylesheet" href="/assets/css/site.css">
${css.map((c) => `<link rel="stylesheet" href="${c}">`).join('\n')}
</head>`
}

function nav(current) {
  const links = [
    ['/#work', '작업', 'Work', 'work'],
    ['/#decisions', '의사결정', 'Decisions', 'decisions'],
    ['/#about', '소개', 'About', 'about'],
  ]
  const a = ([h, ko, en, k]) => `<a href="${h}"${k === current ? ' aria-current="page"' : ''}>${L({ ko, en })}</a>`
  const gh = `<a href="${P.links.github}" rel="me">GitHub<span class="ext" aria-hidden="true">${icons.ext}</span></a>`
  return `<a class="skip" href="#main">${L({ ko: '본문으로 건너뛰기', en: 'Skip to content' })}</a>
<header class="nav"><div class="wrap">
  <a class="brand" href="/" ${lab('홈', 'Home')}>${brandMark}<span>${esc(NAME)}</span></a>
  <nav class="nav-links" ${lab('주요 메뉴', 'Main')}>${links.map(a).join('')}${gh}</nav>
  <div class="nav-tools">
    <fieldset class="seg is-small" ${lab('언어', 'Language')}>
      <input type="radio" name="lang" id="lang-ko" value="ko" checked><label for="lang-ko">KO</label>
      <input type="radio" name="lang" id="lang-en" value="en"><label for="lang-en">EN</label>
    </fieldset>
    <button class="icon-btn theme-btn js-only" type="button" aria-pressed="false" ${lab('다크 모드', 'Dark mode')}>${icons.sun}</button>
    <details class="nav-menu">
      <summary class="icon-btn" ${lab('메뉴', 'Menu')}>${icons.menu}</summary>
      <nav class="nm-panel" ${lab('메뉴', 'Menu')}>${links.map(a).join('')}${gh}</nav>
    </details>
  </div>
</div></header>`
}

function footer() {
  return `<footer class="footer"><div class="wrap">
  <p>© 2026 ${esc(NAME)} · ${L(P.role)} · ${L(P.location)}</p>
  <p class="fl"><a class="link" href="${P.links.github}" rel="me">GitHub</a><a class="link" href="#main">${L({ ko: '맨 위로', en: 'Back to top' })} ↑</a></p>
  <p class="muted">${L({ ko: '사이트의 모든 시각화는 합성 데이터로 그린 예시이며 실제 지표가 아닙니다.', en: 'Every visualization on this site uses synthetic data for illustration; none show real metrics.' })}</p>
</div></footer>`
}

/* ---- architecture minimap (case cards + case hero) ------------------------ */
// Lanes as columns, nodes stacked in order, coloured by owner. A faithful thumbnail of the real diagram.
function minimap(cs, { big = false } = {}) {
  const a = cs.architecture
  const lanes = a.lanes.map((l) => ({ ...l, nodes: a.nodes.filter((n) => n.lane === l.id) }))
  const maxN = Math.max(...lanes.map((l) => l.nodes.length))
  const CW = big ? 64 : 56, GAP = big ? 34 : 30, NH = big ? 13 : 10, VG = big ? 9 : 7, TOP = 4
  const W = lanes.length * CW + (lanes.length - 1) * GAP, H = TOP + maxN * (NH + VG)
  const pos = {}
  lanes.forEach((l, li) => l.nodes.forEach((n, ni) => { pos[n.id] = { x: li * (CW + GAP), y: TOP + ni * (NH + VG), li, ni } }))
  let s = `<svg class="mm${big ? ' is-big' : ''}" viewBox="-14 -2 ${W + 28} ${H + 4}" aria-hidden="true">`
  lanes.forEach((l, li) => { s += `<line class="mm-lane" x1="${li * (CW + GAP) + CW / 2}" x2="${li * (CW + GAP) + CW / 2}" y1="0" y2="${H}"/>` })
  a.edges.forEach((e, i) => {
    const A = pos[e.from], Z = pos[e.to]
    let d
    if (A.li === Z.li) {
      if (Math.abs(A.ni - Z.ni) === 1) { const x = A.x + CW / 2; d = Z.y > A.y ? `M${x} ${A.y + NH}V${Z.y}` : `M${x + 6} ${A.y}V${Z.y + NH}` }
      else { const x = A.x + CW, ay = A.y + NH / 2, zy = Z.y + NH / 2, b = 10 + Math.abs(A.ni - Z.ni) * 2; d = `M${x} ${ay}C${x + b} ${ay} ${x + b} ${zy} ${x} ${zy}` }
    } else if (Z.x > A.x) { const ax = A.x + CW, ay = A.y + NH / 2, zx = Z.x, zy = Z.y + NH / 2, m = (ax + zx) / 2; d = `M${ax} ${ay}C${m} ${ay} ${m} ${zy} ${zx} ${zy}` }
    else { const ax = A.x, ay = A.y + NH / 2, zx = Z.x + CW, zy = Z.y + NH / 2, m = (ax + zx) / 2; d = `M${ax} ${ay}C${m} ${ay} ${m} ${zy} ${zx} ${zy}` }
    s += `<path class="mm-e" d="${d}" style="--i:${i}"/>`
  })
  a.nodes.forEach((n, i) => { const p = pos[n.id]; s += `<rect class="mm-n is-${n.owner}" x="${p.x}" y="${p.y}" width="${CW}" height="${NH}" rx="${big ? 3.5 : 3}" style="--i:${i}"/>` })
  return s + '</svg>'
}
function ownCounts(cs) {
  const c = {}
  cs.architecture.nodes.forEach((n) => { c[n.owner] = (c[n.owner] || 0) + 1 })
  return Object.keys(OWN).filter((k) => c[k]).map((k) => ({ k, n: c[k] }))
}
const ownLegend = (cs, cls = '') => `<ul class="own-legend${cls}">${ownCounts(cs).map(({ k, n }) => `<li><i class="own-sw is-${k}" aria-hidden="true"></i>${L(OWN[k].long)} <span class="mono tnum">${n}</span></li>`).join('')}</ul>`

/* =========================================================================
   WIDGET SIGNATURES — a static, illustrative glyph of what each case's demo lets you play with
   (keyed by widget id; a case without a demo is keyed by its case id and shows a plain flow glyph).
   Pure shapes (no data values); used on home work cards and as the case-hero figure.
   ========================================================================= */
function signature(id, { big = false } = {}) {
  const W = 320, H = 150
  const r = (() => { let s = 97; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 } })()
  const g = () => { let u = 0; for (let k = 0; k < 6; k++) u += r(); return u - 3 }
  const f = (n) => n.toFixed(1)
  let b = ''
  if (id === 'imbalance-threshold-explorer') {
    // two score densities (rare positives) and a threshold
    const dens = (mu, sd, amp) => { let d = ''; for (let i = 0; i <= 60; i++) { const x = i / 60; d += `${i ? 'L' : 'M'}${f(20 + x * 280)} ${f(122 - amp * Math.exp(-((x - mu) ** 2) / (2 * sd * sd)))}` } return d }
    b += `<path class="sg-cool-a" d="${dens(0.3, 0.12, 92)} L300 122 L20 122Z"/><path class="sg-acc-a" d="${dens(0.62, 0.13, 30)} L300 122 L20 122Z"/>`
    b += `<rect class="sg-wash" x="188" y="14" width="112" height="108"/><line class="sg-thr" x1="188" x2="188" y1="10" y2="126"/><line class="sg-ax" x1="20" x2="300" y1="122.5" y2="122.5"/>`
    b += `<line class="sg-f2" x1="160" x2="160" y1="26" y2="122"/><line class="sg-f08" x1="214" x2="214" y1="26" y2="122"/>`
  } else if (id === 'parity-simulator') {
    // the same users scored twice; a few land in a different tier
    const flips = new Set([3, 9, 14])
    for (let i = 0; i < 18; i++) {
      const x = 26 + i * 15.6, a = 40 + r() * 20, d = flips.has(i) ? 46 + r() * 10 : (r() - 0.5) * 6
      b += `<line class="sg-ln${flips.has(i) ? ' is-acc' : ''}" x1="${f(x)}" x2="${f(x)}" y1="${f(a)}" y2="${f(a + 50 + d)}"/><circle class="sg-ink" cx="${f(x)}" cy="${f(a)}" r="3.6"/><circle class="${flips.has(i) ? 'sg-acc' : 'sg-ink-o'}" cx="${f(x)}" cy="${f(a + 50 + d)}" r="3.6"/>`
    }
    b += `<line class="sg-ax" x1="16" x2="304" y1="126.5" y2="126.5"/>`
  } else if (id === 'adapter-vs-data-merge') {
    // three task clusters; merged adapters blur them, merged data keeps them apart
    const C = [[80, 60, 'sg-cool'], [160, 98, 'sg-ink'], [240, 58, 'sg-acc']]
    for (const [cx, cy, c] of C) for (let k = 0; k < 26; k++) b += `<circle class="${c}" cx="${f(cx + g() * 16)}" cy="${f(cy + g() * 12)}" r="2.6"/>`
    for (const [cx, cy] of C) b += `<ellipse class="sg-ring" cx="${cx}" cy="${cy}" rx="38" ry="28"/>`
  } else if (id === 'always-on-vs-on-demand') {
    // cost against busy hours: a flat always-on line and a rising on-demand line
    b += `<line class="sg-ax" x1="24" x2="300" y1="126.5" y2="126.5"/><line class="sg-ax" x1="24.5" x2="24.5" y1="14" y2="126"/>`
    b += `<line class="sg-flat" x1="24" x2="300" y1="58" y2="58"/><path class="sg-rise" d="M24 120 L300 22"/>`
    const bx = 24 + ((120 - 58) / 98) * 276
    b += `<rect class="sg-wash" x="24" y="14" width="${f(bx - 24)}" height="112"/><line class="sg-thr" x1="${f(bx)}" x2="${f(bx)}" y1="14" y2="126"/><circle class="sg-acc" cx="${f(bx)}" cy="58" r="5"/>`
  } else if (id === 'live-ml-reliability') {
    // no demo: a static two-lane flow (one shared scheduler, two release paths, one gate each)
    b += `<rect class="sg-box is-ink" x="18" y="58" width="36" height="34" rx="7"/>`
    b += `<path class="sg-arr" d="M56 75 C72 75 70 41 86 41"/><path class="sg-arr" d="M56 75 C72 75 70 109 86 109"/>`
    for (const [y, gate] of [[24, 2], [92, 1]]) {
      for (let i = 0; i < 4; i++) {
        const x = 88 + i * 56
        b += `<rect class="sg-box${i === gate ? ' is-acc' : ''}" x="${x}" y="${y}" width="38" height="34" rx="7"/>`
        if (i < 3) b += `<path class="sg-arr" d="M${x + 41} ${y + 17} h11 m-4 -4 l4 4 -4 4"/>`
      }
    }
  } else if (id === 'assigned-vs-exposed') {
    // three estimates with intervals; the naive one sits far from zero
    b += `<line class="sg-zero" x1="110" x2="110" y1="16" y2="134"/>`
    ;[[44, 214, 268, 'is-acc'], [84, 84, 136, ''], [124, 60, 160, 'is-dim']].forEach(([y, a, z, c]) => {
      const m = (a + z) / 2
      b += `<line class="sg-ci ${c}" x1="${a}" x2="${z}" y1="${y}" y2="${y}"/><line class="sg-ci ${c}" x1="${a}" x2="${a}" y1="${y - 6}" y2="${y + 6}"/><line class="sg-ci ${c}" x1="${z}" x2="${z}" y1="${y - 6}" y2="${y + 6}"/><circle class="sg-pt ${c}" cx="${m}" cy="${y}" r="5"/>`
    })
  }
  return `<svg class="sg${big ? ' is-big' : ''}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${b}</svg>`
}

/* =========================================================================
   HOME
   ========================================================================= */
const sentences = (s, n) => s.split(/(?<=[.!?])\s+/).slice(0, n).join(' ')
const contactLinks = () => [
  P.links.email && { k: { ko: '이메일', en: 'Email' }, href: `mailto:${P.links.email}`, t: P.links.email },
  P.links.resume_pdf && { k: { ko: '이력서 PDF', en: 'Résumé (PDF)' }, href: P.links.resume_pdf, t: { ko: '이력서 내려받기', en: 'Download the résumé' } },
  P.links.linkedin && { k: 'LinkedIn', href: P.links.linkedin, t: P.links.linkedin.replace(/^https?:\/\/(www\.)?/, '') },
].filter(Boolean)

function home() {
  const stages = [
    { u: 0, n: '01', t: { ko: '이벤트 로그', en: 'Event logs' }, s: { ko: '접속 · 플레이 · 거래 · 성장 · 결제', en: 'login · play · trade · progress · purchase' } },
    { u: 0.3, n: '02', t: { ko: '세션 시퀀스', en: 'Sequence' }, s: { ko: '접속부터 종료까지', en: 'login to logout' } },
    { u: 0.42, n: '03', t: { ko: '피처', en: 'Features' }, s: { ko: '7일 윈도', en: '7-day window' } },
    { u: 0.57, n: '04', t: { ko: '모델 점수', en: 'Score' }, s: { ko: '0 → 1', en: '0 → 1' } },
    { u: 0.7, n: '05', t: { ko: '위험 등급', en: 'Risk tier' }, s: { ko: '30일 뒤 라벨로 검증', en: 'checked against the label, 30 days on' } },
  ]
  const legend = `<ul class="pipe-legend">
    <li><i class="lg lg-churn"></i>${L({ ko: '실제 이탈', en: 'Churned' })}</li>
    <li><i class="lg lg-stay"></i>${L({ ko: '유지', en: 'Retained' })}</li>
    <li><i class="lg lg-wait"></i>${L({ ko: '라벨 대기', en: 'Label pending' })}</li>
  </ul>`
  const enLong = esc(POS.headline.en).replace('real-time', '<span class="nw">real-time</span>')
  const headline = `<span lang="ko">${esc(POS.headline.ko)}</span><span lang="en"><span class="hl-long">${enLong}</span><span class="hl-short">Label to live serving, decided on evidence.</span></span>`

  /* -- work cards */
  const cards = CASES.map((c, i) => {
    const [t, sub] = splitL(c.title)
    return `
      <li class="wc" data-reveal style="--stagger:${i % 2}">
        <a href="/work/${c.id}/">
          <p class="label wc-k"><span class="n">${n2(i + 1)}</span> <span class="tnum mono">${period(c.period)}</span></p>
          <div class="wc-fig">${signature(c.widget ? c.widget.id : c.id)}${c.widget ? `<span class="wc-demo chip is-accent"><span class="dot"></span>${L({ ko: '인터랙티브 데모', en: 'Interactive demo' })}</span>` : ''}</div>
          ${c.widget ? `<p class="wc-try">${L(c.widget.title)}</p>` : ''}
          <h3 class="wc-t">${L(t)}</h3>
          ${sub ? `<p class="wc-sub">${L(sub)}</p>` : ''}
          ${B('p', c.hook, ' class="wc-h"')}
          <div class="wc-foot">${ownLegend(c, ' is-compact')}<span class="wc-a" aria-hidden="true">${icons.arrow}</span></div>
        </a>
      </li>`
  }).join('')

  /* -- decisions ledger */
  const ledger = content.decisions.map((d, i) => {
    const c = CASES.find((x) => x.id === d.case)
    return `
      <details class="ldg" data-case="${d.case}">
        <summary>
          <span class="ldg-n mono">${n2(i + 1)}</span>
          <span class="ldg-l">${L(d.label)}</span>
          <span class="ldg-q">${L(d.question)}</span>
          <span class="ldg-c">${L({ ko: '사례', en: 'Case' })} <span class="mono">${n2(caseNo(d.case))}</span></span>
          <span class="dec-x" aria-hidden="true"></span>
        </summary>
        <dl class="ldg-body">
          <div class="is-dec"><dt class="label">${L({ ko: '결정', en: 'Decision' })}</dt><dd>${L(d.decision)}</dd></div>
          <div><dt class="label">${L({ ko: '검증', en: 'Validation' })}</dt><dd>${L(d.validation)}</dd></div>
          <div><dt class="label">${L({ ko: '선택지', en: 'Options' })}</dt><dd>${L(d.options)}</dd></div>
          <div><dt class="label">${L({ ko: '그 후', en: 'Since' })}</dt><dd>${L(d.consequence)}</dd></div>
        </dl>
        <a class="ldg-go link" href="/work/${d.case}/#dec-${d.ref}">${L(splitL(c.title)[0])} · ${L({ ko: '결정 로그에서 보기', en: 'see it in the decision log' })} →</a>
      </details>`
  }).join('')

  /* -- about + principles (merged) */
  const principles = POS.principles.map((p, i) => {
    const r0 = p.refs[0]
    return `
      <li class="pr" data-reveal style="--stagger:${i}">
        <p class="pr-n mono">${n2(i + 1)}</p>
        <h3 class="pr-t">${L(p.title)}</h3>
        <p class="pr-b">${L({ ko: sentences(p.body.ko, 1), en: sentences(p.body.en, 1) })}</p>
        <a class="pr-go link" href="/work/${r0.case}/#${r0.anchor}">${L({ ko: '근거', en: 'Evidence' })}: ${L(splitL(CASES.find((x) => x.id === r0.case).title)[0])} →</a>
      </li>`
  }).join('')

  /* -- timeline */
  const TL = content.timeline
  const t0 = ymNum(TL.periods[0].start), t1 = 2026 + 11 / 12 + 1 / 12
  const X = (v) => ((v - t0) / (t1 - t0)) * 100
  const endOf = (p) => (p.end === 'present' ? t1 : ymNum(p.end) + 1 / 12)
  const bands = TL.periods.map((p, i) => `<a class="tlh-band" href="#per-${i + 1}" style="--l:${X(ymNum(p.start)).toFixed(2)}%;--w:${(X(endOf(p)) - X(ymNum(p.start))).toFixed(2)}%" data-p="${i + 1}"><span class="mono">${n2(i + 1)}</span><span class="tlh-bt">${L(p.title)}</span></a>`).join('')
  let gaps = ''
  for (let i = 1; i < TL.periods.length; i++) {
    const a = endOf(TL.periods[i - 1]), b = ymNum(TL.periods[i].start)
    if (b - a > 0.01) gaps += `<span class="tlh-gap" style="--l:${X(a).toFixed(2)}%;--w:${(X(b) - X(a)).toFixed(2)}%" title="${esc(TL.note.ko)}" aria-hidden="true"><span class="tlh-gap-t">${L({ ko: '기록 없음', en: 'no record' })}</span></span>`
  }
  const years = []
  for (let y = Math.ceil(t0); y < t1; y++) years.push(`<span class="tlh-y mono" style="--l:${X(y).toFixed(2)}%" aria-hidden="true">${y}</span>`)
  const perCards = TL.periods.map((p, i) => `
      <li class="per" id="per-${i + 1}" data-p="${i + 1}" data-reveal style="--stagger:${i}">
        <p class="label"><span class="n">${n2(i + 1)}</span> <span class="tnum mono">${period(p)}</span></p>
        <h3>${L(p.title)}</h3>
        <ul>${p.items.map((it) => `<li>${L(it)}</li>`).join('')}</ul>
      </li>`).join('')

  /* -- skills: live-service tools by default; the rest one tap away */
  const depthKeys = Object.keys(content.skills_depth_legend)
  const nSkills = content.skills.reduce((n, g) => n + g.items.length, 0)
  const skills = content.skills.map((g) => `
      <div class="skg">
        <h4 class="skg-t">${L(g.group)}</h4>
        <ul class="skl">${g.items.map((s) => `<li class="sk" data-depth="${s.depth}"><i class="sk-d is-${s.depth}" aria-hidden="true"></i><span>${L(s)}</span><span class="sr-only"> (${L(content.skills_depth_legend[s.depth])})</span></li>`).join('')}</ul>
      </div>`).join('')
  const skFilter = `<fieldset class="seg sk-seg js-only" ${lab('깊이로 거르기', 'Filter by depth')}>
      ${depthKeys.map((k, i) => `<input type="radio" name="skf" id="skf-${k}" value="${k}"${i === 0 ? ' checked' : ''}><label for="skf-${k}"><i class="sk-d is-${k}" aria-hidden="true"></i>${L(content.skills_depth_legend[k])}</label>`).join('')}
      <input type="radio" name="skf" id="skf-all" value="all"><label for="skf-all">${L({ ko: `전체 ${nSkills}`, en: `All ${nSkills}` })}</label>
    </fieldset>
    <ul class="sk-legend nojs-only">${depthKeys.map((k) => `<li><i class="sk-d is-${k}" aria-hidden="true"></i>${L(content.skills_depth_legend[k])}</li>`).join('')}</ul>`

  /* -- talks + other */
  const TYPE = { talk: { ko: '발표', en: 'Talk' }, demo: { ko: '데모', en: 'Demo' }, presentation: { ko: '발표', en: 'Presentation' } }
  const talks = content.talks.map((t) => `<li class="tk"><span class="tk-y mono">${t.year}</span><span class="tk-ty chip">${L(TYPE[t.type] || { ko: t.type, en: t.type })}</span><span class="tk-t">${L(t.title)}</span><span class="tk-v">${L(t.venue)}</span></li>`).join('')
  const other = content.other_work.map((o, i) => `
      <article class="ow card">
        <p class="label"><span class="n">${n2(i + 1)}</span></p>
        <h4>${L(o.title)}</h4>
        ${B('p', o.summary)}
        <ul class="chips">${o.stack.map((s) => `<li class="chip is-mono">${L(s)}</li>`).join('')}</ul>
      </article>`).join('')
  const more = (id, ko, en, count, body, open = false) => `
      <details class="more" id="${id}"${open ? ' open' : ''}>
        <summary><span class="more-t">${L({ ko, en })}</span><span class="more-c mono">${count}</span><span class="dec-x" aria-hidden="true"></span></summary>
        <div class="more-b">${body}</div>
      </details>`

  /* -- about this site */
  const colophon = [
    { ko: '프레임워크와 런타임 의존성 없이, 정적 HTML과 바닐라 ES 모듈로 만들었습니다. 빌드 스크립트 하나가 콘텐츠 JSON에서 모든 페이지를 생성합니다.', en: 'Static HTML and vanilla ES modules, no framework and no runtime dependencies. One build script generates every page from a content JSON file.' },
    { ko: '모든 차트와 데모는 고정 시드로 브라우저에서 만든 합성 데이터입니다. 실제 지표는 쓰지 않았습니다.', en: 'Every chart and demo runs on synthetic data generated in the browser from a fixed seed. No real metrics are used.' },
    { ko: 'JavaScript 없이도 모든 내용을 읽을 수 있습니다. 데모는 요약 문장으로, 도식은 연결 목록으로 대체됩니다.', en: 'Everything reads without JavaScript: demos fall back to a summary sentence, diagrams to a list of connections.' },
    { ko: '동작 줄이기 설정을 따르고, 키보드로 모든 컨트롤을 조작할 수 있으며, 라이트·다크와 한국어·영어를 지원합니다.', en: 'It honours reduced-motion settings, every control works from the keyboard, and it has light and dark themes in Korean and English.' },
  ]

  const contacts = contactLinks()
  const title = { ko: `${NAME} — ${P.role.ko}`, en: `${NAME} — ${P.role.en}` }
  return `${head({ title, desc: POS.headline, path: '/', css: ['/assets/css/home.css'] })}
<body>
<span hidden data-title-ko="${esc(title.ko)}" data-title-en="${esc(title.en)}"></span>
${nav('')}
<main id="main">
  <section class="hero">
    <div class="wrap hero-head">
      <p class="label hero-eyebrow"><span class="pulse" aria-hidden="true"></span><span>${L(P.role)} · ${esc(P.company)} · ${L(P.location)}</span><span class="hero-rec"><span>${L(P.record.label)}</span> <b class="tnum mono">${esc(P.record.value)}</b></span></p>
      <h1 class="hero-title">${headline}</h1>
      <div class="hero-cta"><a class="btn is-primary" href="#work">${L({ ko: '사례 6개와 데모 보기', en: 'See the six cases and demos' })} <span aria-hidden="true">↓</span></a><a class="btn is-ghost" href="${P.links.github}" rel="me">${icons.gh}GitHub <span class="ext" aria-hidden="true">${icons.ext}</span></a></div>
    </div>
    <figure class="pipe" id="pipe" aria-labelledby="pipe-cap">
      <div class="wrap pipe-plot-wrap" aria-hidden="true"><div class="pipe-plot"></div></div>
      <canvas class="js-only" aria-hidden="true"></canvas>
      <ol class="pipe-stages">${stages.map((s) => `<li class="pipe-stage" data-u="${s.u}"><span class="label"><span class="n">${s.n}</span> ${L(s.t)}</span><span class="ps-s">${L(s.s)}</span></li>`).join('')}</ol>
      <div class="pipe-tiers js-only" aria-hidden="true"><span class="pipe-tier-h">${L({ ko: '등급 · 실제 이탈률', en: 'Tier · actual churn' })}</span>${[5, 4, 3, 2, 1].map((k) => `<span class="pipe-tier" data-tier="${k}"><b>T${k}</b><span class="r">—</span></span>`).join('')}</div>
      <div class="pipe-card" hidden></div>
      <p class="pipe-live sr-only" aria-live="polite"></p>
      <figcaption class="wrap pipe-foot">
        <div class="pf-l">
          ${legend}
          <p class="pf-cap" id="pipe-cap">${L({ ko: '플레이어 이벤트가 점수와 위험 등급이 되는 과정을 합성 데이터로 재현한 예시입니다. 실제 모델이나 지표가 아닙니다.', en: 'An illustration, on synthetic data, of player events becoming a score and a risk tier. Not the production model or its metrics.' })}</p>
          <p class="nojs-note">${L({ ko: 'JavaScript를 켜면 이 파이프라인이 실시간으로 움직이고, 플레이어 한 명을 골라 따라갈 수 있습니다.', en: 'With JavaScript on, this pipeline runs live and you can follow a single player through it.' })}</p>
        </div>
        <div class="pf-r js-only">
          <button class="btn is-small is-ghost" type="button" data-act="follow">${icons.target}${L({ ko: '한 명 따라가기', en: 'Follow a player' })}</button>
          <button class="btn is-small is-ghost" type="button" data-act="play" aria-pressed="true"><span class="when-playing">${icons.pause}${L({ ko: '일시정지', en: 'Pause' })}</span><span class="when-paused" hidden>${icons.play}${L({ ko: '재생', en: 'Play' })}</span></button>
        </div>
      </figcaption>
    </figure>
  </section>

  <section class="section work" id="work">
    <div class="wrap">
      <div class="sec-head">${idx('01', '작업', 'Work')}<h2>${L(CASES.every((c) => c.widget) ? { ko: '여섯 개의 사례, 각각 직접 조작해 볼 수 있는 데모 포함', en: 'Six cases, each with a demo you can operate' } : { ko: '여섯 개의 사례, 그중 다섯 개는 직접 조작해 볼 수 있는 데모 포함', en: 'Six cases, five with a demo you can operate' })}</h2></div>
      <ol class="wcs">${cards}</ol>
    </div>
  </section>

  <section class="section" id="decisions">
    <div class="wrap">
      <div class="sec-head">${idx('02', '검증과 의사결정', 'Validation and decisions')}<h2>${L({ ko: '무엇을 묻고, 무엇으로 확인하고, 무엇을 골랐나', en: 'What was asked, what settled it, what was chosen' })}</h2></div>
      <div class="ledger" data-ledger>
        <div class="dec-bar js-only"><span class="dec-count">${L({ ko: `결정 ${content.decisions.length}개 · 사례 ${new Set(content.decisions.map((d) => d.case)).size}개`, en: `${content.decisions.length} decisions · ${new Set(content.decisions.map((d) => d.case)).size} cases` })}</span><button class="btn is-small is-ghost" type="button" data-expand aria-pressed="false">${L({ ko: '모두 펼치기', en: 'Expand all' })}</button></div>
        <div class="ldg-list">${ledger}</div>
      </div>
    </div>
  </section>

  <section class="section about" id="about">
    <div class="wrap">
      <div class="sec-head">${idx('03', '소개 · ' + POS.principles_title.ko, 'About · ' + POS.principles_title.en)}<h2 class="about-lead">${L({ ko: sentences(POS.statement.ko, 2), en: sentences(POS.statement.en, 2) })}</h2></div>
      <ol class="prs">${principles}</ol>
    </div>
  </section>

  <section class="section" id="timeline">
    <div class="wrap">
      <div class="sec-head">${idx('04', '타임라인', 'Timeline')}<h2>${L({ ko: '기록된 업무의 흐름', en: 'The documented record, in order' })}</h2>${B('p', TL.note, ' class="sec-lede"')}</div>
      <div class="tlh" data-tlh>
        <div class="tlh-track">${years.join('')}${bands}${gaps}</div>
        <ol class="pers">${perCards}</ol>
      </div>
    </div>
  </section>

  <section class="section" id="more">
    <div class="wrap">
      <div class="sec-head">${idx('05', '기술 · 발표 · 그 밖의 작업', 'Skills · talks · other work')}</div>
      ${more('skills', '기술', 'Skills', nSkills, `<div class="sk-bar">${skFilter}</div><div class="skgs" data-skills data-focus="${depthKeys[0]}">${skills}</div>`)}
      ${more('talks', '발표와 데모', 'Talks and demos', content.talks.length, `<ol class="tks">${talks}</ol>`)}
      ${more('other', '사례로 쓰지 않은 작업', 'Work not written up as a case', content.other_work.length, `<div class="ows">${other}</div>`)}
    </div>
  </section>

  <section class="section colophon" id="site">
    <div class="wrap">
      <div class="sec-head">${idx('06', '이 사이트에 대해', 'About this site')}</div>
      <ul class="colo">${colophon.map((c) => `<li>${L(c)}</li>`).join('')}</ul>
      <p class="colo-l"><a class="link" href="https://github.com/HideOnHouse/hideonhouse.github.io" rel="me">${L({ ko: '저장소와 디자인 시스템 문서(DESIGN.md) 보기', en: 'Source and the design-system notes (DESIGN.md)' })} →</a></p>
    </div>
  </section>

  <section class="section contact" id="contact">
    <div class="wrap">
      <div class="sec-head">${idx('07', '연락', 'Contact')}</div>
      <a class="contact-a" href="${P.links.github}" rel="me">
        <span class="contact-k">${icons.gh}${L({ ko: '코드와 연락은 GitHub에서', en: 'Code and contact on GitHub' })}</span>
        <span class="contact-t">github.com/${esc(P.links.github.split('/').pop())}</span>
        <span class="arrow" aria-hidden="true">${icons.arrow}</span>
      </a>
      ${contacts.length ? `<ul class="contact-more">${contacts.map((c) => `<li><span class="label">${L(c.k)}</span><a class="link" href="${esc(c.href)}">${L(c.t)}</a></li>`).join('')}</ul>` : ''}
    </div>
  </section>
</main>
${footer()}
<script type="module" src="/assets/js/home.js"></script>
</body></html>`
}

/* =========================================================================
   CASE
   ========================================================================= */
function archBlock(cs) {
  const a = cs.architecture
  const num = Object.fromEntries(a.nodes.map((n, i) => [n.id, n2(i + 1)]))
  // next node in the same lane, for "adjacent" edges (drawn as a straight drop on every width)
  const nextInLane = {}
  a.lanes.forEach((l) => { const ns = a.nodes.filter((n) => n.lane === l.id); ns.forEach((n, i) => { nextInLane[n.id] = ns[i + 1]?.id }) })
  const lanes = a.lanes.map((l) => {
    const nodes = a.nodes.filter((n) => n.lane === l.id)
    return `
      <section class="arch-lane" data-lane="${l.id}">
        <h3 class="arch-lane-h label">${L(l.label)}</h3>
        <ol class="arch-col">${nodes.map((n) => {
          const [t, s] = splitL(n.label)
          const outs = a.edges.filter((e) => e.from === n.id)
          return `
          <li class="arch-node" data-id="${n.id}" data-owner="${n.owner}">
            <button class="an-btn" type="button"><span class="an-k mono" aria-hidden="true">${num[n.id]}</span><span class="an-own">${L(OWN[n.owner])}</span><span class="an-t">${L(t)}</span>${s ? `<span class="an-s">${L(s)}</span>` : ''}<span class="an-full" hidden>${L(n.label)}</span>${n.note ? `<span class="an-note">${L(n.note)}</span>` : ''}</button>
            ${outs.length ? `<ul class="an-out">${outs.map((e) => { const to = a.nodes.find((x) => x.id === e.to); return `<li${nextInLane[n.id] === e.to ? ' class="is-adj"' : ''}><span class="mono">→ ${num[e.to]}</span> ${L(splitL(to.label)[0])}${e.label ? ` <span class="an-el">· ${L(e.label)}</span>` : ''}</li>` }).join('')}</ul>` : ''}
          </li>`
        }).join('')}
        </ol>
      </section>`
  }).join('')
  const edges = a.edges.map((e) => ({ from: e.from, to: e.to, label: e.label || null }))
  return `
  <div class="arch" data-arch style="--lanes:${a.lanes.length}">
    ${ownLegend(cs, ' arch-legend')}
    <div class="arch-stage">${lanes}
    </div>
    <div class="arch-panel js-only" aria-live="polite">
      <p class="label">${L({ ko: '노드', en: 'Node' })}</p>
      <p class="ap-hint">${L({ ko: '노드에 마우스를 올리거나 Tab으로 이동하면 입력·출력 흐름과 담당이 여기에 나옵니다. 화살표 키로 노드 사이를 이동할 수 있습니다.', en: 'Hover a node, or Tab to it, to see its inputs, outputs and who built it. Arrow keys move between nodes.' })}</p><p class="ap-hint-touch">${L({ ko: '노드를 탭하면 입력·출력 흐름과 담당이 나옵니다.', en: 'Tap a node to see its inputs, outputs and owner.' })}</p>
    </div>
    <script type="application/json">${JSON.stringify(edges).replace(/</g, '\\u003c')}</script>
  </div>`
}

function iterBlock(cs) {
  const its = cs.iterations
  const s = ymNum(cs.period.start), e = ymNum(cs.period.end) + 1 / 12
  const xOf = (w) => { const v = ymNum(w); return Math.max(0, Math.min(1, (v + 1 / 24 - s) / (e - s))) }
  const ticks = []
  for (let v = Math.ceil(s * 12) / 12; v < e; v += 1 / 12) {
    const y = Math.floor(v + 1e-6), m = Math.round((v - y) * 12) + 1
    const isY = m === 1 || ticks.length === 0
    ticks.push(`<span class="tl-tick${isY ? ' is-year' : ''}" style="--x:${((v - s) / (e - s)).toFixed(4)}">${isY ? `<b>${y}</b>` : ''}</span>`)
  }
  const when = (w) => esc(w.replace(/-/g, '.').replace(/ \. /g, ' — '))
  const ruler = `
    <div class="tl-ruler">
      <div class="tl-track">
        <div class="tl-base"></div>
        <div class="tl-progress"></div>
        ${ticks.join('')}
        ${its.map((it, i) => `<a class="tl-mark" href="#it-${i + 1}" style="--x:${xOf(it.when).toFixed(4)}"><span class="sr-only">${when(it.when)} ${L(it.title)}</span></a>`).join('')}
        <span class="tl-now mono" aria-hidden="true"></span>
      </div>
    </div>`
  const list = `<ol class="tl-list">${its.map((it, i) => `
      <li class="tl-item" id="it-${i + 1}">
        <details class="tl-d">
          <summary>
            <span class="tl-when mono"><span class="tl-i">${n2(i + 1)}</span><span class="tl-w">${when(it.when)}</span></span>
            <span class="tl-sum"><span class="tl-t">${L(it.title)}</span><span class="tl-why"><span class="tl-why-k">${L({ ko: '이유', en: 'Why' })}</span>${L(it.why)}</span></span>
            <span class="dec-x" aria-hidden="true"></span>
          </summary>
          <div class="tl-more">${B('p', it.changed)}</div>
        </details>
      </li>`).join('')}</ol>`
  return `<div class="tl" data-tl>${ruler}
      <div class="tl-bar js-only"><span class="dec-count">${L({ ko: '제목과 이유만 보입니다. 항목을 열면 무엇을 바꿨는지 나옵니다.', en: 'Titles and reasons shown; open an entry for what changed.' })}</span><button class="btn is-small is-ghost" type="button" data-expand aria-pressed="false">${L({ ko: '모두 펼치기', en: 'Expand all' })}</button></div>
      ${list}</div>`
}

function decBlock(cs) {
  const decs = cs.decision_log.map((d, i) => `
    <details class="dec" id="dec-${d.id}">
      <summary>
        <span class="dec-id mono">D-${n2(i + 1)}</span>
        <span class="dec-t">${L(d.question)}</span>
        <span class="dec-x" aria-hidden="true"></span>
      </summary>
      <dl class="dec-body">
        <div class="is-dec"><dt class="label">${L({ ko: '결정', en: 'Decision' })}</dt><dd>${L(d.decision)}</dd><dt class="label">${L({ ko: '그 후', en: 'Since' })}</dt><dd>${L(d.consequence)}</dd></div>
        <div><dt class="label">${L({ ko: '근거', en: 'Evidence' })}</dt><dd>${L(d.evidence)}</dd></div>
        <div><dt class="label">${L({ ko: '선택지', en: 'Options' })}</dt><dd><ol class="dec-opts">${d.options.map((o) => `<li>${L(o)}</li>`).join('')}</ol></dd></div>
      </dl>
    </details>`).join('')
  return `<div class="declog" data-declog>
        <div class="dec-bar js-only"><span class="dec-count">${L({ ko: `결정 ${cs.decision_log.length}개`, en: `${cs.decision_log.length} decisions` })}</span><button class="btn is-small is-ghost" type="button" data-expand aria-pressed="false">${L({ ko: '모두 펼치기', en: 'Expand all' })}</button></div>
        <div class="dec-list">${decs}</div>
      </div>`
}

function casePage(cs, i) {
  const path = `/work/${cs.id}/`
  const [t, sub] = splitL(cs.title)
  const w = cs.widget
  const hasJS = !!w && widgetFile(w.id, 'js'), hasCSS = !!w && widgetFile(w.id, 'css')
  const meCount = cs.architecture.nodes.filter((n) => n.owner === 'me').length
  const facts = [
    [{ ko: '직접 만든 구성 요소', en: 'Components I built' }, `${meCount}<small>/${cs.architecture.nodes.length}</small>`],
    [{ ko: '함께 만든 부분', en: 'Built with others' }, `${cs.ownership.with_others.length}`],
    [{ ko: '반복', en: 'Iterations' }, `${cs.iterations.length}`],
    [{ ko: '기록한 결정', en: 'Decisions logged' }, `${cs.decision_log.length}`],
  ]
  const next = CASES[(i + 1) % CASES.length]
  const title = { ko: `${t.ko} — ${NAME}`, en: `${t.en} — ${NAME}` }
  let sn = 0
  const S = (ko, en) => idx(n2(++sn), ko, en)
  return `${head({ title, desc: cs.hook, path, type: 'article', css: ['/assets/css/case.css', ...(hasCSS ? [`/assets/css/widgets/${w.id}.css`] : [])] })}
<body class="case">
<span hidden data-title-ko="${esc(title.ko)}" data-title-en="${esc(title.en)}"></span>
${nav('work')}
<main id="main">
  <header class="case-hero">
    <div class="wrap">
      <a class="back" href="/#work"><span aria-hidden="true">←</span> ${L({ ko: '작업 목록', en: 'All work' })}</a>
      <p class="label case-k"><span class="n">${L({ ko: '사례', en: 'Case' })} ${n2(i + 1)}</span> / ${n2(CASES.length)} · <span class="tnum mono">${period(cs.period)}</span></p>
      <div class="ch-grid">
        <div class="ch-text">
          <h1 class="case-title">${L(t)}</h1>
          ${sub ? `<p class="case-sub">${L(sub)}</p>` : ''}
          ${B('p', cs.hook, ' class="case-hook"')}
          ${w ? `<a class="btn is-primary ch-try" href="#explore">${L({ ko: '직접 해보기', en: 'Try the demo' })} <span aria-hidden="true">↓</span> <span class="ch-try-s">${L({ ko: '30초', en: '30 sec' })}</span></a>` : ''}
        </div>
        <figure class="ch-fig">
          ${w ? `<a href="#explore" class="ch-sig" ${lab('데모로 이동', 'Jump to the demo')}>${signature(w.id, { big: true })}</a>
          <figcaption>${L(w.title)}</figcaption>` : `<div class="ch-sig is-static">${signature(cs.id, { big: true })}</div>
          <figcaption>${L({ ko: '구성 개요', en: 'System at a glance' })}</figcaption>`}
        </figure>
      </div>
      <dl class="facts">${facts.map(([k, v], j) => `<div data-reveal style="--stagger:${j}"><dt class="label">${L(k)}</dt><dd class="mono tnum">${v}</dd></div>`).join('')}</dl>
    </div>
  </header>

  <section class="section ctx" id="context">
    <div class="wrap">
      <div class="sec-head">${S('맥락', 'Context')}<h2>${L(cs.context)}</h2></div>
      <div class="ctx-grid">
        <div data-reveal><p class="label">${L({ ko: '문제', en: 'Problem' })}</p>${B('p', cs.problem, ' class="lead"')}</div>
        <div data-reveal style="--stagger:1"><p class="label">${L({ ko: '역할', en: 'Role' })}</p>${B('p', cs.role, ' class="lead"')}</div>
        <div data-reveal style="--stagger:2"><p class="label">${L({ ko: '스택', en: 'Stack' })}</p><ul class="chips">${cs.stack.map((s) => `<li class="chip">${L(s)}</li>`).join('')}</ul></div>
      </div>
    </div>
  </section>

${w ? `  <section class="section" id="explore">
    <div class="wrap">
      <div class="sec-head">${S('직접 해보기', 'Try it')}<h2>${L(w.title)}</h2>${B('p', w.decision, ' class="sec-lede"')}</div>
      <div class="widget card" data-widget="${w.id}"${hasJS ? ` data-module="/assets/js/widgets/${w.id}.js"` : ''}>
        <div class="widget-fallback">${B('p', w.fallback)}</div>
      </div>
      <p class="widget-cap"><span class="chip is-quiet">${L({ ko: '예시 · 합성 데이터', en: 'Illustrative · synthetic data' })}</span> ${L(w.caption)} ${L(w.data_generator.description)}</p>
    </div>
  </section>
` : ''}
  <section class="section" id="ownership">
    <div class="wrap">
      <div class="sec-head">${S('담당', 'Ownership')}<h2>${L({ ko: '직접 한 일과 함께 한 일', en: 'What I did, and what I did with others' })}</h2></div>
      <div class="own-grid">
        <div class="own-col is-me" data-reveal><p class="own-h"><i class="own-sw is-me" aria-hidden="true"></i>${L({ ko: '직접', en: 'Mine' })} <span class="mono tnum">${cs.ownership.me.length}</span></p><ul>${cs.ownership.me.map((o) => `<li>${L(o)}</li>`).join('')}</ul></div>
        <div class="own-col is-with" data-reveal style="--stagger:1"><p class="own-h"><i class="own-sw is-shared" aria-hidden="true"></i>${L({ ko: '함께', en: 'With others' })} <span class="mono tnum">${cs.ownership.with_others.length}</span></p><ul>${cs.ownership.with_others.map((o) => `<li>${L(o)}</li>`).join('')}</ul></div>
      </div>
      <div class="appr" data-reveal><p class="label">${L({ ko: '접근', en: 'Approach' })}</p><ol>${cs.approach.map((o, j) => `<li><span class="mono">${n2(j + 1)}</span>${L(o)}</li>`).join('')}</ol></div>
    </div>
  </section>

  <section class="section" id="architecture">
    <div class="wrap">
      <div class="sec-head">${S('아키텍처', 'Architecture')}<h2>${L(cs.architecture.caption)}</h2></div>
      ${archBlock(cs)}
    </div>
  </section>

  <section class="section" id="iterations">
    <div class="wrap">
      <div class="sec-head">${S('반복', 'Iterations')}<h2>${L({ ko: '무엇이 바뀌었고, 왜 바꿨나', en: 'What changed, and why' })}</h2></div>
      ${iterBlock(cs)}
    </div>
  </section>

  <section class="section" id="decisions">
    <div class="wrap">
      <div class="sec-head">${S('결정 로그', 'Decision log')}<h2>${L({ ko: '무엇을 묻고, 무엇으로 확인하고, 무엇을 골랐나', en: 'What was asked, what settled it, what was chosen' })}</h2></div>
      ${decBlock(cs)}
    </div>
  </section>

  <section class="section" id="outcome">
    <div class="wrap">
      <div class="sec-head">${S('결과', 'Outcome')}<h2>${L({ ko: '결과와 배운 점', en: 'Outcome and what I learned' })}</h2></div>
      <div class="out-grid">
        <ol class="outcomes">${cs.outcome.map((o, j) => `<li data-reveal style="--stagger:${j}"><span class="mono">${n2(j + 1)}</span>${L(o)}</li>`).join('')}</ol>
        <div class="learn">${cs.learnings.map((o, j) => `<blockquote data-reveal style="--stagger:${j}">${B('p', o)}</blockquote>`).join('')}</div>
      </div>
    </div>
  </section>

  <nav class="next wrap" ${lab('다음 사례', 'Next case')}>
    <a href="/work/${next.id}/" class="next-a">
      <span class="label">${L({ ko: '다음 사례', en: 'Next case' })} · <span class="mono">${n2(caseNo(next.id))}</span></span>
      <span class="next-t">${L(splitL(next.title)[0])}</span>
      <span class="arrow">${icons.arrow}</span>
    </a>
  </nav>
</main>
${footer()}
<script type="module" src="/assets/js/case.js"></script>
</body></html>`
}

/* =========================================================================
   404 — "out of distribution"
   ========================================================================= */
function notFound() {
  // A synthetic 2-D "training distribution" with the requested route plotted far outside it.
  let seed = 404
  const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
  const g = () => { let u = 0; for (let k = 0; k < 6; k++) u += r(); return u - 3 }
  let pts = ''
  for (let k = 0; k < 520; k++) { const x = 230 + g() * 62, y = 170 + g() * 40 + (x - 230) * 0.25; pts += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.1" style="--d:${(k % 40) * 12}ms"/>` }
  const title = { ko: `페이지를 찾을 수 없습니다 — ${NAME}`, en: `Page not found — ${NAME}` }
  return `${head({ title, desc: { ko: '없는 페이지입니다.', en: 'Page not found.' }, path: '/404.html', css: ['/assets/css/home.css'], noindex: true })}
<body class="nf">
<span hidden data-title-ko="${esc(title.ko)}" data-title-en="${esc(title.en)}"></span>
${nav('')}
<main id="main" class="nf-main">
  <div class="wrap nf-grid">
    <div class="nf-text">
      <p class="label"><span class="n">status: 404</span> · out of distribution</p>
      <h1 class="nf-t">${L({ ko: '페이지를 찾을 수 없습니다', en: 'Page not found' })}</h1>
      ${B('p', { ko: '주소가 바뀌었거나 없는 페이지입니다. 이 경로는 학습 데이터 분포 밖에 있었나 봅니다.', en: 'The address moved or never existed. This route was outside the training distribution.' }, ' class="nf-lede"')}
      <div class="nf-acts"><a class="btn" href="/">${L({ ko: '홈으로', en: 'Back home' })}</a><a class="btn is-ghost" href="/#work">${L({ ko: '선별한 작업', en: 'Selected work' })}</a></div>
    </div>
    <figure class="nf-fig">
      <svg viewBox="0 0 480 340" role="img" ${lab('학습 분포 밖에 찍힌 요청 경로', 'The requested route, plotted outside the training distribution')}>
        <ellipse class="nf-c3" cx="230" cy="170" rx="190" ry="120" transform="rotate(14 230 170)"/>
        <ellipse class="nf-c2" cx="230" cy="170" rx="128" ry="80" transform="rotate(14 230 170)"/>
        <ellipse class="nf-c1" cx="230" cy="170" rx="66" ry="42" transform="rotate(14 230 170)"/>
        <g class="nf-pts">${pts}</g>
        <path class="nf-lead" d="M300 156 C360 120 392 84 428 54"/>
        <circle class="nf-ring" cx="436" cy="46" r="13"/>
        <circle class="nf-pt" cx="436" cy="46" r="5.5"/>
        <text class="nf-path mono" x="412" y="42" text-anchor="end">/?</text>
        <text class="nf-z mono" x="412" y="26" text-anchor="end">z ≈ 6.2σ</text>
      </svg>
      <figcaption class="mono">${L({ ko: '점 = 학습 분포(합성) · 주황 = 요청한 경로', en: 'dots = training distribution (synthetic) · orange = the route you asked for' })}</figcaption>
    </figure>
  </div>
</main>
${footer()}
<script type="module" src="/assets/js/site.js"></script>
<script>(function(){var t=document.querySelector('.nf-path');if(t){var p=location.pathname;t.textContent=p.length>28?p.slice(0,27)+'…':p}})()</script>
</body></html>`
}

/* ---- OG card source (rendered to assets/og.png by tools/og.mjs) ---------- */
function ogCard() {
  const cs = CASES[0]
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hahmlet:wght@300..700&family=JetBrains+Mono:wght@400;500;600&display=swap">
<link rel="stylesheet" href="/assets/css/tokens.css"><link rel="stylesheet" href="/assets/css/site.css"><link rel="stylesheet" href="/assets/css/home.css">
<style>
html,body{margin:0;width:1200px;height:630px;overflow:hidden}
body{background:var(--bg);color:var(--ink);font-family:var(--font-sans)}
.og{position:relative;width:1200px;height:630px;padding:64px 72px;box-sizing:border-box;display:grid;grid-template-columns:1fr 360px;gap:56px}
.og-k{display:flex;align-items:center;gap:12px;font:500 15px var(--font-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--ink-3)}
.og-k .brand-mark{width:30px;height:30px}
.og h1{margin:40px 0 0;font-family:var(--font-display);font-weight:500;font-size:50px;line-height:1.28;letter-spacing:-.03em}
.og h1 em{font-style:normal;color:var(--accent-ink)}
.og p{margin:26px 0 0;font-size:21px;line-height:1.55;color:var(--ink-2);max-width:30em}
.og-f{position:absolute;left:72px;bottom:56px;font:500 16px var(--font-mono);color:var(--ink-3)}
.og-r{align-self:center}
.og-r .mm{width:100%;height:auto}
.og-r ul{margin-top:22px}
</style></head><body><div class="og">
<div><p class="og-k">${brandMark}${esc(NAME)} · ${esc(P.role.en)}</p>
<h1>라벨 정의부터 실시간 서빙, 장애 대응까지.<br><em>측정한 근거로</em> 결정합니다.</h1>
<p>${esc(POS.headline.en)}</p></div>
<div class="og-r">${minimap(cs, { big: true })}${ownLegend(cs, ' is-compact')}</div>
<p class="og-f">hideonhouse.github.io</p>
</div></body></html>`
}

/* ---- write ------------------------------------------------------------- */
writeFileSync(join(ROOT, 'index.html'), home())
CASES.forEach((cs, i) => {
  mkdirSync(join(ROOT, `work/${cs.id}`), { recursive: true })
  writeFileSync(join(ROOT, `work/${cs.id}/index.html`), casePage(cs, i))
})
writeFileSync(join(ROOT, '404.html'), notFound())
mkdirSync(join(ROOT, 'tools/og'), { recursive: true })
writeFileSync(join(ROOT, 'tools/og/index.html'), ogCard())
const today = '2026-12-03'
writeFileSync(join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['/', ...CASES.map((c) => `/work/${c.id}/`)].map((p) => `  <url><loc>${SITE}${p}</loc><lastmod>${today}</lastmod></url>`).join('\n')}
</urlset>
`)
writeFileSync(join(ROOT, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /tools/\n\nSitemap: ${SITE}/sitemap.xml\n`)
const ws = CASES.map((c) => c.widget ? `${c.widget.id}:${widgetFile(c.widget.id, 'js') ? 'js' : '-'}${widgetFile(c.widget.id, 'css') ? '+css' : ''}` : `${c.id}:none`)
console.log(`built index, ${CASES.length} cases, 404, sitemap, robots, og source\nwidgets: ${ws.join('  ')}`)
