# 책방 — a weekly reading room

A quiet, mobile-first book reader hosted on GitHub Pages
(<https://hideonhouse.github.io>). Each week a new text is added to the
library. Reads warm-paper by day, nocturnal by night.

## Add a book (weekly)

1. Create `books/<slug>.md` with a frontmatter header, then the text:

   ```markdown
   ---
   title: 어린 왕자
   author: 앙투안 드 생텍쥐페리
   translator:            # optional
   cover: "linear-gradient(160deg, #1b2a4a, #b98b46)"  # any CSS background, or an image URL
   accent: "#c9a24b"      # optional highlight color
   date: 2026-07-27       # sort key — newest first on the shelf
   epigraph: 한 줄 인용     # optional, shown on the cover & title page
   ---

   # 제목

   ## 1

   본문…

   ## 2

   본문…
   ```

   - `# heading` → book title (falls back to frontmatter `title`).
   - each `## heading` → a chapter (shown in the table of contents).
   - blank line → new paragraph. Lines starting with a quote are styled as dialogue.

2. Build & deploy:

   ```bash
   npm run deploy      # regenerates books/books.json, builds, syncs to repo root
   git add -A && git commit -m "add: <title>" && git push
   ```

That's it — the shelf, chapter count, and reading-time estimate update automatically.

## Develop

```bash
npm install
npm run dev           # local dev server with hot reload
```

## Structure

```
app/                  Vite + React source (the reader)
books/                your content (*.md) + auto-generated books.json
archive/moodoro/      the previous site, preserved & still live
index.html, assets/   built output served by GitHub Pages (from `npm run deploy`)
scripts/              build-manifest.mjs, deploy.mjs
```

## Reader features

- Adaptive theme: warm paper (light) / nocturnal cozy (dark) / system.
- Two reading modes, toggleable in settings: continuous **scroll** and **page-turn**.
- Configurable Korean type (고운바탕 / 고운돋움) and font size.
- Auto-saved reading progress per book; the shelf shows how far you've read.
- Table of contents, subtle reading-progress bar, gentle fade-ins.
