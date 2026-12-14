/**
 * Build-time page snapshots for crawlers.
 *
 * Loaded by scripts/prerender.mjs through Vite's SSR module loader (so TS,
 * JSON and the "@/" alias work). Must stay free of DOM / Vue runtime APIs.
 *
 * For every public route × locale it produces the <head> SEO block and a
 * static body that mirrors the text the Vue view renders. Vue replaces
 * (does not hydrate) this markup when the app mounts.
 */
import en from '@/locales/en.json'
import zh from '@/locales/zh.json'
import ja from '@/locales/ja.json'
import { getArticlesByLocale, type ArticleMeta } from '@/articles/articles'
import { getArticleHtml } from '@/articles/content'
import {
  DEFAULT_LOCALE,
  LOCALE_HREFLANG,
  OG_LOCALE,
  URL_LOCALES,
  localePath,
  type UrlLocale,
} from '@/utils/locale-path'

export const SITE_URL = 'https://resumespy.feifeijin.com'

const MESSAGES: Record<UrlLocale, Record<string, unknown>> = { en, zh, ja }

export interface PrerenderedPage {
  /** Locale-neutral path, e.g. "/articles". */
  path: string
  locale: UrlLocale
  /** URL path actually served, e.g. "/zh/articles". */
  urlPath: string
  head: string
  body: string
}

interface PageSpec {
  path: string
  title: string
  description: string
  ogType?: 'website' | 'article'
  publishedTime?: string
  modifiedTime?: string
  author?: string
  tags?: string[]
  jsonLd?: Record<string, unknown>[]
  body: string
}

// ── helpers ─────────────────────────────────────────────────────────────────

function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Resolve a message like vue-i18n does for the syntax our locale files use. */
function translator(locale: UrlLocale) {
  const lookup = (messages: Record<string, unknown>, key: string): unknown =>
    key
      .split('.')
      .reduce<unknown>((v, k) => (v as Record<string, unknown> | undefined)?.[k], messages)
  const unescape = (s: string) => s.replace(/\{'([^']*)'\}/g, '$1')

  const t = (key: string): string => {
    const v = lookup(MESSAGES[locale], key) ?? lookup(MESSAGES[DEFAULT_LOCALE], key)
    return typeof v === 'string' ? unescape(v) : ''
  }
  const tm = <T>(key: string): T | undefined =>
    (lookup(MESSAGES[locale], key) ?? lookup(MESSAGES[DEFAULT_LOCALE], key)) as T | undefined
  return { t, tm }
}

function formatDate(iso: string, locale: UrlLocale): string {
  return new Date(iso).toLocaleDateString(
    locale === 'ja' ? 'ja-JP' : locale === 'zh' ? 'zh-CN' : 'en-US',
    { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' },
  )
}

const abs = (path: string, locale: UrlLocale) => `${SITE_URL}${localePath(path, locale)}`

// ── <head> ─────────────────────────────────────────────────────────────────

function renderHead(spec: PageSpec, locale: UrlLocale): string {
  const S = 'data-seo="static"'
  const canonical = abs(spec.path, locale)
  const image = `${SITE_URL}/og-image.png`
  const lines = [
    `<title ${S}>${esc(spec.title)}</title>`,
    `<meta ${S} name="description" content="${esc(spec.description)}">`,
    `<meta ${S} name="robots" content="index,follow">`,
    `<link ${S} rel="canonical" href="${esc(canonical)}">`,
    ...URL_LOCALES.map(
      (l) =>
        `<link ${S} rel="alternate" hreflang="${LOCALE_HREFLANG[l]}" href="${esc(abs(spec.path, l))}">`,
    ),
    `<link ${S} rel="alternate" hreflang="x-default" href="${esc(abs(spec.path, DEFAULT_LOCALE))}">`,
    `<meta ${S} property="og:type" content="${spec.ogType ?? 'website'}">`,
    `<meta ${S} property="og:site_name" content="ResumeSpy">`,
    `<meta ${S} property="og:title" content="${esc(spec.title)}">`,
    `<meta ${S} property="og:description" content="${esc(spec.description)}">`,
    `<meta ${S} property="og:url" content="${esc(canonical)}">`,
    `<meta ${S} property="og:image" content="${image}">`,
    `<meta ${S} property="og:locale" content="${OG_LOCALE[locale]}">`,
    ...URL_LOCALES.filter((l) => l !== locale).map(
      (l) => `<meta ${S} property="og:locale:alternate" content="${OG_LOCALE[l]}">`,
    ),
  ]
  if (spec.publishedTime)
    lines.push(`<meta ${S} property="article:published_time" content="${esc(spec.publishedTime)}">`)
  if (spec.modifiedTime)
    lines.push(`<meta ${S} property="article:modified_time" content="${esc(spec.modifiedTime)}">`)
  if (spec.author && spec.ogType === 'article')
    lines.push(`<meta ${S} property="article:author" content="${esc(spec.author)}">`)
  for (const tag of spec.tags ?? [])
    lines.push(`<meta ${S} property="article:tag" content="${esc(tag)}">`)
  lines.push(
    `<meta ${S} name="twitter:card" content="summary_large_image">`,
    `<meta ${S} name="twitter:title" content="${esc(spec.title)}">`,
    `<meta ${S} name="twitter:description" content="${esc(spec.description)}">`,
    `<meta ${S} name="twitter:image" content="${image}">`,
  )
  for (const block of spec.jsonLd ?? []) {
    // Escape "<" so article text can never close the script element.
    const json = JSON.stringify(block).replace(/</g, '\\u003c')
    lines.push(`<script ${S} type="application/ld+json">${json}</script>`)
  }
  return lines.join('\n    ')
}

// ── pages ──────────────────────────────────────────────────────────────────

function articleCards(articles: ArticleMeta[], locale: UrlLocale, t: (k: string) => string) {
  return articles
    .map(
      (a) => `<article class="article-card">
          <a href="${localePath(`/article/${a.slug}`, locale)}">
            <h3 class="card-title">${esc(a.title)}</h3>
            <p class="card-excerpt">${esc(a.excerpt)}</p>
            <p class="card-meta">${esc(a.author)} · <time datetime="${esc(a.date)}">${esc(formatDate(a.date, locale))}</time> · ${a.readTime} ${esc(t('articles.minRead'))}</p>
          </a>
        </article>`,
    )
    .join('\n        ')
}

function homePage(locale: UrlLocale): PageSpec {
  const { t } = translator(locale)
  const lp = (p: string) => localePath(p, locale)
  const articles = getArticlesByLocale(locale)
  const features = [
    ['◈', 'versionControl'],
    ['◆', 'aiTailoring'],
    ['◇', 'manyTongues'],
  ]
  const steps = [1, 2, 3]
  return {
    path: '/',
    title: t('seo.home.title'),
    description: t('seo.home.description'),
    body: `<div class="noir-home" data-prerendered="1">
  <section class="hero">
    <p class="overline">${esc(t('home.overline'))}</p>
    <h1 class="hero-title">RESUME<span class="title-gold">SPY</span></h1>
    <p class="tagline">${esc(t('home.tagline'))}</p>
    <p class="hero-desc">${esc(t('home.description'))}</p>
    <p class="hero-cta"><a href="/create">${esc(t('home.cta'))}</a> <a href="${lp('/articles')}">${esc(t('articlesIndex.title'))}</a></p>
  </section>
  <section class="features">
    <h2>${esc(t('home.sectionHeading'))}</h2>
    ${features
      .map(
        ([icon, key]) => `<div class="case-card">
      <h3><span aria-hidden="true">${icon}</span> ${esc(t(`home.features.${key}`))}</h3>
      <p>${esc(t(`home.features.${key}Desc`))}</p>
    </div>`,
      )
      .join('\n    ')}
  </section>
  <section class="how-it-works">
    <p class="section-overline">${esc(t('home.process.title'))}</p>
    <h2>${esc(t('home.process.subtitle'))}</h2>
    ${steps
      .map(
        (n) => `<div class="step">
      <h3>${esc(t(`home.process.step${n}Title`))}</h3>
      <p>${esc(t(`home.process.step${n}Desc`))}</p>
    </div>`,
      )
      .join('\n    ')}
  </section>
  <section class="reading-room">
    <p class="section-overline">${esc(t('home.readingRoom.title'))}</p>
    <h2>${esc(t('home.readingRoom.subtitle'))}</h2>
    <p>${esc(t('home.readingRoom.description'))}</p>
    <div class="article-grid">
        ${articleCards(articles, locale, t)}
    </div>
  </section>
  <section class="manifesto">
    <p>${esc(t('home.manifesto.label'))}</p>
    <blockquote>&ldquo;${esc(t('home.manifesto.quote'))}&rdquo;</blockquote>
    <p>${esc(t('home.manifesto.author'))}</p>
    <p>${esc(t('home.manifesto.note'))}</p>
  </section>
  <nav><a href="${lp('/faq')}">${esc(t('faq.title'))}</a> · <a href="${lp('/privacy')}">${esc(t('legal.privacy.title'))}</a> · <a href="${lp('/terms')}">${esc(t('legal.terms.title'))}</a></nav>
</div>`,
  }
}

function breadcrumb(locale: UrlLocale, t: (k: string) => string, current: string, middle = false) {
  const items = [`<a href="${localePath('/', locale)}">${esc(t('navigation.home'))}</a>`]
  if (middle)
    items.push(
      `<a href="${localePath('/articles', locale)}">${esc(t('articles.backToArticles'))}</a>`,
    )
  items.push(`<span>${esc(current)}</span>`)
  return `<nav class="breadcrumb" aria-label="breadcrumb">${items.join(' › ')}</nav>`
}

function articlesIndexPage(locale: UrlLocale): PageSpec {
  const { t } = translator(locale)
  const articles = getArticlesByLocale(locale)
  return {
    path: '/articles',
    title: `${t('articlesIndex.title')} — ResumeSpy`,
    description: t('articlesIndex.metaDesc'),
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: t('articlesIndex.title'),
        description: t('articlesIndex.subtitle'),
        itemListElement: articles.map((a, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          url: abs(`/article/${a.slug}`, locale),
          name: a.title,
        })),
      },
    ],
    body: `<div class="noir-archives-index" data-prerendered="1">
  ${breadcrumb(locale, t, t('articles.backToArticles'))}
  <header>
    <p>${esc(t('articles.readingRoom'))}</p>
    <h1>${esc(t('articlesIndex.title'))}</h1>
    <p>${esc(t('articlesIndex.subtitle'))}</p>
  </header>
  <div class="article-grid">
        ${articleCards(articles, locale, t)}
  </div>
</div>`,
  }
}

function articlePage(meta: ArticleMeta, locale: UrlLocale): PageSpec {
  const { t } = translator(locale)
  const path = `/article/${meta.slug}`
  const html = getArticleHtml(meta.slug, locale)
  const wordCount = html
    .replace(/<[^>]+>/g, ' ')
    .trim()
    .split(/\s+/).length
  const url = abs(path, locale)
  return {
    path,
    title: `${meta.title} — ResumeSpy`,
    description: meta.metaDescription,
    ogType: 'article',
    publishedTime: meta.date,
    modifiedTime: meta.updatedDate ?? meta.date,
    author: meta.author,
    tags: meta.tags,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: meta.title,
        description: meta.metaDescription,
        image: `${SITE_URL}/og-image.png`,
        inLanguage: LOCALE_HREFLANG[locale],
        keywords: [...meta.tags, meta.targetKeyword].filter(Boolean).join(', '),
        wordCount,
        author: { '@type': 'Organization', name: meta.author, url: SITE_URL },
        datePublished: meta.date,
        dateModified: meta.updatedDate ?? meta.date,
        publisher: {
          '@type': 'Organization',
          name: 'ResumeSpy',
          logo: { '@type': 'ImageObject', url: `${SITE_URL}/favicon.svg` },
        },
        mainEntityOfPage: { '@type': 'WebPage', '@id': url },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: t('navigation.home'), item: abs('/', locale) },
          {
            '@type': 'ListItem',
            position: 2,
            name: t('articles.backToArticles'),
            item: abs('/articles', locale),
          },
          { '@type': 'ListItem', position: 3, name: meta.title, item: url },
        ],
      },
    ],
    body: `<div class="noir-article-wrap" data-prerendered="1">
  ${breadcrumb(locale, t, meta.title, true)}
  <article>
    <header>
      <p>${esc(t('articles.readingRoom'))}</p>
      <h1>${esc(meta.title)}</h1>
      <p>${esc(meta.author)} · <time datetime="${esc(meta.date)}">${esc(formatDate(meta.date, locale))}</time> · ${meta.readTime} ${esc(t('articles.minRead'))}</p>
      <p>${esc(meta.excerpt)}</p>
    </header>
    <div class="article-body">${html.replace(/<h1>[\s\S]*?<\/h1>/, '')}</div>
  </article>
  <p><a href="${localePath('/articles', locale)}">← ${esc(t('articles.backToArticles'))}</a></p>
</div>`,
  }
}

function faqPage(locale: UrlLocale): PageSpec {
  const { t, tm } = translator(locale)
  const items = tm<{ q: string; a: string }[]>('faq.items') ?? []
  return {
    path: '/faq',
    title: `${t('faq.title')} — ResumeSpy`,
    description: t('faq.metaDesc'),
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: items.map((it) => ({
          '@type': 'Question',
          name: it.q,
          acceptedAnswer: { '@type': 'Answer', text: it.a },
        })),
      },
    ],
    body: `<div class="noir-faq" data-prerendered="1">
  ${breadcrumb(locale, t, t('faq.title'))}
  <header>
    <p>${esc(t('faq.overline'))}</p>
    <h1>${esc(t('faq.title'))}</h1>
    <p>${esc(t('faq.subtitle'))}</p>
  </header>
  ${items.map((it) => `<section><h2>${esc(it.q)}</h2><p>${esc(it.a)}</p></section>`).join('\n  ')}
</div>`,
  }
}

function legalPage(
  locale: UrlLocale,
  kind: 'privacy' | 'terms',
  path: string,
  sections: readonly string[],
): PageSpec {
  const { t } = translator(locale)
  return {
    path,
    title: `${t(`legal.${kind}.title`)} — ResumeSpy`,
    description: t(`legal.${kind}.metaDesc`),
    body: `<div class="noir-legal-wrap" data-prerendered="1">
  <p><a href="${localePath('/', locale)}">${esc(t('legal.backToHome'))}</a></p>
  <header>
    <p>${esc(t('legal.overline'))}</p>
    <h1>${esc(t(`legal.${kind}.title`))}</h1>
    <p>${esc(t('legal.lastUpdated'))}</p>
  </header>
  ${sections
    .map(
      (key) =>
        `<section><h2>${esc(t(`legal.${kind}.${key}.heading`))}</h2><p>${esc(t(`legal.${kind}.${key}.body`))}</p></section>`,
    )
    .join('\n  ')}
</div>`,
  }
}

// Keep in sync with PrivacyView / TermsView / CommercialTransactionsView.
const PRIVACY_SECTIONS = ['intro', 'collection', 'stripe', 'retention', 'contact'] as const
const TERMS_SECTIONS = [
  'service',
  'responsibilities',
  'ip',
  'disclaimer',
  'interruption',
  'liability',
  'law',
] as const
const COMMERCIAL_ITEMS = [
  'businessName',
  'operator',
  'email',
  'address',
  'service',
  'pricing',
  'payment',
  'paymentTiming',
  'delivery',
  'refund',
] as const

function commercialPage(locale: UrlLocale): PageSpec {
  const { t } = translator(locale)
  return {
    path: '/commercial-transactions',
    title: `${t('legal.commercial.title')} — ResumeSpy`,
    description: t('legal.commercial.metaDesc'),
    body: `<div class="noir-legal-wrap" data-prerendered="1">
  <p><a href="${localePath('/', locale)}">${esc(t('legal.backToHome'))}</a></p>
  <header>
    <p>${esc(t('legal.overline'))}</p>
    <h1>${esc(t('legal.commercial.title'))}</h1>
    <p>${esc(t('legal.lastUpdated'))}</p>
  </header>
  <p>${esc(t('legal.commercial.note'))}</p>
  <table><tbody>
    ${COMMERCIAL_ITEMS.map(
      (key) =>
        `<tr><th>${esc(t(`legal.commercial.items.${key}.label`))}</th><td>${esc(t(`legal.commercial.items.${key}.value`))}</td></tr>`,
    ).join('\n    ')}
  </tbody></table>
</div>`,
  }
}

/** Every public, indexable page in every URL locale. */
export function buildPages(): PrerenderedPage[] {
  const pages: PrerenderedPage[] = []
  for (const locale of URL_LOCALES) {
    const specs: PageSpec[] = [
      homePage(locale),
      articlesIndexPage(locale),
      ...getArticlesByLocale(locale).map((a) => articlePage(a, locale)),
      faqPage(locale),
      legalPage(locale, 'privacy', '/privacy', PRIVACY_SECTIONS),
      legalPage(locale, 'terms', '/terms', TERMS_SECTIONS),
      commercialPage(locale),
    ]
    for (const spec of specs) {
      pages.push({
        path: spec.path,
        locale,
        urlPath: localePath(spec.path, locale),
        head: renderHead(spec, locale),
        body: spec.body,
      })
    }
  }
  return pages
}
