import { z } from 'zod'

// Reconstruct a known route instead of redirecting to arbitrary form/query input.
export function returnPath(input: unknown) {
  if (input === '/my-registrations') return input
  if (typeof input !== 'string') return ''
  const parts = input.split('/')
  return parts.length === 4 && parts[0] === '' && parts[1] === 'events' &&
    z.uuid().safeParse(parts[2]).success && parts[3] === 'register'
    ? '/events/' + parts[2] + '/register' : ''
}
