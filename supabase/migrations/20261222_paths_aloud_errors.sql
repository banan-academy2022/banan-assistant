-- مسارات بنان: حد الأخطاء في القراءة الجهرية. المعلمة تضغط على الكلمات الخاطئة، وما زاد على الحد يعود إلى الطالب.
alter table public.path_class
  add column aloud_errs int check (aloud_errs between 0 and 100),
  add column aloud_errs_extra jsonb not null default '{}'; -- {student_id: max errors}
alter table public.path_aloud add column errs int[], add column max_errs int; -- أرقام الكلمات الخاطئة (من ٠) والحد وقت التصحيح
update public.path_stations set aloud = aloud || '{"errs":10}' where id = 7 and aloud is not null;
update public.path_stations set aloud = aloud || '{"errs":8}' where id = 11 and aloud is not null;

-- الاسم نفسه بمعاملات إضافية اختيارية، فتبقى النسخة المفتوحة عند المعلمات تعمل حتى يعيد المتصفح التحميل
drop function public.path_aloud_review(bigint, boolean, text);
create function public.path_aloud_review(p_id bigint, p_ok boolean, p_feedback text, p_errs int[] default null, p_path text default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare a path_aloud; e int[]; m int; w int; good boolean;
begin
  select * into a from path_aloud where id = p_id for update;
  if a.id is null or not path_can_see(a.student_id, a.station_id) then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  if a.sent_at is null then raise exception 'لم يصل تسجيل بعد.'; end if;
  if p_path is not null and p_path is distinct from a.path then raise exception 'أرسل الطالب تسجيلًا أحدث. حدّث الصفحة واستمع إليه.'; end if;
  select cardinality(regexp_split_to_array(btrim(s.aloud->>'text', E' \n\t\r'), '\s+')), coalesce((c.aloud_errs_extra->>a.student_id::text)::int, c.aloud_errs, (s.aloud->>'errs')::int, 10)
    into w, m from path_stations s join students st on st.id = a.student_id left join path_class c on c.station_id = s.id and c.class_id = st.class_id where s.id = a.station_id;
  select coalesce(array_agg(distinct x order by x), '{}') into e from unnest(coalesce(p_errs, a.errs, '{}')) x where x >= 0 and x < w;
  good := p_ok and cardinality(e) <= m; -- ما زاد على الحد لا يُعتمد
  update path_aloud set status = case when good then 'ok' else 'redo' end, errs = e, max_errs = m, feedback = nullif(left(trim(coalesce(p_feedback,'')), 500), ''), reviewed_at = now(), reviewed_by = auth.uid() where id = p_id;
  return good;
end $$;
revoke execute on function public.path_aloud_review(bigint, boolean, text, int[], text) from public, anon;
grant execute on function public.path_aloud_review(bigint, boolean, text, int[], text) to authenticated;
