import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'
import MySpyView from '../views/MySpyView.vue'
import CreateView from '../views/CreateView.vue'
import AuthView from '../views/AuthView.vue'
import AuthMagicView from '../views/AuthMagicView.vue'
import ArticleView from '../views/ArticleView.vue'
import ArticlesIndexView from '../views/ArticlesIndexView.vue'
import FaqView from '../views/FaqView.vue'
import ToolsView from '../views/ToolsView.vue'
import NotFoundView from '../views/NotFoundView.vue'
import PrivacyView from '../views/PrivacyView.vue'
import TermsView from '../views/TermsView.vue'
import CommercialTransactionsView from '../views/CommercialTransactionsView.vue'
import MaintenanceView from '../views/MaintenanceView.vue'
import ServiceUnavailableView from '../views/ServiceUnavailableView.vue'
import { useAuthStore } from '@/stores/auth'
import { getSafeRedirect } from '@/utils/safe-redirect'
import { useServiceStatusStore } from '@/stores/serviceStatus'
import { trackPageview } from '@/lib/analytics'
import i18n, { changeLanguage } from '@/i18n'
import { DEFAULT_LOCALE, isUrlLocale, localePath } from '@/utils/locale-path'

/**
 * Public, indexable pages are served at "/<path>" (English) and
 * "/zh/<path>", "/ja/<path>". The optional `locale` param keeps a single
 * route record (and route name) per page; named navigation reuses the
 * current `locale` param automatically.
 */
const L = '/:locale(zh|ja)?'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: L,
      name: 'home',
      meta: { localized: true },
      component: HomeView,
    },
    {
      path: `${L}/articles`,
      name: 'articles',
      meta: { localized: true },
      component: ArticlesIndexView,
    },
    {
      path: `${L}/article/:slug`,
      name: 'article',
      meta: { localized: true },
      component: ArticleView,
    },
    {
      path: `${L}/faq`,
      name: 'faq',
      meta: { localized: true },
      component: FaqView,
    },
    {
      path: '/tools',
      name: 'tools',
      component: ToolsView,
    },
    {
      path: '/myspy',
      name: 'myspy',
      component: MySpyView,
    },
    {
      path: '/create',
      name: 'create',
      component: CreateView,
    },
    {
      path: '/auth',
      name: 'auth',
      component: AuthView,
      meta: { requiresGuest: true },
    },
    {
      path: '/auth/magic',
      name: 'auth-magic',
      component: AuthMagicView,
      meta: { requiresGuest: true },
    },
    {
      path: `${L}/privacy`,
      name: 'privacy',
      meta: { localized: true },
      component: PrivacyView,
    },
    {
      path: `${L}/terms`,
      name: 'terms',
      meta: { localized: true },
      component: TermsView,
    },
    {
      path: `${L}/commercial-transactions`,
      name: 'commercial-transactions',
      meta: { localized: true },
      component: CommercialTransactionsView,
    },
    {
      path: '/maintenance',
      name: 'maintenance',
      component: MaintenanceView,
    },
    {
      path: '/service-unavailable',
      name: 'service-unavailable',
      component: ServiceUnavailableView,
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: NotFoundView,
    },
  ],
})

// Surface async navigation failures (e.g. dynamic-import chunk load errors,
// route component evaluation throws) on the global error view rather than
// leaving the user staring at a blank route.
router.onError((err) => {
  console.error('[router.onError]', err)
  try {
    const serviceStatus = useServiceStatusStore()
    serviceStatus.setAppError(err)
  } catch {
    // Pinia may not be installed yet during very early errors — fall back to reload.
  }
})

// SPA pageview tracking — afterEach only fires on successful navigations.
router.afterEach((to) => {
  trackPageview(to.fullPath)
})

// Keep the URL locale prefix and the UI language in sync on public pages.
router.beforeEach((to) => {
  if (!to.meta.localized) return true

  const pathLocale =
    typeof to.params.locale === 'string' && to.params.locale ? to.params.locale : DEFAULT_LOCALE

  // Legacy ?lang=xx links → canonical prefixed path.
  if (typeof to.query.lang === 'string') {
    const query = { ...to.query }
    delete query.lang
    const target = isUrlLocale(to.query.lang) ? to.query.lang : pathLocale
    return { path: localePath(to.path, target), query, hash: to.hash, replace: true }
  }

  // A prefixed URL is explicit: it decides the UI language.
  if (pathLocale !== DEFAULT_LOCALE) {
    if (i18n.global.locale.value !== pathLocale) changeLanguage(pathLocale)
    return true
  }

  // Unprefixed path while the UI is in another language (stored preference
  // on first load, or an internal link written as "/articles") → prefixed path.
  const uiLocale = i18n.global.locale.value
  if (uiLocale !== DEFAULT_LOCALE && isUrlLocale(uiLocale)) {
    return { path: localePath(to.path, uiLocale), query: to.query, hash: to.hash, replace: true }
  }
  return true
})

router.beforeEach((to, from, next) => {
  const authStore = useAuthStore()

  if (to.meta.requiresAuth && !authStore.isAuthenticated) {
    next({ name: 'auth', query: { redirect: to.fullPath } })
    return
  }

  if (to.meta.requiresGuest && authStore.isAuthenticated) {
    next(getSafeRedirect(to.query.redirect))
    return
  }

  next()
})

export default router
