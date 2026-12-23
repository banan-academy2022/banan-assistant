-- الجمل التي لم يقلها الطالب بوضوح (أو صُحّحت له) في آخر محادثة تعود إليه في أول التالية
create or replace function public.talk_again(p_student bigint, p_step integer) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(line order by o), '[]') from (
    select line, min(o) o from (
      select case when p.k = 'hear' then x.a->>'q' else x.a->>'fix' end line, case p.k when 'hear' then 0 else 100 end + x.n o
      from (select log from talk_work where student_id = p_student and done_at is not null and step < p_step order by step desc limit 1) w,
        jsonb_each(w.log) p(k, v), jsonb_array_elements(p.v) with ordinality x(a, n)
      where (p.k = 'hear' and (x.a->>'ok')::boolean is false) or (p.k <> 'hear' and x.a->>'fix' is not null)) y
    where length(line) between 3 and 200 group by line order by 2 limit 3) z $$;
revoke all on function public.talk_again(bigint, integer) from public, anon, authenticated;
do $$ declare d text := pg_get_functiondef('public.talk_get(integer)'::regprocedure); begin
  if position('talk_again' in d) = 0 then
    d := replace(d, '''need'', need)', '''need'', need, ''again'', case when w.done_at is null then talk_again(sid, p_step) else ''[]''::jsonb end)');
    if position('talk_again' in d) = 0 then raise exception 'لم تتغير talk_get'; end if;
    execute d;
  end if; end $$;
