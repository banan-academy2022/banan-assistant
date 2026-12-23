-- التكليف هو المصدر الواحد: أي إضافة أو إنهاء أو نقل يصل إلى حصص الجدول (tt_loads) وحده.
-- لا يلمس جداول الأسابيع القائمة؛ تحديثها بزر «حدّث الجدول» بعد عرض التغييرات.
create or replace function public.tt_sync_pair(p_class bigint, p_subject bigint) returns void language plpgsql security definer set search_path to 'public' as $$
declare l tt_loads; t uuid; n int; c boolean; begin
  if p_class is null or p_subject is null or not exists (select 1 from classes where id = p_class and status = 'active') then return; end if;
  select * into l from tt_loads where class_id = p_class and subject_id = p_subject for update;
  if l.id is not null and l.teacher_id is not null and exists (select 1 from teaching_assignments where class_id = p_class and subject_id = p_subject and end_date is null and teacher_id = l.teacher_id) then return; end if;
  select teacher_id into t from teaching_assignments where class_id = p_class and subject_id = p_subject and end_date is null order by is_shared, created_at desc limit 1;
  if l.id is null then
    if t is null then return; end if;
    -- عدد الحصص المقترح: الأكثر تكرارًا للمادة نفسها في بقية الصفوف
    select periods, bool_or(core) into n, c from tt_loads where subject_id = p_subject and periods > 0 group by periods order by count(*) desc, periods limit 1;
    insert into tt_loads(class_id, subject_id, teacher_id, periods, core) values (p_class, p_subject, t, coalesce(n, 2), coalesce(c, false)) on conflict (class_id, subject_id) do nothing;
  elsif l.teacher_id is distinct from t then
    update tt_loads set teacher_id = t, updated_at = now() where id = l.id; -- بلا معلمة: تبقى حصص المادة محجوزة للصف حتى تُسند أو تُلغى
  end if;
end $$;
revoke all on function public.tt_sync_pair(bigint, bigint) from public, anon, authenticated;

create or replace function public.tt_sync_assign() returns trigger language plpgsql security definer set search_path to 'public' as $$ begin
  if tg_op <> 'INSERT' then perform tt_sync_pair(old.class_id, old.subject_id); end if;
  if tg_op <> 'DELETE' and (tg_op = 'INSERT' or (new.class_id, new.subject_id) is distinct from (old.class_id, old.subject_id)) then perform tt_sync_pair(new.class_id, new.subject_id); end if;
  return null; end $$;
drop trigger if exists tt_sync_assign on public.teaching_assignments;
create trigger tt_sync_assign after insert or delete or update of teacher_id, class_id, subject_id, end_date on public.teaching_assignments for each row execute function public.tt_sync_assign();

create or replace function public.tt_sync_class() returns trigger language plpgsql security definer set search_path to 'public' as $$ begin
  if new.status = 'active' and old.status is distinct from new.status then perform tt_sync_pair(new.id, s) from (select distinct subject_id s from teaching_assignments where class_id = new.id and end_date is null) x; end if;
  return null; end $$;
drop trigger if exists tt_sync_class on public.classes;
create trigger tt_sync_class after update of status on public.classes for each row execute function public.tt_sync_class();
revoke all on function public.tt_sync_assign() from public, anon, authenticated;
revoke all on function public.tt_sync_class() from public, anon, authenticated;

-- مرة واحدة: ما فات قبل هذا الربط
select public.tt_sync_pair(x.c, x.s) from (select class_id c, subject_id s from teaching_assignments where end_date is null union select class_id, subject_id from tt_loads) x;
