'use server'

import { currentAccount } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { returnPath } from '@/lib/return-path'
import { register, type RegistrationResult } from '@/lib/registrations'
import type { RegistrationInput } from '@/lib/validation'
export type { RegistrationResult }

export async function registerForEvent(input: RegistrationInput): Promise<RegistrationResult> {
  const account = await currentAccount()
  if (!account) {
    const next = returnPath('/events/' + String(input?.eventId) + '/register')
    redirect('/login?next=' + encodeURIComponent(next))
  }
  return register(input, account)
}
