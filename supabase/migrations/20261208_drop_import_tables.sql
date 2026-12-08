-- حذف جداول الاستيراد المؤقتة بعد انتهاء استيراد الكتب
drop table if exists public.import_tokens;
drop table if exists public.import_log;
