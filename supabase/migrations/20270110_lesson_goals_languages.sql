-- أهداف الدروس للعربي والإنجليزي: كل مادة لها مهارات مفتوحة تأخذ مكان مهمة واحدة، ويبقى للمهارات العلاجية مكان واحد على الأقل. (مطبّقة قبل 20270108)
create or replace function public.goal_count(p_student bigint, p_day date) returns int language sql stable security definer set search_path to 'public' as $$
  select count(distinct x.unit_id)::int from goal_class g join students s on s.class_id = g.class_id join path_stations x on x.id = g.station_id left join goal_work w on w.student_id = s.id and w.goal = g.goal
    where s.id = p_student and g.goal not like 'q%' and (w.id is null or w.status = 'open' or (w.done_at at time zone 'Asia/Hebron')::date = p_day) $$;
revoke all on function public.goal_count(bigint, date) from public, anon, authenticated;
do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.day_slots(bigint,date)'::regprocedure);
  if position('goal_count' in d) = 0 then
    n := replace(d, '(goal_busy(p_student, p_day))::int', 'goal_count(p_student, p_day)');
    if n = d then raise exception 'day_slots'; end if; execute n; end if;
  d := pg_get_functiondef('public.day_fill(bigint,bigint,integer,date)'::regprocedure);
  if position('goal_count' in d) = 0 then
    n := replace(d, 'if goal_busy(p_student, p_day) then n := n + 1; l := l + 1; end if;', 'n := n + goal_count(p_student, p_day); l := l + goal_count(p_student, p_day);');
    if n = d then raise exception 'day_fill'; end if; execute n; end if;
end $$;
insert into public.goal_mode(class_id, unit_id) values (12, 2), (12, 3) on conflict do nothing;
update public.pilot_tasks z set active = false from public.students s, public.path_stations x
  where s.id = z.student_id and s.class_id = 12 and x.id = z.station_id and x.unit_id in (2, 3) and z.auto and z.active and z.ticked_at is null
    and not exists (select 1 from public.path_sessions p where p.student_id = z.student_id and p.station_id = z.station_id and p.level = z.level and p.status = 'done');
