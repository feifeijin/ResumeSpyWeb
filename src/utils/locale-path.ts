/**
 * Locale-prefixed URLs for public (indexable) pages.
 *
 * English lives at the bare path ("/articles"); every other locale gets a
 * path prefix ("/zh/articles", "/ja/articles"). App routes (/myspy, /create,
 * /auth …) are not localized by URL — they follow the stored UI language.
 *
 * Pure module: used by the router, useSeo, and the build-time prerender.
 */

export const DEFAULT_LOCALE = 'en'

/** Locales that get a URL prefix. Keep in sync with the router's `:locale(zh|ja)` param. */
export const PREFIXED_LOCALES = ['zh', 'ja'] as const

export const URL_LOCALES = [DEFAULT_LOCALE, ...PREFIXED_LOCALES] as const

export type UrlLocale = (typeof URL_LOCALES)[number]

export const LOCALE_HREFLANG: Record<UrlLocale, string> = {
  en: 'en',
  zh: 'zh-Hans',
  ja: 'ja',
}

export const OG_LOCALE: Record<UrlLocale, string> = {
  en: 'en_US',
  zh: 'zh_CN',
  ja: 'ja_JP',
}

export function isUrlLocale(value: unknown): value is UrlLocale {
  return typeof value === 'string' && (URL_LOCALES as readonly string[]).includes(value)
}

/** Remove a leading /zh or /ja segment: "/zh/articles" → "/articles", "/ja" → "/". */
export function stripLocalePrefix(path: string): string {
  for (const loc of PREFIXED_LOCALES) {
    if (path === `/${loc}` || path === `/${loc}/`) return '/'
    if (path.startsWith(`/${loc}/`)) return path.slice(loc.length + 1)
  }
  return path || '/'
}

/** Build the URL path of a public page for a locale: ("/articles", "zh") → "/zh/articles". */
export function localePath(path: string, locale: string): string {
  const base = stripLocalePrefix(path.startsWith('/') ? path : `/${path}`)
  if (!isUrlLocale(locale) || locale === DEFAULT_LOCALE) return base
  return base === '/' ? `/${locale}` : `/${locale}${base}`
}
