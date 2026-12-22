-- الصف يمشي معًا والعمق مختلف: موعد لكل محطة، حد كافٍ للمتعثّر، وإثراء للمتميّز. والأخطاء تُوزَّع: يعيدها النظام، أو للمعلمة، أو للإدارة.
alter table public.pilot_students add column per_day int not null default 2 check (per_day between 1 and 4);
alter table public.path_items drop constraint path_items_level_check, add constraint path_items_level_check check (level in ('easy','medium','hard','quiz','twin','exam','champ'));
create table public.path_explained (
  student_id bigint not null references public.students(id) on delete cascade,
  station_id bigint not null references public.path_stations(id) on delete cascade,
  concept text not null, explained_at timestamptz not null default now(), explained_by uuid default auth.uid(),
  primary key (student_id, station_id, concept)
);
create index on public.path_explained(station_id);
alter table public.path_explained enable row level security;
revoke all on public.path_explained from anon;
create policy path_explained_read on public.path_explained for select to authenticated using (public.path_can_see(student_id, station_id));

-- كل فكرة أخطأ فيها الطالب: fixed زلّة صحّحها، retry يعيدها النظام، check شُرحت وتُعاد للتأكد، teacher تكررت رغم الإعادة
create function public.path_errors(p_students bigint[]) returns table (student_id bigint, station_id bigint, concept text, wrong int, rounds int, state text, qs jsonb, last_at timestamptz)
language sql stable security definer set search_path = public as $$
  with a as (
    select s.student_id sid, i.station_id st, i.concept c, s.id ses, s.done_at at, (s.answers->(i.id::text)->>'ok')::boolean ok, i.id = any(s.twin_ids) tw, i.body b, i.kind k, s.answers->(i.id::text)->'v' v, e.explained_at ex
    from path_sessions s join path_items i on i.id = any(s.item_ids || s.twin_ids) and s.answers ? (i.id::text)
    left join path_explained e on e.student_id = s.student_id and e.station_id = i.station_id and e.concept = i.concept
    where s.student_id = any(p_students) and s.status = 'done' and i.concept is not null
      and (coalesce(auth.role(),'') = 'service_role' or path_can_see(s.student_id, i.station_id))
  ), r as (
    select sid, st, c, ses, max(at) at, max(ex) ex, count(*) filter (where not ok) w,
      count(*) filter (where not ok and not tw) = 0 or (count(*) filter (where not ok and not tw) <= count(*) filter (where ok and tw) and count(*) filter (where not ok and tw) = 0) clean
    from a group by sid, st, c, ses
  ), g as (
    select sid, st, c, sum(w)::int w, count(*) filter (where w > 0)::int n, max(ex) ex, max(at) filter (where w > 0) lw, max(at) la,
      coalesce(sum(w) filter (where ex is null or at > ex), 0) wx, count(*) filter (where w > 0 and (ex is null or at > ex)) nx, (array_agg(clean order by ses desc))[1] lc
    from r group by sid, st, c
  )
  select sid, st, c, w, n,
    case when ex is not null and la <= ex then 'check' when lc then 'fixed' when nx >= 2 and wx >= 3 then 'teacher' when ex is not null then 'check' else 'retry' end,
    (select jsonb_agg(z.o) from (select jsonb_build_object('q', a.b->>'q', 'given', case when a.k = 'choice' then a.b->'options'->>(a.v#>>'{}')::int when a.k = 'tf' then a.v#>>'{}' end, 'right', case when a.k = 'choice' then a.b->'options'->>(a.b->>'answer')::int when a.k = 'tf' then a.b->>'answer' end) o
       from a where a.sid = g.sid and a.st = g.st and a.c = g.c and not a.ok order by a.ses desc limit 4) z), lw
  from g where w > 0 $$;

create function public.path_explain(p_student bigint, p_station bigint, p_concept text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not path_can_see(p_student, p_station) then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  if not exists (select 1 from path_items where station_id = p_station and concept = p_concept) then raise exception 'فكرة غير معروفة.'; end if;
  insert into path_explained(student_id, station_id, concept) values (p_student, p_station, p_concept) on conflict (student_id, station_id, concept) do update set explained_at = now(), explained_by = auth.uid();
end $$;

-- سؤال أخطأ فيه معظم من أجابه: قد تكون المشكلة في السؤال نفسه (للإدارة)
create function public.path_bad_items() returns table (id bigint, station_id bigint, level text, q text, answered int, wrong int) language plpgsql stable security definer set search_path = public as $$
begin
  if not pilot_ok() then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  return query select i.id, i.station_id, i.level, i.body->>'q', count(*)::int, count(*) filter (where not f.ok)::int from (
      select distinct on (s.student_id, k.key) s.student_id, k.key::bigint iid, (k.value->>'ok')::boolean ok from path_sessions s, jsonb_each(s.answers) k where s.status = 'done' order by s.student_id, k.key, s.id) f
    join path_items i on i.id = f.iid where i.status = 'approved' group by i.id having count(*) >= 3 and count(*) filter (where not f.ok) >= 0.7 * count(*) order by 6 desc limit 20;
end $$;

-- المستوى من آخر ٤ جولات، مع مراعاة صعوبة الجولة حتى لا ينزل المتميّز بسبب التحدي
create or replace function public.pilot_tier(p_student bigint) returns text language sql stable security definer set search_path = public as $$
  select coalesce((select tier from pilot_students where student_id = p_student),
    (select case when count(*) >= 2 and avg(p) >= 0.87 then 'challenge' when count(*) >= 1 and avg(p) < 0.68 then 'support' else 'core' end from (
      select p from (
        select least(1, correct::numeric/nullif(total,0) + case level when 'champ' then 0.25 when 'hard' then 0.15 when 'medium' then 0.05 when 'easy' then -0.05 else 0 end) p, coalesce(done_at, created_at) t from path_sessions where student_id = p_student and status = 'done' and level <> 'support'
        union all select correct::numeric/nullif(total,0), created_at from mm_sessions where student_id = p_student and status = 'done' and total > 0
        union all select correct::numeric/nullif(total,0), created_at from lit_sessions where student_id = p_student and total > 0
      ) a where p is not null order by t desc limit 4) z)) $$;

-- الخطوة التالية في وحدة: داخل المحطة الحالية حسب المستوى، والمحطة الجديدة في موعدها فقط، وحتى يحين الموعد إثراء أو مراجعة
create or replace function public.pilot_next(p_student bigint, p_unit bigint, out o_station bigint, out o_level text, out o_why text)
language plpgsql security definer set search_path = public as $$
declare s record; pr path_progress; l path_sessions; z path_sessions; t text := pilot_tier(p_student); d date := (now() at time zone 'Asia/Hebron')::date;
  cls bigint; st jsonb; fx timestamptz; hf int; sf int; af int; prev timestamptz; cur bigint; e record; k text;
begin
  select class_id into cls from students where id = p_student;
  for s in select x.id, x.title, x.aloud, x.learn_ok, x.passage, c.levels raw, pl.day_from, array(select y from unnest(c.levels) y where y not in ('learn','aloud')
               and (select count(*) from path_items i where i.station_id = x.id and i.level = y and i.status = 'approved') >= case when y = 'quiz' then 3 else 5 end) lv
           from path_stations x join path_class c on c.station_id = x.id and c.class_id = cls left join path_plan pl on pl.station_id = x.id and pl.class_id = cls
           where x.unit_id = p_unit and cardinality(c.levels) > 0 order by x.sort loop
    o_station := s.id; pr := null; l := null; z := null;
    select * into pr from path_progress where student_id = p_student and station_id = s.id;
    st := coalesce(pr.stars, '{}');
    if not coalesce(pr.learned, false) and not exists (select 1 from path_sessions x where x.student_id = p_student and x.station_id = s.id and x.status = 'done') then
      -- لا يسبق أحد الصف: موعد الخطة، أو أسبوع بين المحطة والتي تليها إن لم توضع خطة
      if s.day_from > d or (s.day_from is null and prev is not null and (prev at time zone 'Asia/Hebron')::date > d - 7) then exit; end if;
      if 'learn' = any(s.raw) and s.learn_ok then o_level := 'learn'; o_why := 'محطة جديدة: يبدأ بفهم الفكرة'; return; end if;
    end if;
    prev := coalesce(pr.learned_at, (select min(created_at) from path_sessions x where x.student_id = p_student and x.station_id = s.id)); cur := s.id;
    select max(fixed_at), count(*) filter (where fixed_at is null) into fx, hf from pilot_issues where student_id = p_student and station_id = s.id and source = 'help';
    if hf > 0 then continue; end if; -- بانتظار شرح المعلمة، ونكمل
    select * into z from path_sessions x where x.student_id = p_student and x.station_id = s.id and x.level = 'quiz' and x.status = 'done' limit 1;
    if z.id is not null then
      if z.correct < 0.6 * z.total then
        if fx is null or fx < z.done_at then
          insert into pilot_issues(student_id, source, station_id, body, place) values (p_student, 'help', s.id, 'لم يبلغ الحد الكافي في كويز المحطة. يحتاج إلى شرح من المعلمة، ثم اضغط «تم الحل» ليأخذ جولة تأكد.', s.title); continue;
        elsif not exists (select 1 from path_sessions x where x.student_id = p_student and x.station_id = s.id and x.level = 'support' and x.status = 'done' and x.done_at > fx)
        then o_level := 'support'; o_why := 'شرحت له المعلمة بعد الكويز: جولة للتأكد'; return; end if;
      end if;
      continue;
    end if;
    select * into l from path_sessions x where x.student_id = p_student and x.station_id = s.id and x.status = 'done' and x.level in ('easy','medium','hard','support') order by x.id desc limit 1;
    if l.id is null then
      k := case when t = 'challenge' and 'medium' = any(s.lv) then 'medium' else 'easy' end;
      if k = any(s.lv) then o_level := k; o_why := case k when 'medium' then 'أداؤه قوي: يبدأ من المتوسط' else 'أول جولة في المحطة' end; return; end if;
      continue;
    end if;
    if 'aloud' = any(s.raw) and s.aloud is not null and not exists (select 1 from path_aloud a where a.student_id = p_student and a.station_id = s.id and a.status in ('sent','ok'))
      and not exists (select 1 from pilot_tasks y where y.student_id = p_student and y.station_id = s.id and y.level = 'aloud' and y.active)
    then o_level := 'aloud'; o_why := 'قراءة النص بصوته ضمن الوقت'; return; end if;
    k := null;
    if coalesce(l.stars, 0) = 0 and l.level = 'hard' then
      if coalesce((st->>'medium')::int, 0) = 0 and 'medium' = any(s.lv) then k := 'medium'; o_why := 'التحدي مبكر عليه: يثبّت المتوسط أولًا';
      elsif t = 'challenge' and (select count(*) from path_sessions x where x.student_id = p_student and x.station_id = s.id and x.level = 'hard' and x.status = 'done') < 2 then k := 'hard'; o_why := 'محاولة ثانية للتحدي بأسئلة أخرى'; end if;
    elsif coalesce(l.stars, 0) = 0 then
      select count(*) filter (where x.level = 'support'), count(*) into sf, af from path_sessions x where x.student_id = p_student and x.station_id = s.id and x.level in ('easy','medium','support') and x.status = 'done' and coalesce(x.stars,0) = 0 and x.done_at > coalesce(fx, '-infinity');
      if sf >= 2 or af >= 4 then
        insert into pilot_issues(student_id, source, station_id, body, place) values (p_student, 'help', s.id, 'تكرر التعثّر رغم جولات الدعم. يحتاج إلى شرح قصير من المعلمة، ثم اضغط «تم الحل» ليعود إلى المحطة.', s.title); continue;
      end if;
      k := 'support'; o_why := case when l.done_at < fx then 'شرحت له المعلمة: جولة دعم للتأكد' when l.level = 'support' then 'جولة دعم ثانية على ما أخطأ فيه' else 'جولة دعم قصيرة على الأفكار التي أخطأ فيها' end;
    elsif coalesce((st->>'medium')::int, 0) = 0 and coalesce((st->>'hard')::int, 0) = 0 and 'medium' = any(s.lv) then
      if coalesce((st->>'easy')::int, 0) = 0 and l.level = 'support' and 'easy' = any(s.lv) then k := 'easy'; o_why := 'نجح في جولة الدعم: يعود إلى السهل'; else k := 'medium'; o_why := 'نجح: يصعد إلى المتوسط'; end if;
    elsif (t = 'challenge' or (t = 'core' and coalesce((st->>'medium')::int, 0) >= 2)) and coalesce((st->>'hard')::int, 0) = 0 and 'hard' = any(s.lv) and (select count(*) from path_sessions x where x.student_id = p_student and x.station_id = s.id and x.level = 'hard' and x.status = 'done') < 2 then k := 'hard'; o_why := 'أتقن المتوسط: إلى التحدي';
    elsif t = 'challenge' and (select count(*) from path_items i where i.station_id = s.id and i.level = 'champ' and i.status = 'approved') >= 5 and not exists (select 1 from path_sessions x where x.student_id = p_student and x.station_id = s.id and x.level = 'champ' and x.status = 'done')
    then k := 'champ'; o_why := 'متميّز في المحطة: أسئلة أعمق من المحطة نفسها'; end if;
    if k is not null then o_level := k; return; end if;
    if 'quiz' = any(s.lv) then o_level := 'quiz'; o_why := case when coalesce((st->>'hard')::int, 0) = 0 then 'بلغ الحد الكافي (سهل ومتوسط): كويز المحطة' else 'أنهى مستويات المحطة: الكويز' end; return; end if;
  end loop;
  o_station := null; o_level := null; o_why := null;
  if cur is null then return; end if;
  -- أنهى ما عليه قبل موعد المحطة التالية
  if t = 'challenge' then
    if (select count(*) from path_items i join path_stations x on x.id = i.station_id join path_stations c on c.id = cur
        where i.status = 'approved' and i.level in ('champ','hard') and x.unit_id = p_unit and (x.id = cur or (x.sort < c.sort and x.passage is null and c.passage is null))
          and not exists (select 1 from path_sessions q where q.student_id = p_student and i.id = any(q.item_ids))) >= 5
    then o_station := cur; o_level := 'champ'; o_why := 'أنهى المطلوب قبل الموعد: أسئلة أصعب في المحطة نفسها، دون أن يسبق الصف'; end if;
    return;
  end if;
  for e in select x.station_id, count(*) n from path_errors(array[p_student]) x join path_stations p on p.id = x.station_id where p.unit_id = p_unit and x.state in ('retry','check') and x.last_at < now() - interval '2 days'
    and not exists (select 1 from path_sessions q where q.student_id = p_student and q.station_id = x.station_id and q.level = 'support' and q.created_at > now() - interval '2 days') group by 1 order by 2 desc limit 1 loop
    o_station := e.station_id; o_level := 'support'; o_why := 'مراجعة أفكار أخطأ فيها سابقًا، قبل المحطة التالية';
  end loop;
end $$;

-- مهام اليوم: عدد ثابت من مواد مختلفة، ولا تتكدّس (ما لم يُنجز يأخذ مكانه)
create or replace function public.pilot_fill(p_student bigint) returns void language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Hebron')::date; ps pilot_students; g int; cls bigint; room int; t text; u record; n record; k text;
begin
  if not pilot_ok() then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  select * into ps from pilot_students where student_id = p_student and active and auto for update;
  if ps.student_id is null or extract(dow from d) in (0, 5) then return; end if; -- الأحد والجمعة عطلة
  select ps.per_day - count(*) into room from pilot_state(array[p_student], d - 21, d) x where x.kind <> 'homework' and coalesce(x.level, '') <> 'learn' and (x.day = d or x.done_at is null);
  if room <= 0 then return; end if;
  t := pilot_tier(p_student);
  select c.grade_level, c.id into g, cls from students s join classes c on c.id = s.class_id where s.id = p_student;
  for u in select x.id from path_units x where x.grade_level = g and exists (select 1 from path_stations s join path_class c on c.station_id = s.id and c.class_id = cls and cardinality(c.levels) > 0 where s.unit_id = x.id)
             and not exists (select 1 from pilot_state(array[p_student], d - 21, d) y join path_stations s on s.id = y.station_id where s.unit_id = x.id and (y.day = d or y.done_at is null))
           order by (select max(y.id) from pilot_tasks y join path_stations s on s.id = y.station_id where y.student_id = p_student and s.unit_id = x.id and y.active) nulls first, x.sort loop
    exit when room <= 0;
    select * into n from pilot_next(p_student, u.id);
    if n.o_level is null then continue; end if;
    insert into pilot_tasks(student_id, day, kind, station_id, level, why, auto, created_by) values (p_student, d, 'path', n.o_station, n.o_level, n.o_why, true, null);
    if n.o_level = 'learn' then
      k := case when t = 'challenge' then 'medium' else 'easy' end;
      if exists (select 1 from path_class where class_id = cls and station_id = n.o_station and k = any(levels)) then
        insert into pilot_tasks(student_id, day, kind, station_id, level, why, auto, created_by) values (p_student, d, 'path', n.o_station, k, case k when 'medium' then 'أداؤه قوي: يبدأ من المتوسط' else 'أول جولة في المحطة' end, true, null);
      end if;
    end if;
    room := room - 1;
  end loop;
  for u in select x.k from (values ('mental', 1), ('lit', 2)) x(k, o) where not exists (select 1 from pilot_state(array[p_student], d - 21, d) y where y.kind = x.k and (y.day = d or y.done_at is null))
           order by (select max(y.id) from pilot_tasks y where y.student_id = p_student and y.kind = x.k and y.active) nulls first, x.o loop
    exit when room <= 0;
    insert into pilot_tasks(student_id, day, kind, why, auto, created_by) values (p_student, d, u.k, case when exists (select 1 from path_units where grade_level = g) then 'أنهى مسارات اليوم: تدريب يومي' else 'تدريب اليوم، والمستوى يتكيّف داخله' end, true, null);
    room := room - 1;
  end loop;
end $$;

do $$ declare f text; begin
  foreach f in array array['path_errors(bigint[])','path_explain(bigint,bigint,text)','path_bad_items()'] loop
    execute format('revoke execute on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated, service_role', f); end loop; end $$;
