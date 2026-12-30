/* كتالوج أنواع المواد: كل نوع له تصنيف، ووصف قصير، وصورة مصغّرة توضّح شكله. */
import type { MaterialKind } from './templates'

export type Thumb =
  | 'quiz' | 'million' | 'island' | 'password' | 'mission' | 'menu' | 'boxes' | 'snakes' | 'memory' | 'misc'
  | 'board' | 'rules' | 'stations' | 'cmap' | 'mind' | 'summary' | 'info' | 'cards' | 'news' | 'mag' | 'fold' | 'cube'
  | 'comic' | 'story' | 'lab' | 'analogy' | 'evidence' | 'inquiry' | 'aid' | 'sheet' | 'exam' | 'kwiz' | 'steps' | 'shapes'
  | 'divide' | 'garden' | 'shop' | 'train' | 'auto' | 'read' | 'dict' | 'words' | 'diag'

export interface CatalogItem {
  id: string
  cat: string
  title: string
  desc: string
  kind: MaterialKind | 'auto'
  /** للعبة: اللعبة التي تبدأ بها؛ للمطبوعات: شكل الصفحة */
  game?: string
  format?: string
  theme?: string
  modes?: ('solo' | 'teams')[]
  thumb: Thumb
  mathOnly?: boolean
}

export const CATS: { id: string; title: string; hint: string }[] = [
  { id: 'games', title: 'ألعاب على شاشة الصف', hint: 'تفاعلية بالصوت والنقاط — يختار الصف اللعب فرديًا أو في مجموعات قبل البدء' },
  { id: 'math', title: 'ألعاب الرياضيات', hint: 'تظهر في مادة الرياضيات فقط' },
  { id: 'class', title: 'ألعاب وأنشطة صفية مطبوعة', hint: 'تُطبع وتُلعب داخل الصف' },
  { id: 'assess', title: 'التقييم', hint: 'أوراق عمل وكويزات وامتحانات بنموذجين' },
  { id: 'organize', title: 'تلخيص وتنظيم', hint: 'خرائط وملخصات وبطاقات للمراجعة' },
  { id: 'publish', title: 'صحف ومطبوعات إبداعية', hint: 'جرائد ومطويات ومجسمات للطباعة' },
  { id: 'stories', title: 'قصص', hint: 'الدرس على شكل قصة' },
  { id: 'deep', title: 'فهم أعمق', hint: 'تجارب واستقصاء وتصحيح المفاهيم' },
]

const S: ('solo' | 'teams')[] = ['solo', 'teams']
export const CATALOG: CatalogItem[] = [
  { id: 'auto', cat: 'top', title: 'اقتراح تلقائي', desc: 'النظام يختار الأنسب للدرس', kind: 'auto', thumb: 'auto' },
  { id: 'aid', cat: 'top', title: 'عرض تفاعلي', desc: 'شرائح شرح لشاشة الصف', kind: 'aid', thumb: 'aid' },

  { id: 'g-quiz', cat: 'games', title: 'أسئلة وأجوبة', desc: 'مستويات تُفتح بالنجوم أو سباق فرق', kind: 'game', game: 'quiz', modes: S, thumb: 'quiz' },
  { id: 'g-million', cat: 'games', title: 'من سيربح المليون؟', desc: 'سلّم جوائز و٣ وسائل مساعدة', kind: 'game', game: 'millionaire', modes: ['solo'], thumb: 'million' },
  { id: 'g-island', cat: 'games', title: 'جزيرة النجاة', desc: '٦ محطات حتى قارب النجاة', kind: 'game', game: 'island', modes: S, thumb: 'island' },
  { id: 'g-password', cat: 'games', title: 'كلمة المرور', desc: 'كل إجابة صحيحة تكشف حرفًا', kind: 'game', game: 'password', modes: S, thumb: 'password' },
  { id: 'g-mission', cat: 'games', title: 'العملية السرية', desc: '٥ ملفات تكشف رمزًا سريًا', kind: 'game', game: 'mission', modes: S, thumb: 'mission' },
  { id: 'g-menu', cat: 'games', title: 'مطعم المعرفة', desc: 'مقبلات سهلة وطبق رئيسي وحلوىى صعبة', kind: 'game', game: 'restaurant', modes: ['teams', 'solo'], thumb: 'menu' },
  { id: 'g-boxes', cat: 'games', title: 'الصندوق الغامض', desc: 'صناديق فيها أسئلة ومفاجآت', kind: 'game', game: 'boxes', modes: ['teams'], thumb: 'boxes' },
  { id: 'g-snakes', cat: 'games', title: 'سلّم وثعبان', desc: 'أجب إجابة صحيحة ثم ارمِ النرد', kind: 'game', game: 'snakes', modes: ['teams'], thumb: 'snakes' },
  { id: 'g-memory', cat: 'games', title: 'بطاقات الذاكرة', desc: 'اقلب وطابق المصطلح بمعناه', kind: 'game', game: 'memory', modes: S, thumb: 'memory' },
  { id: 'g-misc', cat: 'games', title: 'اكتشف الخطأ', desc: 'صحيحة أم خاطئة؟ ثم التصحيح', kind: 'game', game: 'misc', modes: S, thumb: 'misc' },

  { id: 'm-steps', cat: 'math', title: 'حلّ المسائل خطوة بخطوة', desc: 'أفهم ← أخطّط ← أحلّ ← أتحقّق', kind: 'game', theme: 'steps', modes: S, thumb: 'steps', mathOnly: true },
  { id: 'm-shapes', cat: 'math', title: 'محقق الأشكال', desc: 'تعرّف وتصنيف ومطابقة الأشكال', kind: 'game', theme: 'shapes', modes: S, thumb: 'shapes', mathOnly: true },
  { id: 'm-divide', cat: 'math', title: 'قسّم بالتساوي', desc: 'توزيع على مجموعات متساوية', kind: 'game', theme: 'divide', modes: S, thumb: 'divide', mathOnly: true },
  { id: 'm-garden', cat: 'math', title: 'حديقة الضرب', desc: 'صفوف زهور وجمع متكرر', kind: 'game', theme: 'garden', modes: S, thumb: 'garden', mathOnly: true },
  { id: 'm-shop', cat: 'math', title: 'متجر الجمع والطرح', desc: 'أسعار ومجموع وباقٍ', kind: 'game', theme: 'shop', modes: S, thumb: 'shop', mathOnly: true },
  { id: 'm-train', cat: 'math', title: 'قطار الأعداد', desc: 'أكمل الأعداد الناقصة وقارن', kind: 'game', theme: 'train', modes: S, thumb: 'train', mathOnly: true },

  { id: 'p-snakes', cat: 'class', title: 'سلّم وثعبان مطبوعة', desc: 'لوحة A4 من ٢٠ خانة و٦ بطاقات أسئلة', kind: 'print', format: 'snakes', thumb: 'snakes' },
  { id: 'p-board', cat: 'class', title: 'لعبة لوحة مسار', desc: 'مسار وبطاقات أسئلة ومفاجآت وتحدٍّ', kind: 'print', format: 'board', thumb: 'board' },
  { id: 'p-class', cat: 'class', title: 'لعبة صفية', desc: 'قواعد وأدوات ونقاط وزمن', kind: 'print', format: 'classgame', thumb: 'rules' },
  { id: 'p-stations', cat: 'class', title: 'محطات تعلم', desc: '٤–٦ محطات وجدول تنقّل الفرق', kind: 'print', format: 'stations', thumb: 'stations' },

  { id: 'reading', cat: 'assess', title: 'قراءة وفهم', desc: 'فقرة يقرأها الطالب وأسئلة عليها — من الكتاب أو تلصقها أنت', kind: 'quiz', format: 'reading', thumb: 'read' },
  { id: 'diagnostic', cat: 'assess', title: 'امتحان تشخيصي بالمهارات', desc: 'تختار المهارات، فتظهر لكل طالب نقاط قوته وضعفه في كل مهارة', kind: 'exam', format: 'diagnostic', thumb: 'diag' },
  { id: 'dictation', cat: 'assess', title: 'إملاء', desc: 'يسمع الطالب الجملة على جهازه ويكتبها، وتُصحَّح كلمة كلمة', kind: 'quiz', format: 'dictation', thumb: 'dict' },
  { id: 'wordorder', cat: 'assess', title: 'رتّب الكلمات', desc: 'كلمات مبعثرة يرتّبها الطالب ليكوّن جملة مفيدة', kind: 'quiz', format: 'wordorder', thumb: 'words' },
  { id: 'quiz', cat: 'assess', title: 'كويز', desc: 'ورقي أو على الشاشة — نموذجان', kind: 'quiz', thumb: 'kwiz' },
  { id: 'worksheet', cat: 'assess', title: 'ورقة عمل', desc: 'أسئلة متنوعة ونموذج إجابة', kind: 'worksheet', thumb: 'sheet' },
  { id: 'exam', cat: 'assess', title: 'امتحان', desc: 'عدد الأسئلة والعلامة من اختيارك', kind: 'exam', thumb: 'exam' },

  { id: 'p-cmap', cat: 'organize', title: 'خريطة مفاهيم', desc: 'المفهوم الرئيسي وفروعه وروابطه', kind: 'print', format: 'cmap', thumb: 'cmap' },
  { id: 'p-mind', cat: 'organize', title: 'خريطة ذهنية', desc: 'فروع ملوّنة بكلمات قصيرة وأيقونات', kind: 'print', format: 'mind', thumb: 'mind' },
  { id: 'p-summary', cat: 'organize', title: 'ملخص بصري', desc: 'الدرس كله في صفحة واحدة', kind: 'print', format: 'summary', thumb: 'summary' },
  { id: 'p-info', cat: 'organize', title: 'إنفوجرافيك', desc: 'مقاطع قصيرة متسلسلة بالرموز', kind: 'print', format: 'info', thumb: 'info' },
  { id: 'p-cards', cat: 'organize', title: 'بطاقات تعليمية', desc: 'بطاقات قص للمراجعة، فكرة في كل بطاقة', kind: 'print', format: 'cards', thumb: 'cards' },

  { id: 'p-news', cat: 'publish', title: 'جريدة تعليمية', desc: 'صفحة واحدة بأعمدة وخبر و«هل تعلم؟»', kind: 'print', format: 'news', thumb: 'news' },
  { id: 'p-bulletin', cat: 'publish', title: 'نشرة إخبارية', desc: 'خبر وتقرير ومقابلة تخيلية', kind: 'print', format: 'bulletin', thumb: 'news' },
  { id: 'p-coop', cat: 'publish', title: 'صحيفة تعلم تعاونية', desc: 'مهام وأدوار لكل فريق', kind: 'print', format: 'coop', thumb: 'news' },
  { id: 'p-mag', cat: 'publish', title: 'مجلة تعليمية', desc: 'عدة صفحات: شرح وأنشطة وألغاز', kind: 'print', format: 'mag', thumb: 'mag' },
  { id: 'p-fold', cat: 'publish', title: 'مطوية ثلاثية', desc: '٦ أوجه تُطبع على وجهين وتُطوى', kind: 'print', format: 'fold', thumb: 'fold' },
  { id: 'p-cube', cat: 'publish', title: 'مكعب تعليمي', desc: 'قالب قصّ ولصق بستة أوجه', kind: 'print', format: 'cube', thumb: 'cube' },

  { id: 'p-comic', cat: 'stories', title: 'قصة مصوّرة', desc: '٦–٨ مشاهد بفقاعات حوار', kind: 'print', format: 'comic', thumb: 'comic' },
  { id: 'p-story', cat: 'stories', title: 'قصة قصيرة', desc: 'قصة بشخصيات وحوار و٣ أسئلة', kind: 'print', format: 'story', thumb: 'story' },

  { id: 'p-lab', cat: 'deep', title: 'تجربة تعليمية', desc: 'أدوات آمنة وخطوات وملاحظة واستنتاج', kind: 'print', format: 'lab', thumb: 'lab' },
  { id: 'p-analogy', cat: 'deep', title: 'تشبيه بسيط', desc: 'المفهوم الصعب بمثال من الحياة', kind: 'print', format: 'analogy', thumb: 'analogy' },
  { id: 'p-misc', cat: 'deep', title: 'اكتشف المفاهيم الخاطئة', desc: 'ورقة للطالب ونسخة للمعلم', kind: 'print', format: 'misc', thumb: 'misc' },
  { id: 'p-evidence', cat: 'deep', title: 'مختبر الأدلة', desc: 'ادعاء ← دليل ← تعليل', kind: 'print', format: 'evidence', thumb: 'evidence' },
  { id: 'p-inquiry', cat: 'deep', title: 'مهمة استقصائية', desc: 'موقف واقعي وأدلة ومنتج نهائي', kind: 'print', format: 'inquiry', thumb: 'inquiry' },
]

/* ===== صور مصغّرة (SVG) — توضيح شكل كل نوع ===== */
const G = '#1f7a52', L = '#cfe8d8', P = '#eef7f1', Y = '#e9a92b', B = '#2f6fb3', R = '#c0563f', W = '#fff'
const T = (x: number, y: number, s: string, size = 9, fill = G) => <text x={x} y={y} fontSize={size} fill={fill} textAnchor="middle" fontFamily="Tahoma" fontWeight={700}>{s}</text>
const lines = (x: number, y: number, w: number, n: number, gap = 6) => Array.from({ length: n }, (_, i) => <rect key={i} x={x} y={y + i * gap} width={i === n - 1 ? w * 0.6 : w} height={2.5} rx={1} fill={L} />)
const screen = (c: React.ReactNode) => <><rect x={4} y={4} width={112} height={72} rx={9} fill={G} />{c}</>

const THUMBS: Record<Thumb, React.ReactNode> = {
  auto: <>{T(60, 52, '✨', 34)}</>,
  aid: screen(<><rect x={14} y={14} width={92} height={10} rx={3} fill={W} opacity={.9} /><rect x={14} y={30} width={56} height={4} rx={2} fill={L} /><rect x={14} y={38} width={48} height={4} rx={2} fill={L} /><rect x={76} y={30} width={30} height={30} rx={5} fill={Y} /><circle cx={50} cy={68} r={2} fill={W} /><circle cx={58} cy={68} r={2} fill={L} /><circle cx={66} cy={68} r={2} fill={L} /></>),
  quiz: screen(<><rect x={16} y={12} width={88} height={14} rx={4} fill={W} />{[0, 1, 2, 3].map((i) => <rect key={i} x={i % 2 ? 62 : 16} y={32 + Math.floor(i / 2) * 20} width={42} height={15} rx={5} fill={i === 1 ? '#7fe0a6' : W} />)}</>),
  million: screen(<>{[0, 1, 2, 3, 4].map((i) => <rect key={i} x={74} y={12 + i * 11} width={32} height={8} rx={4} fill={i === 2 ? Y : '#ffffff40'} />)}<rect x={12} y={14} width={54} height={14} rx={4} fill={W} /><rect x={12} y={34} width={25} height={11} rx={4} fill={W} /><rect x={41} y={34} width={25} height={11} rx={4} fill={W} /><rect x={12} y={50} width={25} height={11} rx={4} fill={W} /><rect x={41} y={50} width={25} height={11} rx={4} fill={W} />{T(40, 72, '50:50 · 👥 · 💡', 7, W)}</>),
  island: screen(<>{[0, 1, 2, 3, 4, 5].map((i) => <circle key={i} cx={16 + i * 15} cy={44 - (i % 2) * 8} r={6} fill={i < 3 ? Y : '#ffffff55'} />)}{T(108, 44, '⛵', 16)}<path d="M16 44 Q60 20 104 40" stroke={W} strokeDasharray="3 3" fill="none" /></>),
  password: screen(<>{[0, 1, 2, 3, 4].map((i) => <rect key={i} x={14 + i * 19} y={22} width={16} height={22} rx={4} fill={i % 2 ? '#ffffff40' : W} />)}{T(22, 38, 'م', 11)}{T(60, 38, 'د', 11)}{T(98, 38, 'ة', 11)}{T(60, 64, '🔐', 13)}</>),
  mission: screen(<>{[0, 1, 2, 3, 4].map((i) => <g key={i}><rect x={10 + i * 21} y={20} width={18} height={24} rx={3} fill={i < 2 ? '#bff0cf' : W} />{T(19 + i * 21, 36, i < 2 ? '🔓' : '📁', 10)}</g>)}{T(60, 64, '٣ ٧ ؟ ؟ ؟', 11, W)}</>),
  menu: screen(<>{[0, 1, 2].map((c) => <g key={c}><rect x={10 + c * 35} y={12} width={30} height={56} rx={5} fill="#ffffff30" />{T(25 + c * 35, 24, ['🥗', '🍲', '🍰'][c], 10)}{[0, 1, 2].map((r) => <rect key={r} x={14 + c * 35} y={30 + r * 12} width={22} height={9} rx={3} fill={W} />)}</g>)}</>),
  boxes: screen(<>{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <g key={i}><rect x={12 + (i % 4) * 25} y={14 + Math.floor(i / 4) * 28} width={21} height={23} rx={4} fill={W} />{T(22 + (i % 4) * 25, 31 + Math.floor(i / 4) * 28, i === 5 ? '⭐' : '🎁', 11)}</g>)}</>),
  snakes: <>{Array.from({ length: 20 }, (_, i) => <rect key={i} x={6 + (i % 5) * 22} y={4 + Math.floor(i / 5) * 18} width={20} height={16} rx={2} fill={i === 19 ? Y : (i + Math.floor(i / 5)) % 2 ? L : P} />)}<path d="M28 66 L72 12" stroke="#8a5a2b" strokeWidth={3} /><path d="M80 66 L78 60 M74 54 L76 46" stroke="#8a5a2b" strokeWidth={0} /><path d="M98 20 Q80 34 96 44 Q110 54 92 66" stroke={R} strokeWidth={3.5} fill="none" strokeLinecap="round" /></>,
  memory: screen(<>{Array.from({ length: 8 }, (_, i) => <rect key={i} x={12 + (i % 4) * 25} y={12 + Math.floor(i / 4) * 30} width={21} height={26} rx={4} fill={i === 1 || i === 6 ? '#bff0cf' : W} />)}{T(22, 30, '؟', 11)}{T(47, 30, 'أ', 11)}{T(97, 60, 'أ', 11)}</>),
  misc: <><rect x={8} y={8} width={104} height={64} rx={7} fill={P} stroke={L} />{[0, 1, 2].map((i) => <g key={i}><rect x={16} y={16 + i * 18} width={62} height={4} rx={2} fill={L} /><circle cx={92} cy={18 + i * 18} r={6} fill={i === 1 ? R : G} />{T(92, 21 + i * 18, i === 1 ? '✗' : '✓', 8, W)}</g>)}</>,
  steps: <>{['أفهم', 'أخطّط', 'أحلّ', 'أتحقّق'].map((s, i) => <g key={i}><rect x={91 - i * 29} y={28} width={25} height={24} rx={6} fill={[G, B, Y, '#7b4fb0'][i]} />{T(103.5 - i * 29, 44, s, 7, W)}</g>)}{T(60, 18, '٣ × ٤ = ؟', 11)}</>,
  shapes: <><rect x={12} y={20} width={26} height={26} fill={B} rx={2} /><circle cx={60} cy={33} r={14} fill={Y} /><polygon points="86,47 100,19 114,47" fill={G} />{T(60, 68, '🔍', 13)}</>,
  divide: <>{[0, 1, 2].map((g) => <g key={g}><circle cx={22 + g * 38} cy={44} r={16} fill={P} stroke={L} />{[0, 1, 2].map((k) => <circle key={k} cx={16 + g * 38 + k * 6} cy={44} r={3} fill={R} />)}</g>)}{T(60, 16, '٩ ÷ ٣', 11)}</>,
  garden: <>{Array.from({ length: 12 }, (_, i) => <g key={i}>{T(18 + (i % 4) * 28, 22 + Math.floor(i / 4) * 20, '🌷', 13)}</g>)}{T(60, 76, '٣ × ٤', 9)}</>,
  shop: <><rect x={8} y={8} width={104} height={14} rx={3} fill={R} />{[0, 1, 2].map((i) => <g key={i}><rect x={12 + i * 34} y={28} width={28} height={30} rx={5} fill={P} stroke={L} />{T(26 + i * 34, 46, ['🍎', '🥛', '📘'][i], 12)}<rect x={15 + i * 34} y={60} width={22} height={9} rx={3} fill={Y} /></g>)}</>,
  train: <>{[0, 1, 2, 3].map((i) => <g key={i}><rect x={8 + i * 27} y={26} width={24} height={24} rx={4} fill={i === 0 ? R : i === 2 ? Y : B} />{T(20 + i * 27, 42, ['🚂', '٥', '؟', '٧'][i], i ? 11 : 12, W)}<circle cx={14 + i * 27} cy={54} r={3.5} fill="#333" /><circle cx={26 + i * 27} cy={54} r={3.5} fill="#333" /></g>)}</>,
  board: <><path d="M14 66 H106 V44 H14 V22 H106" stroke={L} strokeWidth={13} fill="none" strokeLinejoin="round" />{Array.from({ length: 13 }, (_, i) => <circle key={i} cx={14 + (i % 5) * 23} cy={66 - Math.floor(i / 5) * 22} r={4} fill={[G, Y, B, R][i % 4]} />)}{T(106, 18, '🏁', 11)}</>,
  rules: <><rect x={22} y={6} width={76} height={68} rx={5} fill={W} stroke={L} />{T(60, 20, '🎯', 11)}{[0, 1, 2, 3].map((i) => <g key={i}><circle cx={84} cy={31 + i * 11} r={3} fill={G} /><rect x={30} y={29.5 + i * 11} width={48} height={3} rx={1} fill={L} /></g>)}</>,
  stations: <>{[0, 1, 2, 3].map((i) => <g key={i}><rect x={8 + (i % 2) * 56} y={8 + Math.floor(i / 2) * 34} width={48} height={28} rx={6} fill={[P, '#fdf3dc', '#e5eef8', '#f1e8f8'][i]} stroke={[G, Y, B, '#7b4fb0'][i]} />{T(32 + (i % 2) * 56, 27 + Math.floor(i / 2) * 34, '١٢٣٤'[i], 12, [G, Y, B, '#7b4fb0'][i])}</g>)}<path d="M58 22 h4 M60 40 v4" stroke={G} /></>,
  cmap: <>{[[16, 10], [84, 10], [10, 62], [86, 62]].map(([x, y], i) => <g key={i}><line x1={60} y1={39} x2={x + 12} y2={y + 6} stroke={G} strokeWidth={1.5} /><rect x={x} y={y} width={24} height={12} rx={4} fill={P} stroke={G} /></g>)}<rect x={40} y={30} width={40} height={18} rx={9} fill={G} />{T(60, 42, 'المفهوم', 8, W)}</>,
  mind: <><circle cx={60} cy={40} r={13} fill={Y} />{[[18, 14, G], [102, 14, B], [14, 64, R], [104, 66, '#7b4fb0'], [60, 6, G], [60, 74, B]].map(([x, y, c], i) => <path key={i} d={`M60 40 Q${(60 + Number(x)) / 2} ${Number(y)} ${x} ${y}`} stroke={String(c)} strokeWidth={4} fill="none" strokeLinecap="round" />)}</>,
  summary: <><rect x={8} y={6} width={104} height={14} rx={4} fill={G} />{[0, 1, 2, 3].map((i) => <g key={i}><rect x={8 + (i % 2) * 54} y={24 + Math.floor(i / 2) * 25} width={50} height={21} rx={4} fill={P} /><circle cx={50 + (i % 2) * 54} cy={34 + Math.floor(i / 2) * 25} r={5} fill={[Y, B, R, G][i]} />{lines(13 + (i % 2) * 54, 29 + Math.floor(i / 2) * 25, 28, 2)}</g>)}</>,
  info: <><rect x={30} y={4} width={60} height={10} rx={3} fill={G} />{[0, 1, 2].map((i) => <g key={i}><circle cx={22} cy={28 + i * 19} r={7} fill={[Y, B, R][i]} />{lines(34, 25 + i * 19, 70, 2)}{i < 2 && <path d={`M22 ${36 + i * 19} v4`} stroke={G} strokeWidth={2} />}</g>)}</>,
  cards: <>{[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={6 + (i % 3) * 37} y={6 + Math.floor(i / 3) * 36} width={33} height={32} rx={4} fill={W} stroke={[G, Y, B][i % 3]} strokeWidth={2} strokeDasharray={i === 0 ? '0' : '0'} />)}{[0, 1, 2, 3, 4, 5].map((i) => <rect key={'h' + i} x={6 + (i % 3) * 37} y={6 + Math.floor(i / 3) * 36} width={33} height={8} rx={3} fill={[G, Y, B][i % 3]} />)}</>,
  news: <><rect x={6} y={4} width={108} height={72} fill={W} stroke={L} /><rect x={12} y={9} width={96} height={9} fill={G} />{T(60, 16, 'جريدة الصف', 7, W)}<rect x={74} y={22} width={34} height={24} fill={L} />{lines(12, 23, 56, 4)}{lines(12, 50, 30, 4)}{lines(48, 50, 30, 4)}<rect x={84} y={50} width={24} height={20} fill="#fdf3dc" stroke={Y} /></>,
  mag: <><rect x={30} y={6} width={50} height={68} fill={W} stroke={L} transform="rotate(-6 55 40)" /><rect x={40} y={6} width={52} height={68} fill={G} /><rect x={46} y={14} width={40} height={8} fill={Y} /><circle cx={66} cy={46} r={12} fill={L} />{T(66, 68, 'العدد ١', 7, W)}</>,
  fold: <>{[0, 1, 2].map((i) => <g key={i}><polygon points={`${10 + i * 34},10 ${42 + i * 34},${i === 1 ? 14 : 6} ${42 + i * 34},${i === 1 ? 70 : 74} ${10 + i * 34},70`} fill={[P, W, '#fdf3dc'][i]} stroke={G} />{lines(15 + i * 34, 22, 22, 4)}</g>)}</>,
  cube: <>{[[46, 6], [22, 30], [46, 30], [70, 30], [94, 30], [46, 54]].map(([x, y], i) => <rect key={i} x={x} y={y} width={24} height={24} fill={[Y, P, G, P, L, P][i]} stroke={G} />)}</>,
  comic: <>{[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={6 + (i % 3) * 37} y={6 + Math.floor(i / 3) * 36} width={34} height={32} rx={2} fill={W} stroke="#333" strokeWidth={1.5} />)}<ellipse cx={22} cy={16} rx={11} ry={6} fill={W} stroke="#333" /><circle cx={24} cy={30} r={5} fill={Y} /><ellipse cx={96} cy={52} rx={11} ry={6} fill={W} stroke="#333" /><circle cx={92} cy={66} r={5} fill={B} /></>,
  story: <><path d="M60 14 Q36 6 10 12 V70 Q36 64 60 72 Q84 64 110 70 V12 Q84 6 60 14 Z" fill={W} stroke={G} /><line x1={60} y1={14} x2={60} y2={72} stroke={G} />{lines(16, 22, 38, 6, 7)}{lines(66, 22, 38, 6, 7)}</>,
  lab: <><path d="M48 10 h24 M52 10 v18 L34 66 h52 L68 28 V10" stroke={G} strokeWidth={2.5} fill={W} /><path d="M40 54 h40 L86 66 H34 Z" fill="#7fe0a6" /><circle cx={56} cy={46} r={2} fill={G} /><circle cx={64} cy={40} r={1.5} fill={G} />{T(98, 30, '🔬', 13)}</>,
  analogy: <><rect x={6} y={18} width={44} height={44} rx={8} fill={P} stroke={G} /><rect x={70} y={18} width={44} height={44} rx={8} fill="#fdf3dc" stroke={Y} />{T(28, 46, '⚛️', 18)}{T(92, 46, '🏠', 18)}{T(60, 44, '=', 16)}</>,
  evidence: <>{[0, 1, 2].map((i) => <g key={i}><rect x={82 - i * 38} y={22} width={32} height={34} rx={5} fill={[P, '#e5eef8', '#fdf3dc'][i]} stroke={[G, B, Y][i]} />{T(98 - i * 38, 44, ['ادعاء', 'دليل', 'تعليل'][i], 7, [G, B, '#8a5a00'][i])}</g>)}<path d="M38 39 h6 M76 39 h6" stroke={G} strokeWidth={2} />{T(60, 16, '🔎', 11)}</>,
  inquiry: <><rect x={18} y={10} width={70} height={60} rx={4} fill="#f3e3c3" stroke="#b88a3c" /><rect x={18} y={10} width={30} height={8} rx={2} fill="#e4c98f" />{T(53, 46, '؟', 26, '#8a5a00')}<circle cx={92} cy={52} r={12} fill="none" stroke={G} strokeWidth={3} /><line x1={100} y1={60} x2={110} y2={70} stroke={G} strokeWidth={4} /></>,
  sheet: <><rect x={22} y={4} width={76} height={72} rx={3} fill={W} stroke={L} /><rect x={28} y={9} width={64} height={9} rx={2} fill={P} stroke={G} />{[0, 1, 2].map((i) => <g key={i}><rect x={28} y={23 + i * 17} width={36} height={3} rx={1} fill={G} />{lines(28, 29 + i * 17, 64, 2, 5)}</g>)}</>,
  exam: <><rect x={22} y={4} width={76} height={72} rx={3} fill={W} stroke={L} /><rect x={28} y={9} width={64} height={11} rx={2} fill={G} />{T(80, 17, '/٢٠', 7, W)}{[0, 1, 2, 3].map((i) => <g key={i}><circle cx={88} cy={28 + i * 12} r={2.5} fill={G} />{lines(30, 27 + i * 12, 52, 1)}</g>)}</>,
  diag: <>{[['#2e9d5b', 52], ['#e0a422', 34], ['#d9534f', 18], ['#2e9d5b', 46]].map(([c, w], i) => <g key={i}><rect x={10} y={12 + i * 15} width={30} height={9} rx={3} fill={L} /><rect x={46} y={12 + i * 15} width={w as number} height={9} rx={3} fill={c as string} /></g>)}</>,
  dict: <><circle cx={30} cy={40} r={16} fill={G} /><path d="M24 34v12l10-6z" fill={W} />{[0, 1].map((i) => <rect key={i} x={54} y={28 + i * 18} width={58} height={4} rx={2} fill={L} />)}<rect x={54} y={22} width={34} height={4} rx={2} fill={G} /></>,
  words: <>{[['الطالب', 10, 14], ['يحب', 64, 14], ['القراءة', 34, 32]].map(([t, x, y]) => <g key={t as string}><rect x={x as number} y={y as number} width={44} height={14} rx={5} fill={P} stroke={L} /></g>)}<rect x={10} y={56} width={100} height={14} rx={5} fill={'#7fe0a6'} /></>,
  read: <><rect x={8} y={8} width={62} height={64} rx={5} fill={W} stroke={G} strokeWidth={1.5} />{lines(14, 16, 50, 7, 7)}<rect x={76} y={12} width={38} height={12} rx={4} fill={G} />{[0, 1, 2].map((i) => <rect key={i} x={76} y={30 + i * 14} width={38} height={10} rx={4} fill={i === 1 ? '#7fe0a6' : P} stroke={L} />)}</>,
  kwiz: <><rect x={8} y={10} width={50} height={60} rx={3} fill={W} stroke={L} />{lines(13, 18, 40, 6, 7)}<rect x={64} y={10} width={50} height={60} rx={6} fill={G} />{[0, 1, 2].map((i) => <rect key={i} x={70} y={24 + i * 14} width={38} height={10} rx={4} fill={W} />)}</>,
}

export function CatalogThumb({ id }: { id: Thumb }) {
  return <svg viewBox="0 0 120 80" className="mg-thumb" aria-hidden="true">{THUMBS[id]}</svg>
}

/** اسم المادة المحفوظة حسب نوعها الدقيق (مطبوعة أو لعبة محددة) */
export function itemOf(content: Record<string, unknown>): CatalogItem | undefined {
  if (content.format === 'html') return { id: 'html', cat: 'top', title: '✨ نشاط تفاعلي', desc: 'ملف HTML رفعته المعلمة', kind: 'aid' } as CatalogItem
  if (['reading', 'dictation', 'wordorder', 'diagnostic'].includes(String(content.format))) return CATALOG.find((c) => c.id === content.format)
  if (content.kind === 'print') return CATALOG.find((c) => c.kind === 'print' && c.format === content.format)
  if (content.kind === 'game' && content.theme) return CATALOG.find((c) => c.theme === content.theme)
  if (content.kind === 'game' && content.startGame) return CATALOG.find((c) => c.game === content.startGame)
  return undefined
}
