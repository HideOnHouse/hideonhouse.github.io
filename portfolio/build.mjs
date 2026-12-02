#!/usr/bin/env node
/**
 * Portfolio static site generator (zero dependencies).
 *
 *   node portfolio/build.mjs
 *
 * Reads portfolio/content.json and writes, at the repo root:
 *   index.html, 404.html, work/<id>/index.html, sitemap.xml, robots.txt
 *
 * Both languages are pre-rendered into every page (paired lang="ko" / lang="en"
 * nodes). A tiny inline script picks the language (?lang= > localStorage > ko)
 * and theme before first paint; CSS hides the other language. No runtime
 * rendering, no fetches, and the page still works with JavaScript disabled.

 */
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const PF = join(ROOT, 'portfolio')
const C = JSON.parse(readFileSync(join(PF, 'content.json'), 'utf8'))
const SITE = C.site.url.replace(/\/$/, '')

/* ------------------------------------------------------------------ helpers */

/** A value counts as present unless it is null/empty or a leftover TODO marker. */
const has = (v) => {
  if (v == null) return false
  if (typeof v === 'string') return v.trim() !== '' && v.trim().toUpperCase() !== 'TODO'
  if (Array.isArray(v)) return v.length > 0
  if (typeof v === 'object' && 'ko' in v) return has(v.ko) || has(v.en)
  return true
}

const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

/** Pick one language from a {ko,en} value (plain strings pass through). */
const L = (v, lang) => (v && typeof v === 'object' ? v[lang] ?? v.ko : v)

/** Render a bilingual value as two sibling elements (or one if language-neutral). */
const bi = (tag, v, attrs = '') => {
  const a = attrs ? ' ' + attrs : ''
  if (!v || typeof v !== 'object') return `<${tag}${a}>${esc(v ?? '')}</${tag}>`
  return `<${tag} lang="ko"${a}>${esc(v.ko)}</${tag}><${tag} lang="en"${a}>${esc(v.en)}</${tag}>`
}
const t = (v) => bi('span', v)

/** Attributes for a bilingual aria-label (site.js swaps it on language change). */
const aria = (v) => `aria-label="${esc(v.ko)}" data-aria-ko="${esc(v.ko)}" data-aria-en="${esc(v.en)}"`

const pad = (n) => String(n).padStart(2, '0')
const ym = (s) => (s === 'present' ? null : s.replace('-', '.'))
const periodObj = (p) => {
  const a = ym(p.start)
  const b = ym(p.end)
  return b ? `${a} — ${b}` : { ko: `${a} — 현재`, en: `${a} — Present` }
}

const hash = (file) => createHash('sha1').update(readFileSync(join(PF, 'assets', file))).digest('hex').slice(0, 8)
const V = { css: hash('site.css'), js: hash('site.js') }

/* ---------------------------------------------------------------- UI copy */

const UI = {
  skip: { ko: '본문으로 건너뛰기', en: 'Skip to content' },
  navWork: { ko: '작업', en: 'Work' },
  navDecisions: { ko: '검증과 의사결정', en: 'Validation & decisions' },
  navTimeline: { ko: '연혁', en: 'Timeline' },
  navSkills: { ko: '기술', en: 'Skills' },
  navTalks: { ko: '발표', en: 'Talks' },
  primaryNav: { ko: '주요 메뉴', en: 'Primary' },
  langGroup: { ko: '언어 선택', en: 'Language' },
  themeToggle: { ko: '밝은/어두운 테마 전환', en: 'Toggle light or dark theme' },
  home: { ko: 'HideOnHouse 홈', en: 'HideOnHouse home' },
  viewWork: { ko: '작업 보기', en: 'See the work' },
  workTitle: { ko: '선별한 작업', en: 'Selected work' },
  workIntro: {
    ko: '여섯 가지 사례입니다. 각 사례에 맥락, 내 역할, 접근, 결과, 배운 점을 정리했습니다.',
    en: 'Six case studies, each covering the context, my role, the approach, the outcome and what I learned.',
  },
  readCase: { ko: '사례 읽기', en: 'Read the case' },
  decisionsTitle: { ko: '검증과 의사결정', en: 'Validation & decisions' },
  decisionsIntro: {
    ko: '질문을 가설로 세우고, 데이터로 검증한 뒤, 근거를 남겨 결정합니다. 사례 속 주요 결정을 그 과정과 함께 정리했습니다.',
    en: 'Turn the question into a hypothesis, check it against data, then decide and write down why. Key calls from the cases, with how each was made.',
  },
  colQuestion: { ko: '질문', en: 'Question' },
  colValidation: { ko: '검증', en: 'Validation' },
  colDecision: { ko: '결정', en: 'Decision' },
  colCase: { ko: '사례', en: 'Case' },
  timelineTitle: { ko: '연혁', en: 'Timeline' },
  skillsTitle: { ko: '기술', en: 'Skills' },
  skillsIntro: {
    ko: '업무에서 다뤄 온 도구와 방법입니다.',
    en: 'Tools and methods from my day-to-day work.',
  },
  talksTitle: { ko: '발표', en: 'Talks and demos' },
  otherTitle: { ko: '그 밖의 작업', en: 'Other work' },
  contactTitle: { ko: '연락', en: 'Get in touch' },
  contactBody: {
    ko: '작업이나 협업에 대한 이야기는 GitHub로 연락해 주세요.',
    en: 'For work or collaboration, reach me through GitHub.',
  },
  contactBodyEmail: {
    ko: '작업이나 협업에 대한 이야기는 언제든 환영합니다.',
    en: 'Happy to talk about work or collaboration.',
  },
  footerNote: { ko: '정적 HTML, 프레임워크 없이.', en: 'Static HTML, no framework.' },
  source: { ko: '사이트 소스', en: 'Site source' },
  role: { ko: '역할', en: 'Role' },
  company: { ko: '소속', en: 'Company' },
  based: { ko: '지역', en: 'Based in' },
  record: { ko: '기록', en: 'On record' },
  recordVal: { ko: '2024.03 —', en: '2024.03 —' },
  figCaption: {
    ko: '그림. 위험 등급이 오를수록 실제 이탈도 오른다 (도식)',
    en: 'Fig. Actual churn rises with every risk tier (schematic)',
  },
  // case pages
  back: { ko: '작업 목록', en: 'All work' },
  onPage: { ko: '이 페이지에서', en: 'On this page' },
  period: { ko: '기간', en: 'Period' },
  tags: { ko: '태그', en: 'Tags' },
  sContext: { ko: '맥락', en: 'Context' },
  sProblem: { ko: '문제', en: 'Problem' },
  sRole: { ko: '내 역할', en: 'My role' },
  sApproach: { ko: '접근', en: 'Approach' },
  sOutcome: { ko: '결과', en: 'Outcome' },
  sDecisions: { ko: '검증과 의사결정', en: 'Validation & decisions' },
  sLearnings: { ko: '배운 점', en: 'Learnings' },
  sStack: { ko: '기술 스택', en: 'Stack' },
  prev: { ko: '이전 사례', en: 'Previous case' },
  next: { ko: '다음 사례', en: 'Next case' },
  moreCases: { ko: '다른 사례', en: 'More cases' },
  caseLabel: { ko: '사례', en: 'Case' },
  outcomeNote: {
    ko: '결과는 상대적인 표현으로만 적었습니다.',
    en: 'Outcomes are stated in relative terms only.',
  },
  // 404
  nfTitle: { ko: '페이지를 찾을 수 없습니다', en: 'Page not found' },
  nfBody: {
    ko: '주소가 바뀌었거나 없는 페이지입니다. 이 경로는 학습 데이터 분포 밖에 있었나 봅니다.',
    en: 'The address moved or never existed. This route was outside the training distribution.',
  },
  nfHome: { ko: '홈으로', en: 'Back home' },
}

const TALK_TYPE = {
  talk: { ko: '강연', en: 'Talk' },
  demo: { ko: '데모', en: 'Demo' },
  presentation: { ko: '발표', en: 'Presentation' },
}

const TAG_LABEL = {
  decision: { ko: '의사결정', en: 'decision' },
  validation: { ko: '검증', en: 'validation' },
  'tabular-ml': 'tabular ML',
  'r-and-d': 'R&D',
  'fine-tuning': 'fine-tuning',
  'on-device': 'on-device',
  llm: 'LLM',
  lora: 'LoRA',
  onnx: 'ONNX',
  mlops: 'MLOps',
}
const TAG_HL = new Set(['decision', 'validation'])
const tagLabel = (tag) => TAG_LABEL[tag] ?? tag.replace(/-/g, ' ')

/* -------------------------------------------------------------- profile */

const P = C.profile
const NAME = has(P.display_name) ? P.display_name : P.handle
const roleLine = {
  ko: `${P.role.ko} · ${P.company} · ${P.location.ko}`,
  en: `${P.role.en} · ${P.company} · ${P.location.en}`,
}

/* ---------------------------------------------------------------- icons */

const ICON = {
  arrow: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 17 17 7M9 7h8v8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  right: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  left: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M19 12H5M11 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  down: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 5v14M6 13l6 6 6-6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  github: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.38-5.26 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z"/></svg>',
  sun: '<svg class="i i-sun" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  moon: '<svg class="i i-moon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20 14.6A8.5 8.5 0 0 1 9.4 4a8.5 8.5 0 1 0 10.6 10.6Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
}

/* ---------------------------------------------------------------- layout */

const FONTS = [
  'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css',
  'https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@400;500&display=swap',
]

// Runs before first paint: language (?lang= > saved > ko) and saved theme.
const BOOT = `(function(){var d=document.documentElement,l='ko',m=null;try{var q=new URLSearchParams(location.search).get('lang'),s=localStorage.getItem('portfolio.lang');if(q==='ko'||q==='en'){l=q;localStorage.setItem('portfolio.lang',q)}else if(s==='ko'||s==='en'){l=s}m=localStorage.getItem('portfolio.theme')}catch(e){}d.setAttribute('data-lang',l);d.lang=l;if(m==='light'||m==='dark')d.setAttribute('data-theme',m);d.className+=' js'})()`

function head({ title, desc, path, jsonld, noindex }) {
  const url = SITE + path
  const ogTitle = L(title, 'ko')
  return `<!doctype html>
<!-- Generated by portfolio/build.mjs from portfolio/content.json. Edit those, not this file. -->
<html lang="ko" data-title-ko="${esc(title.ko)}" data-title-en="${esc(title.en)}" data-desc-ko="${esc(desc.ko)}" data-desc-en="${esc(desc.en)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title.ko)}</title>
<meta name="description" content="${esc(desc.ko)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">`}
<meta name="theme-color" content="#f3f0e8" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0f0f0d" media="(prefers-color-scheme: dark)">
<meta name="color-scheme" content="light dark">
<meta property="og:type" content="${path.startsWith('/work/') ? 'article' : 'website'}">
<meta property="og:site_name" content="${esc(NAME)}">
<meta property="og:title" content="${esc(ogTitle)}">
<meta property="og:description" content="${esc(desc.ko)}">
${noindex ? '' : `<meta property="og:url" content="${url}">
`}<meta property="og:locale" content="ko_KR">
<meta property="og:locale:alternate" content="en_US">
<meta property="og:image" content="${SITE}/portfolio/assets/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(NAME)} — ${esc(P.role.en)}, ${esc(P.company)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(ogTitle)}">
<meta name="twitter:description" content="${esc(desc.ko)}">
<meta name="twitter:image" content="${SITE}/portfolio/assets/og.png">
<link rel="icon" href="/portfolio/assets/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/portfolio/assets/apple-touch-icon.png">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
${FONTS.map((f) => `<link rel="stylesheet" href="${f}">`).join('\n')}
<link rel="stylesheet" href="/portfolio/assets/site.css?v=${V.css}">
<script>${BOOT}</script>
<script type="module" src="/portfolio/assets/site.js?v=${V.js}"></script>
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld)}</script>` : ''}
</head>`
}

function masthead({ home }) {
  const h = home ? '' : '/'
  const nav = [
    ['work', UI.navWork],
    ['decisions', UI.navDecisions],
    ['timeline', UI.navTimeline],
    ['skills', UI.navSkills],
    ['talks', UI.navTalks],
  ]
  return `<a class="skip" href="#main">${t(UI.skip)}</a>
<header class="mast">
  <div class="wrap mast__in">
    <a class="brand" href="/" ${aria(UI.home)}><span class="brand__mark" aria-hidden="true"></span><span class="brand__name">${esc(NAME)}</span></a>
    <nav class="mast__nav" ${aria(UI.primaryNav)}>
      <ul>${nav.map(([id, l]) => `<li><a href="${h}#${id}">${t(l)}</a></li>`).join('')}</ul>
    </nav>
    <div class="mast__ctl">
      <div class="seg" role="group" ${aria(UI.langGroup)}>
        <button type="button" class="seg__btn" data-set-lang="ko" aria-pressed="true">KO</button>
        <button type="button" class="seg__btn" data-set-lang="en" aria-pressed="false">EN</button>
      </div>
      <button type="button" class="icon-btn" data-theme-toggle ${aria(UI.themeToggle)}>${ICON.sun}${ICON.moon}</button>
    </div>
  </div>
</header>`
}

function contactLinks() {
  const out = []
  out.push(`<li><a class="btn" href="${esc(P.links.github)}" rel="me noopener">${ICON.github}<span>GitHub</span></a></li>`)
  if (has(P.links.email)) out.push(`<li><a class="btn" href="mailto:${esc(P.links.email)}">${t({ ko: '이메일', en: 'Email' })}</a></li>`)
  if (has(P.links.linkedin)) out.push(`<li><a class="btn" href="${esc(P.links.linkedin)}" rel="me noopener">LinkedIn</a></li>`)
  if (has(P.links.resume_pdf)) out.push(`<li><a class="btn" href="${esc(P.links.resume_pdf)}">${t({ ko: '이력서 (PDF)', en: 'Résumé (PDF)' })}</a></li>`)
  return out.join('')
}

function footer() {
  const year = new Date().getFullYear()
  return `<footer class="foot">
  <div class="wrap foot__in">
    <p class="foot__sig"><span class="brand__mark" aria-hidden="true"></span> © ${year} ${esc(NAME)}</p>
    <ul class="foot__links">
      <li><a href="${esc(P.links.github)}" rel="me noopener">GitHub</a></li>
      <li><a href="https://github.com/${esc(P.handle)}/${esc(P.handle.toLowerCase())}.github.io">${t(UI.source)}</a></li>
    </ul>
    <p class="foot__note mono">${t(UI.footerNote)}</p>
  </div>
</footer>`
}

const page = (o, body) => `${head(o)}
<body class="${o.bodyClass ?? ''}">
${masthead({ home: o.home })}
<main id="main" tabindex="-1">
${body}
</main>
${footer()}
</body>
</html>
`

const secHead = (num, id, title, intro) => `<div class="sec-head reveal">
      <p class="sec-num mono" aria-hidden="true">§${num}</p>
      <h2 class="sec-title" id="${id}-title">${t(title)}</h2>
      ${intro ? bi('p', intro, 'class="sec-intro"') : ''}
    </div>`

/* ------------------------------------------------------------------ home */

const CASES = C.case_studies
const caseNum = (id) => pad(CASES.findIndex((c) => c.id === id) + 1)

function heroFigure() {
  // Schematic only: five tiers, each taller than the last. No data.
  const bars = [0.18, 0.3, 0.46, 0.66, 0.9]
  const w = 280, h = 150, bw = 34, gap = 20, x0 = 18
  const rects = bars
    .map((v, i) => {
      const bh = Math.round(v * (h - 24))
      const x = x0 + i * (bw + gap)
      return `<rect class="fig__bar" style="--i:${i}" x="${x}" y="${h - bh}" width="${bw}" height="${bh}" rx="2"/>`
    })
    .join('')
  const pts = bars.map((v, i) => `${x0 + i * (bw + gap) + bw / 2},${h - Math.round(v * (h - 24)) - 10}`).join(' ')
  return `<figure class="fig">
        <svg viewBox="0 0 ${w} ${h + 6}" role="img" ${aria({ ko: '위험 등급별 이탈을 나타낸 도식: 등급이 오를수록 막대가 높아진다', en: 'Schematic of churn by risk tier: each bar is taller than the last' })}>
          <line class="fig__axis" x1="8" y1="${h + 0.5}" x2="${w - 8}" y2="${h + 0.5}"/>
          ${rects}
          <polyline class="fig__line" points="${pts}" pathLength="1"/>
        </svg>
        ${bi('figcaption', UI.figCaption, 'class="mono"')}
      </figure>`
}

function hero() {
  const photo = has(P.photo)
    ? `<img class="hero__photo" src="${esc(P.photo)}" width="96" height="96" alt="${esc(L(P.photo_alt, 'ko') ?? NAME)}">`
    : ''
  return `<section class="hero" aria-labelledby="hero-title">
  <div class="wrap hero__grid">
    <div class="hero__main">
      <p class="eyebrow mono reveal"><span class="pulse" aria-hidden="true"></span>${t(roleLine)}</p>
      <h1 class="display hero__title reveal" id="hero-title">${t(C.positioning.headline)}</h1>
      ${bi('p', C.positioning.statement, 'class="lede reveal"')}
      <ul class="chips reveal" ${aria({ ko: '집중 분야', en: 'Focus areas' })}>
        ${C.positioning.focus_areas.map((f, i) => `<li class="chip"><span class="chip__n mono" aria-hidden="true">${pad(i + 1)}</span>${t(f)}</li>`).join('\n        ')}
      </ul>
      <ul class="cta reveal">
        <li><a class="btn btn--solid" href="#work">${t(UI.viewWork)}${ICON.down}</a></li>
        ${contactLinks()}
      </ul>
    </div>
    <aside class="hero__card reveal" ${aria({ ko: '요약', en: 'At a glance' })}>
      ${photo}
      <p class="card__handle mono">${esc(NAME)}</p>
      <dl class="spec">
        <div><dt>${t(UI.role)}</dt><dd>${t(P.role)}</dd></div>
        <div><dt>${t(UI.company)}</dt><dd>${esc(P.company)}</dd></div>
        <div><dt>${t(UI.based)}</dt><dd>${t(P.location)}</dd></div>
        <div><dt>${t(UI.record)}</dt><dd class="mono">${t(UI.recordVal)}</dd></div>
      </dl>
      ${heroFigure()}
    </aside>
  </div>
</section>`
}

function workList() {
  return `<section class="sec" id="work" aria-labelledby="work-title">
  <div class="wrap">
    ${secHead('01', 'work', UI.workTitle, UI.workIntro)}
    <ol class="work">
      ${CASES.map((c, i) => {
        return `<li class="work__item reveal">
        <a class="work__link" href="/work/${c.id}/">
          <span class="work__num mono" aria-hidden="true">${pad(i + 1)}</span>
          <div class="work__body">
            ${bi('h3', c.title, 'class="work__title"')}
            ${bi('p', c.hook, 'class="work__hook"')}
            <p class="work__out">${ICON.right}${t(c.outcome[0])}</p>
          </div>
          <span class="work__meta mono">
            <span class="work__period">${t(periodObj(c.period))}</span>
            <span class="work__tags">${c.tags.map((tg) => `<span class="tag${TAG_HL.has(tg) ? ' tag--hl' : ''}">${t(tagLabel(tg))}</span>`).join('')}</span>
          </span>
          <span class="work__go" aria-hidden="true">${ICON.arrow}</span>
        </a>
      </li>`
      }).join('\n      ')}
    </ol>
  </div>
</section>`
}

function decisions() {
  return `<section class="sec band" id="decisions" aria-labelledby="decisions-title">
  <div class="wrap">
    ${secHead('02', 'decisions', UI.decisionsTitle, UI.decisionsIntro)}
    <ol class="ledger">
      ${C.decisions.map((r) => {
        const c = CASES.find((x) => x.id === r.case)
        return `<li class="ledger__row reveal">
        <span class="ledger__verdict mono">${t(r.label)}</span>
        <div class="ledger__q"><span class="ledger__k mono">${t(UI.colQuestion)}</span>${bi('p', r.question)}</div>
        <div class="ledger__v"><span class="ledger__k mono">${t(UI.colValidation)}</span>${bi('p', r.validation)}</div>
        <div class="ledger__d"><span class="ledger__k mono">${t(UI.colDecision)}</span>${bi('p', r.decision)}</div>
        <a class="ledger__case mono" href="/work/${c.id}/#decisions"><span class="sr">${t(UI.caseLabel)} </span>${caseNum(c.id)}${ICON.arrow}<span class="sr">: ${t(c.title)}</span></a>
      </li>`
      }).join('\n      ')}
    </ol>
  </div>
</section>`
}

function timeline() {
  const T = C.timeline
  return `<section class="sec" id="timeline" aria-labelledby="timeline-title">
  <div class="wrap">
    ${secHead('03', 'timeline', UI.timelineTitle, T.note)}
    <ol class="tl">
      ${[...T.periods].reverse().map((p) => `<li class="tl__item reveal">
        <p class="tl__when mono">${t(periodObj(p))}</p>
        <div class="tl__body">
          ${bi('h3', p.title, 'class="tl__title"')}
          <ul class="tl__list">${p.items.map((it) => `<li>${t(it)}</li>`).join('')}</ul>
        </div>
      </li>`).join('\n      ')}
    </ol>
  </div>
</section>`
}

function skills() {
  return `<section class="sec" id="skills" aria-labelledby="skills-title">
  <div class="wrap">
    ${secHead('04', 'skills', UI.skillsTitle, UI.skillsIntro)}
    <div class="skills">
      ${C.skills.map((g) => `<section class="skills__group reveal">
        ${bi('h3', g.group, 'class="skills__h mono"')}
        <ul class="skills__list">${g.items.map((s) => `<li>${t(s)}</li>`).join('')}</ul>
      </section>`).join('\n      ')}
    </div>
  </div>
</section>`
}

function talks() {
  return `<section class="sec" id="talks" aria-labelledby="talks-title">
  <div class="wrap">
    ${secHead('05', 'talks', UI.talksTitle)}
    <ol class="talks">
      ${C.talks.map((k) => `<li class="talks__row reveal">
        <span class="talks__year mono">${k.year}</span>
        <span class="talks__type mono">${t(TALK_TYPE[k.type] ?? { ko: k.type, en: k.type })}</span>
        <span class="talks__main">
          ${has(k.exact_title) ? `<span class="talks__title">${esc(k.exact_title)}</span>` : bi('span', k.title, 'class="talks__title"')}
          ${bi('span', k.venue, 'class="talks__venue"')}
        </span>
      </li>`).join('\n      ')}
    </ol>
  </div>
</section>`
}

function other() {
  return `<section class="sec" id="other" aria-labelledby="other-title">
  <div class="wrap">
    ${secHead('06', 'other', UI.otherTitle)}
    <ul class="other">
      ${C.other_work.map((o) => `<li class="other__item reveal">
        ${bi('h3', o.title, 'class="other__title"')}
        ${bi('p', o.summary, 'class="other__sum"')}
        <ul class="stack">${o.stack.map((s) => `<li>${t(s)}</li>`).join('')}</ul>
      </li>`).join('\n      ')}
    </ul>
  </div>
</section>`
}

function education() {
  if (!has(C.education)) return ''
  return `<section class="sec" id="education" aria-labelledby="education-title">
  <div class="wrap">
    ${secHead('07', 'education', { ko: '학력', en: 'Education' })}
    <ul class="talks">
      ${C.education.map((e) => `<li class="talks__row reveal">
        <span class="talks__year mono">${esc(e.start ?? '')}${e.end ? ' — ' + esc(e.end) : ''}</span>
        <span class="talks__main">${bi('span', e.school, 'class="talks__title"')}${has(e.degree) ? bi('span', e.degree, 'class="talks__venue"') : ''}</span>
      </li>`).join('')}
    </ul>
  </div>
</section>`
}

function contact() {
  return `<section class="sec contact" id="contact" aria-labelledby="contact-title">
  <div class="wrap contact__in reveal">
    <h2 class="display contact__title" id="contact-title">${t(UI.contactTitle)}</h2>
    ${bi('p', has(P.links.email) ? UI.contactBodyEmail : UI.contactBody, 'class="lede"')}
    <ul class="cta">${contactLinks()}</ul>
  </div>
</section>`
}

function buildHome() {
  const title = { ko: `${NAME} — ${P.role.ko}`, en: `${NAME} — ${P.role.en}` }
  const desc = C.positioning.headline
  const jsonld = {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    url: SITE + '/',
    mainEntity: {
      '@type': 'Person',
      name: NAME,
      alternateName: P.handle,
      jobTitle: P.role.en,
      worksFor: { '@type': 'Organization', name: P.company },
      homeLocation: { '@type': 'Place', name: P.location.en },
      url: SITE + '/',
      sameAs: [P.links.github, P.links.linkedin].filter(has),
    },
  }
  return page(
    { title, desc, path: '/', jsonld, home: true, bodyClass: 'is-home' },
    [hero(), workList(), decisions(), timeline(), skills(), talks(), other(), education(), contact()].filter(Boolean).join('\n')
  )
}

/* ------------------------------------------------------------ case pages */

function buildCase(c, i) {
  const n = pad(i + 1)
  const prev = CASES[(i - 1 + CASES.length) % CASES.length]
  const next = CASES[(i + 1) % CASES.length]
  const calls = C.decisions.filter((r) => r.case === c.id)
  const sections = [
    ['context', UI.sContext, bi('p', c.context)],
    ['problem', UI.sProblem, bi('p', c.problem)],
    ['role', UI.sRole, bi('p', c.role)],
    [
      'approach',
      UI.sApproach,
      `<ol class="steps">${c.approach.map((a, k) => `<li><span class="steps__n mono" aria-hidden="true">${pad(k + 1)}</span>${bi('p', a)}</li>`).join('')}</ol>`,
    ],
    [
      'outcome',
      UI.sOutcome,
      `<ul class="outcomes">${c.outcome.map((o) => `<li>${bi('p', o)}</li>`).join('')}</ul>${bi('p', UI.outcomeNote, 'class="note mono"')}`,
    ],
    calls.length && [
      'decisions',
      UI.sDecisions,
      `<ul class="calls">${calls
        .map((r) => `<li><span class="ledger__verdict mono">${t(r.label)}</span><dl class="calls__dl"><div><dt class="mono">${t(UI.colQuestion)}</dt><dd>${t(r.question)}</dd></div><div><dt class="mono">${t(UI.colValidation)}</dt><dd>${t(r.validation)}</dd></div><div class="calls__d"><dt class="mono">${t(UI.colDecision)}</dt><dd>${t(r.decision)}</dd></div></dl></li>`)
        .join('')}</ul>`,
    ],
    ['learnings', UI.sLearnings, `<ul class="learn">${c.learnings.map((x) => `<li>${bi('p', x)}</li>`).join('')}</ul>`],
    ['stack', UI.sStack, `<ul class="stack stack--lg">${c.stack.map((s) => `<li>${t(s)}</li>`).join('')}</ul>`],
  ].filter(Boolean)

  const title = { ko: `${c.title.ko} — ${NAME}`, en: `${c.title.en} — ${NAME}` }
  const jsonld = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: c.title.en,
    inLanguage: ['ko', 'en'],
    url: `${SITE}/work/${c.id}/`,
    author: { '@type': 'Person', name: NAME, url: SITE + '/' },
    about: c.stack.map((s) => L(s, 'en')),
  }

  const body = `<article class="case" aria-labelledby="case-title">
  <header class="case__head">
    <div class="wrap">
      <p class="crumb mono reveal"><a href="/#work">${ICON.left}${t(UI.back)}</a><span aria-hidden="true">/</span><span>${t(UI.caseLabel)} ${n}</span></p>
      <h1 class="display case__title reveal" id="case-title">${t(c.title)}</h1>
      ${bi('p', c.hook, 'class="lede reveal"')}
      <dl class="facts reveal">
        <div><dt class="mono">${t(UI.period)}</dt><dd class="mono">${t(periodObj(c.period))}</dd></div>
        <div class="facts__wide"><dt class="mono">${t(UI.sRole)}</dt><dd>${t(c.role)}</dd></div>
        <div><dt class="mono">${t(UI.tags)}</dt><dd><span class="work__tags">${c.tags.map((tg) => `<span class="tag${TAG_HL.has(tg) ? ' tag--hl' : ''}">${t(tagLabel(tg))}</span>`).join('')}</span></dd></div>
      </dl>
    </div>
  </header>
  <div class="wrap case__grid">
    <nav class="toc" ${aria(UI.onPage)}>
      <p class="toc__h mono" aria-hidden="true">${t(UI.onPage)}</p>
      <ol>${sections.map(([id, l], k) => `<li><a href="#${id}"><span class="mono" aria-hidden="true">${pad(k + 1)}</span>${t(l)}</a></li>`).join('')}</ol>
    </nav>
    <div class="case__body">
      ${sections
        .map(
          ([id, l, html], k) => `<section class="case__sec reveal${id === 'decisions' ? ' case__sec--decisions' : ''}" id="${id}" aria-labelledby="${id}-h">
        <h2 class="case__h" id="${id}-h"><span class="case__hn mono" aria-hidden="true">${pad(k + 1)}</span>${t(l)}</h2>
        ${html}
      </section>`
        )
        .join('\n      ')}
    </div>
  </div>
  <nav class="wrap pager" ${aria(UI.moreCases)}>
    <a class="pager__link" href="/work/${prev.id}/" rel="prev"><span class="mono">${ICON.left}${t(UI.prev)}</span>${bi('span', prev.title, 'class="pager__t"')}</a>
    <a class="pager__link pager__link--next" href="/work/${next.id}/" rel="next"><span class="mono">${t(UI.next)}${ICON.right}</span>${bi('span', next.title, 'class="pager__t"')}</a>
  </nav>
</article>`
  return page({ title, desc: c.hook, path: `/work/${c.id}/`, jsonld, bodyClass: 'is-case' }, body)
}

/* ------------------------------------------------------------------- 404 */

function build404() {
  const title = { ko: `404 — ${NAME}`, en: `404 — ${NAME}` }
  const body = `<section class="nf">
  <div class="wrap nf__in">
    <p class="nf__code display" aria-hidden="true">404</p>
    <p class="eyebrow mono"><span class="pulse pulse--off" aria-hidden="true"></span>status: 404 · out of distribution</p>
    <h1 class="nf__title">${t(UI.nfTitle)}</h1>
    ${bi('p', UI.nfBody, 'class="lede"')}
    <ul class="cta">
      <li><a class="btn btn--solid" href="/">${t(UI.nfHome)}</a></li>
      <li><a class="btn" href="/#work">${t(UI.workTitle)}</a></li>
    </ul>
  </div>
</section>`
  return page({ title, desc: UI.nfBody, path: '/404.html', noindex: true, bodyClass: 'is-404' }, body)
}

/* ----------------------------------------------------------------- write */

const out = new Map()
out.set('index.html', buildHome())
CASES.forEach((c, i) => out.set(`work/${c.id}/index.html`, buildCase(c, i)))
out.set('404.html', build404())
out.set(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['/', ...CASES.map((c) => `/work/${c.id}/`)].map((p) => `  <url><loc>${SITE}${p}</loc></url>`).join('\n')}
</urlset>
`
)
out.set('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`)

// Guard: no placeholder may leak into published output.
for (const [file, html] of out) {
  if (/\bTODO\b/.test(html)) throw new Error(`"TODO" leaked into ${file}`)
}

// Remove case pages that no longer exist in content.json.
const WORK = join(ROOT, 'work')
if (existsSync(WORK)) {
  const keep = new Set(CASES.map((c) => c.id))
  for (const d of readdirSync(WORK)) if (!keep.has(d)) rmSync(join(WORK, d), { recursive: true, force: true })
}

for (const [file, content] of out) {
  const p = join(ROOT, file)
  mkdirSync(join(p, '..'), { recursive: true })
  writeFileSync(p, content)
}
console.log(`✓ portfolio: wrote ${out.size} files (${CASES.length} case pages)`)
