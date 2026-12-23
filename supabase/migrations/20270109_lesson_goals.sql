-- أهداف الدرس: المعلمة تؤشّر ما شرحته، فينزل للطالب مهاراتٍ ينجزها. الأسئلة تولّدها دالة skills، والجداول للخادم فقط. (مطبّقة قبل 20270108)
create table public.goal_mode (class_id bigint not null references public.classes(id) on delete cascade, unit_id bigint not null references public.path_units(id) on delete cascade, created_at timestamptz not null default now(), primary key (class_id, unit_id));
create table public.goal_class (class_id bigint not null references public.classes(id) on delete cascade, goal text not null, station_id bigint not null references public.path_stations(id) on delete cascade, taught_at timestamptz not null default now(), taught_by uuid, primary key (class_id, goal));
create table public.goal_work (
  id bigint generated always as identity primary key,
  student_id bigint not null references public.students(id) on delete cascade, station_id bigint not null references public.path_stations(id) on delete cascade, goal text not null,
  status text not null default 'open' check (status in ('open','done','stuck')), first_ok boolean not null default true, rounds int not null default 1,
  state jsonb not null default '{}', stuck text[] not null default '{}', created_at timestamptz not null default now(), updated_at timestamptz not null default now(), done_at timestamptz,
  unique (student_id, goal));
create index on public.goal_class(station_id); create index on public.goal_work(station_id); create index on public.goal_mode(unit_id);
alter table public.goal_mode enable row level security; alter table public.goal_class enable row level security; alter table public.goal_work enable row level security;

-- هل للطالب اليوم ورقة مهارات (مفتوحة لم ينجزها، أو أنجز منها اليوم)؟ تأخذ مكان درس واحد
create or replace function public.goal_busy(p_student bigint, p_day date) returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from goal_class g join students s on s.class_id = g.class_id left join goal_work w on w.student_id = s.id and w.goal = g.goal
    where s.id = p_student and g.goal not like 'q%' and (w.id is null or w.status = 'open' or (w.done_at at time zone 'Asia/Hebron')::date = p_day)) $$;
revoke all on function public.goal_busy(bigint, date) from public, anon, authenticated;

do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.day_slots(bigint,date)'::regprocedure);
  if position('goal_busy' in d) = 0 then
    n := replace(d, 'coalesce(l.max_tasks, 4) - ', 'coalesce(l.max_tasks, 4) - (goal_busy(p_student, p_day))::int - ');
    if n = d then raise exception 'day_slots'; end if; execute n; end if;
  d := pg_get_functiondef('public.day_fill(bigint,bigint,integer,date)'::regprocedure);
  if position('goal_busy' in d) = 0 then
    n := replace(d, E'    exit when n >= slots;\n', E'    exit when n >= slots;\n    if goal_busy(p_student, p_day) then n := n + 1; l := l + 1; end if;\n');
    if n = d then raise exception 'day_fill'; end if; execute n; end if;
  d := pg_get_functiondef('public.day_add(bigint,bigint,integer,date,text)'::regprocedure);
  if position('goal_mode' in d) = 0 then
    n := replace(d, 'where x.grade_level = p_grade and exists', 'where x.grade_level = p_grade and not exists (select 1 from goal_mode m where m.class_id = p_class and m.unit_id = x.id) and exists');
    if n = d then raise exception 'day_add'; end if; execute n; end if;
end $$;

-- رياضيات السابع التجريبي وحدها. مهام الرياضيات القديمة غير المنجزة تتوقف (لا يُحذف شيء)
insert into public.goal_mode(class_id, unit_id) values (12, 1);
update public.pilot_tasks z set active = false from public.students s, public.path_stations x
  where s.id = z.student_id and s.class_id = 12 and x.id = z.station_id and x.unit_id = 1 and z.auto and z.active and z.ticked_at is null
    and not exists (select 1 from public.path_sessions p where p.student_id = z.student_id and p.station_id = z.station_id and p.level = z.level and p.status = 'done');
