-- «يومي» لطلاب التجربة: واجب تكتبه الإدارة، وعلامة «أنجزته» من الطالب على الواجبات الورقية.
alter table public.pilot_tasks drop constraint pilot_tasks_kind_check, add constraint pilot_tasks_kind_check check (kind in ('path','mental','lit','spelling','homework')),
  add column title text check (char_length(title) between 2 and 200), add column ticked_at timestamptz, add constraint pilot_tasks_title check ((kind = 'homework') = (title is not null));
create table public.homework_done (
  homework_id bigint not null references public.homework(id) on delete cascade,
  student_id bigint not null references public.students(id) on delete cascade,
  done_at timestamptz not null default now(), primary key (homework_id, student_id)
);
create index on public.homework_done(student_id);
alter table public.homework_done enable row level security;
revoke all on public.homework_done from anon;
create policy homework_done_read on public.homework_done for select to authenticated using (exists (select 1 from public.homework h where h.id = homework_id));
do $m$ declare f text; g text; begin
  f := pg_get_functiondef('public.pilot_state(bigint[],date,date)'::regprocedure);
  g := replace(f, 'late boolean, wrong jsonb)', 'late boolean, wrong jsonb, title text)');
  g := replace(g, $a$coalesce(d.w, '[]')$a$, $a$coalesce(d.w, '[]'), t.title$a$);
  g := replace(g, 'union all select null, null, null, null, null, 0, null', $a$union all select t.ticked_at, null, null, null, null, 1, null where t.kind = 'homework' and t.ticked_at is not null
    union all select null, null, null, null, null, 0, null$a$);
  if g not like '%wrong jsonb, title text)%' or g not like '%, t.title%' or g not like '%t.ticked_at%' then raise exception 'state not patched'; end if;
  drop function public.pilot_state(bigint[],date,date); execute g;
  f := pg_get_functiondef('public.pilot_fill(bigint)'::regprocedure);
  g := replace(f, 'x where x.done_at is null', $a$x where x.kind <> 'homework' and x.done_at is null$a$);
  g := replace(g, $a$t.active and coalesce(t.level, '') <> 'learn'$a$, $a$t.active and t.kind <> 'homework' and coalesce(t.level, '') <> 'learn'$a$);
  if g not like '%t.kind <> ''homework''%' or g like '%x where x.done_at is null%' then raise exception 'fill not patched'; end if;
  execute g;
end $m$;
revoke execute on function public.pilot_state(bigint[],date,date) from public, anon;
grant execute on function public.pilot_state(bigint[],date,date) to authenticated, service_role;
