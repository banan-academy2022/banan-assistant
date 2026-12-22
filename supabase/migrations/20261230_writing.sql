-- ✍️ التعبير المتدرّج (السابع): عشر محطات من الجملة إلى الفقرة. المعلمة تفتح من حسابها، والطالب: افهم ← تدرّب ← اكتب، والمعلمة تعتمد أو تعيد.
create table public.write_stations (
  id int primary key, stage int not null, title text not null, goal text not null, content jsonb not null,
  ok boolean not null default false, updated_at timestamptz not null default now(), updated_by uuid
);
create table public.write_work (
  student_id bigint not null references public.students(id) on delete cascade, station int not null references public.write_stations(id),
  class_id bigint references public.classes(id) on delete set null,
  learned boolean not null default false, answers jsonb not null default '{}', rounds int not null default 0, passed_at timestamptz,
  topic text, parts jsonb not null default '{}', status text not null default 'draft' check (status in ('draft','sent','redo','ok')),
  tries int not null default 0, marks text[] not null default '{}', note text, sent_at timestamptz, reviewed_at timestamptz, reviewed_by uuid,
  history jsonb not null default '[]', updated_at timestamptz not null default now(), primary key (student_id, station)
);
create index on public.write_work(class_id); create index on public.write_work(station);
alter table public.write_stations enable row level security; alter table public.write_work enable row level security;
revoke all on public.write_stations, public.write_work from anon;
create policy write_stations_r on public.write_stations for select to authenticated using (public.is_active_user());
create policy write_work_r on public.write_work for select to authenticated using (public.track_can(class_id, 'write'));

alter table public.track_seq drop constraint track_seq_track_check, add constraint track_seq_track_check check (track in ('mental','lit','write'));
alter table public.track_open drop constraint track_open_track_check, add constraint track_open_track_check check (track in ('mental','lit','write'));
alter table public.pilot_tasks drop constraint pilot_tasks_kind_check, add constraint pilot_tasks_kind_check check (kind in ('path','mental','lit','spelling','homework','write'));

-- الإدارة تعتمد محتوى المحطة قبل أن تستطيع المعلمة فتحها
create function public.write_approve(p_station int, p_on boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not (is_active_user() and is_manager()) then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  if not p_on and exists (select 1 from track_open where track = 'write' and step = p_station::text) then raise exception 'المحطة مفتوحة لصف. أغلقها أولًا.'; end if;
  update write_stations set ok = p_on, updated_at = now(), updated_by = auth.uid() where id = p_station or (p_station = 0 and p_on and not ok); -- ٠: اعتماد الكل
end $$;
-- تصحيح المعلمة: كل المعايير متحققة = أتقن، وإلا يعود للطالب ومعه ما ينقصه
create function public.write_review(p_student bigint, p_station int, p_marks text[], p_note text) returns text language plpgsql security definer set search_path = public as $$
declare w write_work; n int; r text; begin
  select * into w from write_work where student_id = p_student and station = p_station for update;
  if w.student_id is null or not track_can(w.class_id, 'write') then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  if w.status <> 'sent' then raise exception 'لا توجد كتابة بانتظار التصحيح.'; end if;
  select count(*) into n from write_stations s, jsonb_array_elements(s.content->'write'->'rubric') x where s.id = p_station and not (x->>'k' = any(coalesce(p_marks, '{}')));
  r := case when n = 0 then 'ok' else 'redo' end;
  update write_work set status = r, marks = coalesce(p_marks, '{}'), note = nullif(left(trim(coalesce(p_note, '')), 500), ''), reviewed_at = now(), reviewed_by = auth.uid(), updated_at = now(),
    history = history || jsonb_build_object('parts', w.parts, 'marks', p_marks, 'note', p_note, 'at', now(), 'r', r) where student_id = p_student and station = p_station;
  return r; end $$;

do $m$ declare f text; g text; begin
  f := pg_get_functiondef('public.track_step(bigint,text,text,boolean,bigint)'::regprocedure);
  g := replace(f, 'case when p_track = ''mental'' then ''^([1-9]|10|1[4-8])$''', 'case when p_track = ''mental'' then ''^([1-9]|10|1[4-8])$'' when p_track = ''write'' then ''^([1-9]|10)$''');
  g := replace(g, '  if p_student is not null and', '  if p_track = ''write'' and p_on and not exists (select 1 from write_stations where id = p_step::int and ok) then raise exception ''هذه المحطة بانتظار اعتماد الإدارة.''; end if;' || chr(10) || '  if p_student is not null and');
  g := replace(g, 'm.created_at >= t.created_at);', 'm.created_at >= t.created_at) and not exists (select 1 from write_work m where p_track = ''write'' and m.student_id = s.id and m.station::text = p_step and m.sent_at >= t.created_at);');
  if g not like '%p_track = ''write'' then%' or g not like '%اعتماد الإدارة%' or g not like '%m.sent_at >=%' then raise exception 'step'; end if; execute g;
  f := pg_get_functiondef('public.track_next(bigint,text)'::regprocedure);
  g := replace(f, '  if not coalesce(q.seq, false) then return ''''; end if;', '  if p_track = ''write'' and not coalesce(q.seq, false) then return null; end if;' || chr(10) || '  if not coalesce(q.seq, false) then return ''''; end if;');
  g := replace(g, '  if p_track = ''mental'' then', '  if p_track = ''write'' then' || chr(10) || '    select x into r from unnest(q.steps) x left join write_work p on p.student_id = p_student and p.station::text = x where coalesce(p.status, '''') not in (''sent'', ''ok'') order by x::int limit 1;' || chr(10) || '  elsif p_track = ''mental'' then');
  if g not like '%write_work p%' or g not like '%return null; end if;%return null; end if;%' then raise exception 'next'; end if; execute g;
  f := pg_get_functiondef('public.pilot_state(bigint[],date,date)'::regprocedure);
  g := replace(f, '    union all select t.ticked_at', '    union all select w.sent_at, null, null, null, null, w.tries, null from write_work w where t.kind = ''write'' and w.student_id = t.student_id and w.station::text = t.step and w.sent_at >= t.since' || chr(10) || '    union all select t.ticked_at');
  if g = f then raise exception 'state'; end if; execute g;
  f := pg_get_functiondef('public.pilot_fill(bigint)'::regprocedure);
  g := replace(f, '(''lit'', 2))', '(''lit'', 2), (''write'', 3))'); if g = f then raise exception 'fill'; end if; execute g;
  -- صحّ الدرس لا يزيح ما فتحته المعلمة من التدريب
  f := pg_get_functiondef('public.path_step(bigint,bigint,text,boolean)'::regprocedure);
  g := replace(f, 'kind in (''mental'',''lit'') and day = d', 'kind in (''mental'',''lit'') and step is null and day = d'); if g = f then raise exception 'path_step'; end if; execute g;
end $m$;
do $$ declare f text; begin foreach f in array array['write_approve(int,boolean)','write_review(bigint,int,text[],text)'] loop
  execute format('revoke execute on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f); end loop; end $$;
-- التجربة على السابع التجريبي وحده الآن
insert into public.track_seq(class_id, track) select id, 'write' from public.classes where status = 'archived' and name = 'السابع (تجريبي)' on conflict do nothing;
