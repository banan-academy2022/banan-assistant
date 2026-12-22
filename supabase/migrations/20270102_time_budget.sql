-- ⏱️ ميزانية الوقت اليومية لكل صف له سقف (class_load): المعلمة تحدد وقت واجبها، والنظام وقت مهامه، والإدارة تحدد السقف. صف بلا سقف لا يتغيّر عليه شيء.
create table public.task_time (key text primary key, label text not null, sort int not null default 0, est int not null, measured int, samples int not null default 0, manual int check (manual between 1 and 90), updated_at timestamptz not null default now());
alter table public.task_time enable row level security; revoke all on public.task_time from anon;
create policy task_time_r on public.task_time for select to authenticated using (public.is_active_user());
insert into public.task_time(key, label, sort, est) values ('mental','الحساب الذهني',1,5),('path:learn','مسار: افهم',2,4),('path:round','مسار: جولة تدريب',3,5),('path:support','مسار: تدريب دعم',4,4),('path:champ','مسار: أسئلة أعمق',5,7),('path:quiz','مسار: كويز',6,8),('path:aloud','مسار: قراءة بصوت',7,5),
  ('write:1','تعبير: أبني الجملة',8,15),('write:2','تعبير: أجزاء الفقرة',9,18),('write:3','تعبير: أكتب الفقرة',10,25),('lit','لغتي المتقدّمة',11,10),('spelling','القراءة والإملاء',12,8);
create or replace function public.task_mins(p_kind text, p_level text, p_step text) returns int language sql stable security definer set search_path = public as $$
  select coalesce((select coalesce(manual, measured, est) from task_time where key = case p_kind when 'path' then 'path:' || case when p_level in ('learn','support','champ','quiz','aloud') then p_level else 'round' end
    when 'write' then 'write:' || case when p_step is null or p_step::int <= 3 then 1 when p_step::int <= 7 then 2 else 3 end else p_kind end), 10) $$;
alter table public.write_work add column secs int not null default 0;
-- القياس الحقيقي: وقت الطالب الأبطأ قليلًا (٧٥٪)، بعد ٨ مرات على الأقل من ٣ طلاب
create function public.task_time_refresh() returns void language sql security definer set search_path = public as $$
  with fp as (select student_id, stage, min(created_at) at from mm_sessions where status = 'done' and total > 0 and passed and stage <= 18 and created_at > now() - interval '120 days' group by 1, 2), -- الحساب الذهني: حتى أول نجاح في الدرجة
  r as (
    select 'mental' key, m.student_id s, sum(m.avg_ms::numeric * m.total) / 60000 * 1.3 m from mm_sessions m join fp on fp.student_id = m.student_id and fp.stage = m.stage and m.created_at <= fp.at where m.status = 'done' and m.total > 0 group by m.student_id, m.stage
    union all select 'path:' || case when level in ('support','champ','quiz') then level else 'round' end, student_id, extract(epoch from done_at - created_at) / 60 from path_sessions where status = 'done' and done_at - created_at < interval '40 minutes' and created_at > now() - interval '120 days'
    union all select 'write:' || case when station <= 3 then 1 when station <= 7 then 2 else 3 end, student_id, secs / 60.0 from write_work where status <> 'draft' and secs > 60),
  a as (select key, greatest(2, ceil(percentile_cont(0.75) within group (order by m)))::int v, count(*)::int n, count(distinct s) st from r group by key)
  update task_time t set measured = case when a.n >= 8 and a.st >= 3 then least(a.v, 60) end, samples = a.n, updated_at = now() from a where a.key = t.key $$;
create function public.task_time_set(p_key text, p_minutes int) returns void language plpgsql security definer set search_path = public as $$
begin if not (is_active_user() and is_manager()) then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if; update task_time set manual = p_minutes, updated_at = now() where key = p_key; end $$;

alter table public.homework add column minutes int check (minutes in (5, 10, 15, 20, 30));
-- يوم الإنجاز: اليوم الذي قبل التسليم. والثلاثون دقيقة تُقسم على يومين
create function public.hw_days(p_from date, p_due date, p_minutes int) returns table (day date, mins int) language sql immutable set search_path = public as $$
  select * from (select p_due - 2, 15 where p_minutes > 20 and p_due - 2 >= p_from union all select p_due - 1, 15 where p_minutes > 20 and p_due - 2 >= p_from
    union all select greatest(p_due - 1, p_from), p_minutes where not (p_minutes > 20 and p_due - 2 >= p_from)) x(d, m) $$;
-- ما أنزلته المعلمات على الصف في يوم: واجبات، ومهام إلكترونية لوقت محدد
create function public.class_hw(p_class bigint, p_day date, p_skip bigint default null) returns table (title text, subject_id bigint, mins int) language sql stable security definer set search_path = public as $$
  select h.title, h.subject_id, x.mins from homework h cross join lateral hw_days(h.assigned_date, h.due_date, coalesce(h.minutes, 10)) x where h.class_id = p_class and h.status = 'active' and h.id is distinct from p_skip and x.day = p_day
  union all select a.title, a.subject_id, x.mins from assignments a cross join lateral hw_days((a.opens_at at time zone 'Asia/Hebron')::date, (a.closes_at at time zone 'Asia/Hebron')::date, least(coalesce(a.time_limit_min, 10), 20)) x
    where a.class_id = p_class and a.mode = 'task' and a.status = 'open' and a.closes_at >= a.opens_at and x.day = p_day $$;
-- يوم الصف كاملًا: المهارات المحجوزة أولًا، ثم المعلمات
create function public.class_day(p_class bigint, p_day date, p_skip bigint default null) returns table (kind text, title text, subject_id bigint, mins int) language sql stable security definer set search_path = public as $$
  select p.track, null::text, null::bigint, task_mins(p.track, null, p.step) from skill_course c join skill_plan p on p.class_id = c.class_id where c.class_id = p_class and c.active and p.step is not null and course_day(c.start_on, p.n) = p_day
  union all select 'hw', h.title, h.subject_id, h.mins from class_hw(p_class, p_day, p_skip) h $$;
create function public.hw_fits(p_class bigint, p_from date, p_due date, p_minutes int, p_skip bigint) returns boolean language sql stable security definer set search_path = public as $$
  select not (p_minutes > 20 and p_due - 2 < p_from) and not exists (select 1 from hw_days(p_from, p_due, p_minutes) x, class_load c cross join lateral (select coalesce(sum(k.mins), 0) m, count(*) n from class_day(p_class, x.day, p_skip) k) u
    where c.class_id = p_class and (u.m + x.mins > c.minutes or (c.max_tasks is not null and u.n + 1 > c.max_tasks))) $$;
create function public.hw_next(p_class bigint, p_from date, p_due date, p_minutes int, p_skip bigint) returns date language sql stable security definer set search_path = public as $$
  select g::date from generate_series((p_due + 1)::timestamp, (p_due + 14)::timestamp, interval '1 day') g where extract(dow from g) not in (0, 5) and hw_fits(p_class, p_from, g::date, p_minutes, p_skip) order by 1 limit 1 $$;
-- للمعلمة قبل النشر. لا سقف: null
create function public.hw_check(p_class bigint, p_from date, p_due date, p_minutes int, p_skip bigint default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c class_load; begin
  if not (is_active_user() and (is_manager() or teaches_class(p_class))) then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  select * into c from class_load where class_id = p_class; if c.class_id is null then return null; end if;
  if p_minutes is null then return jsonb_build_object('cap', c.minutes, 'max', c.max_tasks); end if;
  return jsonb_build_object('cap', c.minutes, 'max', c.max_tasks, 'fits', hw_fits(p_class, p_from, p_due, p_minutes, p_skip), 'split', p_minutes > 20 and p_due - 2 < p_from,
    'next', case when not hw_fits(p_class, p_from, p_due, p_minutes, p_skip) then hw_next(p_class, p_from, p_due, p_minutes, p_skip) end,
    'days', (select jsonb_agg(jsonb_build_object('day', x.day, 'add', x.mins, 'items', (select coalesce(jsonb_agg(to_jsonb(k)), '[]') from class_day(p_class, x.day, p_skip) k)) order by x.day) from hw_days(p_from, p_due, p_minutes) x)); end $$;
create function public.class_week(p_class bigint) returns table (day date, mins int, n int, items jsonb) language plpgsql stable security definer set search_path = public as $$
begin
  if not (is_active_user() and (is_manager() or teaches_class(p_class))) then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  return query select g::date, coalesce(sum(k.mins), 0)::int, count(k.kind)::int, coalesce(jsonb_agg(to_jsonb(k)) filter (where k.kind is not null), '[]') from generate_series((now() at time zone 'Asia/Hebron')::date::timestamp, ((now() at time zone 'Asia/Hebron')::date + 7)::timestamp, interval '1 day') g left join lateral class_day(p_class, g::date) k on true group by g order by g; end $$;

create function public.load_msg(p_next date) returns text language sql immutable set search_path = public as $$ select 'وقت هذا اليوم ممتلئ للصف.' || case when p_next is not null then ' أقرب موعد تسليم يتسع له: ' || to_char(p_next, 'YYYY-MM-DD') || '.' else '' end $$;
-- القفل: يعمل من أي شاشة
create function public.homework_load() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from class_load where class_id = new.class_id) or new.status <> 'active' or auth.uid() is null or is_manager() or current_setting('banan.load_ok', true) = '1' then return new; end if;
  if tg_op = 'UPDATE' and new.minutes is not distinct from old.minutes and new.due_date = old.due_date and old.status = 'active' then return new; end if;
  if new.minutes is null then raise exception 'حدّدي الوقت المتوقع لإنجاز الواجب.'; end if;
  perform pg_advisory_xact_lock(7001, new.class_id::int);
  if new.minutes > 20 and new.due_date - 2 < new.assigned_date then raise exception 'واجب مدته ٣٠ دقيقة يحتاج إلى يومين. اختاري موعد تسليم أبعد.'; end if;
  if not hw_fits(new.class_id, new.assigned_date, new.due_date, new.minutes, new.id) then raise exception '%', load_msg(hw_next(new.class_id, new.assigned_date, new.due_date, new.minutes, new.id)); end if;
  return new; end $$;
create trigger homework_load before insert or update on public.homework for each row execute function public.homework_load();
create function public.assignment_load() returns trigger language plpgsql security definer set search_path = public as $$
declare m int; f date; t date; begin
  if new.class_id is null or new.mode <> 'task' or new.closes_at is null or not exists (select 1 from class_load where class_id = new.class_id) or auth.uid() is null or is_manager() then return new; end if;
  m := least(coalesce(new.time_limit_min, 10), 20); f := (new.opens_at at time zone 'Asia/Hebron')::date; t := (new.closes_at at time zone 'Asia/Hebron')::date;
  perform pg_advisory_xact_lock(7001, new.class_id::int);
  if t >= f and not hw_fits(new.class_id, f, t, m, null) then raise exception '%', load_msg(hw_next(new.class_id, f, t, m, null)); end if;
  return new; end $$;
create trigger assignment_load before insert on public.assignments for each row execute function public.assignment_load();

-- طلب تجاوز: يُحفظ الواجب كاملًا، وموافقة الإدارة تنشره باسم المعلمة
create table public.load_request (id bigint generated always as identity primary key, class_id bigint not null references public.classes(id) on delete cascade, teacher_id uuid not null default auth.uid(), draft jsonb not null, reason text, status text not null default 'wait' check (status in ('wait','ok','no')), homework_id bigint, created_at timestamptz not null default now(), resolved_at timestamptz, resolved_by uuid);
alter table public.load_request enable row level security; revoke all on public.load_request from anon;
create policy load_request_r on public.load_request for select to authenticated using (public.is_active_user() and (public.is_manager() or teacher_id = auth.uid()));
create function public.load_ask(p_draft jsonb, p_reason text) returns void language plpgsql security definer set search_path = public as $$
declare c bigint := (p_draft->>'class_id')::bigint; begin
  if not (is_active_user() and has_perm('homework.add') and teaches_subject(c, (p_draft->>'subject_id')::bigint)) then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  if char_length(trim(coalesce(p_draft->>'title', ''))) < 2 or (p_draft->>'due_date')::date < (now() at time zone 'Asia/Hebron')::date or coalesce((p_draft->>'minutes')::int, 0) not in (5, 10, 15, 20, 30) then raise exception 'أكملي بيانات الواجب أولًا.'; end if;
  insert into load_request(class_id, draft, reason) values (c, p_draft, nullif(left(trim(coalesce(p_reason, '')), 300), ''));
  insert into alerts(target_user, kind, title, body) select p.id, 'info', '⏱️ طلب تجاوز وقت اليوم', (select full_name from profiles where id = auth.uid()) || ' تطلب نشر واجب «' || left(p_draft->>'title', 80) || '» في يوم ممتلئ. الرد من لوحة التجربة.' from profiles p where p.role = 'admin' and p.active;
end $$;
create function public.load_answer(p_id bigint, p_ok boolean) returns void language plpgsql security definer set search_path = public as $$
declare r load_request; h bigint; begin
  if not (is_active_user() and is_manager()) then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  select * into r from load_request where id = p_id and status = 'wait' for update; if r.id is null then raise exception 'سبق الرد على هذا الطلب.'; end if;
  if p_ok then
    if (r.draft->>'due_date')::date < (now() at time zone 'Asia/Hebron')::date then raise exception 'فات موعد هذا الواجب.'; end if;
    perform set_config('banan.load_ok', '1', true);
    insert into homework(teacher_id, class_id, subject_id, title, details, kind, due_date, attachments, minutes) values (r.teacher_id, r.class_id, (r.draft->>'subject_id')::bigint, trim(r.draft->>'title'), nullif(trim(coalesce(r.draft->>'details', '')), ''), coalesce(r.draft->>'kind', 'written'), (r.draft->>'due_date')::date, coalesce(r.draft->'attachments', '[]'), (r.draft->>'minutes')::int) returning id into h;
    perform set_config('banan.load_ok', '', true);
  end if;
  update load_request set status = case when p_ok then 'ok' else 'no' end, homework_id = h, resolved_at = now(), resolved_by = auth.uid() where id = p_id;
  insert into alerts(target_user, kind, title, body) values (r.teacher_id, 'info', case when p_ok then '⏱️ وافقت الإدارة على الواجب' else '⏱️ لم توافق الإدارة على تجاوز الوقت' end, '«' || left(r.draft->>'title', 80) || '»' || case when p_ok then ' نُشر للطلاب.' else '. اختاري يومًا آخر من صفحة الواجبات.' end);
end $$;

do $m$ declare f text; g text; begin
  f := pg_get_functiondef('public.homework_guard()'::regprocedure);
  g := replace(f, 'if not public.is_admin() then new.teacher_id', 'if not public.is_admin() and coalesce(current_setting(''banan.load_ok'', true), '''') <> ''1'' then new.teacher_id'); if g = f then raise exception 'guard'; end if; execute g;
  f := pg_get_functiondef('public.day_load(bigint,date)'::regprocedure);
  g := replace(f, 'select 10, true from homework h join students q on q.class_id = h.class_id where q.id = p_student and h.status = ''active'' and h.assigned_date <= p_day and h.due_date between p_day and p_day + 1', 'select h.mins, true from students q cross join lateral class_hw(q.class_id, p_day) h where q.id = p_student'); if g = f then raise exception 'load'; end if; execute g;
  f := pg_get_functiondef('public.day_view(bigint,date)'::regprocedure);
  g := replace(f, 'select 10 * count(*), count(*) into t, m from homework h join students q on q.class_id = h.class_id where q.id = p_student and h.status = ''active'' and h.assigned_date <= p_day and h.due_date between p_day and p_day + 1', 'select coalesce(sum(h.mins), 0), count(*) into t, m from students q cross join lateral class_hw(q.class_id, p_day) h where q.id = p_student'); if g = f then raise exception 'view'; end if; execute g;
end $m$;
do $$ declare f text; begin
  foreach f in array array['task_time_refresh()','class_hw(bigint,date,bigint)','class_day(bigint,date,bigint)','hw_fits(bigint,date,date,int,bigint)','hw_next(bigint,date,date,int,bigint)','homework_load()','assignment_load()'] loop execute format('revoke execute on function public.%s from public, anon, authenticated', f); execute format('grant execute on function public.%s to service_role', f); end loop;
  foreach f in array array['task_time_set(text,int)','hw_days(date,date,int)','hw_check(bigint,date,date,int,bigint)','class_week(bigint)','load_msg(date)','load_ask(jsonb,text)','load_answer(bigint,boolean)','task_mins(text,text,text)'] loop execute format('revoke execute on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f); end loop; end $$;
-- السابع التجريبي وحده الآن: ٦٠ دقيقة و٥ مهام
insert into public.class_load(class_id, minutes, max_tasks) select id, 60, 5 from public.classes where status = 'archived' and name = 'السابع (تجريبي)' on conflict (class_id) do update set minutes = 60, max_tasks = 5;
select public.task_time_refresh();
do $$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.schedule('task-time', '40 22 * * *', 'select public.task_time_refresh()'); end if; end $$;
