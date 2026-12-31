import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Terms & privacy',
  description: 'How EventSphere handles your registration details.',
}

const SECTIONS = [
  {
    title: 'What we collect',
    body: 'New registrations are linked to your signed-in account. We store your name, email address, phone number and any optional details you provide (city, organization and additional requirements) together with the event you registered for.',
  },
  {
    title: 'How we use it',
    body: 'Your details are used only to confirm your registration, manage check-in and share attendee information with the organizer of the event you registered for. We never sell your data.',
  },
  {
    title: 'One registration per event',
    body: 'Each account and email address can register once per event. Registrations are free and subject to available capacity and the registration deadline.',
  },
  {
    title: 'Demo listings',
    body: 'All events shown on this site are fictional demonstration listings. Registering does not reserve a seat at a real-world event.',
  },
  {
    title: 'Your choices',
    body: 'To update or delete a registration, contact the event organizer with your registration ID.',
  },
]

export default function PrivacyPage() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-10 px-4 pt-12 md:px-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-4xl font-bold tracking-tight">Terms &amp; privacy</h1>
        <p className="leading-relaxed text-muted-foreground">A plain-language summary of how registrations work.</p>
      </header>
      {SECTIONS.map((s) => (
        <section key={s.title} className="flex flex-col gap-2">
          <h2 className="font-display text-xl font-semibold">{s.title}</h2>
          <p className="leading-relaxed text-muted-foreground">{s.body}</p>
        </section>
      ))}
    </div>
  )
}
