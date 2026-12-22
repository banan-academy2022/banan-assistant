-- 📅 جدول المهارات: دورة من ١٤ يوم دوام (الجمعة والأحد عطلة). كل يوم يفتح مهارته وحده، ولا ينتظر المعلمة.
create table public.skill_course (class_id bigint primary key references public.classes(id) on delete cascade, start_on date not null, active boolean not null default true, updated_at timestamptz not null default now(), updated_by uuid default auth.uid());
create table public.skill_plan (class_id bigint not null references public.skill_course(class_id) on delete cascade, n int not null check (n between 1 and 14), track text not null check (track in ('mental','write')), step text, primary key (class_id, n, track)); -- step فارغ: يوم إتقان
alter table public.skill_course enable row level security; alter table public.skill_plan enable row level security;
revoke all on public.skill_course, public.skill_plan from anon;
create policy skill_course_r on public.skill_course for select to authenticated using (public.track_can(class_id,'mental') or public.track_can(class_id,'write'));
create policy skill_plan_r on public.skill_plan for select to authenticated using (public.track_can(class_id,'mental') or public.track_can(class_id,'write'));

create function public.course_day(p_start date, p_n int) returns date language sql immutable set search_path = public as $$
  select g::date from generate_series(p_start::timestamp, (p_start + p_n * 2 + 7)::timestamp, interval '1 day') g where extract(dow from g) not in (0, 5) order by 1 offset p_n - 1 limit 1 $$;
create function public.course_on(p_class bigint, p_track text, p_day date) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from skill_course c where c.class_id = p_class and c.active and c.start_on <= p_day and course_day(c.start_on, 14) >= p_day and exists (select 1 from skill_plan p where p.class_id = p_class and p.track = p_track)) $$;
-- ما فتحته المعلمة، وما حلّ يومه في الجدول
create or replace function public.track_steps(p_student bigint, p_track text) returns table (seq boolean, steps text[]) language sql stable security definer set search_path = public as $$
  select exists (select 1 from track_seq q where q.class_id = s.class_id and q.track = p_track) or exists (select 1 from skill_course c join skill_plan p on p.class_id = c.class_id where c.class_id = s.class_id and c.active and p.track = p_track),
    array(select o.step from track_open o where o.class_id = s.class_id and o.track = p_track and (o.student_id is null or o.student_id = s.id)
      union select p.step from skill_course c join skill_plan p on p.class_id = c.class_id where c.class_id = s.class_id and c.active and p.track = p_track and p.step is not null and course_day(c.start_on, p.n) <= (now() at time zone 'Asia/Hebron')::date)
  from students s where s.id = p_student $$;
-- أنجز الخطوة؟ الحساب الذهني: نجح فيها، والتعبير: كتب وأرسل
create function public.skill_done(p_student bigint, p_track text, p_step text) returns boolean language sql stable security definer set search_path = public as $$
  select case when p_track = 'write' then exists (select 1 from write_work w where w.student_id = p_student and w.station::text = p_step and w.status in ('sent','ok'))
    else exists (select 1 from mm_progress m where m.student_id = p_student and case when p_step = '10' then coalesce((m.tt->>'done')::boolean, false) else coalesce((m.stars->>p_step)::int, 0) >= 1 end) end $$;
-- مهمة اليوم من الجدول، ومعها على الأكثر مهمة واحدة فاتته من كل مهارة. وما أعادته المعلمة يأتي يوم الإتقان
create function public.course_fill(p_student bigint, p_class bigint, p_day date) returns void language plpgsql security definer set search_path = public as $$
declare t text; s text; m text; begin
  for t in select x from unnest(array['mental','write']) x where course_on(p_class, x, p_day) loop
    select p.step into s from skill_course c join skill_plan p on p.class_id = c.class_id where c.class_id = p_class and p.track = t and course_day(c.start_on, p.n) = p_day;
    if t = 'write' and not exists (select 1 from write_stations w where w.id::text = s and w.ok) then s := null; end if;
    if s is not null and not skill_done(p_student, t, s) and not exists (select 1 from pilot_tasks k where k.student_id = p_student and k.active and k.kind = t and k.step = s) then
      insert into pilot_tasks(student_id, day, kind, step, why, auto, created_by) values (p_student, p_day, t, s, 'مهمة اليوم من جدول المهارات', true, null);
    end if;
    if exists (select 1 from pilot_state(array[p_student], p_day - 21, p_day) k join pilot_tasks z on z.id = k.id where k.kind = t and z.step is distinct from s and (k.done_at is null or k.day = p_day)) then continue; end if;
    select x into m from track_steps(p_student, t) q, unnest(q.steps) x left join write_work w on t = 'write' and w.student_id = p_student and w.station::text = x
      where x is distinct from s and not skill_done(p_student, t, x) and (t <> 'write' or exists (select 1 from write_stations v where v.id::text = x and v.ok)) and (s is null or w.status is distinct from 'redo') order by x::int limit 1;
    if m is not null then insert into pilot_tasks(student_id, day, kind, step, why, auto, created_by) values (p_student, p_day, t, m, case when s is null then 'يوم الإتقان: يكمل ما بقي عليه' else 'فاته من يوم سابق' end, true, null); end if;
  end loop; end $$;

create function public.course_set(p_class bigint, p_start date, p_active boolean default true) returns void language plpgsql security definer set search_path = public as $$
begin
  if not (is_active_user() and is_manager()) then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  if not exists (select 1 from classes where id = p_class and grade_level = 7) then raise exception 'جدول المهارات للصف السابع الآن.'; end if;
  insert into skill_course(class_id, start_on, active) values (p_class, p_start, p_active) on conflict (class_id) do update set start_on = excluded.start_on, active = excluded.active, updated_at = now(), updated_by = auth.uid();
  if not exists (select 1 from skill_plan where class_id = p_class) then perform course_seed(p_class); end if;
  -- مهام لم تُنجز ولم يعد يومها قد حلّ (تغيّر الموعد أو توقف الجدول) تُسحب
  update pilot_tasks k set active = false from students s where s.id = k.student_id and s.class_id = p_class and k.active and k.auto and k.step is not null and k.kind in ('mental','write')
    and not (k.step = any((select q.steps from track_steps(s.id, k.kind) q)::text[])) and not skill_done(s.id, k.kind, k.step);
end $$;
-- الترتيب الأول: ١٤ درجة حساب ذهني، و١٠ محطات تعبير بينها ٤ أيام إتقان
create function public.course_seed(p_class bigint) returns void language sql security definer set search_path = public as $$
  insert into skill_plan(class_id, n, track, step)
    select p_class, i, 'mental', x from unnest(array['1','2','3','4','5','6','7','8','9','14','15','16','17','18']) with ordinality u(x, i)
    union all select p_class, i, 'write', x from unnest(array['1','2','3',null,'4','5','6','7',null,'8',null,'9','10',null]) with ordinality u(x, i) on conflict do nothing $$;
create function public.course_put(p_class bigint, p_n int, p_track text, p_step text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not (is_active_user() and is_manager()) then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  if p_step is not null and p_step !~ (case when p_track = 'write' then '^([1-9]|10)$' else '^([1-9]|10|1[4-8])$' end) then raise exception 'خطوة غير معروفة.'; end if;
  update skill_plan set step = p_step where class_id = p_class and n = p_n and track = p_track;
  if not found then raise exception 'يوم غير معروف.'; end if;
end $$;
create function public.course_view(p_class bigint) returns table (n int, day date, track text, step text, students int, done int, waiting text[]) language sql stable security definer set search_path = public as $$
  select p.n, course_day(c.start_on, p.n), p.track, p.step, count(s.id)::int, count(s.id) filter (where skill_done(s.id, p.track, p.step))::int,
    coalesce(array_agg(s.full_name order by s.full_name) filter (where s.id is not null and p.step is not null and not skill_done(s.id, p.track, p.step)), '{}')
  from skill_course c join skill_plan p on p.class_id = c.class_id left join students s on s.class_id = c.class_id and s.status = 'active'
  where c.class_id = p_class and (track_can(p_class, 'mental') or track_can(p_class, 'write')) group by p.n, c.start_on, p.track, p.step order by p.n, p.track $$;

do $m$ declare f text; g text; begin
  f := pg_get_functiondef('public.pilot_fill(bigint)'::regprocedure);
  g := replace(f, '  for u in select x.k, nullif(z.s', '  perform course_fill(p_student, cls, d); -- جدول المهارات' || chr(10) || '  for u in select x.k, nullif(z.s');
  g := replace(g, 'where z.s is not null and (z.s <>', 'where not course_on(cls, x.k, d) and z.s is not null and (z.s <>');
  if g not like '%perform course_fill%' or g not like '%not course_on(cls%' then raise exception 'fill'; end if; execute g;
  -- مهمة محددة في الحساب الذهني تنتهي بالنجاح في درجتها، لا بأي جولة
  f := pg_get_functiondef('public.pilot_state(bigint[],date,date)'::regprocedure);
  g := replace(f, 'm.total > 0 and m.created_at >= t.since', 'm.total > 0 and m.created_at >= t.since and (t.step is null or t.step = ''10'' or (m.stage::text = t.step and m.passed))');
  if g = f then raise exception 'state'; end if; execute g;
end $m$;
do $$ declare f text; begin
  foreach f in array array['course_on(bigint,text,date)','course_fill(bigint,bigint,date)','course_seed(bigint)','skill_done(bigint,text,text)','track_steps(bigint,text)'] loop execute format('revoke execute on function public.%s from public, anon, authenticated', f); execute format('grant execute on function public.%s to service_role', f); end loop;
  foreach f in array array['course_set(bigint,date,boolean)','course_put(bigint,int,text,text)','course_view(bigint)','course_day(date,int)'] loop execute format('revoke execute on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f); end loop; end $$;
-- السابع التجريبي: من الاثنين ٢٨/١٢ إلى الخميس ١٤/١
insert into public.skill_course(class_id, start_on) select id, date '2026-12-28' from public.classes where status = 'archived' and name = 'السابع (تجريبي)';
select public.course_seed(class_id) from public.skill_course;
