#!/usr/bin/env node
/**
 * Scans books/*.md, reads their YAML frontmatter, and regenerates
 * books/books.json — the library manifest the reader loads at runtime.
 *
 * Weekly workflow: drop a new books/<slug>.md with a frontmatter block,
 * then run `npm run deploy` (which runs this first).
 *
 * Frontmatter (all optional except title):
 *   ---
 *   title: 어린 왕자
 *   author: 앙투안 드 생텍쥐페리
 *   translator: 홍길동
 *   cover: "linear-gradient(...)"   # any CSS background value, or an image URL
 *   accent: "#c9a24b"
 *   date: 2026-07-27                 # sort key; newest first
 *   epigraph: 한 줄 인용
 *   ---
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const BOOKS_DIR = join(ROOT, 'books')

// Minimal YAML frontmatter parser (flat key: value pairs only — enough here).
function parseFrontmatter(raw) {
  const m = raw.match(/^﻿?---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
  if (!m) return { data: {}, body: raw }
  const data = {}
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/)
    if (!kv) continue
    let val = kv[2].trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }
    data[kv[1]] = val
  }
  return { data, body: raw.slice(m[0].length) }
}

function slugify(name) {
  return basename(name, '.md')
}

const files = readdirSync(BOOKS_DIR)
  .filter((f) => f.endsWith('.md'))
  .sort()

const books = files.map((file) => {
  const raw = readFileSync(join(BOOKS_DIR, file), 'utf8')
  const { data, body } = parseFrontmatter(raw)

  // Derive title from first "# heading" if not in frontmatter.
  let title = data.title
  if (!title) {
    const h = body.match(/^#\s+(.+)$/m)
    title = h ? h[1].trim() : slugify(file)
  }

  // Count "## " chapters and estimate reading time (Korean ~ 500 chars/min).
  const chapters = (body.match(/^##\s+/gm) || []).length
  const chars = body.replace(/\s/g, '').length
  const minutes = Math.max(1, Math.round(chars / 500))

  return {
    slug: slugify(file),
    file: `books/${file}`,
    title,
    author: data.author || '',
    translator: data.translator || '',
    cover: data.cover || 'linear-gradient(160deg, #2a2a33, #14141a)',
    accent: data.accent || '#c9a24b',
    date: data.date || '',
    epigraph: data.epigraph || '',
    chapters,
    minutes,
  }
})

// Newest first by date, then by title.
books.sort((a, b) => {
  if (a.date && b.date && a.date !== b.date) return b.date.localeCompare(a.date)
  if (a.date && !b.date) return -1
  if (!a.date && b.date) return 1
  return a.title.localeCompare(b.title, 'ko')
})

const out = join(BOOKS_DIR, 'books.json')
writeFileSync(out, JSON.stringify({ books }, null, 2) + '\n', 'utf8')
console.log(`✓ manifest: ${books.length} book(s) → ${out}`)
for (const b of books) console.log(`  · ${b.title} (${b.chapters}장, ~${b.minutes}분)`)
