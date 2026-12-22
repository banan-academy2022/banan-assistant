-- free = كل المستويات المفتوحة متاحة مباشرة، دون شرط إنجاز ما قبلها
alter table public.path_class add column free boolean not null default false;
