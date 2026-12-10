-- ✍️ القراءة والإملاء: تقدّم كل طالب في السلّم، خريطة أخطائه، وسجل جولاته. الطالب يكتب عبر دالة الخادم فقط؛ الطاقم يقرأ.
create table if not exists public.sp_progress (
  student_id bigint primary key references public.students(id) on delete cascade,
  stars jsonb not null default '{}'::jsonb,
  errors jsonb not null default '{}'::jsonb,     -- {نوع الخطأ: عدد} تراكمي
  place int,                                      -- الدرجة المقترحة من امتحان تحديد المستوى
  placed_at timestamptz,
  updated_at timestamptz not null default now()
);
create table if not exists public.sp_sessions (
  id bigint generated always as identity primary key,
  student_id bigint not null references public.students(id) on delete cascade,
  stage int not null,                             -- 0 = امتحان تحديد المستوى
  correct int not null,
  total int not null,
  passed boolean not null,
  stars int not null default 0,
  errors jsonb not null default '{}'::jsonb,
  wrong jsonb not null default '[]'::jsonb,       -- [{id, given}] لمراجعة المعلمة
  created_at timestamptz not null default now()
);
create index if not exists sp_sessions_student on public.sp_sessions(student_id, created_at desc);
alter table public.sp_progress enable row level security;
alter table public.sp_sessions enable row level security;
create policy sp_progress_read on public.sp_progress for select using (is_active_user());
create policy sp_sessions_read on public.sp_sessions for select using (is_active_user());
revoke insert, update, delete on public.sp_progress, public.sp_sessions from anon, authenticated;

create table if not exists public.sp_class (
  class_id bigint primary key references public.classes(id) on delete cascade,
  open int[] not null default '{}',
  round_size int not null default 10 check (round_size in (8, 10, 12, 15)),
  pass_pct int not null default 85 check (pass_pct between 60 and 100),
  placement boolean not null default true,
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now()
);
alter table public.sp_class enable row level security;
create policy sp_class_read on public.sp_class for select using (is_active_user());
create policy sp_class_insert on public.sp_class for insert with check (is_active_user() and (is_manager() or teaches_class(class_id)));
create policy sp_class_update on public.sp_class for update using (is_active_user() and (is_manager() or teaches_class(class_id))) with check (is_active_user() and (is_manager() or teaches_class(class_id)));

create table if not exists public.sp_tasks (
  id bigint generated always as identity primary key,
  class_id bigint not null references public.classes(id) on delete cascade,
  stage int not null check (stage between 1 and 40),
  rounds int not null default 1 check (rounds between 1 and 10),
  min_stars int not null default 0 check (min_stars between 0 and 3),
  student_ids bigint[],
  due_at timestamptz,
  note text,
  active boolean not null default true,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists sp_tasks_class on public.sp_tasks(class_id, active);
alter table public.sp_tasks enable row level security;
create policy sp_tasks_read on public.sp_tasks for select using (is_active_user());
create policy sp_tasks_write on public.sp_tasks for insert with check (is_active_user() and (is_manager() or teaches_class(class_id)));
create policy sp_tasks_update on public.sp_tasks for update using (is_active_user() and (is_manager() or teaches_class(class_id))) with check (is_active_user() and (is_manager() or teaches_class(class_id)));
create policy sp_tasks_delete on public.sp_tasks for delete using (is_active_user() and (is_manager() or teaches_class(class_id)));

-- إعادة درجة لطالب (p_stage = 0 تعيد امتحان تحديد المستوى، -1 تمسح خريطة الأخطاء)
create or replace function public.sp_reset(p_student bigint, p_stage int) returns void
language plpgsql security definer set search_path to 'public' as $$
declare c bigint;
begin
  select class_id into c from public.students where id = p_student;
  if not (public.is_active_user() and (public.is_manager() or public.teaches_class(c))) then
    raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.';
  end if;
  if p_stage = 0 then update public.sp_progress set place = null, placed_at = null, updated_at = now() where student_id = p_student;
  elsif p_stage = -1 then update public.sp_progress set errors = '{}'::jsonb, updated_at = now() where student_id = p_student;
  else update public.sp_progress set stars = stars - p_stage::text, updated_at = now() where student_id = p_student;
  end if;
end $$;
revoke all on function public.sp_reset(bigint, int) from anon;
grant execute on function public.sp_reset(bigint, int) to authenticated;
