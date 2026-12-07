-- مدة حل شخصية لكل طالب: يبدأ العدّاد لحظة فتح الطالب للمهمة (اختياري).
alter table public.assignments
  add column if not exists time_limit_min int check (time_limit_min is null or time_limit_min between 1 and 300);
