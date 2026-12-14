import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { supportedLocales, i18n, localeDisplayNames } from '@/i18n'
import { localePath } from '@/utils/locale-path'

/**
 * Composable for switching languages with proper Vue reactivity
 */
export function useLanguageSwitch() {
  const { locale } = useI18n()
  const router = useRouter()

  const changeLanguage = (langCode: string): void => {
    if (!supportedLocales.includes(langCode)) return

    // Use the WritableComputedRef to properly trigger reactivity
    locale.value = langCode

    // Persist the choice
    localStorage.setItem('app-language', langCode)

    // Update the document lang attribute
    document.documentElement.lang = langCode

    // Public pages carry the language in the URL (/zh/…, /ja/…) — move there.
    const current = router?.currentRoute.value
    if (current?.meta.localized) {
      const target = localePath(current.path, langCode)
      if (target !== current.path) {
        router.replace({ path: target, query: current.query, hash: current.hash })
      }
    }
  }

  return {
    changeLanguage,
    supportedLocales,
    localeDisplayNames,
    i18n,
  }
}
