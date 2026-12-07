-- مولّد المواد: مكتبة الكتب، دروسها، والمواد المولّدة
-- إضافة جداول جديدة فقط؛ لا يعدّل أي جدول أو بيانات موجودة.

create table if not exists public.textbooks (
  id bigint generated always as identity primary key,
  grade_level int not null,
  subject_id bigint not null references public.subjects(id),
  title text not null,
  kind text not null default 'book' check (kind in ('book','workbook','extra')),
  storage_path text not null,
  page_count int,
  page_offset int not null default 0,
  lessons_status text not null default 'pending' check (lessons_status in ('pending','ready','failed')),
  status text not null default 'active' check (status in ('active','archived')),
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists textbooks_grade_subject on public.textbooks (grade_level, subject_id);

create table if not exists public.textbook_lessons (
  id bigint generated always as identity primary key,
  textbook_id bigint not null references public.textbooks(id) on delete cascade,
  unit text,
  title text not null,
  page_from int not null,
  page_to int not null,
  sort_order int not null default 0,
  check (page_to >= page_from)
);
create index if not exists textbook_lessons_book on public.textbook_lessons (textbook_id, sort_order);

create table if not exists public.generated_materials (
  id bigint generated always as identity primary key,
  textbook_id bigint references public.textbooks(id) on delete set null,
  lesson_id bigint references public.textbook_lessons(id) on delete set null,
  class_id bigint references public.classes(id),
  subject_id bigint not null references public.subjects(id),
  grade_level int not null,
  kind text not null check (kind in ('aid','game','worksheet','exam')),
  title text not null,
  page_from int,
  page_to int,
  content jsonb not null,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists generated_materials_scope on public.generated_materials (grade_level, subject_id, created_at desc);

-- هل يحق للمستخدم استخدام كتب صف/مادة؟ الإدارة والمساعد دائمًا، والمعلمة حسب تكليفاتها الحالية.
create or replace function public.can_use_books(p_grade int, p_subject bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_active_user() and (
    public.is_manager() or public.has_perm('library.add') or exists (
      select 1 from public.teaching_assignments ta join public.classes c on c.id = ta.class_id
      where ta.teacher_id = auth.uid() and ta.end_date is null
        and ta.subject_id = p_subject and c.grade_level = p_grade))
$$;

create or replace function public.can_manage_books()
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_active_user() and (public.is_manager() or public.has_perm('library.add'))
$$;

alter table public.textbooks enable row level security;
alter table public.textbook_lessons enable row level security;
alter table public.generated_materials enable row level security;

create policy textbooks_read on public.textbooks for select using (public.can_use_books(grade_level, subject_id));
create policy textbooks_insert on public.textbooks for insert with check (public.can_manage_books());
create policy textbooks_update on public.textbooks for update using (public.can_manage_books()) with check (public.can_manage_books());
create policy textbooks_delete on public.textbooks for delete using (public.can_manage_books());

create policy lessons_read on public.textbook_lessons for select using (
  exists (select 1 from public.textbooks t where t.id = textbook_id and public.can_use_books(t.grade_level, t.subject_id)));
create policy lessons_insert on public.textbook_lessons for insert with check (public.can_manage_books());
create policy lessons_update on public.textbook_lessons for update using (public.can_manage_books()) with check (public.can_manage_books());
create policy lessons_delete on public.textbook_lessons for delete using (public.can_manage_books());

-- المواد: صاحبتها، وزميلاتها في نفس الصف والمادة، والإدارة
create policy materials_read on public.generated_materials for select using (
  created_by = auth.uid() or public.can_use_books(grade_level, subject_id));
create policy materials_insert on public.generated_materials for insert with check (
  created_by = auth.uid() and public.can_use_books(grade_level, subject_id));
create policy materials_update on public.generated_materials for update
  using (created_by = auth.uid() or public.can_manage_books())
  with check (created_by = auth.uid() or public.can_manage_books());
create policy materials_delete on public.generated_materials for delete using (created_by = auth.uid() or public.can_manage_books());

grant select, insert, update, delete on public.textbooks, public.textbook_lessons, public.generated_materials to authenticated;

-- تخزين خاص للكتب. المسار: g{الصف}/s{المادة}/اسم-الملف.pdf — الحد ٥٠ ميغابايت للملف
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('textbooks', 'textbooks', false, 52428800, array['application/pdf'])
on conflict (id) do nothing;

create policy textbooks_files_read on storage.objects for select using (
  bucket_id = 'textbooks' and public.can_use_books(
    nullif(substring((storage.foldername(name))[1] from 2), '')::int,
    nullif(substring((storage.foldername(name))[2] from 2), '')::bigint));
create policy textbooks_files_insert on storage.objects for insert with check (bucket_id = 'textbooks' and public.can_manage_books());
create policy textbooks_files_update on storage.objects for update using (bucket_id = 'textbooks' and public.can_manage_books());
create policy textbooks_files_delete on storage.objects for delete using (bucket_id = 'textbooks' and public.can_manage_books());

-- الدالتان للمستخدمين المسجّلين فقط
revoke execute on function public.can_use_books(int, bigint) from anon, public;
revoke execute on function public.can_manage_books() from anon, public;
grant execute on function public.can_use_books(int, bigint) to authenticated;
grant execute on function public.can_manage_books() to authenticated;

-- نوع «كويز»
alter table public.generated_materials drop constraint if exists generated_materials_kind_check;
alter table public.generated_materials add constraint generated_materials_kind_check check (kind in ('aid','game','worksheet','exam','quiz','print'));

-- نسخة الكتاب المرفوعة إلى Gemini (تُعاد كل ٤٨ ساعة) بدل تقطيع الملف داخل الدالة
alter table public.textbooks add column if not exists gemini_file_uri text, add column if not exists gemini_file_expires timestamptz, add column if not exists file_size bigint;
