-- الخطة تسلسل لا مواعيد: المعلمة تضع صحًّا على «شرحت الدرس» فينفتح للطلاب، ثم التسجيل والكويز حين تراهم جاهزين.
alter table public.path_class
  add column taught_at timestamptz, add column aloud_at timestamptz, add column quiz_at timestamptz,
  add column seq boolean not null default false; -- فُتح من التسلسل، فالتراجع يغلقه. وما كان مفتوحًا قبله يبقى مفتوحًا

create function public.path_step(p_class bigint, p_station bigint, p_step text, p_on boolean) returns void language plpgsql security definer set search_path = public as $$
declare c path_class; s path_stations; lv text[]; p bigint; n bigint; d date := (now() at time zone 'Asia/Hebron')::date;
begin
  if not path_can_open(p_class, p_station) then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  if p_step not in ('taught','aloud','quiz') then raise exception 'خطوة غير معروفة.'; end if;
  select * into s from path_stations where id = p_station;
  insert into path_class(class_id, station_id, levels, free) values (p_class, p_station, '{}', true) on conflict do nothing;
  select * into c from path_class where class_id = p_class and station_id = p_station for update;
  if p_step = 'taught' then
    if p_on then
      select x.id into p from path_stations x where x.unit_id = s.unit_id and x.sort < s.sort order by x.sort desc limit 1;
      if p is not null and not exists (select 1 from path_class y where y.class_id = p_class and y.station_id = p and y.taught_at is not null) then raise exception 'ابدأ بالدرس الذي قبله في التسلسل.'; end if;
    else
      if exists (select 1 from path_class y join path_stations x on x.id = y.station_id where y.class_id = p_class and x.unit_id = s.unit_id and x.sort > s.sort and y.taught_at is not null) then raise exception 'تراجع عن الدرس الذي بعده أولًا.'; end if;
      if c.quiz_at is not null then raise exception 'تراجع عن الكويز أولًا.'; end if;
    end if;
    lv := array['learn','easy','medium','hard'];
    update path_class set seq = case when p_on and cardinality(levels) = 0 then true else seq end where class_id = p_class and station_id = p_station returning * into c;
    update path_class set taught_at = case when p_on then coalesce(taught_at, now()) end, aloud_at = case when p_on then aloud_at end where class_id = p_class and station_id = p_station;
    if not p_on then lv := array_append(lv, 'aloud'); end if;
  else
    if c.taught_at is null then raise exception 'ضع صحًّا على «شرحت الدرس» أولًا.'; end if;
    if p_step = 'aloud' and s.aloud is null then raise exception 'لا تسجيل صوتي في هذا الدرس.'; end if;
    lv := array[p_step];
    update path_class set aloud_at = case when p_step <> 'aloud' then aloud_at when p_on then coalesce(aloud_at, now()) end,
      quiz_at = case when p_step <> 'quiz' then quiz_at when p_on then coalesce(quiz_at, now()) end where class_id = p_class and station_id = p_station;
  end if;
  update path_class set updated_at = now(), updated_by = auth.uid(), levels = case
      when p_on then array(select l from unnest(array['learn','aloud','easy','medium','hard','quiz']) l where l = any(levels || lv))
      when seq then array(select l from unnest(levels) l where l <> all(lv)) else levels end where class_id = p_class and station_id = p_station;
  -- ليصل الجديد اليوم: التدريب العام الذي لم يبدأ يفسح المكان. والتراجع يسحب ما لم يُنجز
  for n in select k.student_id from pilot_students k join students t on t.id = k.student_id where t.class_id = p_class and k.active loop
    update pilot_tasks set active = false where student_id = n and auto and active and ticked_at is null
      and case when p_on then kind in ('mental','lit') and day = d and not exists (select 1 from mm_sessions m where kind = 'mental' and m.student_id = n and m.created_at >= pilot_tasks.created_at) and not exists (select 1 from lit_sessions m where kind = 'lit' and m.student_id = n and m.created_at >= pilot_tasks.created_at)
          else kind = 'path' and station_id = p_station and c.seq and (level = any(lv) or (p_step = 'taught')) and not exists (select 1 from path_sessions m where m.student_id = n and m.station_id = p_station and m.level = pilot_tasks.level and m.status = 'done') end;
  end loop;
end $$;

-- حالة التسلسل لصف في وحدة: ما فُتح، ومن جاهز للكويز، ومن أنهاه
create function public.path_sequence(p_class bigint, p_unit bigint) returns table (station_id bigint, title text, sort int, has_aloud boolean, taught_at timestamptz, aloud_at timestamptz, quiz_at timestamptz, students int, started int, ready int, aloud_done int, quiz_done int, waiting text[])
language sql stable security definer set search_path = public as $$
  select s.id, s.title, s.sort, s.aloud is not null, c.taught_at, c.aloud_at, c.quiz_at, count(t.id)::int, count(*) filter (where z.st)::int, count(*) filter (where z.rd)::int, count(*) filter (where z.al)::int, count(*) filter (where z.qz)::int,
    coalesce(array_agg(t.full_name order by t.full_name) filter (where not case when c.quiz_at is null then z.rd else z.qz end), '{}')
  from path_stations s left join path_class c on c.station_id = s.id and c.class_id = p_class
  left join students t on t.class_id = p_class and t.status = 'active'
  left join lateral (select
      exists (select 1 from path_sessions x where x.student_id = t.id and x.station_id = s.id) or exists (select 1 from path_progress y where y.student_id = t.id and y.station_id = s.id and y.learned) st,
      exists (select 1 from path_progress y where y.student_id = t.id and y.station_id = s.id and (coalesce((y.stars->>'medium')::int, 0) > 0 or coalesce((y.stars->>'hard')::int, 0) > 0)) rd,
      exists (select 1 from path_aloud a where a.student_id = t.id and a.station_id = s.id and a.status in ('sent','ok')) al,
      exists (select 1 from path_sessions x where x.student_id = t.id and x.station_id = s.id and x.level = 'quiz' and x.status = 'done') qz) z on true
  where s.unit_id = p_unit and path_can_open(p_class, s.id) group by s.id, c.class_id, c.station_id order by s.sort $$;

-- الإدارة ترتّب الدروس التي لم يبدأ بها أي صف
create function public.path_move(p_station bigint, p_up boolean) returns void language plpgsql security definer set search_path = public as $$
declare a path_stations; b path_stations; begin
  if not is_manager() then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  select * into a from path_stations where id = p_station for update;
  if p_up then select * into b from path_stations where unit_id = a.unit_id and sort < a.sort order by sort desc limit 1; else select * into b from path_stations where unit_id = a.unit_id and sort > a.sort order by sort limit 1; end if;
  if b.id is null then return; end if;
  if exists (select 1 from path_class where station_id in (a.id, b.id) and taught_at is not null) then raise exception 'بدأ صف بهذا الدرس، فلا يتغيّر مكانه.'; end if;
  update path_stations set sort = case id when a.id then b.sort else a.sort end where id in (a.id, b.id);
end $$;

do $m$ declare f text; g text; a int; b int; begin
  f := pg_get_functiondef('public.pilot_next(bigint,bigint)'::regprocedure);
  g := replace(f, 'c.levels raw, pl.day_from,', 'c.levels raw, c.taught_at,');
  a := position('      if s.day_from > d or' in g); b := position('> d - 7) then exit; end if;' in g);
  if a = 0 or b < a or g not like '%c.taught_at,%' then raise exception 'next'; end if;
  g := left(g, a - 1) || '      if s.taught_at is null then exit; end if; -- لم تشرحه المعلمة بعد' || substr(g, b + length('> d - 7) then exit; end if;'));
  g := replace(g, 'قبل الموعد: أسئلة أصعب في المحطة نفسها، دون أن يسبق الصف', 'قبل الدرس التالي: أسئلة أعمق في الدرس نفسه');
  g := replace(g, 'أتقن الدرس قبل موعد التالي', 'أتقن الدرس قبل التالي');
  execute g;
  f := pg_get_functiondef('public.pilot_fill(bigint)'::regprocedure);
  g := replace(f, 'x where x.kind <> ''homework'' and coalesce(x.level', $x$x where x.kind <> 'homework' and (x.kind = 'path' or not x.auto or not exists (select 1 from students q join classes w on w.id = q.class_id join path_units y on y.grade_level = w.grade_level where q.id = p_student)) and coalesce(x.level$x$);
  a := position('  for u in select x.k from (values' in g);
  if g = f or a = 0 then raise exception 'fill'; end if;
  g := left(g, a - 1) || $x$  -- صف له مسارات ولم يُشرح منها شيء بعد: ننتظر المعلمة
  if exists (select 1 from path_units where grade_level = g) and not exists (select 1 from path_class where class_id = cls and taught_at is not null) then return; end if;
$x$ || substr(g, a);
  execute g;
end $m$;
do $$ declare f text; begin
  foreach f in array array['path_step(bigint,bigint,text,boolean)','path_sequence(bigint,bigint)','path_move(bigint,boolean)'] loop
    execute format('revoke execute on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f); end loop; end $$;

-- السابع التجريبي يبدأ من الصفر: كل درس تفتحه المعلمة
update public.path_class set levels = '{}' where class_id = 12;
update public.pilot_tasks set active = false where kind = 'path' and student_id in (select id from public.students where class_id = 12);
