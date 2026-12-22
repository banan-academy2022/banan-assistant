-- ⏱️ سقف اليوم لكل صف: وقت متوقع (دقائق)، ويمكن حد لعدد المهام. المهارة اليومية أولًا، ثم الدروس ما دام الوقت يتسع.
create table public.class_load (class_id bigint primary key references public.classes(id) on delete cascade, minutes int not null check (minutes between 10 and 180), max_tasks int check (max_tasks between 1 and 12), updated_at timestamptz not null default now(), updated_by uuid default auth.uid());
alter table public.class_load enable row level security; revoke all on public.class_load from anon;
create policy class_load_r on public.class_load for select to authenticated using (public.is_active_user());
create function public.task_mins(p_kind text, p_level text, p_step text) returns int language sql immutable set search_path = public as $$
  select case p_kind when 'path' then case p_level when 'learn' then 4 when 'support' then 4 when 'champ' then 7 when 'quiz' then 8 else 5 end
    when 'mental' then 5 when 'lit' then 10 when 'spelling' then 8 when 'write' then case when p_step is null then 15 when p_step::int <= 3 then 15 when p_step::int <= 7 then 18 else 25 end else 10 end $$;
-- حِمل الطالب في يوم: مهام اليوم وما بقي عليه (من المهارات أقدم مهمة فائتة فقط، كما يراها)، وواجبات معلمته المستحقة اليوم أو غدًا
create function public.day_load(p_student bigint, p_day date) returns table (mins int, n int) language sql stable security definer set search_path = public as $$
  with k as (select z.id, z.kind, z.level, z.step, s.done_at, z.day, row_number() over (partition by z.kind, z.step is not null, s.done_at is null and z.day < p_day order by z.day, z.id) r
      from pilot_state(array[p_student], p_day - 14, p_day) s join pilot_tasks z on z.id = s.id where z.day = p_day or s.done_at is null or (s.done_at at time zone 'Asia/Hebron')::date = p_day),
    v as (select task_mins(kind, level, step) m, coalesce(level, '') <> 'learn' c from k where not (step is not null and done_at is null and day < p_day and r > 1)
      union all select 10, true from homework h join students q on q.class_id = h.class_id where q.id = p_student and h.status = 'active' and h.assigned_date <= p_day and h.due_date between p_day and p_day + 1)
  select coalesce(sum(m), 0)::int, count(*) filter (where c)::int from v $$;
create function public.load_fits(p_student bigint, p_class bigint, p_day date, p_mins int) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select l.n = 0 or (l.mins + p_mins <= c.minutes and (c.max_tasks is null or l.n < c.max_tasks)) from class_load c, day_load(p_student, p_day) l where c.class_id = p_class), true) $$;
-- ما يراه الطالب اليوم: ما أنجزه اليوم، ثم مهارة اليوم دائمًا، ثم الدروس، ثم مهارة فاتته، ما دام السقف يتسع. والباقي ينتظر يومًا أخف
create function public.day_view(p_student bigint, p_day date) returns table (id bigint, mins int, shown boolean) language plpgsql stable security definer set search_path = public as $$
declare c class_load; k record; t int; m int; ok boolean; begin
  select l.* into c from class_load l join students s on s.class_id = l.class_id where s.id = p_student;
  select 10 * count(*), count(*) into t, m from homework h join students q on q.class_id = h.class_id where q.id = p_student and h.status = 'active' and h.assigned_date <= p_day and h.due_date between p_day and p_day + 1;
  for k in select z.id zid, z.auto, z.kind, z.level, z.step, z.day, s.done_at, row_number() over (partition by z.kind, z.step is not null, s.done_at is null and z.day < p_day order by z.day, z.id) r
      from pilot_state(array[p_student], p_day - 14, p_day) s join pilot_tasks z on z.id = s.id where z.day = p_day or s.done_at is null or (s.done_at at time zone 'Asia/Hebron')::date = p_day
      order by s.done_at is null, not (z.step is not null and z.day = p_day), z.step is not null, z.day, z.id loop
    id := k.zid; mins := task_mins(k.kind, k.level, k.step);
    ok := k.done_at is not null or (k.step is not null and k.day = p_day) or not k.auto
      or (not (k.step is not null and k.day < p_day and k.r > 1) and (c.class_id is null or m = 0 or (t + mins <= c.minutes and (c.max_tasks is null or m < c.max_tasks or k.level = 'learn'))));
    if ok then t := t + mins; if coalesce(k.level, '') <> 'learn' then m := m + 1; end if; end if;
    shown := ok; return next;
  end loop; end $$;
create function public.load_set(p_class bigint, p_minutes int, p_max int) returns void language plpgsql security definer set search_path = public as $$
begin
  if not (is_active_user() and is_manager()) then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  if p_minutes is null then delete from class_load where class_id = p_class; return; end if;
  insert into class_load(class_id, minutes, max_tasks) values (p_class, p_minutes, p_max) on conflict (class_id) do update set minutes = excluded.minutes, max_tasks = excluded.max_tasks, updated_at = now(), updated_by = auth.uid();
end $$;
create function public.load_view(p_students bigint[]) returns table (student_id bigint, mins int, n int, later int) language plpgsql stable security definer set search_path = public as $$
begin
  if not pilot_ok() then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  return query select s, coalesce(sum(l.mins) filter (where l.shown), 0)::int, (count(*) filter (where l.shown and coalesce(z.level, '') <> 'learn'))::int, (count(*) filter (where not l.shown))::int from unnest(p_students) s left join lateral day_view(s, (now() at time zone 'Asia/Hebron')::date) l on true left join pilot_tasks z on z.id = l.id group by s; end $$;

do $m$ declare f text; g text; begin
  f := pg_get_functiondef('public.pilot_fill(bigint)'::regprocedure);
  g := replace(f, '  perform course_fill(p_student, cls, d); -- جدول المهارات' || chr(10), '');
  g := replace(g, 'from students s join classes c on c.id = s.class_id where s.id = p_student;' || chr(10) || '  for u in', 'from students s join classes c on c.id = s.class_id where s.id = p_student;' || chr(10) || '  perform course_fill(p_student, cls, d); -- المهارة اليومية أولًا، ثم الدروس ما دام وقت اليوم يتسع' || chr(10) || '  for u in');
  g := replace(g, '    if n.o_level is null then continue; end if;', '    if n.o_level is null or not load_fits(p_student, cls, d, task_mins(''path'', n.o_level, null) + case when n.o_level = ''learn'' then 5 else 0 end) then continue; end if;');
  g := replace(g, '    if room <= 0 and u.step is null then continue; end if;', '    if (room <= 0 and u.step is null) or not load_fits(p_student, cls, d, task_mins(u.k, null, u.step)) then continue; end if;');
  if g not like '%perform course_fill%for u in select x.id from path_units%' or (length(g) - length(replace(g, 'load_fits(', ''))) / 10 <> 2 or (length(g) - length(replace(g, 'course_fill(', ''))) / 12 <> 1 then raise exception 'fill'; end if; execute g;
  f := pg_get_functiondef('public.course_fill(bigint,bigint,date)'::regprocedure);
  g := replace(f, 'if m is not null then insert', 'if m is not null and (s is null or load_fits(p_student, p_class, p_day, task_mins(t, null, m))) then insert'); if g = f then raise exception 'course'; end if; execute g;
end $m$;
do $$ declare f text; begin
  foreach f in array array['day_load(bigint,date)','load_fits(bigint,bigint,date,int)','day_view(bigint,date)'] loop execute format('revoke execute on function public.%s from public, anon, authenticated', f); execute format('grant execute on function public.%s to service_role', f); end loop;
  foreach f in array array['load_set(bigint,int,int)','load_view(bigint[])','task_mins(text,text,text)'] loop execute format('revoke execute on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f); end loop; end $$;
-- لا سقف لأي صف حتى تتفق الإدارة على القواعد
