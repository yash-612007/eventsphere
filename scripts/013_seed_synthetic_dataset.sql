-- Run entire file as postgres. Default preview only stages temporary data.
-- Review the manifest against the original project before changing false to true.
begin;
set local lock_timeout='5s';
set local statement_timeout='90s';
set local timezone='Asia/Kolkata';
set local search_path=pg_catalog,pg_temp;
set local eventsphere.apply_seed = 'false';

do $$ begin
 if not pg_try_advisory_xact_lock(6219006) then raise exception 'Another seed is running'; end if;
 if current_setting('eventsphere.apply_seed')::boolean then
   lock table public.events,public.speakers,public.event_speakers,public.sample_profiles,
     eventsphere_seed.events,eventsphere_seed.speakers in share row exclusive mode;
 end if;
end $$;

-- The original 12 demo listings documented by the project owner. Exact ID AND title
-- are required on first classification. Later edits retain the recorded provenance.
create temporary table original_manifest(id uuid primary key,title text) on commit drop;
insert into original_manifest values
 ('08ac3e79-78d6-4cd6-bc92-cedeae5b72de','AI and Machine Learning Workshop'),
 ('18e1a38d-255c-4c6a-8bea-43608e897d6e','Full Stack Developer Bootcamp'),
 ('2403b8ce-2440-467a-a834-dbb414fcdd98','Stand-Up Comedy Night'),
 ('4487dc46-d2fe-4caa-8d58-7b3823467d19','Mumbai City Marathon'),
 ('5b75eab3-4775-4ec3-bf65-7882539b175a','Cybersecurity Innovation Summit'),
 ('7a07f05e-084a-43a5-a843-ff502a01a775','Digital Art and Culture Fest'),
 ('7b52d4cd-1d2f-4e16-9247-4ff27f944223','Bengaluru Startup Connect'),
 ('a6516422-2e51-4486-831b-6894f119e83a','Entrepreneurship and Innovation Expo'),
 ('bfdaba20-2e1f-481f-a1f3-c1b9a16ba5ad','Hyderabad Tech Summit 2027'),
 ('c3500c0b-ca4d-49fb-87f9-8d524d895bc6','City Football Championship'),
 ('c44014f6-9cf2-4596-991f-9d754b90f85b','Mumbai Live Concert'),
 ('e67a75a2-fc1c-47f3-aa12-c48090768ad5','Neon Nights Music Festival');

create temporary table new_originals on commit drop as
 select e.id from original_manifest m join public.events e using(id)
 where m.title=e.title and not exists(select from eventsphere_seed.events k where k.event_id=e.id);

-- Unrecognized records require owner review. Never infer provenance from names alone.
do $$
declare unknown_events bigint; unknown_speakers bigint;
begin
 select count(*) into unknown_events from public.events e where not exists(
   select from eventsphere_seed.events k where k.event_id=e.id) and not exists(
   select from new_originals n where n.id=e.id);
 select count(*) into unknown_speakers from public.speakers s where not exists(
   select from eventsphere_seed.speakers k where k.speaker_id=s.id);
 if unknown_events+unknown_speakers>0 then
   raise exception 'Unclassified events: %, speakers: %. Review provenance with the owner before proceeding.',unknown_events,unknown_speakers;
 end if;
 if exists(select from original_manifest m left join public.events e using(id) where e.id is null) then
   raise exception 'Original manifest no longer matches the project. Review before proceeding.';
 end if;
 if exists(select from public.events where start_time is null or end_time is null or end_time<=start_time) then
   raise exception 'Invalid existing event schedule. Review before seeding.';
 end if;
end $$;

create temporary table base_events on commit drop as
 select e.category,e.city,case when e.start_time>now() then 'upcoming'
   when e.end_time>now() then 'ongoing' else 'finished' end as phase
 from public.events e left join eventsphere_seed.events k on k.event_id=e.id
 where k.origin is distinct from 'genuine';
create temporary table needed on commit drop as select
 1599-(select count(*) from base_events) as events,
 500-(select count(*) from eventsphere_seed.speakers where origin<>'manual') as speakers,
 20000-(select count(*) from public.sample_profiles) as profiles;

do $$ begin
 if exists(select from needed where least(events,speakers,profiles)<0) then
   raise exception 'Dataset already exceeds target. No records will be removed.';
 end if;
 -- An interrupted transaction cannot leave partial v1 rows. Fail closed on external drift.
 if exists(select from eventsphere_seed.events where origin='v1') and
   exists(select from needed where events<>0 or speakers<>0 or profiles<>0) then
   raise exception 'Previously seeded dataset has changed. Inspect before attempting repairs.';
 end if;
end $$;

create temporary table disciplines (
  num int primary key, category text, target int, topics text[], formats text[],
  roles text[], activity text, focus text
) on commit drop;
insert into disciplines values
 (1,'Technology',350,
  string_to_array('Offline Maps|Accessible Apps|Data Storytelling|Cloud Reliability|Privacy by Design|Open Source Tools|Design Systems|Smart Sensors|Mobile Performance|Responsible AI|Creative Coding|Solar Robotics','|'),
  string_to_array('Build Lab|Demo Day|Engineering Forum|Design Sprint|Prototype Studio|Project Showcase','|'),
  string_to_array('Software Architect|Product Engineer|Research Designer|Data Educator','|'),
  'Build a working prototype, compare design choices and review a live demonstration','technical mentoring and approachable product demos'),
 (2,'Business',300,
  string_to_array('Circular Retail|Founder Finance|Ethical Sales|Local Commerce|Customer Discovery|Creative Careers|Export Readiness|Brand Strategy|Food Ventures|Small Team Leadership|Social Enterprise|Service Design','|'),
  string_to_array('Roundtable|Strategy Clinic|Founders Forum|Case Study Lab|Growth Summit|Pitch Exchange','|'),
  string_to_array('Venture Mentor|Business Strategist|Market Researcher|Operations Coach','|'),
  'Explore a local venture case study, map costs and present a practical growth plan','small business planning and collaborative case studies'),
 (3,'Workshops',250,
  string_to_array('Block Printing|Clay Modelling|Urban Sketching|Paper Circuits|Textile Repair|Watercolour Landscapes|Podcast Production|Portrait Lighting|Bookbinding|Bamboo Craft|Lettering|Kitchen Gardening','|'),
  string_to_array('Maker Lab|Hands-on Studio|Skills Exchange|Open Workshop|Beginners Class|Masterclass','|'),
  string_to_array('Studio Instructor|Craft Educator|Workshop Facilitator|Maker in Residence','|'),
  'Follow a guided demonstration, practice with shared materials and take home a small project','hands-on instruction and creative skill building'),
 (4,'Music',220,
  string_to_array('Indie Folk|Evening Ragas|Acoustic Blues|Jazz Improvisation|Monsoon Melodies|Rhythm and Roots|String Ensembles|Electronic Grooves|Vocal Harmonies|Percussion Traditions|Ambient Soundscapes|Piano Stories','|'),
  string_to_array('Live Sessions|Listening Room|Community Jam|Concert Series|Artist Circle|Festival','|'),
  string_to_array('Music Director|Percussion Tutor|Vocal Coach|Sound Curator','|'),
  'Hear original live arrangements and join an artist conversation about rhythm and improvisation','original performances and community music education'),
 (5,'Sports',180,
  string_to_array('Trail Running|Table Tennis|Ultimate Frisbee|Street Cricket|Badminton|Basketball|Archery|Volleyball|Football|Endurance Cycling|Track Relays|Indoor Climbing','|'),
  string_to_array('Community Meet|Training Camp|Open Challenge|Skills Clinic|Team Trials|Rookie Series','|'),
  string_to_array('Community Coach|Training Coordinator|Athletics Instructor|Team Captain','|'),
  'Join a coached warm-up, try skill stations and meet local recreational teams','inclusive coaching and recreational team practice'),
 (6,'Cultural',160,
  string_to_array('Deccan Storytelling|Handloom Heritage|Folk Theatre|Regional Cinema|Street Photography|Festive Crafts|Classical Dance|Living Languages|Oral Histories|Puppet Theatre|Modern Poetry|City Murals','|'),
  string_to_array('Culture Walk|Arts Festival|Community Salon|Open Showcase|Heritage Forum|Creative Exchange','|'),
  string_to_array('Arts Curator|Community Historian|Theatre Educator|Storyteller','|'),
  'Discover the stories behind local traditions through presentations and a guided discussion','community arts programming and cultural storytelling'),
 (7,'Comedy',139,
  string_to_array('Everyday Improv|Workplace Wit|City Life Sketches|Comic Storytelling|Family Funnies|Travel Mishaps|Observational Comedy|Comedy Duos|Campus Capers|Neighbourhood Laughs|Playful Satire|Crowd Work','|'),
  string_to_array('Open Mic|Comedy Club|Spotlight Show|Live Revue|Writers Room|Laugh Festival','|'),
  string_to_array('Improv Performer|Comedy Writer|Stage Host|Sketch Director','|'),
  'Watch original short sets, audience prompts and a behind-the-scenes conversation about comic timing','original sketch writing and live audience interaction');

create temporary table vocabulary on commit drop as select
 string_to_array('Aarohi|Kabir|Diya|Rohan|Ishita|Kunal|Meera|Navin|Ritika|Varun|Neha|Aditya|Tara|Arjun|Leela|Siddharth|Avni|Vikram|Pooja|Ravi|Nisha|Dev|Simran|Farhan|Ayesha|Ishan|Sana|Karthik|Sneha|Akash|Revathi|Nikhil|Rhea|Harish|Priya|Dhruv|Zoya|Manish|Jaya|Deepak|Shreya|Aravind|Ananya|Sameer|Maya|Pranav|Roshni|Yash|Anjali|Vivek','|') as given,
 string_to_array('Kulkarni|Nair|Reddy|Bose|Shah|Chandra|Desai|Iyer|Khan|Kapoor|Malik|Gowda|Patel|Menon|Joshi|Rao|Paul|Sharma|Sen|Naidu|Singh|Gupta|Roy|Kumar|Das|Bhat|Pillai|Mehta|Mishra|Shetty|Verma|Dutta|Jain|Lal|Chopra|Ali|Saxena|Pandey|Srinivas|Yadav|Murthy|Bhatia|Sinha|Thomas|Ghosh|Prasad|Banerjee|Sethi|Nayak|Krishnan','|') as family,
 string_to_array('Amber Kite|Indigo Fern|Coral Window|Copper Mango|Monsoon Finch|Cedar Wave|Marigold Path|Lime Lantern|Weaver Moon|Saffron Pebble|Ivory Prism|Kite Orchard|Plum Compass','|') as brands,
 string_to_array('Collective|Studio|Guild|Learning Lab|Network|Works|Forum','|') as groups,
 string_to_array('Hyderabad|Bengaluru|Mumbai|Chennai|Kochi|Pune|Jaipur|Kolkata|Indore|Delhi|Ahmedabad','|') as cities,
 string_to_array('Student|Software Developer|Teacher|Accountant|Research Assistant|Graphic Designer|Product Manager|Photographer|Architect|Consultant|Entrepreneur|Journalist|Operations Analyst|Project Coordinator|Coach|Illustrator|Technician','|') as jobs;

create temporary table speaker_plan on commit drop as
with slots as (
 select n, (n-1)/7 as local_no, ((n-1)%7)+1 as cat from generate_series(1,500) n
 where not exists(select from eventsphere_seed.speakers where seed_no=n)
 order by n limit (select speakers from needed)
)
select gen_random_uuid() as id,n,category,
 given[1+(local_no/2+cat*5+local_no%2)%50]||' '||family[1+(local_no/2+cat*3)%50] as name,
 roles[1+local_no%4] as designation,
 brands[1+n%13]||' '||category||' '||groups[1+(n/13)%7] as organization,
 'Fictional demo speaker. Specializes in '||focus||', with a focus on '||
 lower(topics[1+local_no%12])||'. Leads small-group sessions and welcomes first-time participants.' as biography
from slots join disciplines d on d.num=cat cross join vocabulary;

-- Allocate only missing slots. If a bucket already exceeds its target,
-- distribute the remaining slots proportionally across the other deficits.
create temporary table event_plan on commit drop as
with deficits as (
 select 'category' as axis,category as label,target-(select count(*) from base_events b where lower(b.category)=lower(d.category)) as gap from disciplines d
 union all
 select 'phase',label,target-(select count(*) from base_events b where b.phase=t.label)
 from (values('upcoming',900),('ongoing',100),('finished',599)) t(label,target)
 union all
 select 'city',label,533-(select count(*) from base_events b where lower(b.city)=lower(t.label))
 from (values('Hyderabad'),('Bengaluru'),('Mumbai')) t(label)
), ranked as (
 select axis,label,j,row_number() over(partition by axis order by j::numeric/gap,label) as priority
 from deficits cross join lateral generate_series(1,gap::int) j
), slots as (
 select axis,label,row_number() over(partition by axis order by md5(axis||label||j),label,j)::int as n
 from ranked where priority<=(select events from needed)
), schedule as (
 select c.n,c.label as category,p.label as phase,l.label as city,
   (row_number() over(partition by c.label order by c.n)-1)::integer as seq
 from slots c join slots p using(n) join slots l using(n)
 where c.axis='category' and p.axis='phase' and l.axis='city'
), details as (
 select s.*,topics[1+seq%12] as topic,formats[1+(seq/12)%6] as format_name,
 (array['Banyan','Lotus','Rain Tree','Sunbird','Orchid','Skyline'])[1+seq/72] as hall,
 brands[1+n%13]||' '||category||' '||groups[1+(n/13)%7] as host,activity,
 case phase when 'ongoing' then now()-(30+n%180)*interval '1 minute'
 else date_trunc('day',now())+
   (case phase when 'upcoming' then 2+(n*17)%180 else -5-(n*29)%360 end)*interval '1 day'
   + (case when n%9=0 then 21 when category in ('Comedy','Music') then 18+n%3
      when category='Sports' then 6+n%3 else 9+n%7 end)*interval '1 hour' end as starts
 from schedule s join disciplines using(category) cross join vocabulary
)
select gen_random_uuid() as id,n,seq,category,phase,city,
 topic||' '||format_name||' — '||hall||' Edition, '||city as title,
 format('Explore %s in %s. %s. Hosted by %s at the %s Pavilion. This is a fictional EventSphere demonstration listing.',topic,city,activity,host,hall) as description,
 '/images/categories/'||lower(category)||'.png' as image_url,
 starts as start_time,
 case when phase='ongoing' then now()+(2+n%6)*interval '1 hour'
      else starts+(case when n%13=0 then 52 when n%9=0 then 5 else 2+n%5 end)*interval '1 hour' end as end_time,
 hall||' Pavilion, '||(case city when 'Mumbai' then 'Powai' when 'Bengaluru' then 'Indiranagar' else 'Madhapur' end) as venue,
 host as organizer,(array[0,199,349,0,499,799,0,999])[1+n%8] as price,
 40+10*((n*23)%47) as capacity,starts-(2+n%22)*interval '1 hour' as registration_deadline,
 array[topic||' with invited guests',format_name||' in '||city,'Audience questions and community networking'] as highlights,
 (n%11=0) as is_featured
from details;

-- Choose speakers in specialty pairs with shared surnames, rotating across events.
create temporary table link_plan on commit drop as
with pool as (
 select id,n,category from speaker_plan
 union all select speaker_id,seed_no,specialty from eventsphere_seed.speakers where origin<>'manual'
), available as (
 select category,array_agg(id order by n,id) as ids,count(*)::int as amount from pool group by category
)
select e.id as event_id,a.ids[1+((e.seq*2+offset_no)%a.amount)] as speaker_id
from event_plan e join available a using(category)
cross join lateral generate_series(0,least(e.seq%4,a.amount-1)) offset_no;

do $$
declare need record;
begin
 select * into need from needed;
 if (select count(*) from event_plan)<>need.events or (select count(*) from speaker_plan)<>need.speakers
   or exists(select from event_plan e where not exists(select from link_plan l where l.event_id=e.id))
   or exists(select from event_plan where start_time>=end_time or registration_deadline>start_time
       or title is null or phase<>case when start_time>now() then 'upcoming' when end_time>now() then 'ongoing' else 'finished' end)
   or exists(select from event_plan group by title having count(*)>1)
   or exists(select from event_plan p join public.events e using(title)) then
   raise exception 'Plan conflict: check event slots, names, dates and speaker specialties.';
 end if;
 if not current_setting('eventsphere.apply_seed')::boolean then return; end if;

 insert into eventsphere_seed.events(event_id,origin) select id,'original' from new_originals;
 insert into public.sample_profiles(seed_no,full_name,email,city,organization,occupation,created_at)
 select n,given[1+(n-1)%50]||' '||chr(65+(n-1)/2500)||'. '||family[1+((n-1)/50)%50],
   'demo.'||lpad(n::text,5,'0')||'@example.com',cities[1+(n*7)%11],
   brands[1+n%13]||' '||groups[1+(n/13)%7],jobs[1+(n*3)%17],
   now()-((n*37)%525600)*interval '1 minute'
 from generate_series(1,20000) n cross join vocabulary
 where not exists(select from public.sample_profiles s where s.seed_no=n);

 insert into public.speakers(id,name,biography,designation,organization)
 select id,name,biography,designation,organization from speaker_plan;
 insert into eventsphere_seed.speakers(speaker_id,origin,seed_no,specialty)
 select id,'v1',n,category from speaker_plan;
 -- Adapt the highlight array to the existing column type (text[] or jsonb).
 insert into public.events(id,title,category,description,image_url,start_time,end_time,venue,city,
    organizer,price,capacity,registration_deadline,highlights,is_featured,created_at)
 select e.id,e.title,e.category,e.description,e.image_url,e.start_time,e.end_time,e.venue,e.city,
    e.organizer,e.price,e.capacity,e.registration_deadline,
    (jsonb_populate_record(null::public.events,jsonb_build_object('highlights',e.highlights))).highlights,
    e.is_featured,least(now(),e.start_time-interval '21 days') from event_plan e;
 insert into eventsphere_seed.events(event_id,origin,seed_no) select id,'v1',n from event_plan;
 insert into public.event_speakers(event_id,speaker_id) select event_id,speaker_id from link_plan;
 if (select count(*) from public.sample_profiles)<>20000
    or (select count(*) from eventsphere_seed.events where origin<>'genuine')<>1599
    or (select count(*) from eventsphere_seed.speakers where origin<>'manual')<>500 then
   raise exception 'Target mismatch: aborting entire transaction';
 end if;
end $$;

with planned as (
 select category,city,phase from base_events union all select category,city,phase from event_plan
)
select current_setting('eventsphere.apply_seed')::boolean as applied,now() as reference_time,
 (select count(*) from base_events) as existing_fictional,
 profiles as profiles_to_insert,events as events_to_insert,speakers as speakers_to_insert,
 (select count(*) from link_plan) as assignments_to_insert,
 (select jsonb_object_agg(phase,n) from (select phase,count(*) n from planned group by phase) t) as resulting_schedule,
 (select jsonb_object_agg(category,n) from (select category,count(*) n from planned group by category) t) as resulting_categories,
 (select jsonb_object_agg(city,n) from (select city,count(*) n from planned group by city) t) as resulting_cities,
 (select count(*) from public.registrations) registrations,
 (select count(*) from public.registrations where user_id is null) unassigned,
 (select count(*) from auth.users) auth_accounts,
 pg_size_pretty(pg_database_size(current_database())) as current_database_size
from needed;
commit;
