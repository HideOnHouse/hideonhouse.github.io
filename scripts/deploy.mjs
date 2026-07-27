#!/usr/bin/env node
/**
 * Sync the fresh Vite build (app/dist) to the repo root, which is what
 * GitHub Pages serves. Clears root assets/ first so old hashed files never
 * accumulate, then copies dist/index.html and dist/assets/ into place.
 *
 * Run via `npm run deploy` (manifest → vite build → this script).
 */
import { rmSync, mkdirSync, cpSync, existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const DIST = join(ROOT, 'app', 'dist')

if (!existsSync(DIST)) {
  console.error('✗ app/dist not found — run the build first.')
  process.exit(1)
}

// Fresh assets/ at root.
const rootAssets = join(ROOT, 'assets')
rmSync(rootAssets, { recursive: true, force: true })
mkdirSync(rootAssets, { recursive: true })

const distAssets = join(DIST, 'assets')
if (existsSync(distAssets)) {
  for (const f of readdirSync(distAssets)) {
    cpSync(join(distAssets, f), join(rootAssets, f))
  }
}

// index.html at root.
cpSync(join(DIST, 'index.html'), join(ROOT, 'index.html'))

console.log('✓ deployed build → repo root (index.html + assets/)')
console.log('  next: git add -A && commit & push')
