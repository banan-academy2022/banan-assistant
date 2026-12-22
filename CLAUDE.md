# دليل التسليم — نظام أكاديمية بنان الإبداعية

> هذا المستودع (banan-assistant) هو تطبيق الطاقم وصفحة الطلاب ودوال Supabase. الدليل نفسه موجود في banan-academy-.

هذا الملف يقرؤه Claude تلقائيًا عند فتح المستودع. فيه كل ما يلزم لمتابعة العمل من أي حساب Claude.
لا أسرار في هذا الملف (لا كلمات سر ولا مفاتيح): كلها محفوظة في Supabase وGitHub Secrets.

## صاحب المشروع وطريقة العمل
- ماجد جمعة، مدير «أكاديمية بنان الإبداعية» (اكتب الاسم هكذا دائمًا، لا «بنان للابتكار»).
- خاطبه بالمذكّر وباللهجة الفلسطينية في المحادثة. نصوص التطبيق والمراسلات الرسمية بالعربية الفصحى.
- ليس مبرمجًا: خطوات واضحة حرفية، ردود قصيرة عملية. يعمل من آيفون ولابتوب ويندوز.
- إذا سأل «شو رأيك» أعطِ رأيًا ولا تنفّذ قبل موافقته.
- واجهات خضراء هادئة من هوية الشعار، بطاقات ولوحات تحكم لا قوائم جافة. لا ألوان حمراء صاخبة.

## قواعد لا تُكسر
- لا تكتب ولا تطلب كلمات سر أو مفاتيح في المحادثة؛ ماجد يدخلها بنفسه في لوحات Supabase/GitHub.
- لا شراء ولا دفع دون عرض سعر وموافقة صريحة كل مرة. لا حذف نهائي دون تأكيد.
- لا أسماء طلاب ترسل للذكاء الاصطناعي (Gemini). ملفات/صور/فيديوهات الطلاب خاصة.
- لا علامات رقمية تظهر للطالب. زيارات الصفوف وتقييم المعلمات للإدارة فقط.
- «ما تحذف اشي من الصفحات بس بدنا نعدل». المراقبون لا يُعيَّنون تلقائيًا. ساعات الدوام تعدّلها الإدارة وأمل فقط.
- كلمة سر شروق تبقى كما هي. حساب ماجد في Supabase يبقى Owner.

## المستودعات (حساب GitHub: banan-academy2022)
| المستودع | المحتوى | النشر |
|---|---|---|
| `banan-academy-` (خاص) | مصدر النظام الرئيسي (React 19 + Vite + TS) — هذا المستودع | يُبنى ثم يُنسخ إلى `banan-academy` |
| `banan-academy` (عام) | ملفات النظام المبنية + `wa-bot/` (بوت واتساب) + `CNAME` | GitHub Pages ← https://banan-academy.com |
| `banan-assistant` | تطبيق الطاقم + صفحة الطلاب `students.html` + دوال Supabase في `supabase/functions` | يُنشر تلقائيًا عند الدفع إلى main ← https://students.banan-academy.com |

### النشر للنظام الرئيسي
```
cd banan-academy- && npm run build:live && git add -A && git commit -m "…" && git push origin HEAD:main
cd ../banan-academy && git pull && cp ../banan-academy-/dist/index.html index.html && cp index.html 404.html \
  && cp ../banan-academy-/dist/*.png . && cp ../banan-academy-/dist/fonts/* fonts/ && cp ../banan-academy-/dist/kiosk/* kiosk/ \
  && git add -A && git commit -m "تحديث: …" && git push origin HEAD:main
```
فحص الأنواع: `npx tsc -p tsconfig.app.json --noEmit` (و`tsc -b` في banan-assistant).
ملاحظة: مكوّنات المولّد (`src/features/materials`, `src/features/students`) موجودة في المستودعين؛ أي تعديل يُطبَّق على الاثنين.

## Supabase
- المشروع `ftplbjqgbqoqajiovwbz`، المنظمة «Banan». الخطة مجانية (تخزين الملفات قرب ٧٩٠ م.ب من ١ غ.ب).
- الوصول من Claude: وصّل «Supabase» كـ Connector بحساب ماجد، أو استعمل Supabase CLI.
- الدوال (Edge Functions) مصدرها في `banan-assistant/supabase/functions` (ونسخ في `banan-academy-/supabase/functions`):
  exam-ai, materials-ai (verify_jwt=false، بنك الأسئلة الليلي بمفتاح x-bank-key)، student-api، lit، mental-math، spelling،
  students-admin، attendance (false)، wa-send (false)، backup-export (false، مفتاح backup_key)، hw-cleanup (false، مفتاح hw_cleanup_key).
- المفاتيح الداخلية في جدول `app_secrets(key, value)` وأسرار الدوال (GEMINI_API_KEY…) في لوحة Supabase.
- مهام pg_cron: bank-nightly (كل ٣ دقائق)، bank-unpause، bank-unpause-quota، hw-video-cleanup (حذف فيديوهات الواجبات بعد موعد التسليم).
- إدخال العلامات يدويًا: `set_config('banan.sync','1',true)` ثم assessment ثم marks ثم `status='sent'`.

## النسخ الاحتياطي
- GitHub Action `backup.yml` هنا: pg_dump كل ليلة، يُحفظ ٩٠ يومًا (يحتاج Secret `SUPABASE_DB_URL`). التفاصيل في BACKUP.md.
- Google Apps Script على حساب الأكاديمية يسحب `backup-export` يوميًا ٤:٠٠ إلى مجلد «نسخ بنان الاحتياطية» في Drive (٦٠ يومًا).

## الدومين
- banan-academy.com من Namecheap (حساب ماجد). DNS: سجلات A لـ GitHub Pages، وCNAME لـ www وstudents ← banan-academy2022.github.io.

## واتساب
- بوت Baileys على جوال أندرويد (Termux) يسحب من `wa_outbox` عبر دوال wa_device_*. الملفات في `banan-academy/wa-bot/`.
- `wa_settings.mode` = phone. الإرسال معطّل حتى تثبيت الجوال وموافقة الرمز من صفحة واتساب في النظام.

## أهم المسارات في الكود
- المولّد: `src/features/materials/MaterialsPage.tsx` (صفحة المادة: مادة جديدة بثلاث طرق + «موادي» مجلد لكل درس).
- الخطط: `src/pages/plans/PlansPages.tsx` — الجدول: `src/pages/timetable/TimetablePages.tsx` و`src/features/timetable/solver.ts`.
- الواجبات: `src/pages/homework/HomeworkPages.tsx` (مرفقات متعددة، فيديو يُحذف بعد التسليم).
- الأدوار والصلاحيات: `src/config/roles.ts`، الأقسام: `src/config/modules.ts`.

## مسارات بنان
- لكل وحدة محطات (الرياضيات حسب الدرس، والعربي والإنجليزي حسب المهارة)، ولكل محطة: فهم الفكرة ← (قراءة جهرية بوقت) ← سهل ← متوسط ← تحدي ← كويز. الطالب يرى نجومًا فقط.
- الجداول `path_*` (الهجرة `20261222_paths.sql`)، ودالة الطالب `paths` (التصحيح على الخادم). `paths-ai` أداة داخلية لاقتطاع صفحات الكتب.
- المشترك في المستودعين: `src/features/paths` (شاشة الطاقم `PathsStaff.tsx`، وعرض الأسئلة `item.tsx`). شاشة الطالب: `banan-assistant/src/student/Paths.tsx`.
- تصحيح القراءة الجهرية: المعلمة تضغط على الكلمات الخاطئة و`path_aloud_review` تقارنها بالحد (`path_class.aloud_errs` و`aloud_errs_extra`)؛ ما زاد يعود للطالب وكلماته ملوّنة. لا تُرسل أصوات الطلاب إلى Gemini (شروطه تمنع التطبيقات لمن هم دون ١٨).
- لا يظهر للطالب إلا ما اعتمدته الإدارة (`status='approved'`، `learn_ok`) وفتحته المعلمة (`path_class`). الأسئلة وإجاباتها في قاعدة البيانات فقط؛ لا تُرفع إلى GitHub (المستودع عام).
- امتحان الوحدة: `path_publish_exam` تحوّله إلى مادة «امتحان» عادية، وعلاماته تنزل مسودة في دفتر العلامات. كتاب الرياضيات ٦٩ يبدأ ترقيمه بعد ٤ صفحات (`page_offset` المسجّل ٠).

## القسم الرئيسي: الخطة ومسارات بنان
- قسم `paths` أول القائمة (المولّد أداة مساندة في آخرها). الشاشة `src/features/paths/Pilot.tsx`: «لوحة التجربة» و«الخطة الجاهزة» (`path_plan`، تكتبها الإدارة وتراها المعلمة).
- التجربة: `pilot_students`، `pilot_tasks`، `pilot_issues`، `homework_done`. المحرّك `pilot_fill`/`pilot_next` ينزّل مهمة اليوم حسب الأداء: المتميّز يقفز إلى التحدي ثم `champ`، والمتعثّر يأخذ `support` (٥ أسئلة على ما أخطأ فيه)، وبعد تكرار التعثّر تُفتح مشكلة `help` لشرح المعلمة. الجمعة والأحد عطلة.
- طالب التجربة يرى «المطلوب منك الآن» ويدخل على المهمة مباشرة دون خريطة. حسابات تجريبية ٦٠–٦٣ في صفّين مؤرشفين (١٢ و١٣) حتى لا تدخل الدفاتر والحضور.
- العمق لا السرعة: محطة جديدة في موعدها فقط (`path_plan`، أو أسبوع بين المحطتين)، و`per_day` مهام من مواد مختلفة. المتميّز: متوسط ← تحدي ← `champ` (أسئلة أعمق، مستوى `champ` في `path_items`) ← كويز. المتعثّر: سهل ← متوسط ← كويز (٦٠٪ حد كافٍ)، والتحدي ليس شرطًا.
- الأخطاء: `path_errors` تصنّف كل فكرة: `fixed` صحّحها، `retry`/`check` يعيدها النظام، `teacher` تكررت بجولتين فأكثر (تظهر للمعلمة، و`path_explain` يسجّل الشرح). وللإدارة: `path_bad_items` (سؤال يخطئ فيه ٧٠٪)، والتخمين السريع، والمهام المتراكمة.
- الدرس عند الطالب ٣ خطوات: افهم ← تدرّب (جولتان على الأكثر) ← أثبت (كويز). هذه القاعدة تحلّ محل تسلسل المستويات أعلاه. لا يرى اسم مستواه، وفي الجولة نوع تفاعلي واحد مع الاختيار وصح/خطأ.
- `pilot_level(student, unit)` مستوى مستقل لكل مادة من آخر ٥ جولات بهامش صعود ونزول، والتغيّر يُسجَّل في `pilot_levels`. صندوق المعلمة `path_inbox` (تبويب «يحتاجون إلى شرح»): فكرة تكررت، أو درس كامل (`path_help_done`)، أو تسجيل. ويصلها تنبيه في `alerts` عند تكرر الخطأ. الحسابات التجريبية ٦٠–٦٥.
- المعلمة التجريبية `demo.teacher`: تنشئها الإدارة من لوحة التجربة، و`pilot_link_teacher` يربطها بالسابع التجريبي (١٢) بكل مواده فقط. `withDemo` يُظهر الصف المؤرشف لها وحدها، وواجباتها تصل إلى الحسابات التجريبية وحدها.
- الخطة تسلسل لا مواعيد (تحلّ محل `path_plan` وقاعدة الأسبوع): تبويب «الخطة» يعرض دروس الوحدة، وصحّ المعلمة عبر `path_step` (`taught`/`aloud`/`quiz`، والأوقات في `path_class`) هو الذي يفتح للطلاب. لا يُتخطى درس، والمحرّك لا ينزّل درسًا بلا `taught_at`. `path_sequence` للحالة والجاهزية، و`path_move` لترتيب الإدارة. ما فُتح قبل التسلسل (`seq=false`، مثل السابع الحقيقي) لا يغلقه التراجع.

## مهارات إضافية تفتحها المعلمة (خارج المنهاج والمسارات)
- لكل مرحلة مهارة واحدة أساسية: السابع «التعبير المتدرّج» مع الحساب الذهني، ولا «لغتي المتقدّمة» لهم. والسادس لاحقًا فهم المقروء. كل شيء جديد يُجرَّب على الصف التجريبي أولًا.
- الفتح من تبويب «الخطة»: المعلمة تفتح من حسابها، ولا علاقة لذلك بـ«شرحت الدرس». `track_seq` (الصف على وضع التحكم)، `track_open` (المفتوح للصف أو لطالب)، `track_step`، `track_mode`. الصلاحية `track_can`: معلمة الرياضيات للحساب الذهني، والعربية للتعبير ولغتي. صف بلا `track_seq` يبقى على السلوك القديم.
- التعبير المتدرّج: `write_stations` (المحتوى في قاعدة البيانات فقط، تعتمده الإدارة عبر `write_approve`)، `write_work`، ودالة `writing`، و`write_review` لتصحيح المعلمة بمعايير لا علامات. الشاشات: `src/student/Writing.tsx`، `src/features/writing`، `src/features/paths/{TrackPlan,WritePlan}.tsx`. لا تُرسل كتابات الطلاب إلى Gemini.
