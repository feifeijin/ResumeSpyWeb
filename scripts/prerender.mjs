#!/usr/bin/env node
/**
 * scripts/prerender.mjs  (runs as the npm `postbuild` hook)
 *
 * Turns the single built dist/index.html into one static HTML file per
 * public route and locale, so crawlers get the right <title>, description,
 * canonical, hreflang, JSON-LD, <html lang> and body text without running JS:
 *
 *   dist/index.html                    → /            (en)
 *   dist/articles.html                 → /articles    (en)
 *   dist/zh.html, dist/zh/articles.html, dist/ja/article/<slug>.html …
 *
 * plus two shells without page content:
 *
 *   dist/spa.html  → app routes (/myspy, /create, /auth …) via vercel.json rewrites (destination "/spa": cleanUrls hides .html)
 *   dist/404.html  → everything else; Vercel serves it with HTTP 404
 *
 * Vercel serves "/articles" from "articles.html" because of `cleanUrls`.
 * Page data comes from src/prerender/pages.ts, loaded through Vite's SSR
 * loader so it can import TS, JSON and "@/…" modules. Vue replaces (does not
 * hydrate) the static markup when the app mounts.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { createServer } from 'vite'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DIST = join(ROOT, 'dist')
const SHELL_PATH = join(DIST, 'index.html')

if (!existsSync(SHELL_PATH)) {
  console.error('prerender: dist/index.html not found — run vite build first')
  process.exit(1)
}

const shell = readFileSync(SHELL_PATH, 'utf8')

const SEO_BLOCK = /<!--seo:start-->[\s\S]*?<!--seo:end-->/
const APP_DIV = /<div id="app"([^>]*)><\/div>/
const HTML_LANG = /<html lang="[^"]*">/

for (const [name, re] of Object.entries({ SEO_BLOCK, APP_DIV, HTML_LANG })) {
  if (!re.test(shell)) {
    console.error(`prerender: ${name} marker not found in dist/index.html`)
    process.exit(1)
  }
}

function render({ lang, head, body }) {
  return shell
    .replace(HTML_LANG, `<html lang="${lang}">`)
    .replace(SEO_BLOCK, () => head)
    .replace(APP_DIV, (_m, attrs) => `<div id="app"${attrs}>${body}</div>`)
}

function write(relPath, html) {
  const out = join(DIST, relPath)
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, html, 'utf8')
}

// ── Shells (no indexable content) ───────────────────────────────────────────

const shellHead = [
  '<title data-seo="static">ResumeSpy</title>',
  '<meta data-seo="static" name="robots" content="noindex,follow">',
].join('\n    ')

write('spa.html', render({ lang: 'en', head: shellHead, body: '' }))
write('404.html', render({ lang: 'en', head: shellHead, body: '' }))

// ── Public pages ────────────────────────────────────────────────────────────

const vite = await createServer({
  root: ROOT,
  logLevel: 'error',
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
})

let pages
try {
  const mod = await vite.ssrLoadModule('/src/prerender/pages.ts')
  pages = mod.buildPages()
} finally {
  await vite.close()
}

const HTML_LANG_CODE = { en: 'en', zh: 'zh-Hans', ja: 'ja' }

for (const page of pages) {
  const file = page.urlPath === '/' ? 'index.html' : `${page.urlPath.slice(1)}.html`
  write(file, render({ lang: HTML_LANG_CODE[page.locale], head: page.head, body: page.body }))
}

const byLocale = pages.reduce((acc, p) => ({ ...acc, [p.locale]: (acc[p.locale] ?? 0) + 1 }), {})
console.log(
  `prerender: ${pages.length} pages (${Object.entries(byLocale)
    .map(([l, n]) => `${l}: ${n}`)
    .join(', ')}) + spa.html + 404.html`,
)
