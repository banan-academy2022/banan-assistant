-- الحساب الذهني ولغتي المتقدّمة من الخطة: في وضع التسلسل لا يفتح للطالب إلا ما تفتحه المعلمة أو الإدارة، للصف كله أو لطالب بعينه.
create table public.track_seq (
  class_id bigint not null references public.classes(id) on delete cascade, track text not null check (track in ('mental','lit')),
  updated_at timestamptz not null default now(), updated_by uuid default auth.uid(), primary key (class_id, track)
);
create table public.track_open (
  id bigint generated always as identity primary key,
  class_id bigint not null references public.classes(id) on delete cascade, student_id bigint references public.students(id) on delete cascade,
  track text not null check (track in ('mental','lit')), step text not null, opened_at timestamptz not null default now(), opened_by uuid default auth.uid()
);
create unique index track_open_one on public.track_open(class_id, track, step, coalesce(student_id, 0));
create index on public.track_open(student_id);
alter table public.pilot_tasks add column step text;
-- المعلمة تتحكم من حسابها: معلمة الرياضيات في الحساب الذهني لصفها، ومعلمة العربية في لغتي (أو من لها صلاحية المسار)
create function public.track_can(p_class bigint, p_track text) returns boolean language sql stable security definer set search_path = public as
$$ select is_active_user() and (is_manager() or (teaches_class(p_class) and (has_track(p_track) or exists (select 1 from teaching_assignments a join subjects b on b.id = a.subject_id
  where a.teacher_id = auth.uid() and a.class_id = p_class and a.end_date is null and b.name = case p_track when 'mental' then 'الرياضيات' else 'اللغة العربية' end)))) $$;
do $$ declare t text; begin foreach t in array array['track_seq','track_open'] loop
  execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from anon', t);
  execute format('create policy %I on public.%I for select to authenticated using (public.track_can(class_id, track))', t||'_r', t); end loop; end $$;

-- ما يفتح لطالب: seq=false يبقى السلوك القديم
create function public.track_steps(p_student bigint, p_track text) returns table (seq boolean, steps text[]) language sql stable security definer set search_path = public as $$
  select exists (select 1 from track_seq q where q.class_id = s.class_id and q.track = p_track),
    array(select distinct o.step from track_open o where o.class_id = s.class_id and o.track = p_track and (o.student_id is null or o.student_id = s.id))
  from students s where s.id = p_student $$;
-- أول خطوة مفتوحة لم يتقنها (null: لا شيء، '' : وضع غير متسلسل)
create function public.track_next(p_student bigint, p_track text) returns text language plpgsql stable security definer set search_path = public as $$
declare q record; r text; begin
  -- السابع: لغتي المتقدّمة ليست لهم، وبدلها «التعبير المتدرّج»
  if p_track = 'lit' and exists (select 1 from students s join classes c on c.id = s.class_id where s.id = p_student and c.grade_level = 7) then return null; end if;
  select * into q from track_steps(p_student, p_track);
  if not coalesce(q.seq, false) then return ''; end if;
  if p_track = 'mental' then
    select x into r from unnest(q.steps) x left join mm_progress p on p.student_id = p_student
      where not case when x = '10' then coalesce((p.tt->>'done')::boolean, false) else coalesce((p.stars->>x)::int, 0) >= 3 end order by x::int limit 1;
  else
    select x into r from unnest(q.steps) x left join lit_progress p on p.student_id = p_student
      where not coalesce((p.journey->'L'->'sec'->x->>'t')::boolean, false) order by right(x, 1)::int, position(left(x, 1) in 'cvgfew') limit 1;
  end if;
  return r; end $$;
create function public.track_step(p_class bigint, p_track text, p_step text, p_on boolean, p_student bigint default null) returns void language plpgsql security definer set search_path = public as $$
begin
  if not track_can(p_class, p_track) then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  if p_step !~ (case when p_track = 'mental' then '^([1-9]|10|1[4-8])$' else '^[cvgfew][1-4]$' end) then raise exception 'خطوة غير معروفة.'; end if;
  if p_student is not null and not exists (select 1 from students where id = p_student and class_id = p_class) then raise exception 'الطالب ليس في هذا الصف.'; end if;
  if p_on then insert into track_open(class_id, student_id, track, step) values (p_class, p_student, p_track, p_step) on conflict do nothing;
  else
    delete from track_open where class_id = p_class and track = p_track and step = p_step and student_id is not distinct from p_student;
    update pilot_tasks t set active = false from students s where s.id = t.student_id and s.class_id = p_class and (p_student is null or s.id = p_student) and t.active and t.auto and t.kind = p_track and t.step = p_step
      and t.day >= (now() at time zone 'Asia/Hebron')::date and not (p_step = any((select k.steps from track_steps(s.id, p_track) k)::text[]))
      and not exists (select 1 from mm_sessions m where p_track = 'mental' and m.student_id = s.id and m.created_at >= t.created_at) and not exists (select 1 from lit_sessions m where p_track = 'lit' and m.student_id = s.id and m.created_at >= t.created_at);
  end if; end $$;
-- تشغيل الوضع لصف: يبدأ مما كان مفتوحًا للصف في الحساب الذهني. وإيقافه يعيد السلوك القديم، ويبقى ما فُتح محفوظًا
create function public.track_mode(p_class bigint, p_track text, p_on boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not track_can(p_class, p_track) then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  if not p_on then delete from track_seq where class_id = p_class and track = p_track; return; end if;
  insert into track_seq(class_id, track) values (p_class, p_track) on conflict do nothing;
  if p_track = 'mental' and not exists (select 1 from track_open where class_id = p_class and track = 'mental') then
    insert into track_open(class_id, track, step) select distinct p_class, 'mental', (case when n between 10 and 13 then 10 else n end)::text from mm_class c, unnest(c.open) n where c.class_id = p_class and n between 1 and 18 on conflict do nothing;
    -- وما وصل إليه كل طالب بنجومه أو فُتح له شخصيًا يبقى مفتوحًا له
    insert into track_open(class_id, student_id, track, step)
      select distinct p_class, s.id, 'mental', (case when x.n between 10 and 13 then 10 else x.n end)::text from students s join mm_progress p on p.student_id = s.id
      cross join lateral (select unnest(p.open_extra) n union select k::int from jsonb_each_text(p.stars) e(k, v) where k ~ '^[0-9]+$' and v::int > 0) x where s.class_id = p_class and x.n between 1 and 18 on conflict do nothing;
  end if;
  if p_track = 'lit' and not exists (select 1 from track_open where class_id = p_class and track = 'lit') then
    insert into track_open(class_id, student_id, track, step) select p_class, s.id, 'lit', k from students s join lit_progress p on p.student_id = s.id cross join lateral jsonb_object_keys(coalesce(p.journey->'L'->'sec', '{}')) k
      where s.class_id = p_class and k ~ '^[cvgfew][1-4]$' on conflict do nothing;
  end if; end $$;

do $m$ declare f text; g text; a int; b int; begin
  f := pg_get_functiondef('public.pilot_fill(bigint)'::regprocedure);
  a := position('  -- صف له مسارات ولم يُشرح منها شيء بعد' in f); b := position('  for u in select x.k from (values' in f);
  if a = 0 or b < a then raise exception 'fill 1'; end if;
  g := left(f, a - 1) || $x$  -- التدريب العام: ما فتحته المعلمة من التسلسل. وفي الوضع القديم ينتظر الصف الذي له مسارات أول درس تشرحه المعلمة
  t := case when exists (select 1 from path_units where grade_level = g) and not exists (select 1 from path_class where class_id = cls and taught_at is not null) then 'wait' end;
$x$ || substr(f, b);
  g := replace(g, 'select x.k from (values (''mental'', 1), (''lit'', 2)) x(k, o) where not exists', 'select x.k, nullif(z.s, '''') step from (values (''mental'', 1), (''lit'', 2)) x(k, o) cross join lateral (select track_next(p_student, x.k) s) z where z.s is not null and (z.s <> '''' or t is null) and not exists');
  g := replace(g, 'insert into pilot_tasks(student_id, day, kind, why, auto, created_by) values (p_student, d, u.k, case', 'insert into pilot_tasks(student_id, day, kind, step, why, auto, created_by) values (p_student, d, u.k, u.step, case when u.step is not null then ''فتحته المعلمة ولم يتقنه بعد'' when');
  g := replace(g, 'when exists (select 1 from path_units where grade_level = g) then ''أنهى', 'exists (select 1 from path_units where grade_level = g) then ''أنهى');
  -- ما فتحته المعلمة يصل ولو امتلأت مهام الدروس: مهمة واحدة في اليوم من كل مسار حتى يتقنه الطالب
  g := replace(g, '  if room <= 0 then return; end if;' || chr(10), '');
  a := position('  for u in select x.k, nullif' in g);
  g := left(g, a - 1) || replace(substr(g, a), 'exit when room <= 0;', 'if room <= 0 and u.step is null then continue; end if;');
  if a = 0 or g like '%if room <= 0 then return%' or g not like '%u.step is null then continue%' then raise exception 'fill 3'; end if;
  if g not like '%track_next(p_student, x.k)%' or g not like '%u.step, case when u.step is not null%' or g like '%when when%' then raise exception 'fill 2'; end if;
  execute g;
end $m$;
do $$ declare f text; begin
  foreach f in array array['track_steps(bigint,text)','track_next(bigint,text)'] loop execute format('revoke execute on function public.%s from public, anon, authenticated', f); execute format('grant execute on function public.%s to service_role', f); end loop;
  foreach f in array array['track_can(bigint,text)','track_step(bigint,text,text,boolean,bigint)','track_mode(bigint,text,boolean)'] loop execute format('revoke execute on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f); end loop; end $$;
-- الصفان التجريبيان يبدآن بهذا الوضع، ولا شيء مفتوح
insert into public.track_seq(class_id, track) select c.id, t from public.classes c, unnest(array['mental','lit']) t where c.status = 'archived' and c.name like '%(تجريبي)%';
update public.pilot_tasks t set active = false from public.students s join public.classes c on c.id = s.class_id where s.id = t.student_id and c.name like '%(تجريبي)%' and t.auto and t.active and t.kind in ('mental','lit');
