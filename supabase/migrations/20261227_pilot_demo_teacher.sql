-- معلمة تجريبية: تُربط بالصف التجريبي وحده وبكل مواده، ولا تُربط بصف حقيقي
insert into public.class_subjects(class_id, subject_id)
  select d.id, cs.subject_id from public.classes d join public.classes r on r.grade_level = d.grade_level and r.status = 'active' join public.class_subjects cs on cs.class_id = r.id
  where d.status = 'archived' and d.name like '%(تجريبي)%' on conflict do nothing;
create function public.pilot_link_teacher(p_teacher uuid) returns int language plpgsql security definer set search_path = public as $$
declare n int; begin
  if not is_manager() then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  if not exists (select 1 from profiles where id = p_teacher and role = 'teacher' and active and full_name like '%تجريبي%') then raise exception 'هذا الربط لحساب معلمة تجريبي فقط.'; end if;
  insert into teaching_assignments(teacher_id, class_id, subject_id)
    select p_teacher, cs.class_id, cs.subject_id from class_subjects cs join classes c on c.id = cs.class_id
    where c.status = 'archived' and c.name like '%(تجريبي)%' and c.grade_level = 7
      and not exists (select 1 from teaching_assignments t where t.class_id = cs.class_id and t.subject_id = cs.subject_id and t.end_date is null);
  get diagnostics n = row_count; return n;
end $$;
revoke execute on function public.pilot_link_teacher(uuid) from public, anon;
grant execute on function public.pilot_link_teacher(uuid) to authenticated;
