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
