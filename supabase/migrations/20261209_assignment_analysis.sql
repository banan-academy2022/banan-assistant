-- تحليل الامتحان (تقرير الإدارة) يُحفظ مع المهمة
alter table public.assignments add column if not exists analysis jsonb;
