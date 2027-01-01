import 'server-only'
import { createServerClient, type CookieMethodsServer } from '@supabase/ssr'
import { getEventSphereUrl } from './server-clients'

export function sessionClient(cookies: CookieMethodsServer) {
  const url = getEventSphereUrl()
  const key = process.env.NEXT_PUBLIC_EVENTSPHERE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) throw new Error('Authentication is unavailable.')
  return createServerClient(url, key, {
    cookies,
    cookieOptions: {
      httpOnly: true, secure: process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL),
      sameSite: 'lax', path: '/',
    },
  })
}
