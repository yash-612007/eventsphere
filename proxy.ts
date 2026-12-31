import { NextResponse, type NextRequest } from 'next/server'
import { sessionClient } from '@/lib/supabase/session'

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })
  if (!request.cookies.getAll().some(({ name }) => name.startsWith('sb-'))) return response

  const client = sessionClient({
    getAll: () => request.cookies.getAll(),
    setAll(values, headers) {
      for (const { name, value } of values) request.cookies.set(name, value)
      const next = NextResponse.next({ request })
      for (const cookie of response.cookies.getAll()) next.cookies.set(cookie)
      for (const { name, value, options } of values) next.cookies.set(name, value, options)
      for (const [key, value] of Object.entries(headers)) next.headers.set(key, value)
      response = next
    },
  })
  await client.auth.getClaims()
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|images/|icon.svg|apple-icon.png).*)'],
}
