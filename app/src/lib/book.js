// Parse a book .md (frontmatter already stripped by manifest for metadata,
// but here we parse the full file for the reader and split into chapters).

export function stripFrontmatter(raw) {
  const m = raw.match(/^﻿?---\r?\n[\s\S]*?\r?\n---\r?\n?/)
  return m ? raw.slice(m[0].length) : raw
}

// Turn a markdown body into { title, chapters: [{ no, label, html }] }
export function parseBook(raw) {
  const body = stripFrontmatter(raw)
  const lines = body.split(/\r?\n/)

  let title = ''
  const chapters = []
  let current = null

  const flushPara = (buf) => {
    const text = buf.join(' ').trim()
    if (!text) return ''
    const isLine = /^["“”'']/.test(text) || text.startsWith('"')
    return `<p class="${isLine ? 'line' : ''}">${inline(text)}</p>`
  }

  let paraBuf = []
  const closePara = () => {
    if (paraBuf.length && current) current.html += flushPara(paraBuf)
    paraBuf = []
  }

  for (const line of lines) {
    const h1 = line.match(/^#\s+(.+)/)
    const h2 = line.match(/^##\s+(.+)/)
    if (h1) {
      title = h1[1].trim()
      continue
    }
    if (h2) {
      closePara()
      const label = h2[1].trim()
      current = { no: label, label, html: '' }
      chapters.push(current)
      continue
    }
    if (line.trim() === '') {
      closePara()
    } else {
      paraBuf.push(line.trim())
    }
  }
  closePara()

  // If a book has no ## headings, treat the whole body as one chapter.
  if (chapters.length === 0) {
    chapters.push({ no: '', label: '', html: inlineParagraphs(body) })
  }

  return { title, chapters }
}

function inlineParagraphs(body) {
  return body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${inline(p.replace(/\n/g, ' '))}</p>`)
    .join('')
}

// Minimal inline formatting + escaping.
function inline(s) {
  return escapeHtml(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(?<!\*)\*(?!\*)(.+?)\*(?!\*)/g, '<em>$1</em>')
}

function escapeHtml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}
