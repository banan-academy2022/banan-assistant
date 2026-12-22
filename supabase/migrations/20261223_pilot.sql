-- تجربة النظام من الإدارة: طلاب التجربة، مهامهم اليومية، ملاحظاتهم ومشكلاتهم.
-- المحرّك pilot_fill ينزّل مهمة اليوم حسب أداء الطالب: القوي يقفز إلى تحدٍّ أقوى، والمتعثّر يأخذ جولة دعم قصيرة على ما أخطأ فيه.
create table public.pilot_students (
  student_id bigint primary key references public.students(id) on delete cascade,
  active boolean not null default true,
  auto boolean not null default true,                                        -- تنزل مهمته وحدها كل يوم دراسي
  tier text check (tier in ('support','core','challenge')),                  -- null: يحدده النظام من الأداء
  created_at timestamptz not null default now()
);
create table public.pilot_tasks (
  id bigint generated always as identity primary key,
  student_id bigint not null references public.students(id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('path','mental','lit','spelling')),
  station_id bigint references public.path_stations(id) on delete cascade,
  level text check (level in ('learn','aloud','easy','medium','hard','quiz','support','champ')),
  why text, auto boolean not null default false, active boolean not null default true,
  feel text check (feel in ('easy','ok','hard')), feel_at timestamptz,
  created_by uuid default auth.uid(), created_at timestamptz not null default now(),
  check ((kind = 'path') = (station_id is not null and level is not null))
);
create unique index pilot_tasks_one on public.pilot_tasks(student_id, day, kind, coalesce(station_id,0), coalesce(level,''), auto) where active and kind = 'path';
create index on public.pilot_tasks(student_id, day);
create index on public.pilot_tasks(station_id);
create table public.pilot_issues (
  id bigint generated always as identity primary key,
  student_id bigint references public.students(id) on delete cascade,
  source text not null check (source in ('student','auto','help','admin')),   -- help: يحتاج شرحًا من المعلمة
  station_id bigint references public.path_stations(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 600), place text,
  fixed_at timestamptz, created_at timestamptz not null default now()
);
create index on public.pilot_issues(student_id, created_at);
create index on public.pilot_issues(station_id);
do $$ declare t text; begin
  foreach t in array array['pilot_students','pilot_tasks','pilot_issues'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.is_manager()))', t||'_r', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.is_manager()))', t||'_i', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.is_manager())) with check ((select public.is_manager()))', t||'_u', t);
  end loop; end $$;

-- متى فُهمت البطاقات أول مرة (updated_at يتغيّر مع النجوم)
alter table public.path_progress add column learned_at timestamptz;
update public.path_progress set learned_at = updated_at where learned;
create function public.path_learned_at() returns trigger language plpgsql set search_path = public as $$
begin if new.learned and new.learned_at is null then new.learned_at := now(); end if; return new; end $$;
create trigger path_learned_at before insert or update on public.path_progress for each row execute function public.path_learned_at();

create function public.pilot_ok() returns boolean language sql stable security definer set search_path = public as
$$ select coalesce(auth.role(),'') = 'service_role' or public.is_manager() $$;

-- المسار الحالي للطالب من آخر ٣ جولات، إلا إذا ثبّتته الإدارة
create function public.pilot_tier(p_student bigint) returns text language sql stable security definer set search_path = public as $$
  select coalesce((select tier from pilot_students where student_id = p_student),
    (select case when count(*) >= 2 and avg(p) >= 0.87 then 'challenge' when count(*) >= 1 and avg(p) < 0.7 then 'support' else 'core' end from (
      select p from (
        select correct::numeric/nullif(total,0) p, coalesce(done_at, created_at) t from path_sessions where student_id = p_student and status = 'done' and level <> 'support'
        union all select correct::numeric/nullif(total,0), created_at from mm_sessions where student_id = p_student and status = 'done' and total > 0
        union all select correct::numeric/nullif(total,0), created_at from lit_sessions where student_id = p_student and total > 0
      ) a where p is not null order by t desc limit 3) z)) $$;

-- حالة المهام: أُنجزت متى، وكم أصاب، وبكم وقت، وما الأفكار التي أخطأ فيها
create function public.pilot_state(p_students bigint[], p_from date, p_to date) returns table (
  id bigint, student_id bigint, day date, kind text, station_id bigint, level text, why text, auto boolean, feel text,
  done_at timestamptz, correct int, total int, stars int, secs int, tries int, late boolean, wrong jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if not pilot_ok() then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  return query
  with t as (select k.*, greatest(k.day::timestamp at time zone 'Asia/Hebron', case when k.auto then k.created_at else k.day::timestamp at time zone 'Asia/Hebron' end) since
             from pilot_tasks k where k.active and k.student_id = any(p_students) and k.day between p_from and p_to)
  select t.id, t.student_id, t.day, t.kind, t.station_id, t.level, t.why, t.auto, t.feel, d.at, d.c, d.n, d.s, d.sec, d.tr,
         coalesce((d.at at time zone 'Asia/Hebron')::date, (now() at time zone 'Asia/Hebron')::date) > t.day, coalesce(d.w, '[]')
  from t cross join lateral (
    select p.learned_at at, null::int c, null::int n, null::int s, null::int sec, 1 tr, null::jsonb w from path_progress p where t.level = 'learn' and p.student_id = t.student_id and p.station_id = t.station_id
    union all
    select a.sent_at, null, null, null, a.secs, a.tries, null from path_aloud a where t.level = 'aloud' and a.student_id = t.student_id and a.station_id = t.station_id and a.status in ('sent','ok')
    union all
    (select s.done_at, s.correct, s.total, s.stars, least(extract(epoch from s.done_at - s.created_at), 86400)::int,
       (select count(*)::int from path_sessions x where x.student_id = t.student_id and x.station_id = t.station_id and x.level = t.level and x.created_at >= t.since),
       (select jsonb_agg(jsonb_build_object('c', i.concept, 'q', i.body->>'q')) from path_items i where i.id = any(s.item_ids) and s.answers->(i.id::text)->>'ok' = 'false')
     from path_sessions s where t.kind = 'path' and t.level not in ('learn','aloud') and s.student_id = t.student_id and s.station_id = t.station_id and s.level = t.level and s.status = 'done'
       and (t.level = 'quiz' or s.created_at >= t.since) order by s.id limit 1)
    union all
    (select m.created_at, m.correct, m.total, m.stars, (m.avg_ms::bigint * m.total / 1000)::int, 1, null from mm_sessions m where t.kind = 'mental' and m.student_id = t.student_id and m.status = 'done' and m.total > 0 and m.created_at >= t.since order by m.id limit 1)
    union all
    (select l.created_at, l.correct, l.total, l.stars, l.secs, 1, null from lit_sessions l where t.kind = 'lit' and l.student_id = t.student_id and l.created_at >= t.since order by l.id limit 1)
    union all
    (select l.created_at, l.correct, l.total, l.stars, null, 1, null from sp_sessions l where t.kind = 'spelling' and l.student_id = t.student_id and l.created_at >= t.since order by l.id limit 1)
    union all select null, null, null, null, null, 0, null
    limit 1) d
  order by t.day, t.id;
end $$;

-- الخطوة التالية في وحدة واحدة
create function public.pilot_next(p_student bigint, p_unit bigint, out o_station bigint, out o_level text, out o_why text)
language plpgsql security definer set search_path = public as $$
declare s record; pr path_progress; l path_sessions; v_tier text := pilot_tier(p_student); cls bigint; fails int; since timestamptz; st jsonb; allf int;
  k text; cand text[]; big text;
begin
  select class_id into cls from students where id = p_student;
  for s in select x.id, x.title, x.aloud, x.learn_ok, array(select z from unnest(c.levels) z where z not in ('learn','aloud')
               and (select count(*) from path_items i where i.station_id = x.id and i.level = z and i.status = 'approved') >= case when z = 'quiz' then 3 else 5 end) lv, c.levels raw
           from path_stations x join path_class c on c.station_id = x.id and c.class_id = cls where x.unit_id = p_unit and cardinality(c.levels) > 0 order by x.sort loop
    o_station := s.id; pr := null; l := null;
    select * into pr from path_progress where student_id = p_student and station_id = s.id;
    st := coalesce(pr.stars, '{}');
    if 'learn' = any(s.raw) and s.learn_ok and not coalesce(pr.learned, false) then o_level := 'learn'; o_why := 'محطة جديدة: يبدأ بفهم الفكرة'; return; end if;
    -- كويز المحطة سُلّم: المتميّز يأخذ تحدي الأبطال مرة، وغيره ينتقل
    if exists (select 1 from path_sessions x where x.student_id = p_student and x.station_id = s.id and x.level = 'quiz' and x.status = 'done') then
      if v_tier = 'challenge' and 'hard' = any(s.lv) and not exists (select 1 from path_sessions x where x.student_id = p_student and x.station_id = s.id and x.level = 'champ' and x.status = 'done')
      then o_level := 'champ'; o_why := 'أنهى المحطة بتميّز: تحدي الأبطال بأسئلة مختلطة من المحطات'; return; end if;
      continue;
    end if;
    select * into l from path_sessions x where x.student_id = p_student and x.station_id = s.id and x.status = 'done' and x.level in ('easy','medium','hard','support') order by x.id desc limit 1;
    if l.id is null then
      big := case when v_tier = 'challenge' and 'medium' = any(s.lv) then 'medium' else 'easy' end;
      if big = any(s.lv) then o_level := big; o_why := case big when 'medium' then 'أداؤه قوي: يتجاوز السهل ويبدأ من المتوسط' else 'أول جولة في المحطة' end; return; end if;
      continue;
    end if;
    if 'aloud' = any(s.raw) and s.aloud is not null and not exists (select 1 from path_aloud a where a.student_id = p_student and a.station_id = s.id and a.status in ('sent','ok'))
    then o_level := 'aloud'; o_why := 'قراءة النص بصوته ضمن الوقت'; return; end if;
    if coalesce(l.stars, 0) = 0 then
      select max(fixed_at) into since from pilot_issues where student_id = p_student and station_id = s.id and source = 'help';
      if exists (select 1 from pilot_issues where student_id = p_student and station_id = s.id and source = 'help' and fixed_at is null) then continue; end if; -- بانتظار شرح المعلمة، ونكمل بمحطة أو مادة أخرى
      select count(*) filter (where x.level = 'support'), count(*) into fails, allf from path_sessions x where x.student_id = p_student and x.station_id = s.id and x.level in ('easy','medium','hard','support') and x.status = 'done' and coalesce(x.stars,0) = 0 and x.done_at > coalesce(since, '-infinity');
      if fails >= 2 or allf >= 4 then
        insert into pilot_issues(student_id, source, station_id, body, place) values (p_student, 'help', s.id, 'تكرر التعثّر رغم جولات الدعم. يحتاج إلى شرح قصير من المعلمة، ثم اضغط «تم الحل» ليعود إلى المحطة.', s.title);
        continue;
      end if;
      o_why := case when since is not null and l.done_at < since then 'شرحت له المعلمة: جولة دعم للتأكد' when l.level = 'support' then 'جولة دعم ثانية على ما أخطأ فيه' else 'أخطأ كثيرًا في الجولة الأخيرة: جولة دعم قصيرة على الأفكار التي أخطأ فيها' end;
      o_level := 'support'; return;
    end if;
    -- نجح: المتميّز يقفز، وغيره يصعد درجة
    cand := case when l.level = 'support' then array['easy','medium','hard'] when l.stars = 3 then array['hard'] when l.level = 'easy' then array['medium','hard'] when l.level = 'medium' then array['hard'] else array[]::text[] end;
    foreach k in array cand loop
      if k = any(s.lv) and coalesce((st->>k)::int, 0) = 0 then
        o_level := k;
        o_why := case when l.level = 'support' then 'نجح في جولة الدعم: يعود إلى المستوى' when l.stars = 3 and l.level = 'easy' then 'إتقان كامل في السهل: يقفز مباشرة إلى التحدي' when l.stars = 3 then 'إتقان كامل: إلى التحدي' else 'نجح: يصعد إلى المستوى التالي' end;
        return;
      end if;
    end loop;
    if 'quiz' = any(s.lv) then o_level := 'quiz'; o_why := 'أنهى مستويات المحطة'; return; end if;
  end loop;
  o_station := null; o_level := null; o_why := null;
end $$;

-- ينزّل مهمة اليوم لطالب واحد (لا يكدّس: ينتظر إنجاز ما قبله، إلا إذا مضى يومان)
create function public.pilot_fill(p_student bigint) returns void language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Hebron')::date; ps pilot_students; g int; cls bigint; done int; v_tier text; u record; n record; k text; first boolean;
begin
  if not pilot_ok() then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  select * into ps from pilot_students where student_id = p_student and active and auto for update;
  if ps.student_id is null or extract(dow from d) in (0, 5) then return; end if; -- الأحد والجمعة عطلة
  if exists (select 1 from pilot_state(array[p_student], d - 1, d) x where x.done_at is null) then return; end if;
  if (select count(*) from pilot_state(array[p_student], d - 14, d - 2) x where x.done_at is null) >= 2 then return; end if;
  select count(*) into done from pilot_tasks t where t.student_id = p_student and t.day = d and t.active and coalesce(t.level, '') <> 'learn';
  v_tier := pilot_tier(p_student); first := done = 0;
  if done >= (case when v_tier = 'challenge' then 2 else 1 end) then return; end if;
  select c.grade_level, c.id into g, cls from students s join classes c on c.id = s.class_id where s.id = p_student;
  for u in select x.id, x.sort, (select max(t.id) from pilot_tasks t join path_stations s on s.id = t.station_id where t.student_id = p_student and s.unit_id = x.id and t.active) m
           from path_units x where x.grade_level = g and exists (select 1 from path_stations s join path_class c on c.station_id = s.id and c.class_id = cls and cardinality(c.levels) > 0 where s.unit_id = x.id)
             and not exists (select 1 from pilot_state(array[p_student], d - 14, d) t join path_stations s on s.id = t.station_id where t.done_at is null and s.unit_id = x.id)
           order by case when first then 0 else -coalesce((select max(t.id) from pilot_tasks t join path_stations s on s.id = t.station_id where t.student_id = p_student and s.unit_id = x.id and t.active), 0) end, 3 nulls first, x.sort loop
    select * into n from pilot_next(p_student, u.id);
    if n.o_level is null then continue; end if;
    if n.o_level = 'learn' then
      insert into pilot_tasks(student_id, day, kind, station_id, level, why, auto, created_by) values (p_student, d, 'path', n.o_station, 'learn', n.o_why, true, null);
      k := case when v_tier = 'challenge' then 'medium' else 'easy' end;
      if exists (select 1 from path_class where class_id = cls and station_id = n.o_station and k = any(levels)) then
        insert into pilot_tasks(student_id, day, kind, station_id, level, why, auto, created_by) values (p_student, d, 'path', n.o_station, k, case k when 'medium' then 'أداؤه قوي: يتجاوز السهل ويبدأ من المتوسط' else 'أول جولة في المحطة' end, true, null);
      end if;
    else
      insert into pilot_tasks(student_id, day, kind, station_id, level, why, auto, created_by) values (p_student, d, 'path', n.o_station, n.o_level, case when first then n.o_why else 'أنجز مبكرًا. ' || n.o_why end, true, null);
    end if;
    return;
  end loop;
  -- لا محطات لصفه: الحساب الذهني ولغتي بالتناوب
  select x.k into k from (values ('mental', 1), ('lit', 2)) x(k, o) order by (select max(t.id) from pilot_tasks t where t.student_id = p_student and t.kind = x.k and t.active) nulls first, x.o limit 1;
  insert into pilot_tasks(student_id, day, kind, why, auto, created_by) values (p_student, d, k, case when first then 'تدريب اليوم بالتناوب، والمستوى يتكيّف داخله' else 'أنجز مبكرًا: تدريب إضافي' end, true, null);
end $$;

-- شاشة الإدارة: ينزّل مهام اليوم للجميع
create function public.pilot_fill_all() returns void language plpgsql security definer set search_path = public as $$
declare r record; begin
  if not pilot_ok() then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  for r in select student_id from pilot_students where active and auto order by 1 loop perform pilot_fill(r.student_id); end loop;
end $$;
create function public.pilot_tiers(p_students bigint[]) returns table (student_id bigint, tier text) language plpgsql stable security definer set search_path = public as $$
begin if not pilot_ok() then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if; return query select x, pilot_tier(x) from unnest(p_students) x; end $$;

do $$ declare f text; begin
  foreach f in array array['pilot_ok()','pilot_tier(bigint)','pilot_next(bigint,bigint)','pilot_state(bigint[],date,date)','pilot_fill(bigint)','pilot_fill_all()','pilot_tiers(bigint[])','path_learned_at()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f); end loop;
  foreach f in array array['pilot_state(bigint[],date,date)','pilot_fill(bigint)','pilot_fill_all()','pilot_tiers(bigint[])'] loop
    execute format('grant execute on function public.%s to authenticated, service_role', f); end loop;
end $$;

-- الخطة الجاهزة من الإدارة: موعد كل محطة لكل صف. المعلمة تراها ولا تعدّلها.
create table public.path_plan (
  class_id bigint not null references public.classes(id) on delete cascade,
  station_id bigint not null references public.path_stations(id) on delete cascade,
  day_from date not null, day_to date not null check (day_to >= day_from),
  updated_at timestamptz not null default now(), primary key (class_id, station_id)
);
create index on public.path_plan(station_id);
alter table public.path_plan enable row level security;
revoke all on public.path_plan from anon;
create policy path_plan_read on public.path_plan for select to authenticated using (public.path_can_open(class_id, station_id));
create policy path_plan_insert on public.path_plan for insert to authenticated with check ((select public.is_manager()));
create policy path_plan_update on public.path_plan for update to authenticated using ((select public.is_manager())) with check ((select public.is_manager()));
create policy path_plan_delete on public.path_plan for delete to authenticated using ((select public.is_manager()));
