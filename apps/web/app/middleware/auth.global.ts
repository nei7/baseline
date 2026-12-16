/**
 * Decides where a person may go:
 *  - nobody logged in: only pages marked `public`
 *  - logged in without a profile: onboarding first
 *  - logged in: not back to the login and registration pages
 */
export default defineNuxtRouteMiddleware(async (to) => {
  const session = useSessionStore()
  try {
    await session.load()
  } catch {
    // The server could not be reached and nothing is stored from an earlier visit.
    if (to.meta.public) return
    return abortNavigation(createError({ statusCode: 503, statusMessage: 'offline' }))
  }

  if (!session.me) {
    if (to.meta.public) return
    return navigateTo({ path: '/login', query: to.fullPath === '/' ? undefined : { redirect: to.fullPath } })
  }

  if (to.meta.guestOnly) return navigateTo('/')
  if (to.meta.public) return

  const onboarded = session.me.profile !== null
  if (!onboarded && to.path !== '/onboarding') return navigateTo('/onboarding')
  if (onboarded && to.path === '/onboarding') return navigateTo('/')
})
