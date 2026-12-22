-- banan_paths
-- مسارات بنان: لكل وحدة محطات (دروس)، ولكل محطة مستويات. لا يصل الطالب إلا لما اعتُمد وفُتح لصفّه، وعبر الدالة paths فقط.
create table public.path_units (
  id bigint generated always as identity primary key,
  textbook_id bigint not null references public.textbooks(id) on delete cascade,
  subject_id bigint not null references public.subjects(id),
  grade_level int not null,
  title text not null, lang text not null default 'ar' check (lang in ('ar','en')),
  sort int not null default 0,
  exam_material_id bigint references public.generated_materials(id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.path_stations (
  id bigint generated always as identity primary key,
  unit_id bigint not null references public.path_units(id) on delete cascade,
  title text not null, lesson_ids bigint[] not null default '{}',
  page_from int not null, page_to int not null, sort int not null default 0,
  concepts jsonb not null default '[]', notes text, passage jsonb,
  learn jsonb not null default '[]', learn_ok boolean not null default false
);
create table public.path_items (
  id bigint generated always as identity primary key,
  unit_id bigint not null references public.path_units(id) on delete cascade,
  station_id bigint references public.path_stations(id) on delete cascade,
  level text not null check (level in ('easy','medium','hard','quiz','twin','exam')),
  kind text not null check (kind in ('choice','tf','order','sort','place','color','match','short')),
  concept text, body jsonb not null, page int,
  status text not null default 'draft' check (status in ('draft','approved','rejected')),
  sort int not null default 0, updated_at timestamptz not null default now(), updated_by uuid,
  check (level = 'exam' or station_id is not null)
);
create table public.path_class (
  class_id bigint not null references public.classes(id) on delete cascade,
  station_id bigint not null references public.path_stations(id) on delete cascade,
  levels text[] not null default '{}', updated_by uuid default auth.uid(), updated_at timestamptz not null default now(),
  primary key (class_id, station_id)
);
create table public.path_progress (
  student_id bigint not null references public.students(id) on delete cascade,
  station_id bigint not null references public.path_stations(id) on delete cascade,
  stars jsonb not null default '{}', learned boolean not null default false, updated_at timestamptz not null default now(),
  primary key (student_id, station_id)
);
create table public.path_sessions (
  id bigint generated always as identity primary key,
  student_id bigint not null references public.students(id) on delete cascade,
  station_id bigint not null references public.path_stations(id) on delete cascade,
  level text not null, item_ids bigint[] not null, twin_ids bigint[] not null default '{}',
  answers jsonb not null default '{}', correct int, total int, stars int,
  status text not null default 'open' check (status in ('open','done','abandoned')),
  created_at timestamptz not null default now(), done_at timestamptz
);
-- طلبات التوليد (داخلي): المدخلات والناتج والخطأ
create table public.path_jobs (
  id bigint generated always as identity primary key, action text not null, input jsonb not null default '{}',
  status text not null default 'pending', result jsonb, error text, model text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.path_stations(unit_id); create index on public.path_items(station_id, level); create index on public.path_items(unit_id);
create index on public.path_class(station_id); create index on public.path_progress(station_id);
create index on public.path_sessions(student_id, station_id); create index on public.path_sessions(station_id);
create unique index path_one_quiz on public.path_sessions(student_id, station_id) where level = 'quiz';

alter table public.path_units enable row level security;
alter table public.path_stations enable row level security;
alter table public.path_items enable row level security;
alter table public.path_class enable row level security;
alter table public.path_progress enable row level security;
alter table public.path_sessions enable row level security;
alter table public.path_jobs enable row level security; -- بلا سياسات: للخادم فقط

create or replace function public.path_can_read(p_unit bigint) returns boolean language sql stable security definer set search_path to 'public' as
$$ select exists (select 1 from path_units u where u.id = p_unit and public.can_use_books(u.grade_level, u.subject_id)) $$;
create or replace function public.path_can_open(p_class bigint, p_station bigint) returns boolean language sql stable security definer set search_path to 'public' as
$$ select public.is_active_user() and exists (select 1 from path_stations s join path_units u on u.id = s.unit_id join classes c on c.id = p_class
     where s.id = p_station and c.grade_level = u.grade_level and (public.is_manager() or public.teaches_subject(p_class, u.subject_id))) $$;
create or replace function public.path_can_see(p_student bigint, p_station bigint) returns boolean language sql stable security definer set search_path to 'public' as
$$ select public.is_active_user() and (public.is_manager() or exists (select 1 from students st join path_stations s on s.id = p_station join path_units u on u.id = s.unit_id
     where st.id = p_student and public.teaches_subject(st.class_id, u.subject_id))) $$;
revoke execute on function public.path_can_read(bigint), public.path_can_open(bigint,bigint), public.path_can_see(bigint,bigint) from anon, public;
grant execute on function public.path_can_read(bigint), public.path_can_open(bigint,bigint), public.path_can_see(bigint,bigint) to authenticated;

create policy path_units_read on public.path_units for select to authenticated using (public.can_use_books(grade_level, subject_id));
create policy path_stations_read on public.path_stations for select to authenticated using (public.path_can_read(unit_id));
create policy path_stations_edit on public.path_stations for update to authenticated using (public.is_active_user() and public.is_manager()) with check (public.is_active_user() and public.is_manager());
create policy path_items_read on public.path_items for select to authenticated using (public.path_can_read(unit_id));
create policy path_items_edit on public.path_items for update to authenticated using (public.is_active_user() and public.is_manager()) with check (public.is_active_user() and public.is_manager());
create policy path_class_read on public.path_class for select to authenticated using (public.path_can_open(class_id, station_id));
create policy path_class_insert on public.path_class for insert to authenticated with check (public.path_can_open(class_id, station_id));
create policy path_class_update on public.path_class for update to authenticated using (public.path_can_open(class_id, station_id)) with check (public.path_can_open(class_id, station_id));
create policy path_progress_read on public.path_progress for select to authenticated using (public.path_can_see(student_id, station_id));
create policy path_sessions_read on public.path_sessions for select to authenticated using (public.path_can_see(student_id, station_id));

-- مفتاح داخلي عشوائي لدالة التوليد (يُنشأ هنا ولا يظهر في أي مكان)
insert into public.app_secrets(key, value) select 'paths_ai_key', encode(extensions.gen_random_bytes(32), 'hex') where not exists (select 1 from public.app_secrets where key = 'paths_ai_key');


-- banan_paths_run
create or replace function public.path_run(p_action text, p_input jsonb) returns bigint language plpgsql security definer set search_path to 'public' as $$
declare j bigint;
begin
  insert into path_jobs(action, input) values (p_action, p_input) returning id into j;
  perform net.http_post(url := 'https://ftplbjqgbqoqajiovwbz.supabase.co/functions/v1/paths-ai',
    headers := jsonb_build_object('Content-Type','application/json','x-paths-key',(select value from app_secrets where key='paths_ai_key')),
    body := jsonb_build_object('job', j), timeout_milliseconds := 150000);
  return j;
end $$;
revoke execute on function public.path_run(text, jsonb) from public, anon, authenticated;

-- banan_paths_helpers
-- كم سؤالًا معتمدًا لكل محطة ومستوى
create or replace function public.path_ready(p_stations bigint[]) returns table(station_id bigint, level text, n bigint)
language sql stable security definer set search_path to 'public' as
$$ select i.station_id, i.level, count(*) from path_items i where i.station_id = any(p_stations) and i.status = 'approved' group by 1, 2 $$;
revoke execute on function public.path_ready(bigint[]) from public, anon, authenticated;
grant execute on function public.path_ready(bigint[]) to service_role;

-- الإدارة: امتحان الوحدة من أسئلته المعتمدة ← مادة «امتحان» عادية في المولّد، تُرسلها المعلمة وتنزل علاماتها مسودة في دفتر العلامات
create or replace function public.path_publish_exam(p_unit bigint) returns bigint
language plpgsql security definer set search_path to 'public' as $$
declare u path_units; secs jsonb := '[]'; m bigint; c jsonb; k record; s jsonb;
begin
  if not (is_active_user() and is_manager()) then raise exception 'اعتماد الامتحان للإدارة فقط.'; end if;
  select * into u from path_units where id = p_unit;
  if u is null then raise exception 'الوحدة غير موجودة.'; end if;
  if not exists (select 1 from path_items where unit_id = p_unit and level = 'exam' and status = 'approved') then raise exception 'اعتمد أسئلة الامتحان أولًا.'; end if;
  if exists (select 1 from path_items where unit_id = p_unit and level = 'exam' and status = 'draft') then raise exception 'بقيت أسئلة لم تراجعها في الامتحان.'; end if;
  if u.exam_material_id is not null and exists (select 1 from assignments where material_id = u.exam_material_id) then raise exception 'أُرسل هذا الامتحان للطلاب، فلا يتغيّر.'; end if;
  for k in select * from (values (1,'choice','mcq',2),(2,'tf','tf',1),(3,'match','match',1),(4,'short','short',5)) v(o,kind,typ,mk) order by o loop
    if k.kind = 'match' then
      select jsonb_agg(jsonb_build_object('type','match','title',i.body->>'q','instructions',i.body->>'q','marks',jsonb_array_length(i.body->'pairs')*k.mk,'pairs',i.body->'pairs') order by i.sort) into s
        from path_items i where i.unit_id = p_unit and i.level = 'exam' and i.status = 'approved' and i.kind = 'match';
      if s is not null then secs := secs || s; end if;
    else
      select jsonb_agg((case k.kind
          when 'choice' then jsonb_build_object('q',i.body->>'q','options',i.body->'options','answer',(i.body->>'answer')::int)
          when 'tf' then jsonb_build_object('q',i.body->>'q','answer',(i.body->>'answer')::boolean,'fix',coalesce(i.body->>'explain',''))
          else jsonb_build_object('q',i.body->>'q','answer',i.body->>'model','lines',4) end) || jsonb_build_object('skill', coalesce(i.concept,'')) order by i.sort) into s
        from path_items i where i.unit_id = p_unit and i.level = 'exam' and i.status = 'approved' and i.kind = k.kind;
      if s is not null then
        secs := secs || jsonb_build_array(jsonb_build_object('type',k.typ,'marks',jsonb_array_length(s)*k.mk,'items',s,
          'title', case when u.lang = 'en' then case k.kind when 'choice' then 'Choose the correct answer' when 'tf' then 'True or false' else 'Answer the questions' end
                        else case k.kind when 'choice' then 'أختار الإجابة الصحيحة' when 'tf' then 'أضع صح أو خطأ' else 'أجيب عن الأسئلة الآتية' end end));
      end if;
    end if;
  end loop;
  c := jsonb_build_object('kind','exam','title','امتحان ' || u.title,'subject',(select name from subjects where id = u.subject_id),'grade','الصف ' || u.grade_level,'duration','40 دقيقة','sections',secs,'path',p_unit)
       || case when u.lang = 'en' then '{"lang":"en"}'::jsonb else '{}'::jsonb end;
  if u.exam_material_id is not null then
    update generated_materials set content = c, title = c->>'title', updated_at = now() where id = u.exam_material_id returning id into m;
  end if;
  if m is null then
    insert into generated_materials(textbook_id, subject_id, grade_level, kind, title, content, created_by) values (u.textbook_id, u.subject_id, u.grade_level, 'exam', c->>'title', c, auth.uid()) returning id into m;
    update path_units set exam_material_id = m where id = p_unit;
  end if;
  return m;
end $$;
revoke execute on function public.path_publish_exam(bigint) from public, anon;
grant execute on function public.path_publish_exam(bigint) to authenticated;

-- banan_paths_aloud
-- القراءة الجهرية (اختبار سرعة): نص المحطة، والوقت تحدده المعلمة للصف، مع استثناء لأي طالب
alter table public.path_stations add column aloud jsonb; -- {title, text, secs}
alter table public.path_class add column aloud_secs int check (aloud_secs between 20 and 600), add column aloud_extra jsonb not null default '{}'; -- {student_id: secs}
create table public.path_aloud (
  id bigint generated always as identity primary key,
  student_id bigint not null references public.students(id) on delete cascade,
  station_id bigint not null references public.path_stations(id) on delete cascade,
  tries int not null default 0, path text, secs int, limit_secs int, sent_at timestamptz,
  status text not null default 'trying' check (status in ('trying','sent','ok','redo')),
  feedback text check (char_length(feedback) <= 500), reviewed_at timestamptz, reviewed_by uuid,
  unique (student_id, station_id)
);
create index on public.path_aloud(station_id);
alter table public.path_aloud enable row level security;
create policy path_aloud_read on public.path_aloud for select to authenticated using (public.path_can_see(student_id, station_id));
create policy path_aloud_files on storage.objects for select to authenticated using (bucket_id = 'recordings' and exists (select 1 from public.path_aloud a where a.path = objects.name and public.path_can_see(a.student_id, a.station_id)));

create or replace function public.path_aloud_review(p_id bigint, p_ok boolean, p_feedback text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare a path_aloud;
begin
  select * into a from path_aloud where id = p_id;
  if a is null or not path_can_see(a.student_id, a.station_id) then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  if a.sent_at is null then raise exception 'لم يصل تسجيل بعد.'; end if;
  update path_aloud set status = case when p_ok then 'ok' else 'redo' end, feedback = nullif(left(trim(coalesce(p_feedback,'')), 500), ''), reviewed_at = now(), reviewed_by = auth.uid() where id = p_id;
end $$;
revoke execute on function public.path_aloud_review(bigint, boolean, text) from public, anon;
grant execute on function public.path_aloud_review(bigint, boolean, text) to authenticated;

-- banan_paths_exam_passage
-- امتحان الإنجليزي يشير إلى نصوص الوحدة، فنرفق النص مع الامتحان
do $do$
declare d text;
begin
  d := pg_get_functiondef('public.path_publish_exam(bigint)'::regprocedure);
  d := replace(d, $a$then '{"lang":"en"}'::jsonb else$a$, $b$then jsonb_build_object('lang','en') || coalesce((select jsonb_build_object('passage', s2.passage) from path_stations s2 where s2.unit_id = p_unit and s2.passage is not null order by s2.sort limit 1), '{}'::jsonb) else$b$);
  if d not like '%s2.passage%' then raise exception 'not replaced'; end if;
  execute d;
end $do$;

-- banan_paths_tasks
-- مهام من المسارات تظهر للطالب في «مهام اليوم»
create table public.path_tasks (
  id bigint generated always as identity primary key,
  class_id bigint not null references public.classes(id) on delete cascade,
  station_id bigint not null references public.path_stations(id) on delete cascade,
  level text not null check (level in ('learn','aloud','easy','medium','hard','quiz')),
  student_ids bigint[], due_date date not null, active boolean not null default true,
  created_by uuid default auth.uid(), created_at timestamptz not null default now()
);
create index on public.path_tasks(class_id) where active;
create index on public.path_tasks(station_id);
alter table public.path_tasks enable row level security;
create policy path_tasks_read on public.path_tasks for select to authenticated using (public.path_can_open(class_id, station_id));
create policy path_tasks_insert on public.path_tasks for insert to authenticated with check (public.path_can_open(class_id, station_id));
create policy path_tasks_update on public.path_tasks for update to authenticated using (public.path_can_open(class_id, station_id)) with check (public.path_can_open(class_id, station_id));
