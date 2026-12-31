import Image from 'next/image'
import { getPublicClient } from '@/lib/supabase/server-clients'
import { safeImageUrl } from '@/lib/images'
import type { Speaker } from '@/lib/admin'

export async function Speakers({eventId}:{eventId:string}) {
  const {data,error} = await getPublicClient().from('event_speakers')
    .select('speakers(id,name,designation,organization,biography,image_url)').eq('event_id',eventId)
  if (error) return <p role="status" className="text-sm text-muted-foreground">Speaker details are temporarily unavailable.</p>
  const speakers = (data??[]).flatMap(row=>row.speakers as unknown as Speaker|Speaker[]).filter(Boolean)
  if (!speakers.length) return null
  return <section><h2 className="mb-4 font-display text-2xl font-semibold">Speakers</h2>
    <div className="grid gap-4">{speakers.sort((a,b)=>a.name.localeCompare(b.name)).map(s=>{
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
