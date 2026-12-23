-- القائمة تتبع جدول الامتحانات: اليومي القصير تحضيره في اليوم الذي قبله فقط، والشهرين مراجعة قبله بأيام وليلته له وحده، والنهائي بلا واجبات.
-- وواجب الدفتر الذي قالت المعلمة إنه لم يكتمل يعود إلى الطالب.
alter table public.pilot_tasks drop constraint pilot_tasks_level_check, add constraint pilot_tasks_level_check check (level = any (array['learn','aloud','easy','medium','hard','quiz','support','champ','review']));

create or replace function public.day_next(p_day date) returns date language sql immutable set search_path to 'public' as $$
  select min(g::date) from generate_series((p_day + 1)::timestamp, (p_day + 4)::timestamp, interval '1 day') g where extract(dow from g) not in (0, 5) $$;

create or replace function public.day_exams(p_class bigint, p_day date) returns table(id bigint, subject_id bigint, kind text, exam_date date, big boolean, eve boolean) language sql stable security definer set search_path to 'public' as $$
  select e.id, e.subject_id, e.kind, e.exam_date, e.kind in ('midterm','final'), e.exam_date <= day_next(p_day) from exam_schedule e
  where e.class_id = p_class and e.kind <> 'worksheet' and e.exam_date > p_day
    and (e.exam_date <= day_next(p_day) or (e.kind = 'midterm' and e.exam_date <= p_day + 4) or (e.kind = 'final' and e.exam_date <= p_day + 7
      and not exists (select 1 from exam_schedule f where f.class_id = p_class and f.kind = 'final' and f.exam_date > p_day and f.exam_date < e.exam_date))) $$;

-- يوم للامتحان وحده: ليلة امتحان كبير، أو أيام النهائيات
create or replace function public.day_hot(p_class bigint, p_day date) returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from class_load l where l.class_id = p_class and l.simple) and exists (select 1 from day_exams(p_class, p_day) e where e.big and (e.eve or e.kind = 'final')) $$;

create or replace function public.hw_redo(p_student bigint) returns setof bigint language sql stable security definer set search_path to 'public' as $$
  select c.homework_id from homework_checks c join homework h on h.id = c.homework_id and h.status = 'active' left join homework_done d on d.homework_id = c.homework_id and d.student_id = c.student_id
  where c.student_id = p_student and c.status in ('not_done','partial') and c.checked_at > now() - interval '7 days' and coalesce(d.done_at, '-infinity') < c.checked_at $$;

drop function public.day_groups(bigint, date);
create function public.day_groups(p_student bigint, p_day date) returns table(k text, kind text, unit bigint, auto boolean, done boolean, day date, ids bigint[], exam boolean) language sql stable security definer set search_path to 'public' as $$
  select case when z.kind = 'path' then 'p' || z.station_id || ':' || z.day || case when z.level = 'review' then 'r' else '' end else 't' || z.id end, min(z.kind), min(st.unit_id), bool_and(z.auto), bool_and(s.done_at is not null), min(z.day), array_agg(z.id order by z.id),
    bool_or(z.auto and (coalesce(z.level, '') = 'review' or z.kind = 'homework'))
  from pilot_state(array[p_student], p_day - 14, p_day) s join pilot_tasks z on z.id = s.id left join path_stations st on st.id = z.station_id
  where s.done_at is null or z.day = p_day or (s.done_at at time zone 'Asia/Hebron')::date = p_day group by 1 $$;

create or replace function public.day_slots(p_student bigint, p_day date) returns int language sql stable security definer set search_path to 'public' as $$
  select greatest(1, coalesce(l.max_tasks, 4) - goal_count(p_student, p_day) - (select count(*) from class_hw(l.class_id, p_day))::int - (select count(*) from hw_redo(p_student))::int - (select count(*) from day_groups(p_student, p_day) g where not g.auto)::int)
  from class_load l join students s on s.class_id = l.class_id where s.id = p_student $$;

create or replace function public.day_exam_fill(p_student bigint, p_class bigint, p_grade int, p_day date) returns void language plpgsql security definer set search_path to 'public' as $$
declare e record; u record; t text; st bigint; nm text; wd text; begin
  -- تحضير لامتحان مضى أو أُلغي لا يبقى في القائمة
  update pilot_tasks z set active = false where z.student_id = p_student and z.active and z.auto and z.ticked_at is null and (z.level = 'review' or z.kind = 'homework') and z.step is not null
    and (z.step::date <= p_day or not exists (select 1 from exam_schedule x where x.class_id = p_class and x.exam_date = z.step::date))
    and exists (select 1 from pilot_state(array[p_student], p_day - 14, p_day) s where s.id = z.id and s.done_at is null);
  for e in select * from day_exams(p_class, p_day) x where x.exam_date = (select min(y.exam_date) from day_exams(p_class, p_day) y) order by x.id limit 2 loop
    select name into nm from subjects where id = e.subject_id;
    wd := (array['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'])[extract(dow from e.exam_date)::int + 1];
    if e.eve or e.kind = 'final' then
      t := case e.kind when 'dictation' then 'حضّر لإملاء ' || nm || ' يوم ' || wd || ': اكتب الكلمات الصعبة في دفترك' when 'recitation' then 'حضّر لتسميع ' || nm || ' يوم ' || wd
        when 'midterm' then 'ادرس لامتحان ' || nm || ' يوم ' || wd || ': راجع الدروس، ثم حلّ أسئلة منها في دفترك' when 'final' then 'ادرس لامتحان ' || nm || ' النهائي يوم ' || wd || ': راجع الدروس، ثم حلّ أسئلة منها في دفترك'
        else 'حضّر لامتحان ' || nm || ' يوم ' || wd || ': راجع الدرس، واكتب أهم خمس نقاط في دفترك' end;
      if not exists (select 1 from pilot_tasks z where z.student_id = p_student and z.active and z.auto and z.kind = 'homework' and z.title = t and z.step = e.exam_date::text and (z.day = p_day or z.ticked_at is null or not e.big)) then
        insert into pilot_tasks(student_id, day, kind, title, step, why, auto, created_by) values (p_student, p_day, 'homework', t, e.exam_date::text, 'من جدول الامتحانات', true, null);
      end if;
    end if;
    for u in select x.id from path_units x where x.grade_level = p_grade and x.subject_id = e.subject_id order by x.sort desc loop
      select q.id into st from path_stations q join path_class c on c.station_id = q.id and c.class_id = p_class and c.taught_at is not null
        where q.unit_id = u.id and (exists (select 1 from path_progress p where p.student_id = p_student and p.station_id = q.id and p.learned) or exists (select 1 from path_sessions p where p.student_id = p_student and p.station_id = q.id and p.status = 'done'))
        order by q.passage is null desc, q.sort desc limit 1;
      if st is null then continue; end if;
      if not exists (select 1 from day_groups(p_student, p_day) g where g.unit = u.id and g.exam) then
        insert into pilot_tasks(student_id, day, kind, station_id, level, step, why, auto, created_by) values (p_student, p_day, 'path', st, 'review', e.exam_date::text, 'مراجعة للامتحان من نقاط ضعفه أولًا', true, null) on conflict do nothing;
      end if;
      exit;
    end loop;
  end loop; end $$;

create or replace function public.day_fill(p_student bigint, p_class bigint, p_grade int, p_day date) returns void language plpgsql security definer set search_path to 'public' as $$
declare slots int; n int; l int; begin
  perform day_exam_fill(p_student, p_class, p_grade, p_day);
  if day_hot(p_class, p_day) then return; end if;
  slots := day_slots(p_student, p_day);
  for i in 1..8 loop
    select count(*), count(*) filter (where kind = 'path') into n, l from day_groups(p_student, p_day) where auto;
    exit when n >= slots;
    n := n + goal_count(p_student, p_day); l := l + goal_count(p_student, p_day);
    if l <= n - l then if day_add(p_student, p_class, p_grade, p_day, 'lesson') or day_add(p_student, p_class, p_grade, p_day, 'skill') then continue; end if;
    else if day_add(p_student, p_class, p_grade, p_day, 'skill') or day_add(p_student, p_class, p_grade, p_day, 'lesson') then continue; end if; end if;
    exit;
  end loop; end $$;

create or replace function public.day_view_simple(p_student bigint, p_day date) returns table(id bigint, mins integer, shown boolean) language sql stable security definer set search_path to 'public' as $$
  with c as (select day_hot(s.class_id, p_day) hot, day_slots(p_student, p_day) n from students s where s.id = p_student),
    g as (select x.*, count(*) filter (where x.auto) over (order by not x.done, not x.exam, x.day, x.ids[1] rows unbounded preceding) r from day_groups(p_student, p_day) x)
  select t.id, task_mins(t.kind, t.level, t.step), g.done or not g.auto or (case when c.hot then g.exam else g.r <= c.n end) from g cross join c cross join lateral unnest(g.ids) i join pilot_tasks t on t.id = i order by g.r, t.id $$;

do $$ declare d text; n text; begin
  -- درس مادة الامتحان القريب أولًا
  d := pg_get_functiondef('public.day_add(bigint,bigint,int,date,text)'::regprocedure);
  if position('day_exams' in d) = 0 then
    n := replace(d, 'order by (select max(y.day) from pilot_tasks y join path_stations q', 'order by exists (select 1 from day_exams(p_class, p_day) e where e.subject_id = x.subject_id) desc, (select max(y.day) from pilot_tasks y join path_stations q');
    if n = d then raise exception 'day_add'; end if; execute n; end if;
  d := pg_get_functiondef('public.hw_fits(bigint,date,date,integer,bigint)'::regprocedure);
  if position('day_hot' in d) = 0 then
    n := replace(d, 'select not (p_minutes > 20 and p_due - 2 < p_from) and', 'select not (p_minutes > 20 and p_due - 2 < p_from) and not exists (select 1 from hw_days(p_from, p_due, p_minutes) y where day_hot(p_class, y.day)) and');
    if n = d then raise exception 'hw_fits'; end if; execute n; end if;
end $$;
do $$ declare f text; begin foreach f in array array['day_groups(bigint,date)','day_exams(bigint,date)','day_hot(bigint,date)','hw_redo(bigint)','day_exam_fill(bigint,bigint,int,date)'] loop execute 'revoke all on function public.' || f || ' from public, anon, authenticated'; end loop; end $$;
