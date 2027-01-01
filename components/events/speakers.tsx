import Image from 'next/image'
import { getEventSpeakers } from '@/lib/events'
import { safeImageUrl } from '@/lib/images'

export async function Speakers({eventId}:{eventId:string}) {
  const speakers = await getEventSpeakers(eventId)
  if (!speakers) return <p role="status" className="text-sm text-muted-foreground">Speaker details are temporarily unavailable.</p>
  if (!speakers.length) return null
  return <section><h2 className="mb-4 font-display text-2xl font-semibold">Speakers</h2>
    <div className="grid gap-4">{speakers.map(s=>{
      const image = safeImageUrl(s.image_url)
      return <article key={s.id} className="flex gap-4 rounded-2xl border border-border bg-card p-5">
        {image?<Image unoptimized referrerPolicy="no-referrer" src={image} width={56} height={56} className="size-14 rounded-full object-cover" alt=""/>:
          <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-primary/15 text-xl font-semibold text-primary">{s.name.charAt(0)}</span>}
        <div className="min-w-0 break-words"><h3 className="font-semibold">{s.name}</h3>
          <p className="text-sm text-primary">{[s.designation,s.organization].filter(Boolean).join(' · ')}</p>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{s.biography}</p>
        </div>
      </article>
    })}</div></section>
}
