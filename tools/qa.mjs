// QA sweep: every page x width x lang x theme. Console errors, failed requests, horizontal overflow, section numbering.
// Optional screenshots. Usage: node tools/qa.mjs <outdir> [shots:0|1] [filter]
import { writeFileSync, mkdirSync } from 'node:fs'
import { launch } from './chrome.mjs'
const out = process.argv[2] || 'qa'; const doShots = process.argv[3] !== '0'; const only = process.argv[4]
mkdirSync(out, { recursive: true })
const B = 'http://127.0.0.1:8791'
const ids = ['churn-purchase-prediction', 'realtime-inference', 'small-llm-finetuning', 'platform-migration-cost', 'live-ml-reliability', 'experiment-analysis']
const pages = [['home', '/'], ...ids.map((id) => [id.split('-')[0], `/work/${id}/`]), ['404', '/no/such/page']]
const b = await launch()
let errors = 0, issues = 0
for (const [name, path] of pages) for (const w of [1440, 1024, 375]) for (const lang of ['ko', 'en']) for (const theme of ['light', 'dark']) {
  const tag = `${name}-${w}-${lang}-${theme}`
  if (only && !tag.includes(only)) continue
  const mobile = w < 768
  const p = await b.newPage({ width: w, height: mobile ? 812 : 900, colorScheme: theme, mobile, reducedMotion: 'no-preference' })
  const url = path === '/no/such/page' ? `${B}/404.html?theme=${theme}&lang=${lang}` : `${B}${path}?theme=${theme}&lang=${lang}`
  await p.send('Network.enable')
  await p.goto(url, { settle: 700 })
  const r = await p.eval(`(async()=>{document.documentElement.style.scrollBehavior='auto';for(let y=0;y<document.body.scrollHeight;y+=500){scrollTo(0,y);await new Promise(r=>setTimeout(r,60))}await new Promise(r=>setTimeout(r,900));
    const ov=document.documentElement.scrollWidth-innerWidth;
    const wide=[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.right>innerWidth+1&&r.width>0&&getComputedStyle(e).position!=='fixed'&&!e.closest('svg,.pipe,canvas,.tip')}).slice(0,4).map(e=>e.className&&e.className.baseVal===undefined?e.tagName+'.'+String(e.className).split(' ')[0]:e.tagName);
    const sn=[...document.querySelectorAll('main .sec-head .idx .n')].map(e=>e.textContent.trim());
    scrollTo(0,0);await new Promise(r=>setTimeout(r,300));return {ov,wide,sn}})()`)
  const errs = p.events.filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params.entry.level === 'error' && !/404/.test(e.params.entry.url || '') ) || (e.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(e.params.type)))
  for (const e of errs) { errors++; console.log('ERR', tag, JSON.stringify(e.params).slice(0, 300)) }
  if (r.ov > 0 || r.wide.length) { issues++; console.log('OVERFLOW', tag, r.ov, r.wide.join(' ')) }
  const bad = p.events.filter((e) => e.method === 'Network.responseReceived' && e.params.response.status >= 400).map((e) => e.params.response.status + ' ' + e.params.response.url)
  for (const x of bad) { issues++; console.log('HTTP', tag, x) }
  if (r.sn.some((n, k) => +n !== k + 1)) { issues++; console.log('NUMBERING', tag, r.sn.join(' ')) }
  if (doShots && theme === (lang === 'ko' ? 'light' : 'dark')) writeFileSync(`${out}/${tag}.png`, await p.screenshot({ fullPage: true }))
  await p.close()
}
await b.close()
console.log('console errors:', errors, 'issues:', issues)
