-- الحساب الذهني: درجة كل طالب في السلّم، وسجل جولاته. الطالب يكتب عبر دالة الخادم فقط؛ الطاقم يقرأ.
create table if not exists public.mm_progress (
  student_id bigint primary key references public.students(id) on delete cascade,
  stage int not null default 1 check (stage between 1 and 19),
  stars jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists public.mm_sessions (
  id bigint generated always as identity primary key,
  student_id bigint not null references public.students(id) on delete cascade,
  stage int not null,
  correct int not null,
  total int not null,
  avg_ms int not null,
  passed boolean not null,
  stars int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists mm_sessions_student on public.mm_sessions(student_id, created_at desc);
alter table public.mm_progress enable row level security;
alter table public.mm_sessions enable row level security;
create policy mm_progress_read on public.mm_progress for select using (is_active_user());
create policy mm_progress_manage on public.mm_progress for update using (is_manager()) with check (is_manager());
create policy mm_sessions_read on public.mm_sessions for select using (is_active_user());
revoke insert, delete on public.mm_progress, public.mm_sessions from anon, authenticated;

-- الدرجات المفتوحة لكل صف يختارها المعلم أو الإدارة تدريجيًا (الكل يبدأ بالدرجة الأولى)
create table if not exists public.mm_class (
  class_id bigint primary key references public.classes(id) on delete cascade,
  open int[] not null default '{1}',
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now()
);
alter table public.mm_class enable row level security;
create policy mm_class_read on public.mm_class for select using (is_active_user());
create policy mm_class_insert on public.mm_class for insert with check (is_active_user() and (is_manager() or teaches_class(class_id)));
create policy mm_class_update on public.mm_class for update using (is_active_user() and (is_manager() or teaches_class(class_id))) with check (is_active_user() and (is_manager() or teaches_class(class_id)));

-- تحكّم المعلمة الكامل: إعدادات الصف، مهام على أي درجة (حتى المتقنة)، وإعادة درجة لطالب
alter table public.mm_class add column if not exists round_size int not null default 20 check (round_size in (10, 15, 20, 30));
alter table public.mm_class add column if not exists pass_pct int not null default 90 check (pass_pct between 60 and 100);
create table if not exists public.mm_tasks (
  id bigint generated always as identity primary key,
  class_id bigint not null references public.classes(id) on delete cascade,
  stage int not null check (stage between 1 and 18),
  rounds int not null default 1 check (rounds between 1 and 10),
  min_stars int not null default 0 check (min_stars between 0 and 3),
  student_ids bigint[],
  due_at timestamptz,
  note text,
  active boolean not null default true,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists mm_tasks_class on public.mm_tasks(class_id, active);
alter table public.mm_tasks enable row level security;
create policy mm_tasks_read on public.mm_tasks for select using (is_active_user());
create policy mm_tasks_write on public.mm_tasks for insert with check (is_active_user() and (is_manager() or teaches_class(class_id)));
create policy mm_tasks_update on public.mm_tasks for update using (is_active_user() and (is_manager() or teaches_class(class_id))) with check (is_active_user() and (is_manager() or teaches_class(class_id)));
create policy mm_tasks_delete on public.mm_tasks for delete using (is_active_user() and (is_manager() or teaches_class(class_id)));
create or replace function public.mm_reset(p_student bigint, p_stage int) returns void
language plpgsql security definer set search_path to 'public' as $$
declare c bigint;
begin
  select class_id into c from public.students where id = p_student;
  if not (public.is_active_user() and (public.is_manager() or public.teaches_class(c))) then
    raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.';
  end if;
  update public.mm_progress set stars = stars - p_stage::text, updated_at = now() where student_id = p_student;
end $$;
revoke all on function public.mm_reset(bigint, int) from anon;
grant execute on function public.mm_reset(bigint, int) to authenticated;
