-- 🏆 لغتي المتقدمة (الخامس–السابع): إعدادات الصف (ومنها جهاز الصف: آيباد/لاب توب)، التقدّم، الجولات، الكتابة، والقراءة الجهريّة المسجّلة.
-- الطالب يكتب عبر دالة الخادم lit فقط؛ الطاقم يقرأ، ويصحّح الكتابة والتسجيلات لصفوفه.
create table if not exists public.lit_class (
  class_id bigint primary key references public.classes(id) on delete cascade,
  device text not null default 'tablet' check (device in ('tablet', 'laptop')),
  grades int[],                                   -- مستويات المحتوى الظاهرة (فارغ = حسب اسم الصف)
  speed_target int not null default 100 check (speed_target between 40 and 250),
  tracks text[] not null default '{read,speed,spell,write}',
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now()
);
create table if not exists public.lit_progress (
  student_id bigint primary key references public.students(id) on delete cascade,
  read jsonb not null default '{}'::jsonb,        -- {r1: نجوم}
  skills jsonb not null default '{}'::jsonb,      -- {lit: [صح, كل]}
  spell jsonb not null default '{}'::jsonb,       -- {e1: نجوم}
  ex jsonb not null default '{}'::jsonb,          -- {x1: نجوم}
  steps jsonb not null default '{}'::jsonb,       -- {k1: {sent: true}}
  speed jsonb not null default '[]'::jsonb,       -- آخر القراءات الصامتة [{id, wpm, acc, at}]
  best_wpm int not null default 0,
  updated_at timestamptz not null default now()
);
create table if not exists public.lit_sessions (
  id bigint generated always as identity primary key,
  student_id bigint not null references public.students(id) on delete cascade,
  track text not null check (track in ('read', 'speed', 'spell', 'ex')),
  item text not null,
  correct int not null, total int not null, stars int not null default 0,
  wpm int, secs int,
  wrong jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists lit_sessions_student on public.lit_sessions(student_id, created_at desc);
create table if not exists public.lit_writing (
  id bigint generated always as identity primary key,
  student_id bigint not null references public.students(id) on delete cascade,
  class_id bigint references public.classes(id) on delete set null,
  prompt_id text not null,                        -- k1..k9 خطوات طريق الكاتب، w1.. الورشة الحرّة
  blocks jsonb not null default '[]'::jsonb,
  body text not null,
  words int not null default 0,
  status text not null default 'new' check (status in ('new', 'reviewed', 'redo')),
  scores jsonb, mark numeric(4,1), feedback text, ai jsonb,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz, reviewed_by uuid
);
create index if not exists lit_writing_class on public.lit_writing(class_id, status, created_at desc);
create index if not exists lit_writing_student on public.lit_writing(student_id, created_at desc);
create table if not exists public.lit_aloud (
  id bigint generated always as identity primary key,
  student_id bigint not null references public.students(id) on delete cascade,
  class_id bigint references public.classes(id) on delete set null,
  passage_id text not null,
  path text,                                       -- في الحاوية الخاصّة lit-audio (يُحذف بعد ٦٠ يومًا)
  secs int not null,
  status text not null default 'new' check (status in ('new', 'reviewed')),
  errors int[] not null default '{}',              -- مواقع الكلمات التي أخطأ فيها
  wcpm int, acc int, note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz, reviewed_by uuid
);
create index if not exists lit_aloud_class on public.lit_aloud(class_id, status, created_at desc);

alter table public.lit_class enable row level security;
alter table public.lit_progress enable row level security;
alter table public.lit_sessions enable row level security;
alter table public.lit_writing enable row level security;
alter table public.lit_aloud enable row level security;
create policy lit_class_read on public.lit_class for select using (is_active_user());
create policy lit_class_insert on public.lit_class for insert with check (is_active_user() and (is_manager() or teaches_class(class_id)));
create policy lit_class_update on public.lit_class for update using (is_active_user() and (is_manager() or teaches_class(class_id))) with check (is_active_user() and (is_manager() or teaches_class(class_id)));
create policy lit_progress_read on public.lit_progress for select using (is_active_user());
create policy lit_sessions_read on public.lit_sessions for select using (is_active_user());
create policy lit_writing_read on public.lit_writing for select using (is_active_user());
create policy lit_writing_review on public.lit_writing for update using (is_active_user() and (is_manager() or teaches_class(class_id))) with check (is_active_user() and (is_manager() or teaches_class(class_id)));
create policy lit_aloud_read on public.lit_aloud for select using (is_active_user());
create policy lit_aloud_review on public.lit_aloud for update using (is_active_user() and (is_manager() or teaches_class(class_id))) with check (is_active_user() and (is_manager() or teaches_class(class_id)));
revoke insert, update, delete on public.lit_progress, public.lit_sessions from anon, authenticated;
revoke insert, delete on public.lit_writing, public.lit_aloud from anon, authenticated;
revoke all on public.lit_class, public.lit_progress, public.lit_sessions, public.lit_writing, public.lit_aloud from anon;

-- تسجيلات القراءة الجهريّة: حاوية خاصّة، الطاقم يستمع عبر روابط موقّعة، والطالب يرفع برابط رفع موقّع من الخادم.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lit-audio', 'lit-audio', false, 15728640, array['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/aac', 'audio/x-m4a', 'audio/wav'])
on conflict (id) do nothing;
create policy lit_audio_staff_read on storage.objects for select to authenticated using (bucket_id = 'lit-audio' and public.is_active_user());
create policy lit_audio_staff_delete on storage.objects for delete to authenticated using (bucket_id = 'lit-audio' and public.is_active_user());

-- 🤖 تصحيح القراءة الجهريّة بالذكاء الاصطناعي (اختياريّ لكلّ صفّ، مطفأ افتراضيًّا): رفض القراءة إن كثرت أخطاؤها وإعادتها ضمن الوقت نفسه
alter table public.lit_class add column if not exists ai_aloud boolean not null default false;
alter table public.lit_aloud add column if not exists ai jsonb, add column if not exists attempt int not null default 1, add column if not exists limit_secs int;
alter table public.lit_aloud drop constraint if exists lit_aloud_status_check;
alter table public.lit_aloud add constraint lit_aloud_status_check check (status in ('new', 'reviewed', 'passed', 'retry'));

-- ⏱️ التحكم بالوقت لكل صفّ: وقت لكل نشاط، ثوانٍ لكل سؤال، أوقات الفتح، والحدّ اليوميّ للتدريب
-- timing = {read: دقائق لكل نصّ, write: دقائق لكل كتابة, silent: ثوانٍ, aloud: ثوانٍ, q: {spell, ex, read}: ثوانٍ لكل سؤال,
--           open: {days: [0..6], from: 'HH:MM', to: 'HH:MM'} أو null, daily: دقائق يوميًّا} — صفر أو غياب = بلا حدّ
alter table public.lit_class add column if not exists timing jsonb not null default '{}'::jsonb;
alter table public.lit_progress add column if not exists day jsonb not null default '{}'::jsonb;  -- {d: 'YYYY-MM-DD', s: ثوانٍ تدرّبها اليوم}

-- 👁️ ما يظهر للطالب: reveal = {instant: الصحّ/الخطأ بعد كلّ سؤال, score: العلامة والنجوم آخر الجولة, marks: علامات الكتابة} — الافتراضيّ إظهار الكلّ
alter table public.lit_class add column if not exists reveal jsonb not null default '{}'::jsonb;

-- 🧭 رحلة المهارات (lit_journey)
alter table public.lit_progress add column if not exists journey jsonb not null default '{}'::jsonb;
alter table public.lit_sessions drop constraint if exists lit_sessions_track_check;
alter table public.lit_sessions add constraint lit_sessions_track_check check (track in ('read', 'speed', 'spell', 'ex', 'journey'));

-- 🔓 سماح المعلّمة بإعادة نصّ تدريب رسب فيه الطالب اليوم (lit_unlock)
create table if not exists public.lit_unlock (
  id bigserial primary key,
  student_id bigint not null references public.students(id) on delete cascade,
  item text not null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  used_at timestamptz
);
create index if not exists lit_unlock_student on public.lit_unlock(student_id, item);
alter table public.lit_unlock enable row level security;
create policy lit_unlock_read on public.lit_unlock for select to authenticated using (public.is_active_user());
create policy lit_unlock_insert on public.lit_unlock for insert to authenticated with check (
  exists (select 1 from public.students s where s.id = student_id and (public.is_manager() or public.teaches_class(s.class_id)))
);
