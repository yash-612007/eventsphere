-- EventSphere: atomic registration with capacity protection.
-- Run as project owner in the EventSphere SQL editor. No data changes.
begin;

alter table public.registrations enable row level security;
revoke all privileges on table public.registrations from public, anon, authenticated;
-- Restrictive policy also blocks access through existing permissive policies.
drop policy if exists eventsphere_private_registrations on public.registrations;
create policy eventsphere_private_registrations on public.registrations
  as restrictive for all to anon, authenticated using (false) with check (false);

alter table public.events enable row level security;
revoke all privileges on table public.events from public, anon, authenticated;
grant select on public.events to anon, authenticated;
drop policy if exists eventsphere_public_events on public.events;
create policy eventsphere_public_events on public.events
  for select to anon, authenticated using (true);

-- Fail atomically if existing normalized duplicates need manual review.
create unique index if not exists eventsphere_registration_email_idx
  on public.registrations (event_id, lower(trim(email)));

grant select, update (capacity) on public.events to service_role;
grant select, insert on public.registrations to service_role;

create or replace function public.register_for_event(
  p_event_id uuid,
  p_full_name text,
  p_email text,
  p_phone text,
  p_city text,
  p_organization text,
  p_additional_requirements text,
  p_consent boolean
)
returns table (registration_id uuid, registered_at timestamptz, status text)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_event record;
  v_taken integer;
  v_id uuid;
  v_registered_at timestamptz;
  v_status text;
begin
  if p_consent is not true then
    raise exception 'CONSENT_REQUIRED' using errcode = 'P0001';
  end if;

  -- Row lock serialises concurrent registrations for the same event,
  -- so the capacity check and the insert below cannot interleave.
  select e.id, e.start_time, e.capacity, e.registration_deadline
    into v_event
    from public.events e
   where e.id = p_event_id
     for update;

  if not found then
    raise exception 'EVENT_NOT_FOUND' using errcode = 'P0001';
  end if;

  if v_event.start_time <= clock_timestamp() then
    raise exception 'EVENT_STARTED' using errcode = 'P0001';
  end if;

  if v_event.registration_deadline is not null and v_event.registration_deadline < clock_timestamp() then
    raise exception 'REGISTRATION_CLOSED' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.registrations r
     where r.event_id = p_event_id
       and lower(trim(r.email)) = lower(trim(p_email))
  ) then
    raise exception 'ALREADY_REGISTERED' using errcode = 'P0001';
  end if;

  if v_event.capacity is not null then
    select count(*) into v_taken
      from public.registrations r
     where r.event_id = p_event_id
       and r.status = 'confirmed';

    if v_taken >= v_event.capacity then
      raise exception 'EVENT_FULL' using errcode = 'P0001';
    end if;
  end if;

  begin
    insert into public.registrations (
      event_id, full_name, email, phone, city, organization,
      additional_requirements, consent, status, registered_at
    ) values (
      p_event_id, p_full_name, lower(trim(p_email)), p_phone, p_city, p_organization,
      p_additional_requirements, true, 'confirmed', now()
    )
    returning id, public.registrations.registered_at, public.registrations.status
      into v_id, v_registered_at, v_status;
  exception when unique_violation then
    raise exception 'ALREADY_REGISTERED' using errcode = 'P0001';
  end;

  return query select v_id, v_registered_at, v_status;
end;
$$;

-- Only trusted server code (secret key / service_role) may register attendees.
revoke all on function public.register_for_event(uuid, text, text, text, text, text, text, boolean) from public;
revoke all on function public.register_for_event(uuid, text, text, text, text, text, text, boolean) from anon, authenticated;
grant execute on function public.register_for_event(uuid, text, text, text, text, text, text, boolean) to service_role;

notify pgrst, 'reload schema';
commit;
