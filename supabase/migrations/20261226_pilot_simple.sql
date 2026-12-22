-- درس من ثلاث خطوات (افهم، تدرّب، أثبت) بجولتي تدريب على الأكثر، ومستوى لكل مادة وحدها، وسجل لتغيّر المستوى، وصندوق للمعلمة.
create table public.pilot_levels (
  id bigint generated always as identity primary key,
  student_id bigint not null references public.students(id) on delete cascade,
  unit_id bigint references public.path_units(id) on delete cascade,
  tier text not null, prev text, created_at timestamptz not null default now()
);
create index on public.pilot_levels(student_id, unit_id);
create index on public.pilot_levels(unit_id);
alter table public.pilot_levels enable row level security;
revoke all on public.pilot_levels from anon;
create policy pilot_levels_r on public.pilot_levels for select to authenticated using ((select public.is_manager()));

-- مستوى الطالب في مادة (وحدة)، أو في التدريب العام إن لم توجد وحدة. الصعود والنزول بهامش، فلا يتقلّب من جولة واحدة
create function public.pilot_level(p_student bigint, p_unit bigint, out o_tier text, out o_n int) language sql stable security definer set search_path = public as $$
  with prev as (select (select l.tier from pilot_levels l where l.student_id = p_student and l.unit_id is not distinct from p_unit order by l.id desc limit 1) t),
  z as (select avg(p) m, count(*)::int n from (
    select p from (
      select least(1, s.correct::numeric/nullif(s.total,0) + case s.level when 'champ' then 0.25 when 'hard' then 0.15 when 'medium' then 0.05 when 'easy' then -0.05 else 0 end) p, coalesce(s.done_at, s.created_at) t
        from path_sessions s join path_stations x on x.id = s.station_id where x.unit_id = p_unit and s.student_id = p_student and s.status = 'done' and s.level <> 'support'
      union all select correct::numeric/nullif(total,0), created_at from mm_sessions where p_unit is null and student_id = p_student and status = 'done' and total > 0
      union all select correct::numeric/nullif(total,0), created_at from lit_sessions where p_unit is null and student_id = p_student and total > 0
    ) a where p is not null order by t desc limit 5) y)
  select coalesce((select tier from pilot_students where student_id = p_student), case
    when n = 0 then 'core'
    when prev.t = 'challenge' then case when m >= 0.8 then 'challenge' when m < 0.65 then 'support' else 'core' end
    when prev.t = 'support' then case when m >= 0.76 then 'core' else 'support' end
    when n >= 2 and m >= 0.9 then 'challenge' when m < 0.65 then 'support' else 'core' end), n from z, prev $$;

drop function public.pilot_tiers(bigint[]);
create function public.pilot_tiers(p_students bigint[]) returns table (student_id bigint, unit_id bigint, tier text, rounds int) language plpgsql stable security definer set search_path = public as $$
begin
  if not pilot_ok() then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  return query select s.id, u.id, l.o_tier, l.o_n from students s join classes c on c.id = s.class_id
    left join path_units u on u.grade_level = c.grade_level and exists (select 1 from path_stations x join path_class k on k.station_id = x.id and k.class_id = c.id and cardinality(k.levels) > 0 where x.unit_id = u.id)
    cross join lateral pilot_level(s.id, u.id) l where s.id = any(p_students) order by s.id, u.sort;
end $$;
create function public.pilot_log(p_student bigint) returns void language plpgsql security definer set search_path = public as $$
declare r record; old text; begin
  for r in select * from pilot_tiers(array[p_student]) where rounds > 0 loop
    select l.tier into old from pilot_levels l where l.student_id = p_student and l.unit_id is not distinct from r.unit_id order by l.id desc limit 1;
    if old is distinct from r.tier then insert into pilot_levels(student_id, unit_id, tier, prev) values (p_student, r.unit_id, r.tier, old); end if;
  end loop; end $$;

do $m$ declare f text; g text; a int; b int; begin
  f := pg_get_functiondef('public.pilot_next(bigint,bigint)'::regprocedure);
  g := replace(f, 't text := pilot_tier(p_student);', 't text := (pilot_level(p_student, p_unit)).o_tier;');
  -- إخفاق في التحدي لا يُعاد: إلى الكويز إن أتقن المتوسط
  a := position('      elsif t = ''challenge'' and (select count(*)' in g); b := position('o_why := ''محاولة ثانية للتحدي بأسئلة أخرى''; end if;' in g);
  if a = 0 or b < a then raise exception 'next 1'; end if;
  g := left(g, a - 1) || '      ' || substr(g, b + length('o_why := ''محاولة ثانية للتحدي بأسئلة أخرى''; '));
  -- جولتا تدريب على الأكثر: التحدي لمن بدأ من المتوسط، ثم الكويز. والأسئلة الأعمق تبقى لما قبل موعد المحطة التالية
  a := position('    elsif (t = ''challenge'' or (t = ''core''' in g); b := position('    if k is not null then o_level := k; return; end if;' in g);
  if a = 0 or b < a then raise exception 'next 2'; end if;
  g := left(g, a - 1) || $x$    elsif t = 'challenge' and coalesce((st->>'easy')::int, 0) = 0 and 'hard' = any(s.lv) and not exists (select 1 from path_sessions x where x.student_id = p_student and x.station_id = s.id and x.level = 'hard' and x.status = 'done') then k := 'hard'; o_why := 'أتقن المتوسط: أسئلة تحدٍّ';
    end if;
$x$ || substr(g, b);
  a := position('o_why := case when coalesce((st->>''hard'')::int, 0) = 0 then' in g); b := position('أنهى مستويات المحطة: الكويز'' end;' in g);
  if a = 0 or b < a then raise exception 'next 3'; end if;
  g := left(g, a - 1) || 'o_why := ''أنهى التدريب: يثبت فهمه'';' || substr(g, b + length('أنهى مستويات المحطة: الكويز'' end;'));
  a := position('  for e in select x.station_id, count(*) n from path_errors' in g);
  if a = 0 then raise exception 'next 4'; end if;
  g := left(g, a - 1) || $x$  if t = 'core' and exists (select 1 from path_progress y where y.student_id = p_student and y.station_id = cur and coalesce((y.stars->>'medium')::int, 0) >= 2)
    and exists (select 1 from path_class y where y.class_id = cls and y.station_id = cur and 'hard' = any(y.levels)) and (select count(*) from path_items i where i.station_id = cur and i.level = 'hard' and i.status = 'approved') >= 5
    and not exists (select 1 from path_sessions y where y.student_id = p_student and y.station_id = cur and y.level = 'hard' and y.status = 'done')
  then o_station := cur; o_level := 'hard'; o_why := 'أتقن الدرس قبل موعد التالي: أسئلة تحدٍّ'; return; end if;
$x$ || substr(g, a);
  execute g;

  f := pg_get_functiondef('public.pilot_fill(bigint)'::regprocedure);
  g := replace(f, '  t := pilot_tier(p_student);', '');
  g := replace(g, 'case when t = ''challenge'' then', 'case when (pilot_level(p_student, u.id)).o_tier = ''challenge'' then');
  g := replace(g, '  select * into ps from pilot_students', '  perform pilot_log(p_student);
  select * into ps from pilot_students');
  if g like '%pilot_tier(%' or g not like '%pilot_log%' or g not like '%pilot_level(p_student, u.id)%' then raise exception 'fill'; end if;
  execute g;

  f := pg_get_functiondef('public.path_errors(bigint[])'::regprocedure);
  g := replace(f, 'jsonb_build_object(''q'', a.b->>''q'',', 'jsonb_build_object(''q'', a.b->>''q'', ''explain'', nullif(a.b->>''explain'', ''''),');
  if g = f then raise exception 'errors'; end if;
  execute g;
end $m$;
drop function public.pilot_tier(bigint);

-- صندوق المعلمة: أفكار تكرر فيها الخطأ، وطلاب لم يبلغوا الحد الكافي، وتسجيلات تنتظر التصحيح
create function public.path_inbox() returns table (kind text, ref bigint, student_id bigint, student text, class text, station_id bigint, station text, concept text, wrong int, rounds int, qs jsonb, body text, at timestamptz)
language sql stable security definer set search_path = public as $$
  with ids as (select array(select distinct s.student_id from path_sessions s join students t on t.id = s.student_id and t.status = 'active' where s.status = 'done' and path_can_see(s.student_id, s.station_id)) a),
  z as (
    select 'concept' k, null::bigint r, e.student_id s, e.station_id st, e.concept c, e.wrong w, e.rounds n, e.qs q, null::text b, e.last_at t from ids, path_errors(ids.a) e where e.state = 'teacher'
    union all select 'help', i.id, i.student_id, i.station_id, null, null, null, null, i.body, i.created_at from pilot_issues i where i.source = 'help' and i.fixed_at is null and path_can_see(i.student_id, i.station_id)
    union all select 'aloud', a.id, a.student_id, a.station_id, null, null, null, null, null, a.sent_at from path_aloud a where a.status = 'sent' and path_can_see(a.student_id, a.station_id))
  select z.k, z.r, z.s, t.full_name, c.name, z.st, x.title, z.c, z.w, z.n, z.q, z.b, z.t from z join students t on t.id = z.s left join classes c on c.id = t.class_id join path_stations x on x.id = z.st order by z.t $$;
create function public.path_help_done(p_issue bigint) returns void language plpgsql security definer set search_path = public as $$
begin
  update pilot_issues set fixed_at = now() where id = p_issue and source = 'help' and fixed_at is null and path_can_see(student_id, station_id);
  if not found then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
end $$;

do $$ declare f text; begin
  foreach f in array array['pilot_level(bigint,bigint)','pilot_log(bigint)'] loop execute format('revoke execute on function public.%s from public, anon, authenticated', f); end loop;
  foreach f in array array['pilot_tiers(bigint[])','path_inbox()','path_help_done(bigint)'] loop
    execute format('revoke execute on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated, service_role', f); end loop; end $$;
