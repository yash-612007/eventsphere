import { editRecord, speakerOptions, type Speaker } from '@/lib/admin'
import { CATEGORIES, CITIES, type EventRecord } from '@/lib/constants'
import { Editor, Picker } from './controls'

function ist(value?:string|null) {
  return value ? new Date(Date.parse(value)+330*60000).toISOString().slice(0,23) : ''
}
type Editable = EventRecord & {archived_at:string|null; event_speakers:{speaker_id:string}[]}
const grid = 'panel grid gap-5 sm:grid-cols-2'
export async function EventEditor({id}:{id?:string}) {
  const [record, options] = await Promise.all([editRecord('events',id),speakerOptions()])
  const e = record as unknown as Editable|null
  return <div className="mx-auto max-w-4xl">
    <h1>{id?'Edit event':'Create event'}</h1>
    <p className="hint">{e?.archived_at?'Archived · Saving changes keeps this event hidden.':'Saved events are public immediately.'} All times are India Standard Time.</p>
    <Editor kind="events" id={id??null}>
      <section className={grid}>
        <label className="sm:col-span-2">Event title<input required name="title" maxLength={180} defaultValue={e?.title}/></label>
        <label>Category<select name="category" required defaultValue={e?.category??''}><option value="">Select category</option>{CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></label>
        <label>City<select name="city" required defaultValue={e?.city??''}><option value="">Select city</option>{CITIES.map(c=><option key={c}>{c}</option>)}</select></label>
        <label>Venue<input name="venue" required maxLength={250} defaultValue={e?.venue}/></label>
        <label>Organizer<input name="organizer" required maxLength={160} defaultValue={e?.organizer}/></label>
        <label className="sm:col-span-2">Description<textarea required name="description" rows={6} maxLength={10000} defaultValue={e?.description}/></label>
        <label className="sm:col-span-2">Image URL (optional)<input name="image_url" placeholder="https://" defaultValue={e?.image_url??''}/></label>
        <label className="sm:col-span-2">Highlights (one per line)<textarea name="highlights" rows={4} maxLength={5000} defaultValue={e?.highlights?.join('\n')}/></label>
        <label className="option"><input type="checkbox" name="is_featured" defaultChecked={!!e?.is_featured}/>Feature on homepage</label>
      </section>
      <section className={grid}>
        <h2 className="sm:col-span-2">Schedule and admission</h2>
        <label>Starts<input name="start_time" type="datetime-local" step="any" required defaultValue={ist(e?.start_time)}/></label>
        <label>Ends<input name="end_time" type="datetime-local" step="any" required defaultValue={ist(e?.end_time)}/></label>
        <label>Registration deadline<input required name="registration_deadline" type="datetime-local" step="any" defaultValue={ist(e?.registration_deadline)}/></label>
        <label>Capacity<input required name="capacity" type="number" min="1" max="999999999" defaultValue={e?.capacity??''}/></label>
        <label>Price (₹)<input required name="price" type="number" min="0" max="99999999.99" step="0.01" defaultValue={e?.price??0}/></label>
      </section>
      <section className="panel"><h2 className="mb-3">Speakers</h2>
        <Picker options={options} selected={e?.event_speakers.map(row=>row.speaker_id)??[]}/>
      </section>
    </Editor>
  </div>
}

export async function SpeakerEditor({id}:{id?:string}) {
  const s = await editRecord('speakers',id) as unknown as Speaker|null
  return <div className="mx-auto max-w-3xl"><h1>{id?'Edit speaker':'Create speaker'}</h1>
    <p className="hint">These details appear on public events assigned to this speaker.</p>
    <Editor kind="speakers" id={id??null}>
      <section className={grid}>
        <label className="sm:col-span-2">Full name<input required name="name" maxLength={120} defaultValue={s?.name}/></label>
        <label>Designation<input name="designation" maxLength={150} defaultValue={s?.designation}/></label>
        <label>Organization<input name="organization" maxLength={150} defaultValue={s?.organization}/></label>
        <label className="sm:col-span-2">Profile image (optional)<input type="url" name="image_url" placeholder="https://" defaultValue={s?.image_url??''}/></label>
        <label className="sm:col-span-2">Biography<textarea name="biography" rows={6} maxLength={3000} defaultValue={s?.biography}/></label>
      </section>
    </Editor>
  </div>
}
