-- قائمة اليوم الواضحة: عدد ثابت من المهام (class_load.max_tasks)، والدرس مهمة واحدة في جلسة واحدة، وتنتهي الدراسة بانتهاء القائمة.
-- الترتيب: واجبات المعلمات (اثنان على الأكثر)، ثم درس، ثم مهارة. ما لم يُنجز ينتقل إلى الغد ويأخذ مكان مهمة جديدة، فلا يتراكم شيء.
alter table public.class_load add column if not exists simple boolean not null default false;

create or replace function public.day_simple(p_student bigint) returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from class_load l join students s on s.class_id = l.class_id where s.id = p_student and l.simple) $$;

-- مهام النظام في اليوم مجمّعة: شرح الدرس وتدريبه مهمة واحدة
create or replace function public.day_groups(p_student bigint, p_day date) returns table(k text, kind text, unit bigint, auto boolean, done boolean, day date, ids bigint[]) language sql stable security definer set search_path to 'public' as $$
  select case when z.kind = 'path' then 'p' || z.station_id || ':' || z.day else 't' || z.id end, min(z.kind), min(st.unit_id), bool_and(z.auto), bool_and(s.done_at is not null), min(z.day), array_agg(z.id order by z.id)
  from pilot_state(array[p_student], p_day - 14, p_day) s join pilot_tasks z on z.id = s.id left join path_stations st on st.id = z.station_id
  where s.done_at is null or z.day = p_day or (s.done_at at time zone 'Asia/Hebron')::date = p_day group by 1 $$;

-- ما بقي لمهام النظام بعد واجبات المعلمات: مهمة واحدة على الأقل
create or replace function public.day_slots(p_student bigint, p_day date) returns int language sql stable security definer set search_path to 'public' as $$
  select greatest(1, coalesce(l.max_tasks, 4) - (select count(*) from class_hw(l.class_id, p_day))::int - (select count(*) from day_groups(p_student, p_day) g where not g.auto)::int)
  from class_load l join students s on s.class_id = l.class_id where s.id = p_student $$;

create or replace function public.day_add(p_student bigint, p_class bigint, p_grade int, p_day date, p_what text) returns boolean language plpgsql security definer set search_path to 'public' as $$
declare u record; n record; k text; s text; begin
  if p_what = 'lesson' then
    for u in select x.id from path_units x where x.grade_level = p_grade and exists (select 1 from path_stations q join path_class c on c.station_id = q.id and c.class_id = p_class and cardinality(c.levels) > 0 where q.unit_id = x.id)
        and not exists (select 1 from day_groups(p_student, p_day) g where g.unit = x.id)
        order by (select max(y.day) from pilot_tasks y join path_stations q on q.id = y.station_id where y.student_id = p_student and q.unit_id = x.id and y.active) nulls first, x.sort loop
      select * into n from pilot_next(p_student, u.id);
      if n.o_level is null then continue; end if;
      insert into pilot_tasks(student_id, day, kind, station_id, level, why, auto, created_by) values (p_student, p_day, 'path', n.o_station, n.o_level, n.o_why, true, null);
      if n.o_level = 'learn' then
        k := case when (pilot_level(p_student, u.id)).o_tier = 'challenge' then 'medium' else 'easy' end;
        if exists (select 1 from path_class where class_id = p_class and station_id = n.o_station and k = any(levels)) then
          insert into pilot_tasks(student_id, day, kind, station_id, level, why, auto, created_by) values (p_student, p_day, 'path', n.o_station, k, 'مع شرح الدرس في جلسة واحدة', true, null);
        end if;
      end if;
      return true;
    end loop;
    return false;
  end if;
  -- مهارة واحدة في كل مرة، والأقدم عهدًا أولًا: حساب ذهني، تعبير، محادثة
  for k in select x.k from (values ('mental', 1), ('write', 2), ('talk', 3), ('lit', 4)) x(k, o) where not exists (select 1 from day_groups(p_student, p_day) g where g.kind = x.k)
      order by (x.k = 'talk' and exists (select 1 from talk_work w where w.student_id = p_student and w.done_at is null)) desc, (select max(y.day) from pilot_tasks y where y.student_id = p_student and y.kind = x.k and y.active) nulls first, x.o loop
    s := null;
    if k = 'talk' then s := talk_next(p_student)::text;
    elsif k = 'lit' then s := track_next(p_student, 'lit'); if s = '' then s := null; end if;
    else
      select x into s from track_steps(p_student, k) q, unnest(q.steps) x where q.seq and not skill_done(p_student, k, x) and (k <> 'write' or exists (select 1 from write_stations v where v.id::text = x and v.ok)) order by x::int limit 1;
      if s is null and k = 'mental' then s := nullif(track_next(p_student, k), ''); end if;
    end if;
    if s is null then continue; end if;
    insert into pilot_tasks(student_id, day, kind, step, why, auto, created_by) values (p_student, p_day, k, s, 'مهارة اليوم', true, null);
    return true;
  end loop;
  return false; end $$;

create or replace function public.day_fill(p_student bigint, p_class bigint, p_grade int, p_day date) returns void language plpgsql security definer set search_path to 'public' as $$
declare slots int := day_slots(p_student, p_day); n int; l int; begin
  for i in 1..8 loop
    select count(*), count(*) filter (where kind = 'path') into n, l from day_groups(p_student, p_day) where auto;
    exit when n >= slots;
    if l <= n - l then if day_add(p_student, p_class, p_grade, p_day, 'lesson') or day_add(p_student, p_class, p_grade, p_day, 'skill') then continue; end if;
    else if day_add(p_student, p_class, p_grade, p_day, 'skill') or day_add(p_student, p_class, p_grade, p_day, 'lesson') then continue; end if; end if;
    exit;
  end loop; end $$;

create or replace function public.day_view_simple(p_student bigint, p_day date) returns table(id bigint, mins integer, shown boolean) language sql stable security definer set search_path to 'public' as $$
  with g as (select x.*, count(*) filter (where x.auto) over (order by not x.done, x.day, x.ids[1] rows unbounded preceding) r from day_groups(p_student, p_day) x)
  select t.id, task_mins(t.kind, t.level, t.step), g.done or not g.auto or g.r <= day_slots(p_student, p_day) from g cross join lateral unnest(g.ids) i join pilot_tasks t on t.id = i order by g.r, t.id $$;

do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.pilot_fill(bigint)'::regprocedure);
  if position('day_fill' in d) = 0 then
    n := replace(d, '  perform course_fill(p_student, cls, d);', E'  if day_simple(p_student) then perform day_fill(p_student, cls, g, d); return; end if;\n  perform course_fill(p_student, cls, d);');
    if n = d then raise exception 'pilot_fill'; end if; execute n; end if;
  d := pg_get_functiondef('public.day_view(bigint,date)'::regprocedure);
  if position('day_view_simple' in d) = 0 then
    n := replace(d, E'ok boolean; begin\n', E'ok boolean; begin\n  if day_simple(p_student) then return query select * from day_view_simple(p_student, p_day); return; end if;\n');
    if n = d then raise exception 'day_view'; end if; execute n; end if;
  -- الدرس في القائمة الواضحة: الجلسة الأولى (شرح وتدريب)، ثم في يوم آخر أسئلة التأكّد. ومن تعثّر يأخذ جولة دعم بينهما
  d := pg_get_functiondef('public.pilot_next(bigint,bigint)'::regprocedure);
  if position('day_simple' in d) = 0 then
    n := replace(d, 'elsif coalesce((st->>''medium'')::int, 0) = 0 and coalesce((st->>''hard'')::int, 0) = 0 and ''medium'' = any(s.lv) then', 'elsif not day_simple(p_student) and coalesce((st->>''medium'')::int, 0) = 0 and coalesce((st->>''hard'')::int, 0) = 0 and ''medium'' = any(s.lv) then');
    if n = d then raise exception 'pilot_next 1'; end if; d := n;
    n := replace(d, 'elsif t = ''challenge'' and coalesce((st->>''easy'')::int, 0) = 0 and ''hard'' = any(s.lv)', 'elsif not day_simple(p_student) and t = ''challenge'' and coalesce((st->>''easy'')::int, 0) = 0 and ''hard'' = any(s.lv)');
    if n = d then raise exception 'pilot_next 2'; end if; execute n; end if;
  -- واجبات المعلمات في اليوم: عدد المهام ناقص اثنتين (درس ومهارة)
  d := pg_get_functiondef('public.class_day(bigint,date,bigint)'::regprocedure);
  if position('simple' in d) = 0 then
    n := replace(d, 'c.active and p.step is not null', 'c.active and not exists (select 1 from class_load z where z.class_id = p_class and z.simple) and p.step is not null');
    if n = d then raise exception 'class_day'; end if; execute n; end if;
  d := pg_get_functiondef('public.hw_fits(bigint,date,date,integer,bigint)'::regprocedure);
  if position('simple' in d) = 0 then
    n := replace(d, 'u.n + 1 > c.max_tasks', 'u.n + 1 > case when c.simple then greatest(1, c.max_tasks - 2) else c.max_tasks end');
    if n = d then raise exception 'hw_fits'; end if; execute n; end if;
  d := pg_get_functiondef('public.hw_check(bigint,date,date,integer,bigint)'::regprocedure);
  if position('simple' in d) = 0 then
    n := replace(d, '''max'', c.max_tasks', '''max'', case when c.simple then greatest(1, c.max_tasks - 2) else c.max_tasks end');
    if n = d then raise exception 'hw_check'; end if; execute n; end if;
end $$;
do $$ declare f text; begin foreach f in array array['day_simple(bigint)','day_groups(bigint,date)','day_slots(bigint,date)','day_add(bigint,bigint,int,date,text)','day_fill(bigint,bigint,int,date)','day_view_simple(bigint,date)'] loop execute 'revoke all on function public.' || f || ' from public, anon, authenticated'; end loop; end $$;

-- السابع التجريبي: أربع مهام، وساعة ونصف حدًا أقصى. والمهام التلقائية غير المنجزة تتوقف ليبدأ بقائمة نظيفة (لا يُحذف شيء)
update public.class_load set simple = true, max_tasks = 4, minutes = 90, updated_at = now() where class_id = 12;

-- أسئلة التحدي مهمةً مستقلة: متوقفة إلا إذا شغّلتها الإدارة. والمتميّز تصعب عليه ورقة العمل نفسها
alter table public.class_load add column if not exists challenge boolean not null default false;
create or replace function public.day_challenge(p_student bigint) returns boolean language sql stable security definer set search_path to 'public' as $$
  select not exists (select 1 from class_load l join students s on s.class_id = l.class_id where s.id = p_student and l.simple and not l.challenge) $$;
revoke all on function public.day_challenge(bigint) from public, anon, authenticated;
create or replace function public.load_challenge(p_class bigint, p_on boolean) returns void language plpgsql security definer set search_path to 'public' as $$ begin
  if not (is_active_user() and is_manager()) then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  update class_load set challenge = p_on, updated_at = now(), updated_by = auth.uid() where class_id = p_class; end $$;
revoke all on function public.load_challenge(bigint, boolean) from public, anon;
grant execute on function public.load_challenge(bigint, boolean) to authenticated;
do $$ declare d text := pg_get_functiondef('public.pilot_next(bigint,bigint)'::regprocedure); n text; begin
  if position('day_challenge' in d) = 0 then
    n := replace(d, E'  if t = ''challenge'' then\n', E'  if t = ''challenge'' and day_challenge(p_student) then\n'); if n = d then raise exception '1'; end if; d := n;
    n := replace(d, E'  if t = ''core'' and exists', E'  if t = ''core'' and day_challenge(p_student) and exists'); if n = d then raise exception '2'; end if; execute n; end if; end $$;
