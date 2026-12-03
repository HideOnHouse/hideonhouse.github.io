# Design system — "Instrument on paper"

The site should read like a well-made lab notebook with live instruments embedded in it:
warm paper, ink, one hot signal colour, and figures that actually run. Craft is shown, never claimed.

Source of truth: `assets/css/tokens.css`. Primitives: `assets/css/site.css`. Page layers: `home.css`, `case.css`.

---

## 1. Principles

1. **One signal.** Vermilion is the only saturated colour on the page. It means *churn, the current value, focus* — nothing decorative. If everything is orange, nothing is.
2. **Figures are honest.** Every chart is synthetic and says so in its caption (`예시 · 합성 데이터` / `Illustrative · synthetic data`). No real metric appears anywhere.
3. **Readable first, interactive second.** All copy, both languages, is in the static HTML. JS only adds motion, interactivity and layout for diagrams. Every interactive figure has a no-JS state (static SVG + table, or a described list).
4. **Korean-first typography.** Hangul sets the rhythm (leading, `word-break: keep-all`, tracking); Latin follows.
5. **Motion explains, never decorates.** Things move because data moves (events → score → tier, edges drawing in flow order). Everything pauses offscreen and respects `prefers-reduced-motion`.

---

## 2. Type

| Role | Family | Use |
|---|---|---|
| Display | **Hahmlet** (variable, Hangul + Latin serif) | Hero headline, case titles, section titles, pull-quotes. Weight ~500, tight tracking (−0.035em). The serif gives Korean headlines character that a grotesk can't. |
| Text / UI | **Pretendard Variable** | Body, UI, node titles. 400/450 body, 600–650 emphasis. |
| Data | **JetBrains Mono** | Labels, numbers, axes, IDs (`D-05`, `T3`, `2025.04`). Always `tnum`. Mono numerals never jitter when values change. |

Fluid scale (375 → 1440 px viewport):

| Token | Size | Line-height |
|---|---|---|
| `--fs-display` | 34 → 68 | 1.12–1.14 |
| `--fs-h1` | 32 → 56 | 1.18 |
| `--fs-h2` | 26 → 40 | 1.16 |
| `--fs-h3` | 19 → 22 | 1.38–1.4 |
| `--fs-lead` | 18 → 22 | 1.6 |
| `--fs-body` | 16 → 17 | **1.72** (Hangul needs more leading than Latin) |
| `--fs-sm` / `--fs-xs` / `--fs-micro` | 14 / 12 / 11 | — |
| `--fs-num` | 28 → 40 | 1 (readout numerals) |

Rules: `word-break: keep-all` globally; `text-wrap: balance` on headings, `pretty` on leads.
Labels are mono, 11px, uppercase, +0.09em tracking, `--ink-3`, with the index number in `--accent-ink` (`01 소개`).

---

## 3. Colour

Light (default) and dark are separately tuned, not inverted. Dark follows the system unless the visitor picks; the choice persists.

| Token | Light | Dark | Role |
|---|---|---|---|
| `--bg` | `#f4f2ec` warm paper | `#0d0d0c` | page |
| `--surface` / `-2` | `#fbfaf6` / `#f1efe8` | `#151513` / `#1c1c19` | cards, controls |
| `--ink` → `--ink-4` | `#15140f` → `#a9a498` | `#edeae2` → `#5a574f` | text hierarchy (ink-3 ≥ 4.5:1 on bg for small text) |
| `--line` / `-2` | ink @ 11% / 20% | ink @ 9% / 17% | hairlines |
| `--accent` | `#e0461c` | `#f2602f` | signal: churned class, current value, focus ring, selection |
| `--accent-ink` | `#b5340d` | `#ff8a5c` | accent used *as text* (AA) |
| `--cool` | `#3f63b0` | `#6f8fd6` | comparison / baseline: the other class (retained), the reference arm, the "before" or "other option" series. Never a second highlight. |
| `--tier-1…5` | sequential, one hue light→dark | same, re-stepped for dark | risk tiers |

The two data classes (accent vs cool) were run through the dataviz palette validator in both modes:
lightness band, chroma floor, CVD separation (ΔE ≥ 20 protan) and contrast all pass.
Rule of two: accent = the thing under study (current value, flagged class, the choice made); cool = what it is compared against. Anything else is ink or a tier step. Widgets follow the same rule, so blue never means "important".
Identity is never colour-only: mirrored position (retained above / churned below the axis), legends, and direct labels.

Texture: a fixed 3.5–5% fractal-noise layer over everything so flat fills feel like paper, not plastic.

---

## 4. Space & grid

- 4px base: `--s-1…10` = 4, 8, 12, 16, 24, 32, 48, 64, 96, 128.
- Section rhythm: `--section-y` = clamp(80, 9vw, 152).
- Container: max 1320 + fluid gutter clamp(20, 4.2vw, 60).
- **12-column grid**, gap clamp(16, 1.8vw, 24). Editorial convention: section index in cols 1–3, title and body from col 4. Figures may break out to full width (the hero pipeline is full-bleed; events enter from the screen edge).
- Radii: 4 / 8 / 14 / 22 / pill.

---

## 5. Motion

| Token | Value | Used for |
|---|---|---|
| `--d-1` | 120ms | hover, press |
| `--d-2` | 220ms | toggles, state |
| `--d-3` | 420ms | panels, chart bars, segmented thumb |
| `--d-4` | 720ms | reveal on scroll |
| `--d-5` | 1400ms | diagram edges drawing |
| `--ease-out` | `cubic-bezier(.16,1,.3,1)` | anything entering |
| `--ease-std` | `cubic-bezier(.2,0,0,1)` | state changes |
| `--ease-in-out` | `cubic-bezier(.65,0,.35,1)` | things travelling (edges, packets) |

- Stagger: 55–90ms per item, in reading/flow order.
- Canvas/rAF loops run only when on screen (`IntersectionObserver`) and the tab is visible; DPR capped at 2; `touch-action: pan-y` so figures never steal scroll.
- `prefers-reduced-motion: reduce` → all durations 0, reveals shown immediately, the hero renders one warm-started still frame and waits for **Play**; the diagram draws without packets; threshold tweens jump.
- Theme switch uses View Transitions where available (cross-fade), plain swap otherwise.

---

## 6. Components

**Chip** — 26px pill, 1px `--line-2`. Variants: `is-mono` (stack/tech), `is-accent`, `is-cool`, `is-quiet` (dashed; used for "synthetic data"). As a filter it's a `<button aria-pressed>`; pressed = inverted ink. 36px tall on coarse pointers.

**Card** — `--surface`, `--r-lg`, a 1px ring instead of a border, shadow-1; hover lifts 2px with shadow-2 and an accent edge that grows from the bottom (featured case).

**Segmented control** — real radio inputs in a `fieldset`; a sliding thumb (`--n`, `--i` custom props) animates with `--ease-out`. Arrow keys work natively.

**Stepper** — `− value +` in a pill; value in mono with a small "bump" on change; ends disable; arrow keys on the group step.

**Slider** — native `<input type=range>` skinned: 4px track filled to `--p`, 22px thumb with accent core, a mono value bubble that follows the thumb, tick labels below, `aria-valuetext`. Focus: double ring (bg + accent).

**Switch / icon button / button** — 36–40px targets; press = scale .94 / translateY(1px).

**Readout** — mono numeral (`--fs-num`) + 3px meter that scales from the left; recall/F1 meters in accent, others in ink.

**Insight line** — one generated sentence that names what the current state shows (accuracy trap, tier overflow, near-best F1). Accent rule on the left.

**Decision entry** — `<details>` (works without JS). Summary: `D-05` mono · title · status chip (채택 / 기각 / 번복 / 대체됨) · date · +/− glyph. Body: three columns *Question → Evidence → Decision, and after*; the last column in full ink because it's the point. Height animates via `::details-content` where supported.

**Timeline** — sticky month ruler (year ticks, one marker per iteration, accent progress line and a floating current-date label) above a list of entries; scrolling the list drives the ruler; markers are links.

**Diagram node** — button with mono index, title, one-line subtitle. Kinds: `source`/`store`/`compute` (surface), `control` (dashed, transparent: it coordinates, it doesn't compute), `sink` (solid ink: where value lands). Hover/focus highlights connected edges in accent, dims the rest, and fills the detail panel (inputs ← / outputs →). Arrow keys walk nodes in flow order; Esc clears.

**Focus** — one ring everywhere: 2px accent, 3px offset. **Selection** — accent background. **Scrollbar** — thin, `--line-2` thumb.

---

## 7. Charts (widgets)

- One measure per chart (no dual axes): tier size and tier churn rate are two small multiples.
- Mirrored histogram, each class normalised within itself so the rare class is visible; flagged region shaded with `--accent-wash`; threshold line + mono label.
- PR curve with iso-F1 guides; the operating point is the only accent mark.
- Hover tooltips on bins, bars and the operating point; a "표로 보기" table view; a polite live region announces the state ~450ms after input settles (not on every tick).
- Widgets render their own SVG at the container's real width (ResizeObserver), so text never scales. The no-JS state is the widget spec's `fallback` prose, rendered by the build.

---

## 8. Bilingual

Both languages ship in the HTML as sibling `[lang=ko]` / `[lang=en]` elements; `html[data-lang]` hides one. `?lang=en` and `?theme=dark` work as URL overrides; choices persist in `localStorage`. ARIA labels swap via `data-label-ko/en`.

## 9. Build
`node tools/build.mjs` regenerates everything from `data/content-v2.json`: `index.html`, `work/<id>/index.html` (x6), `404.html`, `sitemap.xml`, `robots.txt` and `tools/og/index.html` (the OG card source). It logs which widget modules exist on disk; a page only references widget JS/CSS that exists, so missing widgets cost no 404s. No bundler; ES modules served as-is. All internal links are root-absolute (`/…`) so `404.html` works at any depth; canonical, OG and sitemap URLs use `site.url` (https://hideonhouse.github.io).
- `node tools/icons.mjs` renders `favicon.ico` (16/32/48) and `assets/apple-touch-icon.png` (180) from `assets/favicon.svg`.
- `node tools/og.mjs` renders `assets/og.png` (1200x630) from the OG card via headless Chrome.
- `node tools/qa.mjs <outdir> [shots] [filter]` sweeps every page x 1440/1024/375 x KO/EN x light/dark: console errors+warnings, document overflow, widget mount state; optional full-page shots.
- `node tools/links.mjs` checks every root-relative href/src/data-module and #anchor, plus sitemap URLs.
All tools except build/links need the local server on :8791. They use `tools/chrome.mjs` (finds Chrome/Edge; `CHROME_PATH` overrides). No absolute local paths in the repo.
Fonts: Pretendard (jsDelivr) and Hahmlet + JetBrains Mono (Google Fonts) with `display=swap`; `tokens.css` declares metric-adjusted local fallbacks (`size-adjust`/`ascent-override`) so the swap barely shifts layout.

## 10. Components added in v2
- **Ownership** (`own-*`, `data-owner`): four states, never colour alone. Mine = solid outline + filled accent dot + "직접/Mine"; shared = solid + accent ring + "공동/Shared"; other team = dashed outline, muted text + "다른 팀/Other team"; pre-existing = dotted + "기존/Pre-existing". Legend chips (`.own-legend`, `.own-sw`) always show counts.
- **Architecture diagram** (`[data-arch]`): lanes are CSS grid columns (`--lanes`), nodes keep content order. `diagram.js` draws from the live layout: adjacent same-lane = straight drop, other same-lane = side arc, cross-lane = S-curve; below 860px lanes stack and arcs move to a 40px left gutter. Hover/focus/tap fills the panel with label, owner and in/out edges (with edge labels). No-JS: each node lists its outgoing edges.
- **Architecture minimap** (`.mm`): build-time SVG thumbnail of the same graph, coloured by owner. Used on home cards, case hero and the OG card.
- **Iterations** (`#iterations`, `#it-N`): sticky month ruler over the case period, scroll-spied; free-form `when` strings shown verbatim, first YYYY-MM used for position.
- **Decision log** (`#decisions`, `#dec-<id>`): `<details>`; a hash pointing at an entry opens it (load and hashchange). Home ledger links to these ids.
- **Home timeline**: period bands on a year ruler; gaps between periods render as a hatched "기록 없음/no record" band; band and card light each other on hover/focus.
- **Skills**: depth marker (filled = live service, half = built/R&D, ring = benchmarked); a segmented control dims other depths.
- **Mobile nav**: `<details class="nav-menu">` below 760px, so it opens without JS; JS closes it on link, Escape, outside tap.
- **Widget contract**: `<div class="widget" data-widget="id" data-module="/assets/js/widgets/id.js">fallback</div>`. `case.js` lazy-imports when near the viewport and calls `mount(root, {lang})`; the return may expose `setLang(lang)` and `destroy()`. On failure the fallback is restored. The synthetic-data caption sits outside the widget. Widgets own their padding (`clamp(20px,3vw,40px)`); the host adds none.
- **404**: "out of distribution": a synthetic point cloud with the requested path plotted as an outlier.

## 11. Changes in v3 (critique pass)
- **Order**: home = hero → work → decisions → about + 4 principles (each links to its evidence) → timeline → skills/talks/other (collapsed `<details>`) → about this site → contact. Case = hero → facts → 01 context → 02 try it (widget) → 03 ownership → 04 architecture → 05 iterations → 06 decision log → 07 outcomes.
- **Rhythm**: `--section-y: clamp(56px, 6vw, 96px)`, one separator between sections, label above heading.
- **Labels**: Hangul labels in sans 12px/600, tracking 0, `--ink-2`; mono caps only via `:lang(en)`.
- **Widget signatures** (`.sg-*`): a static SVG glyph per widget (densities + threshold, dot pairs with flips, clusters, cost lines, CIs) replaces the minimap on home cards and the case hero. They preview the interaction, not the architecture. The one case without a demo (live-ml-reliability) gets a static two-lane flow glyph instead: no demo chip, no "Try the demo" button, no Try-it section, and its case sections renumber (`S()` counts them).
- **Widget conventions**: the case section head carries the widget title; widgets render no title/kicker of their own. One KPI size (`--fs-num`; secondary values 0.75×). Insight callouts sit under the readouts in the right column when the column would otherwise be empty. In-progress readouts keep full ink and show an "in progress" marker; dimming means disabled only.
- **Diagram routing**: orthogonal, in gutters; ports spread along card sides; cross-lane edges between lanes, multi-lane edges on a bus under the stage; cards paint above edges. Below 768px no cross-lane lines: each node lists numbered "→ 10 title" chips, only in-lane verticals are drawn. Nodes may carry a `note` (e.g. "designed with the data platform team") shown on the card and in the panel.
- **Iterations**: title + why by default, body in a disclosure; "expand all". Rail: active label above, years below, coincident marks nudged ≥14px, 24px hit areas.
- **Contact**: GitHub is the primary CTA. `linkedin` and `resume_pdf` render only when non-null (see README). No email is published.
- **About this site**: factual colophon (stack, data source, synthetic-data policy, source link). No performance numbers unless measured.
