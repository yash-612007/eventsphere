import { z } from 'zod'

const INDIAN_MOBILE = /^(?:\+91|91|0)?([6-9]\d{9})$/

export function normalizeIndianMobile(raw: string) {
  const compact = raw.replace(/[\s()-]/g, '')
  const match = compact.match(INDIAN_MOBILE)
  return match ? `+91${match[1]}` : null
}

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer`)
    .optional()
    .transform((value) => (value ? value : null))

export const registrationSchema = z.object({
  eventId: z.uuid('Invalid event'),
  fullName: z
    .string()
    .trim()
    .min(2, 'Enter your full name')
    .max(100, 'Name must be 100 characters or fewer')
    .regex(/^[\p{L}\p{M}][\p{L}\p{M}' .-]*$/u, 'Name can only contain letters, spaces, apostrophes, dots and hyphens'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, 'Enter your email address')
    .max(254, 'Email is too long')
    .pipe(z.email('Enter a valid email address')),
  phone: z
    .string()
    .trim()
    .min(1, 'Enter your contact number')
    .max(16, 'Contact number is too long')
    .refine((value) => normalizeIndianMobile(value) !== null, {
      message: 'Enter a valid 10-digit Indian mobile number (optionally with +91)',
    })
    .transform((value) => normalizeIndianMobile(value) as string),
  city: optionalText(80, 'City'),
  organization: optionalText(120, 'College or organization'),
  additionalRequirements: optionalText(500, 'Additional requirements'),
  consent: z.literal(true, 'You must accept the terms and privacy policy'),
})

export type RegistrationInput = z.input<typeof registrationSchema>
export type RegistrationData = z.output<typeof registrationSchema>
export type RegistrationField = keyof RegistrationInput
export type FieldErrors = Partial<Record<RegistrationField, string>>

export function collectFieldErrors(error: z.ZodError): FieldErrors {
  const flat = z.flattenError(error).fieldErrors as Record<string, string[] | undefined>
  const result: FieldErrors = {}
  for (const [key, messages] of Object.entries(flat)) {
    if (messages?.[0]) result[key as RegistrationField] = messages[0]
  }
  return result
}
