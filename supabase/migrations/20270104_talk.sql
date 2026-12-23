-- 🗣️ محادثة الإنجليزية: الطالب يحاور جهازه، والجهاز يفهم كلامه دون أن يخرج الصوت منه. يمشي وحده: يوم جديد بعد إنجاز الذي قبله، ولا ينتظر المعلمة.
create table public.talk_steps (id int primary key, week int not null, title text not null, goal text not null, content jsonb not null, ok boolean not null default false, updated_at timestamptz not null default now(), updated_by uuid);
create table public.talk_class (class_id bigint primary key references public.classes(id) on delete cascade, active boolean not null default true, updated_at timestamptz not null default now(), updated_by uuid default auth.uid());
create table public.talk_work (
  student_id bigint not null references public.students(id) on delete cascade, step int not null references public.talk_steps(id), class_id bigint references public.classes(id) on delete set null,
  parts text[] not null default '{}', log jsonb not null default '{}', secs int not null default 0, done_at timestamptz, updated_at timestamptz not null default now(), primary key (student_id, step)); -- log: ما فهمه الجهاز نصًا، ولا صوت
create index on public.talk_work(class_id); create index on public.talk_work(step);
alter table public.talk_steps enable row level security; alter table public.talk_class enable row level security; alter table public.talk_work enable row level security;
revoke all on public.talk_steps, public.talk_class, public.talk_work from anon, authenticated; grant select on public.talk_steps, public.talk_class, public.talk_work to authenticated;

do $m$ declare f text; g text; begin
  f := pg_get_functiondef('public.track_can(bigint,text)'::regprocedure);
  g := replace(f, 'when ''mental'' then ''الرياضيات'' else', 'when ''mental'' then ''الرياضيات'' when ''talk'' then ''اللغة الإنجليزية'' else'); if g = f then raise exception 'can'; end if; execute g;
end $m$;
create policy talk_steps_r on public.talk_steps for select to authenticated using (public.is_active_user());
create policy talk_class_r on public.talk_class for select to authenticated using (public.track_can(class_id, 'talk'));
create policy talk_work_r on public.talk_work for select to authenticated using (public.track_can(class_id, 'talk'));
alter table public.pilot_tasks drop constraint pilot_tasks_kind_check, add constraint pilot_tasks_kind_check check (kind in ('path','mental','lit','spelling','homework','write','talk'));
insert into public.task_time(key, label, sort, est) values ('talk', 'محادثة الإنجليزية', 12, 10) on conflict do nothing;

-- اليوم المفتوح للطالب: أول يوم معتمد لم ينجزه، بشرط ألا يكون أنجز يومًا آخر اليوم
create function public.talk_next(p_student bigint) returns int language sql stable security definer set search_path = public as $$
  select t.id from students s join talk_class c on c.class_id = s.class_id and c.active join talk_steps t on t.ok
  where s.id = p_student and not exists (select 1 from talk_work w where w.student_id = s.id and w.step = t.id and w.done_at is not null)
    and not exists (select 1 from talk_work w where w.student_id = s.id and (w.done_at at time zone 'Asia/Hebron')::date = (now() at time zone 'Asia/Hebron')::date)
  order by t.id limit 1 $$;
create function public.talk_fill(p_student bigint, p_class bigint, p_day date) returns void language plpgsql security definer set search_path = public as $$
declare n int := talk_next(p_student); begin
  if n is null or exists (select 1 from pilot_tasks k where k.student_id = p_student and k.active and k.kind = 'talk' and k.step = n::text) or not load_fits(p_student, p_class, p_day, task_mins('talk', null, n::text)) then return; end if;
  insert into pilot_tasks(student_id, day, kind, step, why, auto, created_by) values (p_student, p_day, 'talk', n::text, 'محادثة اليوم: تفتح وحدها بعد إنجاز اليوم السابق', true, null);
end $$;
do $m$ declare f text; g text; begin
  f := pg_get_functiondef('public.pilot_fill(bigint)'::regprocedure);
  g := replace(f, '  perform course_fill(p_student, cls, d);', '  perform course_fill(p_student, cls, d); perform talk_fill(p_student, cls, d);'); if g = f then raise exception 'fill'; end if; execute g;
  f := pg_get_functiondef('public.pilot_state(bigint[],date,date)'::regprocedure);
  g := replace(f, '    union all select t.ticked_at', '    union all select w.done_at, null, null, null, w.secs, 1, null from talk_work w where t.kind = ''talk'' and w.student_id = t.student_id and w.step::text = t.step and w.done_at is not null' || chr(10) || '    union all select t.ticked_at'); if g = f then raise exception 'state'; end if; execute g;
  f := pg_get_functiondef('public.task_time_refresh()'::regprocedure);
  g := replace(f, '    union all select ''write:''', '    union all select ''talk'', student_id, secs / 60.0 from talk_work where done_at is not null and secs > 60' || chr(10) || '    union all select ''write:'''); if g = f then raise exception 'time'; end if; execute g;
end $m$;

-- الطالب: من حسابه فقط
create function public.talk_student() returns bigint language sql stable security definer set search_path = public as $$
  select s.id from student_accounts a join students s on s.id = a.student_id and s.status = 'active' where a.user_id = auth.uid() $$;
create function public.talk_get(p_step int) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare sid bigint := talk_student(); w talk_work; t talk_steps; need boolean; begin
  if sid is null then raise exception 'هذا الحساب ليس حساب طالب.'; end if;
  select * into t from talk_steps where id = p_step and ok; select * into w from talk_work where student_id = sid and step = p_step;
  if t.id is null or (w.done_at is null and p_step is distinct from talk_next(sid)) then raise exception 'محادثة هذا اليوم غير مفتوحة لك الآن.'; end if;
  -- من احتاج إلى مساعدة كثيرة في آخر يومين تظهر له بداية الجواب من أول الأمر
  select coalesce(avg((select count(*) from jsonb_each(z.log) p(k, a), jsonb_array_elements(a) x where (x->>'help')::boolean)) >= 4, false) into need from (select log from talk_work where student_id = sid and done_at is not null and step < p_step order by step desc limit 2) z;
  return jsonb_build_object('id', t.id, 'title', t.title, 'goal', t.goal, 'content', t.content, 'parts', coalesce(w.parts, '{}'), 'done', w.done_at is not null, 'need', need);
end $$;
create function public.talk_save(p_step int, p_part text, p_log jsonb, p_secs int) returns boolean language plpgsql security definer set search_path = public as $$
declare sid bigint := talk_student(); w talk_work; t talk_steps; fin boolean; begin
  if sid is null then raise exception 'هذا الحساب ليس حساب طالب.'; end if;
  select * into t from talk_steps where id = p_step and ok; select * into w from talk_work where student_id = sid and step = p_step for update;
  if t.id is null or (w.done_at is null and p_step is distinct from talk_next(sid)) then raise exception 'محادثة هذا اليوم غير مفتوحة لك الآن.'; end if;
  if p_part not in ('hear','quick','chat') or jsonb_typeof(p_log) <> 'array' or jsonb_array_length(p_log) > 40 or length(p_log::text) > 20000 then raise exception 'بيانات غير صالحة.'; end if;
  if w.done_at is not null then return true; end if; -- إعادة التدريب لا تغيّر ما أُنجز
  insert into talk_work(student_id, step, class_id, parts, log, secs) select sid, p_step, s.class_id, array[p_part], jsonb_build_object(p_part, p_log), least(greatest(p_secs, 0), 1800) from students s where s.id = sid
    on conflict (student_id, step) do update set parts = case when p_part = any(talk_work.parts) then talk_work.parts else talk_work.parts || p_part end, log = talk_work.log || excluded.log, secs = talk_work.secs + excluded.secs, updated_at = now() returning * into w;
  fin := w.parts @> array(select k from unnest(array['hear','quick','chat']) k where jsonb_array_length(coalesce(t.content->k, '[]')) > 0);
  if fin then update talk_work set done_at = now() where student_id = sid and step = p_step; end if;
  return fin; end $$;
-- الإدارة تعتمد المحتوى، وتشغّل الصف
create function public.talk_approve(p_step int, p_on boolean) returns void language plpgsql security definer set search_path = public as $$ begin
  if not (is_active_user() and is_manager()) then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  update talk_steps set ok = p_on, updated_at = now(), updated_by = auth.uid() where id = p_step or (p_step = 0 and p_on and not ok); end $$;
create function public.talk_set(p_class bigint, p_on boolean) returns void language plpgsql security definer set search_path = public as $$ begin
  if not (is_active_user() and is_manager()) then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  if p_on and not exists (select 1 from talk_steps where ok) then raise exception 'اعتمد محتوى يوم واحد على الأقل أولًا.'; end if;
  insert into talk_class(class_id, active) values (p_class, p_on) on conflict (class_id) do update set active = p_on, updated_at = now(), updated_by = auth.uid();
  if not p_on then update pilot_tasks k set active = false from students s where s.id = k.student_id and s.class_id = p_class and k.kind = 'talk' and k.active and k.auto and not exists (select 1 from talk_work w where w.student_id = s.id and w.step::text = k.step and w.done_at is not null); end if; end $$;
do $$ declare f text; begin
  foreach f in array array['talk_next(bigint)','talk_fill(bigint,bigint,date)','talk_student()'] loop execute format('revoke execute on function public.%s from public, anon, authenticated', f); execute format('grant execute on function public.%s to service_role', f); end loop;
  foreach f in array array['talk_get(int)','talk_save(int,text,jsonb,int)','talk_approve(int,boolean)','talk_set(bigint,boolean)'] loop execute format('revoke execute on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f); end loop; end $$;
