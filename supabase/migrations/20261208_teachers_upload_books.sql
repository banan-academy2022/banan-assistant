-- المعلمات يرفعن كتبًا ومصادر لصفوفهن وموادهن، ويحذفن/يعدّلن ما رفعنه فقط؛ الإدارة كما هي
drop policy if exists textbooks_insert on public.textbooks;
create policy textbooks_insert on public.textbooks for insert
  with check (can_manage_books() or (can_use_books(grade_level, subject_id) and created_by = auth.uid()));
drop policy if exists textbooks_update on public.textbooks;
create policy textbooks_update on public.textbooks for update
  using (can_manage_books() or (is_active_user() and created_by = auth.uid()))
  with check (can_manage_books() or (is_active_user() and created_by = auth.uid()));
drop policy if exists textbooks_delete on public.textbooks;
create policy textbooks_delete on public.textbooks for delete
  using (can_manage_books() or (is_active_user() and created_by = auth.uid()));

create or replace function public.owns_textbook(p_book bigint) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.is_active_user() and exists (select 1 from public.textbooks t where t.id = p_book and t.created_by = auth.uid())
$$;
drop policy if exists lessons_insert on public.textbook_lessons;
create policy lessons_insert on public.textbook_lessons for insert with check (can_manage_books() or owns_textbook(textbook_id));
drop policy if exists lessons_update on public.textbook_lessons;
create policy lessons_update on public.textbook_lessons for update using (can_manage_books() or owns_textbook(textbook_id)) with check (can_manage_books() or owns_textbook(textbook_id));
drop policy if exists lessons_delete on public.textbook_lessons;
create policy lessons_delete on public.textbook_lessons for delete using (can_manage_books() or owns_textbook(textbook_id));

drop policy if exists textbooks_files_insert on storage.objects;
create policy textbooks_files_insert on storage.objects for insert with check (
  bucket_id = 'textbooks' and (can_manage_books() or can_use_books(
    (nullif(substring((storage.foldername(name))[1] from 2), ''))::integer,
    (nullif(substring((storage.foldername(name))[2] from 2), ''))::bigint)));
drop policy if exists textbooks_files_delete on storage.objects;
create policy textbooks_files_delete on storage.objects for delete using (
  bucket_id = 'textbooks' and (can_manage_books() or (is_active_user() and owner_id = (auth.uid())::text)));
