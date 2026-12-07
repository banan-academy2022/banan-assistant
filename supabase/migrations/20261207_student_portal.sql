-- بنان للطلاب: حسابات الطلاب، المهام المرسلة من الطاقم، والتسليمات مع التصحيح التلقائي.
-- الطلاب لا يقرؤون هذه الجداول مباشرة؛ كل وصولهم عبر الدالة السحابية student-api (لإخفاء مفاتيح الإجابات).

-- حساب الطالب لا يُنشئ ملفًا في profiles (حتى لا يظهر ضمن الطاقم ولا يملك أي صلاحية فيه)
create or replace function public.handle_new_user()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
begin
  if new.raw_app_meta_data->>'kind' = 'student' then return new; end if;
  insert into public.profiles (id, full_name, phone, role, username, must_change_password, is_primary)
  values (new.id,
    coalesce(new.raw_app_meta_data->>'full_name', ''),
    nullif(new.raw_app_meta_data->>'phone', ''),
    (new.raw_app_meta_data->>'app_role')::public.user_role,
    new.raw_app_meta_data->>'username',
    coalesce((new.raw_app_meta_data->>'must_change')::boolean, true),
    coalesce((new.raw_app_meta_data->>'is_primary')::boolean, false));
  return new;
end $function$;

create table if not exists public.student_accounts (
  student_id bigint primary key references public.students(id) on delete cascade,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  username text not null unique,
  created_at timestamptz not null default now(),
  last_login timestamptz
);

create table if not exists public.assignments (
  id bigserial primary key,
  material_id bigint not null references public.generated_materials(id) on delete cascade,
  title text not null,
  mode text not null check (mode in ('live', 'task')),
  class_id bigint references public.classes(id) on delete set null,
  subject_id bigint references public.subjects(id) on delete set null,
  opens_at timestamptz not null default now(),
  closes_at timestamptz,
  status text not null default 'open' check (status in ('open', 'closed')),
  show_results boolean not null default true,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists assignments_class_idx on public.assignments(class_id, created_at desc);

create table if not exists public.assignment_students (
  assignment_id bigint not null references public.assignments(id) on delete cascade,
  student_id bigint not null references public.students(id) on delete cascade,
  primary key (assignment_id, student_id)
);
create index if not exists assignment_students_student_idx on public.assignment_students(student_id);

create table if not exists public.submissions (
  id bigserial primary key,
  assignment_id bigint not null references public.assignments(id) on delete cascade,
  student_id bigint not null references public.students(id) on delete cascade,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  answers jsonb not null default '{}'::jsonb,
  score numeric,
  max_score numeric,
  needs_review boolean not null default false,
  detail jsonb,
  unique (assignment_id, student_id)
);

alter table public.student_accounts enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_students enable row level security;
alter table public.submissions enable row level security;

-- الطاقم يقرأ؛ الكتابة على الحسابات والتسليمات تتم من الدوال السحابية فقط
create policy sa_read on public.student_accounts for select to authenticated using (public.is_active_user());

create policy as_read on public.assignments for select to authenticated using (public.is_active_user());
create policy as_insert on public.assignments for insert to authenticated
  with check (public.is_active_user() and created_by = auth.uid() and (public.is_manager() or class_id is null or public.teaches_class(class_id)));
create policy as_update on public.assignments for update to authenticated
  using (created_by = auth.uid() or public.is_manager()) with check (created_by = auth.uid() or public.is_manager());
create policy as_delete on public.assignments for delete to authenticated using (created_by = auth.uid() or public.is_manager());

create policy ast_read on public.assignment_students for select to authenticated using (public.is_active_user());
create policy ast_write on public.assignment_students for insert to authenticated
  with check (exists (select 1 from public.assignments a where a.id = assignment_id and (a.created_by = auth.uid() or public.is_manager())));
create policy ast_delete on public.assignment_students for delete to authenticated
  using (exists (select 1 from public.assignments a where a.id = assignment_id and (a.created_by = auth.uid() or public.is_manager())));

create policy sub_read on public.submissions for select to authenticated using (public.is_active_user());
-- تعديل العلامة يدويًا (للأسئلة المفتوحة) من صاحب المهمة أو الإدارة
create policy sub_update on public.submissions for update to authenticated
  using (exists (select 1 from public.assignments a where a.id = assignment_id and (a.created_by = auth.uid() or public.is_manager())))
  with check (exists (select 1 from public.assignments a where a.id = assignment_id and (a.created_by = auth.uid() or public.is_manager())));

revoke all on public.student_accounts, public.assignments, public.assignment_students, public.submissions from anon;
