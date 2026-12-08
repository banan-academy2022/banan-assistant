-- إنشاء حسابات الطلاب من الإدارة: الدالة الخادمة تسجّل البريد هنا قبل الإنشاء، والحماية تسمح به مرة واحدة
create table if not exists public.pending_provisions (
  email text primary key,
  created_at timestamptz not null default now()
);
alter table public.pending_provisions enable row level security;
revoke all on public.pending_provisions from anon, authenticated;

create or replace function public.block_self_signup()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if coalesce(new.raw_app_meta_data->>'provisioned', '') = 'true' then return new; end if;
  delete from public.pending_provisions
   where email = lower(new.email) and created_at > now() - interval '5 minutes';
  if found then
    -- حساب طالب أنشأته الإدارة: نعلّمه طالبًا حتى لا يُنشأ له ملف موظف
    new.raw_app_meta_data := coalesce(new.raw_app_meta_data, '{}'::jsonb) || '{"kind":"student","provisioned":"true"}'::jsonb;
    return new;
  end if;
  raise exception 'إنشاء الحسابات متاح للإدارة فقط';
end $$;
