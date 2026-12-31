'use client'

import Link from 'next/link'
import { useRef, useState, useTransition, type FormEvent } from 'react'
import { AlertCircle, Loader2 } from 'lucide-react'
import { registerForEvent } from '@/app/events/[id]/register/actions'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  collectFieldErrors,
  registrationSchema,
  type FieldErrors,
  type RegistrationField,
} from '@/lib/validation'
import { RegistrationSuccess, type SuccessDetails } from './registration-success'

interface RegisterFormProps {
  email: string
  fullName: string
  eventId: string
  eventTitle: string
  eventWhen: string
  eventWhere: string
}

const FIELD_ORDER: RegistrationField[] = ['fullName', 'email', 'phone', 'city', 'organization', 'additionalRequirements', 'consent']

export function RegisterForm({ email, fullName, eventId, eventTitle, eventWhen, eventWhere }: RegisterFormProps) {
  const formRef = useRef<HTMLFormElement>(null)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [consent, setConsent] = useState(false)
  const [success, setSuccess] = useState<SuccessDetails | null>(null)
  const [isPending, startTransition] = useTransition()

  function focusFirstError(fieldErrors: FieldErrors) {
    const first = FIELD_ORDER.find((f) => fieldErrors[f])
    if (first) formRef.current?.querySelector<HTMLElement>(
      first === 'consent' ? '[role="checkbox"]' : `[name="${first}"]`,
    )?.focus()
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (isPending) return
    const fd = new FormData(e.currentTarget)
    const input = {
      eventId,
      fullName: String(fd.get('fullName') ?? ''),
      email: String(fd.get('email') ?? ''),
      phone: String(fd.get('phone') ?? ''),
      city: String(fd.get('city') ?? ''),
      organization: String(fd.get('organization') ?? ''),
      additionalRequirements: String(fd.get('additionalRequirements') ?? ''),
      consent: consent as true,
    }

    const parsed = registrationSchema.safeParse(input)
    if (!parsed.success) {
      const fieldErrors = collectFieldErrors(parsed.error)
      setErrors(fieldErrors)
      setFormError('Please correct the highlighted fields.')
      focusFirstError(fieldErrors)
      return
    }

    setErrors({})
    setFormError(null)
    startTransition(async () => {
      const result = await registerForEvent(input)
      if (result.ok) {
        setSuccess({
          registrationId: result.registration.id,
          registeredAt: result.registration.registeredAt,
          name: parsed.data.fullName,
          email: parsed.data.email,
          eventId,
          eventTitle,
          eventWhen,
          eventWhere,
        })
        window.scrollTo({ top: 0, behavior: 'auto' })
      } else {
        setErrors(result.fieldErrors ?? {})
        setFormError(result.message)
        if (result.fieldErrors) focusFirstError(result.fieldErrors)
      }
    })
  }

  if (success) return <RegistrationSuccess details={success} />

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="flex flex-col gap-5" aria-busy={isPending}>
      {formError && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
          <p>{formError}</p>
        </div>
      )}

      <Field name="fullName" label="Full name" required error={errors.fullName}>
        <Input id="fullName" name="fullName" defaultValue={fullName} autoComplete="name" maxLength={100} required aria-invalid={!!errors.fullName} aria-describedby={errors.fullName ? 'fullName-error' : undefined} />
      </Field>

      <div className="grid gap-5 md:grid-cols-2">
        <Field name="email" label="Email address" required error={errors.email}>
          <Input id="email" name="email" value={email} readOnly type="email" inputMode="email" autoComplete="email" maxLength={254} required aria-invalid={!!errors.email} aria-describedby={errors.email ? 'email-error' : undefined} />
        </Field>
        <Field name="phone" label="Contact number" required error={errors.phone} hint="10-digit Indian mobile, e.g. 98765 43210">
          <Input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={16} placeholder="+91 98765 43210" required aria-invalid={!!errors.phone} aria-describedby={errors.phone ? 'phone-error' : 'phone-hint'} />
        </Field>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Field name="city" label="City" error={errors.city}>
          <Input id="city" name="city" autoComplete="address-level2" maxLength={80} aria-invalid={!!errors.city} aria-describedby={errors.city ? 'city-error' : undefined} />
        </Field>
        <Field name="organization" label="College or organization" error={errors.organization}>
          <Input id="organization" name="organization" autoComplete="organization" maxLength={120} aria-invalid={!!errors.organization} aria-describedby={errors.organization ? 'organization-error' : undefined} />
        </Field>
      </div>

      <Field name="additionalRequirements" label="Additional requirements" error={errors.additionalRequirements} hint="Accessibility needs, dietary preferences, etc.">
        <Textarea id="additionalRequirements" name="additionalRequirements" rows={3} maxLength={500} aria-invalid={!!errors.additionalRequirements} aria-describedby={errors.additionalRequirements ? 'additionalRequirements-error' : 'additionalRequirements-hint'} />
      </Field>

      <div className="flex flex-col gap-2">
        <div className="flex items-start gap-3">
          <Checkbox
            id="consent"
            name="consent"
            checked={consent}
            onCheckedChange={(v) => setConsent(v === true)}
            aria-invalid={!!errors.consent}
            aria-describedby={errors.consent ? 'consent-error' : undefined}
            className="mt-0.5"
          />
          <Label htmlFor="consent" className="leading-relaxed font-normal text-muted-foreground">
            <span>
              I agree to the{' '}
              <Link href="/privacy" target="_blank" className="font-medium text-primary underline-offset-4 hover:underline">
                terms and privacy policy
              </Link>{' '}
              and consent to EventSphere sharing my details with the organizer.
              <span className="text-destructive" aria-hidden="true"> *</span>
            </span>
          </Label>
        </div>
        {errors.consent && (
          <p id="consent-error" className="text-sm text-destructive">
            {errors.consent}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 font-semibold text-primary-foreground transition-colors hover:bg-primary/85 focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-70"
      >
        {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
        {isPending ? 'Confirming your seat…' : 'Complete registration'}
      </button>
      <p className="text-center text-xs text-muted-foreground">
        Fields marked <span className="text-destructive">*</span> are required.
      </p>
    </form>
  )
}

function Field({
  name,
  label,
  required,
  error,
  hint,
  children,
}: {
  name: string
  label: string
  required?: boolean
  error?: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={name}>
        {label}
        {required && (
          <span className="text-destructive" aria-hidden="true">
            *
          </span>
        )}
      </Label>
      {children}
      {error ? (
        <p id={`${name}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${name}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
