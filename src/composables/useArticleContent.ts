import { useI18n } from 'vue-i18n'
import { getArticleHtml } from '@/articles/content'

export function useArticleContent() {
  const { locale } = useI18n()

  function getArticleBySlug(slug: string): string {
    return getArticleHtml(slug, locale.value)
  }

  return {
    getArticleBySlug,
  }
}
