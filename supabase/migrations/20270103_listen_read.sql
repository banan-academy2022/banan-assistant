-- الإنجليزي: الطالب يستمع إلى النص ويضغط الكلمات قبل أن يسجّل. المعاني في قاعدة البيانات، ولا تظهر قبل اعتمادها.
alter table public.path_stations add column gloss jsonb not null default '[]', add column gloss_ok boolean not null default false;
create table public.path_word_taps (
  student_id bigint not null references public.students(id) on delete cascade, station_id bigint not null references public.path_stations(id) on delete cascade,
  at int not null, created_at timestamptz not null default now(), primary key (student_id, station_id, at));
create index path_word_taps_station on public.path_word_taps(station_id);
alter table public.path_word_taps enable row level security; revoke all on public.path_word_taps from anon, authenticated; grant select on public.path_word_taps to authenticated;
create policy path_word_taps_r on public.path_word_taps for select to authenticated using (public.path_can_see(student_id, station_id));
-- معلمة المادة أو الإدارة تعدّل المعنى وتعتمد. المواضع والكلمات ثابتة.
create function public.path_gloss_save(p_station bigint, p_ar text[], p_ok boolean) returns void language plpgsql security definer set search_path = public as $$
declare g jsonb; begin
  if not exists (select 1 from classes c where path_can_open(c.id, p_station)) then raise exception 'لا تملك صلاحية تنفيذ هذا الإجراء.'; end if;
  select gloss into g from path_stations where id = p_station for update;
  if jsonb_array_length(g) = 0 or jsonb_array_length(g) <> coalesce(cardinality(p_ar), 0) then raise exception 'تغيّرت الكلمات. حدّث الصفحة.'; end if;
  update path_stations set gloss_ok = p_ok, gloss = (select jsonb_agg(x || jsonb_build_object('ar', left(trim(coalesce(p_ar[n], '')), 80)) order by n) from jsonb_array_elements(g) with ordinality e(x, n)) where id = p_station;
end $$;
revoke execute on function public.path_gloss_save(bigint, text[], boolean) from public, anon; grant execute on function public.path_gloss_save(bigint, text[], boolean) to authenticated;
update public.task_time set est = 8 where key = 'path:aloud';
