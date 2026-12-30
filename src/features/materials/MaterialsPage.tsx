/**
 * مولّد المواد — المعلمة تختار الصف ← الكتاب ← الدرس ← نوع المادة، والنظام يبني المادة من صفحات الكتاب.
 * الإدارة ترفع كتب كل صف ومادة مرة واحدة من تبويب «مكتبة الكتب».
 */
import { supabase } from '../../lib/supabase'
import { convertExamFile } from './fileImport'
import type { Stage } from './fileImport'
import { BookOpen, ChevronLeft, Download, Send, ExternalLink, FileText, Library as LibraryIcon, School, Trash2, Upload, Users, User, Wand2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { Checkbox, ConfirmDialog, Dialog, EmptyState, ErrorMessage, LoadingState, Notice, PageHeader, Panel, Row, SelectField, StatusBadge, Tabs } from '../../components/ui'
import { LiveOnly, loadAcademic, nameOf, useLoader, useToast } from '../../pages/admin/shared'
import type { AcademicData } from '../../pages/admin/shared'
import { formatLongDate, num } from '../../lib/dates'
import { BOOK_KIND_LABEL, booksApi, lessonsApi, materialsApi } from './api'
import type { BankStatus, BookKind, Difficulty, Lesson, Material, Textbook } from './api'
import { EXAM_LABEL, KIND_LABEL, activityDoc, buildMaterialDoc } from './templates'
import { CATALOG, CATS, CatalogThumb, itemOf } from './catalog'

/** الأنواع الأكثر استعمالًا: تظهر أولًا */
const FAVS = ['worksheet', 'quiz', 'exam', 'reading', 'dictation', 'g-quiz']
import { PagePicker } from './PagePicker'
import { CLAUDE_PROMPT, parseClaude } from './claudeImport'
import type { ImportResult } from './claudeImport'
import { SENDABLE, SendToStudents, isHtmlAct } from '../students/StaffStudents'
import { assignApi } from '../students/api'
import type { ExamType, MaterialKind } from './templates'
import './materials.css'

const LEVELS: { id: Difficulty; label: string }[] = [{ id: 'easy', label: 'مبسّط' }, { id: 'normal', label: 'عادي' }, { id: 'hard', label: 'متقدّم' }]
const MARK_PRESETS = [10, 20, 30, 40]
const QTYPES: { id: string; label: string }[] = [{ id: 'mcq', label: 'اختيار من متعدد' }, { id: 'tf', label: 'صح أو خطأ' }, { id: 'fill', label: 'أكمل الفراغ' }, { id: 'order', label: 'رتّب' }]


interface MgData extends AcademicData { books: Textbook[] }
async function loadAll(): Promise<MgData> {
  const [a, books] = await Promise.all([loadAcademic(), booksApi.list()])
  return { ...a, books }
}

/* التنقل: #materials-c5 = صف، #materials-c5-s3 = مادة داخل الصف (يدعم زر الرجوع في الجوال) */
type Nav = { classId: number | null; subjectId: number | null }
const readNav = (): Nav => {
  const m = window.location.hash.match(/^#materials-c(\d+)(?:-s(\d+))?$/)
  return m ? { classId: Number(m[1]), subjectId: m[2] ? Number(m[2]) : null } : { classId: null, subjectId: null }
}
function useNav() {
  const [nav, setNav] = useState<Nav>(readNav)
  useEffect(() => {
    const on = () => setNav(readNav())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const go = (n: Nav) => {
    window.location.hash = n.classId == null ? 'materials' : `materials-c${n.classId}${n.subjectId != null ? `-s${n.subjectId}` : ''}`
    setNav(n)
    window.scrollTo({ top: 0 })
  }
  return { nav, go }
}

export function MaterialsPage({ onBack }: { onBack?: () => void } = {}) {
  const { user, can } = useAuth()
  const manager = user?.role === 'admin' || user?.role === 'assistant' || can('library.add')
  const loader = useLoader(loadAll)
  const { nav, go } = useNav()
  const d = loader.data
  const cls = d?.classes.find((c) => c.id === nav.classId)
  const sub = d?.subjects.find((s) => s.id === nav.subjectId)
  // يتذكّر آخر صف ومادة: عند الدخول للمولّد يفتح عليهما مباشرة (مرة واحدة عند الفتح)
  const restored = useRef(false)
  useEffect(() => {
    if (nav.classId != null && nav.subjectId != null) { try { localStorage.setItem('gen.last', JSON.stringify(nav)) } catch { /* */ } }
  }, [nav])

  // ما يحق لكل مستخدم: الإدارة كل ربط صف/مادة، والمعلمة تكليفاتها فقط
  const pairs = useMemo(() => {
    if (!d) return []
    const raw = manager ? d.links : d.teaching.filter((t) => t.teacherId === user?.id && !t.endDate).map((t) => ({ classId: t.classId, subjectId: t.subjectId }))
    const seen = new Set<string>()
    return raw.filter((p) => { const k = `${p.classId}-${p.subjectId}`; if (seen.has(k)) return false; seen.add(k); return true })
  }, [d, manager, user])

  const crumbs = (
    <nav className="mg-crumbs" aria-label="المسار">
      <button type="button" onClick={() => go({ classId: null, subjectId: null })} aria-current={!cls}>الصفوف</button>
      {cls && <><ChevronLeft size={15} /><button type="button" onClick={() => go({ classId: cls.id, subjectId: null })} aria-current={!sub}>{cls.name}</button></>}
      {cls && sub && <><ChevronLeft size={15} /><span aria-current="page">{sub.name}</span></>}
    </nav>
  )

  useEffect(() => {
    if (restored.current || !d) return
    restored.current = true
    if (nav.classId != null) return
    try {
      const l = JSON.parse(localStorage.getItem('gen.last') ?? 'null') as Nav | null
      if (l && pairs.some((p) => p.classId === l.classId && p.subjectId === l.subjectId)) go(l)
    } catch { /* */ }
  }, [d, pairs]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <PageHeader onBack={onBack} title="مولّد المواد" subtitle={manager ? 'اختر الصف ثم المادة: أنشئ المواد، أو ارفع الكتب ونظّم دروسها.' : 'اختاري الصف ثم المادة، وأنشئي المادة من كتاب الصف.'} icon={Wand2} />
      <LiveOnly>
        {loader.loading ? <LoadingState rows={4} height={110} /> : loader.error ? <ErrorMessage message={loader.error} onRetry={loader.reload} /> : (
          <div style={{ display: 'grid', gap: 14 }}>
            {crumbs}
            {cls && sub && pairs.some((p) => p.classId === cls.id && p.subjectId === sub.id)
              ? <Workspace key={`${cls.id}-${sub.id}`} d={d!} classId={cls.id} subjectId={sub.id} manager={manager} reload={loader.reload} />
              : cls ? <SubjectGrid d={d!} classId={cls.id} pairs={pairs} manager={manager} onOpen={(sid) => go({ classId: cls.id, subjectId: sid })} />
              : <ClassGrid d={d!} pairs={pairs} manager={manager} onOpen={(cid) => go({ classId: cid, subjectId: null })} />}
          </div>
        )}
      </LiveOnly>
    </>
  )
}

/* ================= الصفوف ================= */
function ClassGrid({ d, pairs, manager, onOpen }: { d: MgData; pairs: { classId: number; subjectId: number }[]; manager: boolean; onOpen: (id: number) => void }) {
  const classes = d.classes.filter((c) => c.status === 'active' && pairs.some((p) => p.classId === c.id)).sort((a, b) => a.sortOrder - b.sortOrder)
  if (!classes.length) return manager
    ? <EmptyState icon={School} title="لا توجد صفوف مرتبطة بمواد" text="اربط المواد بالصفوف من نظام بنان (الطلاب والصفوف) لتظهر هنا." />
    : <EmptyState icon={School} title="لا توجد صفوف مسندة إليكِ بعد" text="تُحدَّد الصفوف والمواد من الإدارة ضمن التكليفات التدريسية." />
  return (
    <div className="mg-grid">
      {classes.map((c) => {
        const subs = pairs.filter((p) => p.classId === c.id)
        const withBooks = subs.filter((p) => d.books.some((b) => b.gradeLevel === c.gradeLevel && b.subjectId === p.subjectId)).length
        const names = subs.map((p) => d.subjects.find((s) => s.id === p.subjectId)?.name).filter(Boolean)
        return (
          <button key={c.id} type="button" className="mg-card" onClick={() => onOpen(c.id)}>
            <span className="mg-card-ico"><School size={22} /></span>
            <b>{c.name}</b>
            <small>{manager ? `${num(subs.length)} مواد` : names.join('، ')}</small>
            <span className={`mg-tag${withBooks < subs.length ? ' warn' : ''}`}>
              {withBooks === subs.length ? 'الكتب جاهزة' : withBooks ? `كتب ${num(withBooks)} من ${num(subs.length)}` : 'لا كتب بعد'}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/* ================= مواد الصف ================= */
function SubjectGrid({ d, classId, pairs, manager, onOpen }: { d: MgData; classId: number; pairs: { classId: number; subjectId: number }[]; manager: boolean; onOpen: (id: number) => void }) {
  const cls = d.classes.find((c) => c.id === classId)!
  const subs = pairs.filter((p) => p.classId === classId)
    .map((p) => d.subjects.find((s) => s.id === p.subjectId)).filter((s): s is NonNullable<typeof s> => !!s && s.status === 'active')
    .sort((a, b) => a.sortOrder - b.sortOrder)
  if (!subs.length) return <EmptyState icon={BookOpen} title="لا توجد مواد لهذا الصف" text={manager ? 'اربط المواد بهذا الصف من نظام بنان.' : 'هذا الصف غير مسند إليكِ.'} />
  return (
    <>
      {cls.gradeLevel == null && <Notice tone="warn">لم يُحدَّد مستوى هذا الصف في إعدادات نظام بنان، فلا يمكن ربطه بالكتب.</Notice>}
      <div className="mg-grid">
        {subs.map((s) => {
          const books = d.books.filter((b) => b.gradeLevel === cls.gradeLevel && b.subjectId === s.id)
          const teachers = d.teaching.filter((t) => t.classId === classId && t.subjectId === s.id && !t.endDate).map((t) => nameOf(d.staff, t.teacherId))
          return (
            <button key={s.id} type="button" className="mg-card" onClick={() => onOpen(s.id)}>
              <span className="mg-card-ico"><BookOpen size={22} /></span>
              <b>{s.name}</b>
              {manager && <small>{teachers.length ? teachers.join('، ') : 'بدون معلمة مسندة'}</small>}
              <span className={`mg-tag${books.length ? '' : ' warn'}`}>{books.length ? `${num(books.length)} ملف` : 'لا كتب بعد'}</span>
            </button>
          )
        })}
      </div>
    </>
  )
}

/* ================= مساحة المادة: إنشاء، محفوظة، كتب ================= */
const MAT_FILTERS: { id: string; label: string; test: (m: Material) => boolean }[] = [
  { id: 'all', label: 'الكل', test: () => true },
  { id: 'worksheet', label: 'أوراق عمل', test: (m) => m.kind === 'worksheet' },
  { id: 'quiz', label: 'كويزات', test: (m) => m.kind === 'quiz' },
  { id: 'exam', label: 'امتحانات', test: (m) => m.kind === 'exam' },
  { id: 'game', label: 'ألعاب', test: (m) => m.kind === 'game' },
  { id: 'html', label: 'أنشطة تفاعلية', test: (m) => isHtmlAct(m.content) },
  { id: 'other', label: 'وسائل ومطبوعات', test: (m) => (m.kind === 'aid' || m.kind === 'print') && !isHtmlAct(m.content) },
]
type WsMode = 'home' | 'make' | 'paste' | 'html' | 'books'
function Workspace({ d, classId, subjectId, manager, reload }: { d: MgData; classId: number; subjectId: number; manager: boolean; reload: () => void }) {
  const { user } = useAuth()
  const toast = useToast()
  const cls = d.classes.find((c) => c.id === classId)!
  const sub = d.subjects.find((s) => s.id === subjectId)!
  const grade = cls.gradeLevel
  const books = grade == null ? [] : d.books.filter((b) => b.gradeLevel === grade && b.subjectId === subjectId)
  const [mode, setMode] = useState<WsMode>('home')
  const [flt, setFlt] = useState('all')
  const [history, setHistory] = useState<Material[] | null>(null)
  const [open, setOpen] = useState<Material | null>(null)
  const [del, setDel] = useState<Material | null>(null)
  useEffect(() => { if (grade != null) materialsApi.list(grade, subjectId).then(setHistory).catch(() => setHistory([])); else setHistory([]) }, [grade, subjectId])
  const [lnames, setLnames] = useState<Record<number, { title: string; ord: number }>>({})
  const [openL, setOpenL] = useState<string | null>(null)
  const lkey = (history ?? []).map((m) => m.id).join(',')
  useEffect(() => { if (history?.length) materialsApi.lessonNames(history).then(setLnames).catch(() => {}) }, [lkey]) // eslint-disable-line react-hooks/exhaustive-deps
  const created = (m: Material) => { setHistory((h) => [m, ...(h ?? [])]); setMode('home'); setFlt('all'); setOpenL(null); setOpen(m) }
  const list = history ?? []
  const shown = list.filter((m) => MAT_FILTERS.find((f) => f.id === flt)!.test(m))
  const noGrade = <Notice tone="warn">لم يُحدَّد مستوى هذا الصف في إعدادات نظام بنان، فلا يمكن ربطه بالكتب.</Notice>
  const back = <button type="button" className="btn btn-ghost btn-sm mg-back" onClick={() => setMode('home')}>→ رجوع إلى موادي</button>
  const WAYS: { id: WsMode; icon: string; title: string; text: string }[] = [
    { id: 'make', icon: '📖', title: 'من الكتاب', text: 'ورقة عمل، كويز، امتحان، لعبة… يولّدها الذكاء الاصطناعي من دروس الكتاب' },
    { id: 'paste', icon: '📋', title: 'امتحان أو ورقة جاهزة', text: 'ملف PDF أو Word أو صورة، أو نص من Claude وChatGPT، يتحوّل إلى إلكتروني' },
    { id: 'html', icon: '✨', title: 'نشاط تفاعلي', text: 'ملف HTML (لعبة أو نشاط) يفتحه الطالب على جهازه' },
  ]
  return (
    <>
      <header className="mg-ws-head">
        <div><small>{cls.name}</small><h2>{sub.name}</h2></div>
        {grade != null && mode !== 'books' && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMode('books')}><LibraryIcon size={16} /> كتب المادة{books.length ? ` (${num(books.length)})` : ''}</button>
        )}
      </header>

      {mode === 'home' && (
        <>
          <section className="mg-new">
            <h3>＋ مادة جديدة</h3>
            <div className="mg-ways">
              {WAYS.map((w) => (
                <button key={w.id} type="button" className="mg-way" onClick={() => setMode(w.id)}>
                  <span className="mg-way-ic">{w.icon}</span><b>{w.title}</b><small>{w.text}</small>
                </button>
              ))}
            </div>
          </section>
          <Panel title={`موادي — ${sub.name} ${cls.name}`}>
            {history === null ? <LoadingState rows={3} /> : !list.length ? <EmptyState icon={FileText} title="لا توجد مواد بعد" text="كل مادة تُنشأ لهذه المادة تظهر هنا لكِ ولزميلاتك." /> : (
              <>
                <div className="chips mg-flt">
                  {MAT_FILTERS.map((f) => ({ f, n: list.filter(f.test).length })).filter((x) => x.f.id === 'all' || x.n > 0).map(({ f, n }) => (
                    <button key={f.id} type="button" className={`chip-btn${flt === f.id ? ' on' : ''}`} onClick={() => setFlt(f.id)}>{f.label} ({num(n)})</button>
                  ))}
                </div>
                {(() => {
                  // مجلد لكل درس (بترتيب الكتاب)، وبداخله أوراق العمل والكويزات وغيرها؛ وما لا درس له في «مواد عامة»
                  const groups = new Map<string, { ord: number; items: Material[] }>()
                  for (const m of shown) {
                    const l = lnames[m.id], k = l?.title ?? 'مواد عامة'
                    const g = groups.get(k) ?? { ord: l ? l.ord : 1e9, items: [] }
                    g.items.push(m); groups.set(k, g)
                  }
                  const gs = [...groups.entries()].sort((x, y) => x[1].ord - y[1].ord)
                  const kindOf = (m: Material) => itemOf(m.content)?.title ?? KIND_LABEL[m.kind]
                  return gs.map(([k, g]) => {
                    const isOpen = openL === k || gs.length === 1
                    const counts = [...new Set(g.items.map(kindOf))].map((t) => `${t} ${num(g.items.filter((m) => kindOf(m) === t).length)}`)
                    return (
                      <div key={k} className={`mg-fold${isOpen ? ' open' : ''}`}>
                        <button type="button" className="mg-fold-h" onClick={() => setOpenL(isOpen ? null : k)} aria-expanded={isOpen}>
                          <span className="mg-fold-ic">{isOpen ? '📂' : '📁'}</span>
                          <span className="mg-fold-t"><b>{k}</b><small>{counts.join(' · ')}</small></span>
                          <span className="mg-fold-n">{num(g.items.length)}</span>
                        </button>
                        {isOpen && g.items.map((m) => (
                          <Row key={m.id} title={`${kindOf(m)}${m.content?.part ? ` (الجزء ${num(Number(m.content.part))})` : ''}`} onClick={() => setOpen(m)}
                            sub={`${m.title} · ${nameOf(d.staff, m.createdBy)} · ${formatLongDate(new Date(m.createdAt))}${m.pageFrom ? ` · ص ${num(m.pageFrom)}–${num(m.pageTo ?? m.pageFrom)}` : ''}`}
                            trailing={(m.createdBy === user?.id || manager) ? (
                              <span role="button" tabIndex={0} aria-label="حذف" className="icon-btn" onClick={(e) => { e.stopPropagation(); setDel(m) }}
                                onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); setDel(m) } }}><Trash2 size={17} /></span>
                            ) : undefined} />
                        ))}
                      </div>
                    )
                  })
                })()}
              </>
            )}
          </Panel>
        </>
      )}

      {mode === 'make' && <>{back}{grade == null ? noGrade
        : !books.length ? <EmptyState icon={LibraryIcon} title="لم تُرفع كتب لهذه المادة بعد"
            text={manager ? 'ارفع كتاب المادة أولًا من «كتب المادة».' : 'تُرفع الكتب من الإدارة. تواصلي معها لإضافة كتاب المادة.'}
            action={manager ? <button type="button" className="btn btn-primary" onClick={() => setMode('books')}><Upload size={18} /> رفع الكتاب</button> : undefined} />
        : <>{manager && <BankCard />}<Maker books={books} classId={classId} subjectName={sub.name} manager={manager} onOpen={setOpen} onCreated={created} /></>}</>}

      {mode === 'paste' && <>{back}{grade == null ? noGrade : <PastePage fixed={{ classId, subjectId }} onSaved={created} />}</>}

      {mode === 'html' && <>{back}{grade == null ? noGrade : <HtmlImport classId={classId} subjectId={subjectId} grade={grade} onCreated={created} />}</>}

      {mode === 'books' && <>{back}{grade != null && <BooksPanel d={d} grade={grade} subjectId={subjectId} reload={reload} />}</>}

      {open && <Viewer m={open} onClose={() => setOpen(null)} onChange={(m) => { setOpen(m); setHistory((h) => (h ?? []).map((x) => (x.id === m.id ? m : x))) }} canEdit={open.createdBy === user?.id || manager} />}
      <ConfirmDialog open={!!del} title="حذف المادة" danger confirmLabel="حذف" message={`سيتم حذف «${del?.title ?? ''}» نهائيًا.`}
        onClose={() => setDel(null)} onConfirm={async () => {
          if (!del) return
          try { await materialsApi.remove(del.id); setHistory((h) => (h ?? []).filter((x) => x.id !== del.id)); toast.ok('حُذفت المادة') } catch (e) { toast.fail(e) }
          setDel(null)
        }} />
      {toast.node}
    </>
  )
}


/* ================= بنك الأسئلة الليلي: حالة مختصرة للإدارة ================= */
function BankCard() {
  const [st, setSt] = useState<BankStatus | null>(null)
  const [cap, setCap] = useState('')
  const toast = useToast()
  useEffect(() => { materialsApi.bankStatus().then((x) => { setSt(x); setCap(String(x?.cap ?? '')) }).catch(() => {}) }, [])
  if (!st) return null
  const total = st.done + st.pending + st.failed
  const paused = st.pausedUntil && new Date(st.pausedUntil) > new Date()
  return (
    <div className="mg-bank">
      <div className="mg-bank-row">
        <b>⚡ بنك الأسئلة</b>
        <span>{num(st.done)} من {num(total)} درسًا جاهز</span>
        <div className="mg-bank-bar"><i style={{ width: `${total ? Math.round((st.done / total) * 100) : 0}%` }} /></div>
      </div>
      <div className="mg-bank-row mg-bank-sub">
        <span>الليلة: {num(st.tonight)} / {num(st.cap)}</span>
        <span>طلبات الذكاء اليوم: {num(st.usageToday)}{st.quotaToday ? ` · حصة منتهية ${num(st.quotaToday)} مرة` : ''}</span>
        <span>هذا الشهر: {num(st.usageMonth)}</span>
        {paused && <StatusBadge tone="warn">متوقف حتى الليلة القادمة (انتهت الحصة)</StatusBadge>}
        {st.failed > 0 && <StatusBadge tone="danger">{num(st.failed)} درس تعذّر</StatusBadge>}
        <label className="mg-bank-cap">حد الليلة
          <input inputMode="numeric" value={cap} onChange={(e) => setCap(e.target.value.replace(/\D/g, ''))}
            onBlur={async () => { const n = Number(cap); if (!n || n === st.cap) return; try { await materialsApi.bankSetCap(n); setSt({ ...st, cap: n }); toast.ok('تم') } catch (e) { toast.fail(e) } }} />
        </label>
      </div>
    </div>
  )
}

/* ================= رفع نشاط تفاعلي (HTML) ================= */
function HtmlImport({ classId, subjectId, grade, onCreated }: { classId: number; subjectId: number; grade: number; onCreated: (m: Material) => void }) {
  const toast = useToast()
  const [html, setHtml] = useState('')
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const take = (text: string, name?: string) => {
    if (text.length > 2_000_000) return toast.fail(new Error('الملف كبير جدًا (أكثر من ٢ م.ب). إن كانت فيه صور كثيرة، فصغّرها أو ضعها روابط.'))
    if (!/<(html|body|div|script|canvas|svg|p|h1|button)\b/i.test(text)) return toast.fail(new Error('هذا لا يبدو ملف HTML.'))
    setHtml(text)
    const t = text.match(/<title[^>]*>([^<]{1,120})<\/title>/i)?.[1]?.trim()
    if (!title) setTitle(t || (name ?? '').replace(/\.html?$/i, ''))
  }
  const save = async () => {
    if (!html || title.trim().length < 2) return
    setBusy(true)
    try {
      const m = await materialsApi.importContent({ classId, subjectId, gradeLevel: grade, content: { kind: 'aid', format: 'html', title: title.trim(), html } })
      setHtml(''); setTitle(''); toast.ok('حُفظ النشاط'); onCreated(m)
    } catch (e) { toast.fail(e) } finally { setBusy(false) }
  }
  return (
    <Panel title="رفع نشاط تفاعلي">
      <div className="mg-html">
        <p className="muted">ارفعي ملف HTML (لعبة، نشاط، عرض تفاعلي…) أنتجتِه بأي أداة مثل Claude. يعمل على جهاز الطالب داخل إطار معزول لا يصل إلى حسابه أو بياناته، ثم تُرسلينه للطلاب كمهمة.</p>
        {!html ? (
          <>
            <label className="hw-drop"><Upload size={18} /> اختيار ملف HTML
              <input type="file" accept=".html,.htm,text/html" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) take(await f.text(), f.name) }} />
            </label>
            <details><summary>أو الصقي الكود</summary>
              <textarea className="input" rows={6} dir="ltr" placeholder="<!DOCTYPE html>…" onChange={(e) => { if (e.target.value.trim().length > 50) take(e.target.value) }} />
            </details>
          </>
        ) : (
          <>
            <label className="field"><span>اسم النشاط (يظهر للطالب)</span><input className="input" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
            <iframe className="mg-frame" title="معاينة" srcDoc={activityDoc(html)} sandbox="allow-scripts allow-forms allow-modals" />
            <div className="chips">
              <button type="button" className="btn btn-primary" disabled={busy || title.trim().length < 2} onClick={save}>{busy ? 'جارٍ الحفظ…' : 'احفظ النشاط'}</button>
              <button type="button" className="btn btn-ghost" onClick={() => { setHtml(''); setTitle('') }}>إلغاء</button>
            </div>
            <small className="muted">جرّبيه في المعاينة أولًا. إذا كان يعتمد على الإنترنت (صور أو مكتبات من مواقع خارجية) فسيحتاج الجهاز إلى اتصال.</small>
          </>
        )}
      </div>
      {toast.node}
    </Panel>
  )
}

/* ================= إنشاء مادة ================= */
function Maker({ books, classId, subjectName, manager, onCreated, onOpen }: { books: Textbook[]; classId: number; subjectName: string; manager: boolean; onCreated: (m: Material) => void; onOpen: (m: Material) => void }) {
  const toast = useToast()
  const [bookId, setBookId] = useState<number | null>(null)
  const book = books.find((b) => b.id === bookId) ?? books[0]
  const [lessons, setLessons] = useState<Lesson[]>([])
  const [lessonId, setLessonId] = useState<number | null>(null)
  const [byPages, setByPages] = useState(false)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const isMath = /رياض/.test(subjectName)
  const cats = [{ id: 'top', title: 'مقترح', hint: 'اقتراح تلقائي أو عرض شرح' }, ...CATS.filter((c) => c.id !== 'math' || isMath)]
  const [cat, setCat] = useState(isMath ? 'math' : 'games')
  const [more, setMore] = useState(false) // الأنواع الستة الأكثر استعمالًا أولًا، والباقي عند الطلب
  const [pickId, setPickId] = useState('worksheet')
  const pick = CATALOG.find((c) => c.id === pickId)!
  const kind: MaterialKind | 'auto' = pick.kind
  const [note, setNote] = useState('')
  const [passage, setPassage] = useState('')
  const [rd, setRd] = useState({ src: 'book' as 'book' | 'paste' | 'ai', topic: '', textType: 'قصة', lines: '8', goals: [] as string[], extract: '' })
  const setR = (p: Partial<typeof rd>) => setRd((x) => ({ ...x, ...p }))
  const [level, setLevel] = useState<Difficulty>('normal')
  const [qCount, setQCount] = useState('')
  const [marks, setMarks] = useState('')
  const [busy, setBusy] = useState(false)
  const [picker, setPicker] = useState(false)
  const [qtypes, setQtypes] = useState<string[]>(['mcq', 'tf', 'fill'])
  const [gLv, setGLv] = useState(3)
  const [gPer, setGPer] = useState(7)
  const [dg, setDg] = useState({ skills: [] as string[], extra: [] as string[], per: 3, custom: '', busy: false })
  const toggleSkill = (k: string) => setDg((x) => ({ ...x, skills: x.skills.includes(k) ? x.skills.filter((y) => y !== k) : [...x.skills, k].slice(0, 12) }))
  const askTypes = kind === 'game' && !pick.theme && pick.game !== 'memory' && pick.game !== 'misc'

  const [bank, setBank] = useState<Record<number, Material[]>>({})
  useEffect(() => { setLessonId(null); setLessons([]); setBank({}); if (book) lessonsApi.list([book.id]).then((l) => { setLessons(l); setByPages(!l.length); materialsApi.bankFor(l.map((x) => x.id)).then(setBank).catch(() => {}) }).catch(() => setByPages(true)) }, [book?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const graded = kind === 'exam' || kind === 'quiz'
  const lesson = lessons.find((l) => l.id === lessonId)
  const range = byPages ? { a: Number(from), b: Number(to || from) } : lesson ? { a: lesson.pageFrom, b: lesson.pageTo } : null
  // العدد الافتراضي يكبر مع عدد الصفحات: امتحان ٢٠–٤٠ سؤالًا، كويز ١٢–٢٠
  const nPages = range && range.b >= range.a ? range.b - range.a + 1 : 6
  const defCount = pick.format === 'dictation' ? 8 : pick.format === 'wordorder' ? 8 : pick.format === 'reading' ? 12
    : kind === 'quiz' ? Math.min(20, Math.max(12, 8 + nPages)) : Math.min(40, Math.max(20, 14 + Math.round(nPages * 1.2)))
  const defMarks = kind === 'quiz' ? 20 : 40
  const isReading = pick.format === 'reading'
  const isDiag = pick.format === 'diagnostic'
  const isLang = pick.format === 'dictation' || pick.format === 'wordorder'
  const hasText = isReading && rd.src === 'paste' && passage.trim().length >= 40
  const pagesOk = !!(range && range.a > 0 && range.b >= range.a)
  const needPages = isDiag ? pagesOk : isLang ? rd.src !== 'ai' : !isReading || rd.src === 'book'
  const valid = !!book && (isDiag ? dg.skills.length > 0 : isLang ? (rd.src === 'ai' ? rd.topic.trim().length >= 2 : pagesOk) : isReading ? (rd.src === 'book' ? pagesOk : rd.src === 'paste' ? hasText : rd.topic.trim().length >= 2) : pagesOk)
  const tooMany = !!range && range.b - range.a + 1 > 60

  const generate = async () => {
    if (!valid || !book) return
    setBusy(true)
    try {
      onCreated(await materialsApi.generate({ textbookId: book.id, lessonId: byPages ? null : lessonId, classId, pageFrom: needPages && pagesOk ? range!.a : 0, pageTo: needPages && pagesOk ? range!.b : 0, kind, format: pick.format,
        ...(isDiag ? { skills: dg.skills, perSkill: dg.per } : {}),
        ...(isLang ? { passageSrc: rd.src === 'ai' ? 'ai' : 'book', topic: rd.topic.trim() } : {}),
        ...(isReading ? { passageSrc: rd.src, passage: rd.src === 'paste' ? passage.trim() : '', topic: rd.topic.trim(), textType: rd.textType, lines: Number(rd.lines) || 8, goals: rd.goals, extract: rd.extract.trim() } : {}), theme: pick.theme, game: pick.game, ...(askTypes ? { qtypes } : {}), ...(kind === 'game' && pick.theme !== 'steps' ? { gameLevels: gLv, gamePer: gPer } : {}), note: note.trim(), difficulty: level, ...(graded && !isDiag ? { questionCount: Number(qCount) || defCount, totalMarks: Number(marks) || defMarks } : {}) }))
    } catch (e) { toast.fail(e) } finally { setBusy(false) }
  }

  const units = lessons.reduce<{ unit: string; items: Lesson[] }[]>((acc, l) => {
    const u = l.unit || 'الدروس'
    const g = acc.find((x) => x.unit === u)
    if (g) g.items.push(l); else acc.push({ unit: u, items: [l] })
    return acc
  }, [])

  return (
    <section className="card" style={{ padding: 'clamp(16px,3vw,26px)' }}>
      <div className="mg-steps">
        <div className="mg-step">
          <span className="mg-num">١</span>
          <div>
            <h3>الدرس</h3>
            <div style={{ display: 'grid', gap: 12 }}>
              {books.length > 1 && (
                <div className="chips">
                  {books.map((b) => (
                    <button key={b.id} type="button" className="mg-pick" style={{ minHeight: 0, padding: '8px 14px' }} aria-pressed={book?.id === b.id} onClick={() => setBookId(b.id)}>
                      <b style={{ fontSize: 15 }}>{b.title}</b><small>{BOOK_KIND_LABEL[b.kind]}</small>
                    </button>
                  ))}
                </div>
              )}
              {lessons.length > 0 && (
                <Tabs tabs={[{ id: 'lesson', label: 'حسب الدرس' }, { id: 'pages', label: 'حسب الصفحات' }]} value={byPages ? 'pages' : 'lesson'} onChange={(v) => setByPages(v === 'pages')} />
              )}
              {!byPages ? (
                <div className="mg-lessons" role="listbox" aria-label="الدروس">
                  {units.map((u) => (
                    <div key={u.unit}>
                      <div className="mg-unit">{u.unit}</div>
                      {u.items.map((l) => (
                        <button key={l.id} type="button" className="mg-lesson" aria-pressed={lessonId === l.id} onClick={() => setLessonId(l.id)}>
                          {l.title}<small>ص {num(l.pageFrom)}–{num(l.pageTo)}{bank[l.id]?.length ? ` · ⚡ ${num(bank[l.id].length)} جاهز` : ''}</small>
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              ) : null}
              {!byPages && lesson && !!bank[lesson.id]?.length && (
                <div className="mg-bank-ready">
                  <span>⚡ جاهز لهذا الدرس من بنك الأسئلة. افتحه وأرسله أو اطبعه مباشرة، بدون انتظار توليد:</span>
                  <div className="mg-bank-btns">
                    {bank[lesson.id].map((m) => (
                      <button key={m.id} type="button" className="btn btn-soft" onClick={() => onOpen(m)}>
                        {m.kind === 'worksheet' ? '📝 ورقة عمل' : `✅ كويز ${({ easy: 'سهل', normal: 'عادي', hard: 'متقدّم' } as Record<string, string>)[String(m.content.level)] ?? ''}`}
                        {m.content.parts ? ` · ج${num(Number(m.content.part))}` : ''}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {!byPages && lesson && (
                <button type="button" className="btn btn-soft" style={{ justifySelf: 'start' }} onClick={() => setPicker(true)}>
                  <BookOpen size={17} /> شاهد صفحات الدرس في الكتاب (ص {num(lesson.pageFrom)}–{num(lesson.pageTo)}) وعدّلها إن لزم
                </button>
              )}
              {byPages && (
                <div style={{ display: 'grid', gap: 10 }}>
                  <button type="button" className="mg-openbook" onClick={() => setPicker(true)}>
                    <BookOpen size={26} />
                    <span><b>{valid ? `ص ${num(range!.a)}${range!.b !== range!.a ? ` – ${num(range!.b)}` : ''}` : 'افتح الكتاب واختر الصفحات'}</b>
                      <small>{valid ? 'المس لتغيير الصفحات' : 'تظهر صفحات الكتاب، المس صفحة البداية ثم صفحة النهاية'}</small></span>
                  </button>
                  <details className="mg-manual">
                    <summary>أو اكتب أرقام الصفحات يدويًا</summary>
                    <div className="mg-range" style={{ marginTop: 8 }}>
                      <div className="field"><label htmlFor="mg-from">من صفحة</label><input id="mg-from" className="input" type="number" min={1} inputMode="numeric" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
                      <div className="field"><label htmlFor="mg-to">إلى صفحة</label><input id="mg-to" className="input" type="number" min={1} inputMode="numeric" value={to} onChange={(e) => setTo(e.target.value)} /></div>
                      <small className="muted">أرقام الصفحات كما هي مطبوعة في الكتاب.</small>
                    </div>
                  </details>
                </div>
              )}
              {tooMany && <small className="muted">الحد الأعلى ٦٠ صفحة في المرة الواحدة، وسيُؤخذ أول ٦٠.</small>}
            </div>
          </div>
        </div>

        <div className="mg-step">
          <span className="mg-num">٢</span>
          <div>
            <h3>نوع المادة <small className="muted" style={{ fontWeight: 400, fontSize: 14 }}>— المختار: {pick.title}</small></h3>
            {more && (
              <>
                <div className="mg-cats" role="tablist">
                  {cats.map((c) => (
                    <button key={c.id} type="button" role="tab" className="mg-cat" aria-selected={cat === c.id} onClick={() => setCat(c.id)}>{c.title}</button>
                  ))}
                </div>
                <small className="muted" style={{ display: 'block', margin: '6px 2px 10px' }}>{cats.find((c) => c.id === cat)?.hint}</small>
              </>
            )}
            <div className="mg-gallery">
              {(more ? CATALOG.filter((c) => c.cat === cat) : FAVS.map((id) => CATALOG.find((c) => c.id === id)!)).map((c) => (
                <button key={c.id} type="button" className="mg-item" aria-pressed={pickId === c.id} onClick={() => setPickId(c.id)}>
                  <CatalogThumb id={c.thumb} />
                  <span className="mg-item-t"><b>{c.title}</b><small>{c.desc}</small>
                    {c.modes && <span className="mg-modes">{c.modes.includes('solo') && <span><User size={13} /> فردي</span>}{c.modes.includes('teams') && <span><Users size={13} /> مجموعات</span>}</span>}
                  </span>
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} onClick={() => setMore((m) => !m)}>
              {more ? '← الأنواع الأكثر استعمالًا' : `المزيد من الأنواع (${num(CATALOG.length - FAVS.length)}): ألعاب، مطبوعات، خرائط، قصص…`}
            </button>
          </div>
        </div>

        <div className="mg-step">
          <span className="mg-num">٣</span>
          <div>
            <h3>الإعدادات</h3>
            {isDiag && (
              <div className="mg-read">
                <b style={{ fontSize: 15 }}>المهارات التي يقيسها الامتحان <small className="muted">({num(dg.skills.length)} مختارة)</small></b>
                {dg.extra.length > 0 && <div className="field"><label>مهارات الدرس (مفاهيمه)</label>
                  <div className="chips">{dg.extra.map((v) => <button key={v} type="button" className="mg-pick mg-chip" aria-pressed={dg.skills.includes(v)} onClick={() => toggleSkill(v)}>{v}</button>)}</div></div>}
                <div className="chips" style={{ alignItems: 'center' }}>
                  <button type="button" className="btn btn-soft btn-sm" disabled={dg.busy || !book} onClick={async () => {
                    if (!book) return
                    setDg((x) => ({ ...x, busy: true }))
                    try {
                      const list = await materialsApi.suggestSkills({ textbookId: book.id, classId, pageFrom: pagesOk ? range!.a : 0, pageTo: pagesOk ? range!.b : 0 })
                      setDg((x) => ({ ...x, busy: false, extra: [...new Set([...x.extra, ...list])], skills: [...new Set([...x.skills, ...list])].slice(0, 12) }))
                    } catch (e) { toast.fail(e); setDg((x) => ({ ...x, busy: false })) }
                  }}>{dg.busy ? 'يقترح…' : pagesOk ? '✨ اقترح مهارات من صفحات الدرس' : '✨ اقترح مهارات لهذا الصف'}</button>
                  <input className="input" style={{ maxWidth: 260 }} placeholder="أضف مفهومًا، مثل: الكسور: المقارنة" value={dg.custom} maxLength={60}
                    onChange={(e) => setDg((x) => ({ ...x, custom: e.target.value }))}
                    onKeyDown={(e) => { if (e.key === 'Enter' && dg.custom.trim()) { const v = dg.custom.trim(); setDg((x) => ({ ...x, custom: '', extra: [...new Set([...x.extra, v])], skills: [...new Set([...x.skills, v])].slice(0, 12) })) } }} />
                </div>
                <div className="field"><label>عدد الأسئلة لكل مهارة</label>
                  <div className="chips">{[2, 3, 4].map((n) => <button key={n} type="button" className="mg-pick mg-chip" aria-pressed={dg.per === n} onClick={() => setDg((x) => ({ ...x, per: n }))}>{num(n)}</button>)}</div></div>
                <small className="muted">{pagesOk ? 'تُبنى الأسئلة من صفحات الدرس المختارة.' : 'لم تُختر صفحات: يكتب النظام الأسئلة حسب مستوى الصف.'} المجموع {num(dg.skills.length * dg.per)} سؤالًا. بعد التصحيح تجد تبويب «المهارات» في نتائج المهمة، وتقريرًا تراكميًا في «تقدّم الطلاب».</small>
              </div>
            )}
            {graded && (
              <div className="mg-range" style={{ marginBottom: 12 }}>
                {!isDiag && <div className="field"><label htmlFor="mg-qc">عدد الأسئلة</label>
                  <input id="mg-qc" className="input" type="number" min={3} max={50} inputMode="numeric" placeholder={String(defCount)} value={qCount} onChange={(e) => setQCount(e.target.value)} /></div>}
                <div className="field"><label htmlFor="mg-mk">العلامة من</label>
                  <input id="mg-mk" className="input" type="number" min={1} max={100} inputMode="numeric" placeholder={String(defMarks)} value={marks} onChange={(e) => setMarks(e.target.value)} /></div>
                <div className="chips">
                  {MARK_PRESETS.map((n) => (
                    <button key={n} type="button" className="mg-pick" style={{ minHeight: 44, padding: '6px 14px' }} aria-pressed={(Number(marks) || defMarks) === n} onClick={() => setMarks(String(n))}><b style={{ fontSize: 15 }}>{num(n)}</b></button>
                  ))}
                </div>
              </div>
            )}
            {kind === 'game' && pick.theme !== 'steps' && (
              <div className="mg-read-row" style={{ marginBottom: 12, gap: 18 }}>
                <div>
                  <b style={{ fontSize: 15 }}>عدد المستويات</b>
                  <div className="chips" style={{ marginTop: 6 }}>
                    {[1, 2, 3].map((n) => <button key={n} type="button" className="mg-pick" style={{ minHeight: 44, padding: '6px 14px' }} aria-pressed={gLv === n} onClick={() => setGLv(n)}><b style={{ fontSize: 15 }}>{num(n)}</b></button>)}
                  </div>
                </div>
                <div>
                  <b style={{ fontSize: 15 }}>أسئلة كل مستوى</b>
                  <div className="chips" style={{ marginTop: 6 }}>
                    {[5, 7, 10, 15].map((n) => <button key={n} type="button" className="mg-pick" style={{ minHeight: 44, padding: '6px 14px' }} aria-pressed={gPer === n} onClick={() => setGPer(n)}><b style={{ fontSize: 15 }}>{num(n)}</b></button>)}
                  </div>
                </div>
                <small className="muted" style={{ alignSelf: 'end' }}>المجموع {num(gLv * gPer)} سؤالًا</small>
              </div>
            )}
            {askTypes && (
              <div style={{ marginBottom: 12 }}>
                <b style={{ fontSize: 15 }}>نوع الأسئلة في اللعبة</b>
                <div className="chips" style={{ marginTop: 6 }}>
                  {QTYPES.map((t) => (
                    <button key={t.id} type="button" className="mg-pick" style={{ minHeight: 44, padding: '6px 14px' }} aria-pressed={qtypes.includes(t.id)}
                      onClick={() => setQtypes((q) => (q.includes(t.id) ? (q.length > 1 ? q.filter((x) => x !== t.id) : q) : [...q, t.id]))}><b style={{ fontSize: 15 }}>{t.label}</b></button>
                  ))}
                </div>
                {pick.game === 'millionaire' && <small className="muted">من سيربح المليون تستخدم أسئلة الاختيار وأكمل الفراغ فقط.</small>}
              </div>
            )}
            {isLang && (
              <div className="mg-read">
                <Tabs tabs={[{ id: 'book', label: 'من صفحات الدرس' }, { id: 'ai', label: 'حسب مهارة أحدّدها' }]} value={rd.src === 'ai' ? 'ai' : 'book'} onChange={(v) => setR({ src: v as typeof rd.src })} />
                <div className="field"><label htmlFor="mg-sk">{rd.src === 'ai' ? 'المهارة أو الموضوع' : 'المهارة المطلوبة (اختياري)'}</label>
                  <input id="mg-sk" className="input" value={rd.topic} maxLength={200} onChange={(e) => setR({ topic: e.target.value })}
                    placeholder={pick.format === 'dictation' ? 'مثال: الهمزة المتوسطة، التاء المربوطة والمفتوحة، اللام الشمسية والقمرية' : 'مثال: جمل فيها حروف جر، الجملة الاسمية'} />
                  <small className="muted">{pick.format === 'dictation' ? 'يسمع الطالب كل جملة بصوت جهازه (زر «استمع» و«ببطء») ويكتبها، وتُحسب العلامة بعدد الكلمات الصحيحة. في النسخة المطبوعة تقرأ المعلّمة الجمل من مفتاح الإجابة.' : 'تظهر الكلمات مبعثرة ويلمسها الطالب بالترتيب الصحيح.'}</small></div>
              </div>
            )}
            {isReading && (
              <div className="mg-read">
                <Tabs tabs={[{ id: 'book', label: 'من الكتاب' }, { id: 'ai', label: 'اكتب لي نصًا' }, { id: 'paste', label: 'ألصق نصًا' }]} value={rd.src} onChange={(v) => setR({ src: v as typeof rd.src })} />
                {rd.src === 'book' && (
                  <div className="field"><label htmlFor="mg-rt">عن ماذا تبحث في الصفحات؟ (اختياري)</label>
                    <input id="mg-rt" className="input" value={rd.topic} maxLength={300} onChange={(e) => setR({ topic: e.target.value })} placeholder="مثال: فقرة وصفية عن الطبيعة، أو حوار بين شخصيتين" />
                    <small className="muted">يأخذ النظام النص من صفحات الدرس المختارة كما هو مطبوع (حتى ٦٠ صفحة).</small></div>
                )}
                {rd.src === 'ai' && (<>
                  <div className="field"><label htmlFor="mg-rt">موضوع النص والهدف منه</label>
                    <input id="mg-rt" className="input" value={rd.topic} maxLength={300} onChange={(e) => setR({ topic: e.target.value })} placeholder="مثال: قصة عن الأمانة في السوق، تُبرز قيمة الصدق" /></div>
                  <div className="mg-read-row">
                    <div className="field"><label>نوع النص</label>
                      <div className="chips">{['قصة', 'نص معلوماتي', 'وصف', 'رسالة', 'حوار'].map((t) => <button key={t} type="button" className="mg-pick mg-chip" aria-pressed={rd.textType === t} onClick={() => setR({ textType: t })}>{t}</button>)}</div></div>
                    <div className="field" style={{ width: 130 }}><label htmlFor="mg-rl">عدد الأسطر</label>
                      <input id="mg-rl" className="input" type="number" min={3} max={30} inputMode="numeric" value={rd.lines} onChange={(e) => setR({ lines: e.target.value })} /></div>
                  </div>
                  <small className="muted">يُكتب النص بالفصحى بمستوى الصف المختار، ويتبع اختيارك للمستوى (مبسّط / عادي / متقدّم) في الأسفل.</small>
                </>)}
                {rd.src === 'paste' && (
                  <div className="field"><label htmlFor="mg-psg">النص</label>
                    <textarea id="mg-psg" className="input" rows={6} maxLength={6000} placeholder="الصق الفقرة كما تريدها أن تظهر للطالب." value={passage} onChange={(e) => setPassage(e.target.value)} style={{ resize: 'vertical', lineHeight: 1.9 }} /></div>
                )}
                <div className="field"><label>المهارات المطلوبة (اختياري)</label>
                  <div className="chips">{['الفكرة الرئيسة', 'التفاصيل', 'الاستنتاج', 'المفردات ومعانيها', 'القيم والعبر', 'ترتيب الأحداث'].map((g) => (
                    <button key={g} type="button" className="mg-pick mg-chip" aria-pressed={rd.goals.includes(g)} onClick={() => setR({ goals: rd.goals.includes(g) ? rd.goals.filter((x) => x !== g) : [...rd.goals, g] })}>{g}</button>))}</div></div>
                <div className="field"><label htmlFor="mg-rx">الاستخراجات من النص (اختياري)</label>
                  <input id="mg-rx" className="input" value={rd.extract} maxLength={400} onChange={(e) => setR({ extract: e.target.value })} placeholder="مثال: فعلًا ماضيًا، جمع تكسير، ضد كلمة «قريب»، اسمًا مجرورًا" />
                  <small className="muted">يحلّها الطالب بأن يضغط على الكلمة في النص، وتُصحَّح تلقائيًا. بعد الإنشاء أرسلها كـ«مهمة بوقت محدد» مع مدة حل لكل طالب.</small></div>
              </div>
            )}
            <b style={{ fontSize: 15 }}>المستوى</b>
            <div style={{ marginTop: 6 }}><Tabs tabs={LEVELS} value={level} onChange={setLevel} /></div>
            <div className="field" style={{ marginTop: 12 }}>
              <label htmlFor="mg-note">ملاحظة للنظام (اختياري)</label>
              <input id="mg-note" className="input" maxLength={300} placeholder="مثلًا: ركّز على المفردات الجديدة" value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          </div>
        </div>
      </div>
      <div className="mg-go" style={{ marginTop: 18 }}>
        <button type="button" className="btn btn-primary" disabled={!valid || busy} onClick={generate}><Wand2 size={18} /> {busy ? 'جارٍ الإنشاء…' : 'أنشئ المادة'}</button>
        {busy ? <span className="mg-wait"><span className="mg-spin" /> {kind === 'exam' || kind === 'quiz' ? 'يقرأ النظام الصفحات ويبني الأسئلة ثم يراجع مفتاح الإجابة… قد يستغرق دقيقة إلى دقيقتين.' : 'يقرأ النظام صفحات الدرس ويبني المادة… عادةً أقل من دقيقة.'}</span>
          : !valid && <small className="muted">{isDiag ? 'اختر المهارات المطلوبة.' : isLang ? (rd.src !== 'ai' ? 'اختر الدرس أو الصفحات.' : 'اكتب المهارة المطلوبة.') : isReading ? (rd.src === 'book' ? 'اختر الدرس أو الصفحات.' : rd.src === 'ai' ? 'اكتب موضوع النص.' : 'الصق النص (سطرين على الأقل).') : byPages ? 'اكتب أرقام الصفحات.' : 'اختر الدرس.'}</small>}
      </div>
      {picker && book && (
        <PagePicker book={book} from={range?.a || undefined} to={range?.b || undefined} onClose={() => setPicker(false)}
          canFix={manager} onOffset={(o) => { book.pageOffset = o }}
          onPick={(a, b) => {
            // إن طابقت صفحات الدرس المختار نبقيه، وإلا ننتقل لوضع الصفحات بالأرقام المختارة
            if (!(lesson && !byPages && lesson.pageFrom === a && lesson.pageTo === b)) { setByPages(true); setLessonId(null) }
            setFrom(String(a)); setTo(String(b))
          }} />
      )}
      {toast.node}
    </section>
  )
}

/* ================= عرض المادة ================= */
export function Viewer({ m, onClose, onChange, canEdit }: { m: Material; onClose: () => void; onChange: (m: Material) => void; canEdit: boolean }) {
  const toast = useToast()
  const isSheet = m.kind === 'worksheet' || m.kind === 'exam' || m.kind === 'quiz' || m.kind === 'print'
  const hasVersions = m.kind === 'exam' || m.kind === 'quiz'
  const [key, setKey] = useState(false)
  const [version, setVersion] = useState<'A' | 'B'>('A')
  const [screen, setScreen] = useState(false)
  const opts = { key, version, interactive: m.kind === 'quiz' && screen }
  const printable = isSheet && !opts.interactive
  const [req, setReq] = useState('')
  const [busy, setBusy] = useState(false)
  const [send, setSend] = useState(false)
  const [qm, setQm] = useState(false)
  const hasQs = Array.isArray(m.content.sections) && ['exam', 'quiz', 'worksheet'].includes(m.kind)
  const doc = useMemo(() => buildMaterialDoc(m.content, { ...opts, preview: true }), [m, key, version, screen]) // eslint-disable-line react-hooks/exhaustive-deps
  const fullDoc = () => new Blob([buildMaterialDoc(m.content, { ...opts, preview: false })], { type: 'text/html;charset=utf-8' })
  const openFull = () => { const u = URL.createObjectURL(fullDoc()); window.open(u, '_blank'); setTimeout(() => URL.revokeObjectURL(u), 60000) }
  const download = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(fullDoc())
    a.download = `${itemOf(m.content)?.title ?? KIND_LABEL[m.kind]}${hasVersions && !opts.interactive ? (version === 'B' ? ' نموذج ب' : ' نموذج أ') : ''} - ${m.title}`.replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 80) + '.html'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  }
  const revise = async () => {
    if (!req.trim()) return
    setBusy(true)
    try { onChange(await materialsApi.revise(m, req.trim())); setReq(''); toast.ok('تم التعديل') } catch (e) { toast.fail(e) } finally { setBusy(false) }
  }
  return (
    <Dialog open title={m.title} onClose={onClose}>
      <div className="mg-viewer">
        <div className="mg-vhead">
          <StatusBadge tone="info">{m.kind === 'exam' && typeof m.content.examType === 'string' ? EXAM_LABEL[m.content.examType as ExamType] ?? KIND_LABEL[m.kind] : itemOf(m.content)?.title ?? KIND_LABEL[m.kind]}</StatusBadge>
          <div className="chips" style={{ alignItems: 'center' }}>
            {m.kind === 'quiz' && <Tabs tabs={[{ id: 'paper', label: 'ورقي' }, { id: 'screen', label: 'على الشاشة' }]} value={screen ? 'screen' : 'paper'} onChange={(v) => setScreen(v === 'screen')} />}
            {hasVersions && !opts.interactive && <Tabs tabs={[{ id: 'A', label: 'نموذج أ' }, { id: 'B', label: 'نموذج ب' }]} value={version} onChange={setVersion} />}
            {printable && <Checkbox checked={key} onChange={setKey} label="مع مفتاح الإجابة" />}
            <button type="button" className="btn btn-soft" onClick={openFull}><ExternalLink size={17} /> {printable ? 'فتح للطباعة' : 'فتح بشاشة كاملة'}</button>
            <button type="button" className="btn btn-ghost" onClick={download}><Download size={17} /> تنزيل</button>
            {canEdit && hasQs && <button type="button" className="btn btn-soft" onClick={() => setQm(true)}>✏️ الأسئلة والإجابات</button>}
            {(SENDABLE.has(m.kind) || isHtmlAct(m.content)) && <button type="button" className="btn btn-primary" onClick={() => setSend(true)}><Send size={17} /> أرسل للطلاب</button>}
          </div>
        </div>
        <iframe className="mg-frame" title={m.title} srcDoc={doc} sandbox={isHtmlAct(m.content) ? 'allow-scripts allow-forms allow-modals' : 'allow-scripts'} />
        {canEdit && !isHtmlAct(m.content) && (
          <div className="mg-revise">
            <input className="input" maxLength={300} placeholder="تعديل سريع: مثلًا زِد سؤال مزاوجة، أو اجعل اللعبة أسهل" value={req} onChange={(e) => setReq(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && revise()} />
            <button type="button" className="btn btn-primary" disabled={busy || !req.trim()} onClick={revise}>{busy ? 'جارٍ التعديل…' : 'طبّق التعديل'}</button>
          </div>
        )}
        {qm && <QuestionsManager m={m} onClose={() => setQm(false)} onChange={onChange} />}
        {send && <SendToStudents material={{ id: m.id, title: m.title, kind: m.kind, classId: m.classId, subjectId: m.subjectId, content: m.content }} onClose={() => setSend(false)} />}
        <small className="muted">راجع المادة قبل استخدامها مع الطلاب. الملف المنزَّل يعمل وحده على أي جهاز أو شاشة صف.</small>
      </div>
      {toast.node}
    </Dialog>
  )
}

/* ================= حذف أسئلة من مادة (حتى بعد إرسالها) ================= */
/* eslint-disable @typescript-eslint/no-explicit-any */
const TYPE_AR: Record<string, string> = { mcq: 'اختيار من متعدد', tf: 'صح أو خطأ', fill: 'أكمل الفراغ', match: 'صِل', order: 'رتّب', pick: 'اضغط على الكلمة', short: 'سؤال مفتوح', dict: 'إملاء' }
function answerText(sec: any, it: any): string {
  if (sec.type === 'mcq' && Array.isArray(it.options)) return String(it.options[Number(it.answer)] ?? '')
  if (sec.type === 'tf') return it.answer ? 'صح' : 'خطأ'
  if (sec.type === 'order') return (it.items ?? []).join(' ← ')
  if (Array.isArray(it.answer)) return it.answer.join('، ')
  return String(it.answer ?? '')
}
export function QuestionsManager({ m, onClose, onChange }: { m: Material; onClose: () => void; onChange: (m: Material) => void }) {
  const toast = useToast()
  const [cur, setCur] = useState(m)
  const [del, setDel] = useState<{ si: number; ii: number | null; label: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [edit, setEdit] = useState<string | null>(null)
  const secs = (cur.content.sections as any[]) ?? []
  const saveEdit = async (si: number, ii: number, patch: Record<string, unknown>) => {
    setBusy(true)
    try {
      const next = await materialsApi.updateItem(cur, si, ii, patch)
      setCur(next); onChange(next); setEdit(null)
      const k = await assignApi.regradeMaterial(next.id, next.content).catch(() => 0)
      toast.ok(k ? `حُفظ التعديل، وأُعيد تصحيح ${num(k)} تسليمًا` : 'حُفظ التعديل')
    } catch (e) { toast.fail(e) } finally { setBusy(false) }
  }
  let n = 0
  const doDelete = async () => {
    if (!del) return
    setBusy(true)
    try {
      const next = await materialsApi.removeQuestion(cur, del.si, del.ii)
      setCur(next); onChange(next)
      const k = await assignApi.regradeMaterial(next.id, next.content).catch(() => 0)
      toast.ok(k ? `حُذف السؤال، وأُعيد تصحيح ${num(k)} تسليمًا` : 'حُذف السؤال')
    } catch (e) { toast.fail(e) } finally { setBusy(false); setDel(null) }
  }
  return (
    <Dialog open title="الأسئلة والإجابات" onClose={onClose}>
      <div className="mg-qm">
        <Notice tone="info">✏️ عدّل السؤال أو إجابته الصحيحة/النموذجية، أو 🗑️ احذفه. بعد أي تغيير تُعاد علامات من سلّم تلقائيًا (والعلامات التي وضعتها بيدك تبقى كما هي). السؤال المحذوف يختفي من الامتحان عند الطلاب (حتى لو أُرسل)، ولا يُحسب في علامة أحد، وتُعاد علامات من سلّم تلقائيًا. علامة القسم تُوزَّع على أسئلته الباقية.</Notice>
        {secs.map((sec, si) => sec.removed ? null : (
          <section key={si} className="mg-qm-sec">
            <header>
              <b>{sec.title || `القسم ${num(si + 1)}`}</b>
              <small>{TYPE_AR[sec.type] ?? sec.type} · {num(Number(sec.marks) || 0)} علامة</small>
              <button type="button" className="btn btn-sm btn-danger-soft" disabled={busy} onClick={() => setDel({ si, ii: null, label: `القسم كله «${sec.title || ''}»` })}><Trash2 size={15} /> حذف القسم</button>
            </header>
            {sec.type === 'match'
              ? <ul>{(sec.pairs ?? []).map((p: any, k: number) => <li key={k}>{p.a} ← {p.b}</li>)}</ul>
              : (sec.items ?? []).map((it: any, ii: number) => it.removed ? null : (
                <div key={ii} className="mg-qm-item">
                  <span className="mg-qm-n">{num(++n)}</span>
                  <div><p>{it.q || (it.items ?? []).join(' ')}</p><small>✓ {answerText(sec, it) || '—'}</small></div>
                  {edit === `${si}-${ii}` && <EditItem sec={sec} it={it} busy={busy} onCancel={() => setEdit(null)} onSave={(p) => saveEdit(si, ii, p)} />}
                  <button type="button" className="icon-btn" aria-label="تعديل السؤال" disabled={busy || sec.type === 'order'} onClick={() => setEdit(edit === `${si}-${ii}` ? null : `${si}-${ii}`)}>✏️</button>
                  <button type="button" className="icon-btn" aria-label="حذف السؤال" disabled={busy} onClick={() => setDel({ si, ii, label: `السؤال: «${String(it.q ?? '').slice(0, 80)}»` })}><Trash2 size={17} /></button>
                </div>
              ))}
          </section>
        ))}
      </div>
      <ConfirmDialog open={!!del} title="حذف من الامتحان" danger confirmLabel={busy ? 'جارٍ الحذف…' : 'احذف'} message={`سيُحذف ${del?.label ?? ''} من الامتحان ومن كل المهام المرسلة منه، وتُعاد علامات الطلاب.`}
        onClose={() => setDel(null)} onConfirm={doDelete} />
      {toast.node}
    </Dialog>
  )
}
function EditItem({ sec, it, busy, onSave, onCancel }: { sec: any; it: any; busy: boolean; onSave: (p: Record<string, unknown>) => void; onCancel: () => void }) {
  const [q, setQ] = useState<string>(String(it.q ?? ''))
  const [ans, setAns] = useState<any>(sec.type === 'pick' ? (it.answer ?? []).join('، ') : it.answer)
  const opts: string[] = Array.isArray(it.options) ? it.options.map(String) : []
  const save = () => {
    const p: Record<string, unknown> = { q }
    if (sec.type === 'mcq') p.answer = Number(ans)
    else if (sec.type === 'tf') p.answer = !!ans
    else if (sec.type === 'pick') p.answer = String(ans).split(/[،,]/).map((x) => x.trim()).filter(Boolean)
    else p.answer = String(ans ?? '').trim()
    onSave(p)
  }
  return (
    <div className="mg-qm-edit">
      <label>نص السؤال<textarea className="input" rows={2} value={q} onChange={(e) => setQ(e.target.value)} /></label>
      {sec.type === 'mcq' || (sec.type === 'fill' && opts.length) ? (
        <div className="mg-qm-opts"><span>الإجابة الصحيحة:</span>
          {opts.map((o, k) => (
            <label key={k} className={(sec.type === 'mcq' ? Number(ans) === k : String(ans) === o) ? 'on' : ''}>
              <input type="radio" name="ans" checked={sec.type === 'mcq' ? Number(ans) === k : String(ans) === o} onChange={() => setAns(sec.type === 'mcq' ? k : o)} /> {o}
            </label>
          ))}
        </div>
      ) : sec.type === 'tf' ? (
        <div className="mg-qm-opts"><span>الإجابة الصحيحة:</span>
          <label className={ans ? 'on' : ''}><input type="radio" name="ans" checked={!!ans} onChange={() => setAns(true)} /> صح</label>
          <label className={!ans ? 'on' : ''}><input type="radio" name="ans" checked={!ans} onChange={() => setAns(false)} /> خطأ</label>
        </div>
      ) : (
        <label>{sec.type === 'short' ? 'الإجابة النموذجية (يُصحَّح عليها آليًا)' : sec.type === 'pick' ? 'الكلمات الصحيحة كما في النص (افصل بفاصلة)' : 'الإجابة الصحيحة'}
          <textarea className="input" rows={sec.type === 'short' ? 4 : 2} value={String(ans ?? '')} onChange={(e) => setAns(e.target.value)} /></label>
      )}
      <div className="chips"><button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={save}>{busy ? 'جارٍ الحفظ…' : 'احفظ وأعد التصحيح'}</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={onCancel}>إلغاء</button></div>
    </div>
  )
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/* ================= كتب المادة (الإدارة) ================= */
function BooksPanel({ d, grade, subjectId, reload }: { d: MgData; grade: number; subjectId: number; reload: () => void }) {
  const toast = useToast()
  const { user } = useAuth()
  const mgr = user?.role === 'admin' || user?.role === 'assistant'
  const mine = (b: Textbook) => mgr || (!!user && b.createdBy === user.id) // المعلمة تعدّل وتحذف ما رفعته فقط
  const sections = d.classes.filter((c) => c.status === 'active' && c.gradeLevel === grade).map((c) => c.name)
  const subName = d.subjects.find((x) => x.id === subjectId)?.name ?? ''
  const books = d.books.filter((b) => b.gradeLevel === grade && b.subjectId === subjectId)
  const [kind, setKind] = useState<BookKind>(books.length ? 'workbook' : 'book')
  const [title, setTitle] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState('')
  const [edit, setEdit] = useState<Textbook | null>(null)
  const [arch, setArch] = useState<Textbook | null>(null)

  const detect = async (b: Textbook) => {
    setBusy(`detect-${b.id}`)
    try { const r = await booksApi.detectLessons(b.id); toast.ok(r.count ? `استُخرج ${num(r.count)} درسًا — راجعها` : 'لم يُعثر على فهرس واضح. أضف الدروس يدويًا أو استخدم «حسب الصفحات».'); reload() }
    catch (e) { toast.fail(e); reload() } finally { setBusy('') }
  }
  const upload = async () => {
    if (!file) return toast.fail(new Error('اختر ملف PDF.'))
    setBusy('upload')
    try {
      const b = await booksApi.upload({ file, gradeLevel: grade, subjectId, kind, title: title.trim() || `${subName} — ${BOOK_KIND_LABEL[kind]}` })
      setFile(null); setTitle('')
      toast.ok('رُفع الملف. جارٍ استخراج الدروس من الفهرس…')
      reload()
      await detect(b)
    } catch (e) { toast.fail(e) } finally { setBusy('') }
  }

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {sections.length > 1 && <Notice tone="info">الكتب هنا مشتركة لكل شُعب المستوى: {sections.join('، ')}.</Notice>}
      {books.length > 0 && (
        <Panel title="الملفات المرفوعة" icon={<LibraryIcon size={18} />}>
          {books.map((b) => (
            <Row key={b.id} title={b.title} leading={<BookOpen size={20} style={{ color: 'var(--green-700)', flex: 'none' }} />}
              sub={`${BOOK_KIND_LABEL[b.kind]}${b.pageCount ? ` · ${num(b.pageCount)} صفحة` : ''}`}
              trailing={<div className="chips" style={{ justifyContent: 'flex-end' }}>
                <StatusBadge tone={b.lessonsStatus === 'ready' ? 'ok' : b.lessonsStatus === 'failed' ? 'warn' : 'neutral'}>
                  {busy === `detect-${b.id}` ? 'جارٍ الاستخراج…' : b.lessonsStatus === 'ready' ? 'الدروس جاهزة' : b.lessonsStatus === 'failed' ? 'بدون فهرس' : 'بانتظار الدروس'}
                </StatusBadge>
                {mine(b) && <button type="button" className="btn btn-soft btn-sm" onClick={() => setEdit(b)}>الدروس</button>}
                {mine(b) && <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => detect(b)}>استخراج تلقائي</button>}
                <button type="button" className="btn btn-ghost btn-sm" onClick={async () => { const u = await booksApi.fileUrl(b.storagePath); if (u) window.open(u, '_blank') }}>فتح</button>
                {mine(b) && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setArch(b)} aria-label="حذف"><Trash2 size={16} /></button>}
              </div>} />
          ))}
        </Panel>
      )}
      <Panel title={books.length ? 'رفع ملف آخر' : 'رفع كتاب المادة'} icon={<Upload size={18} />}>
        <div className="form-grid">
          <SelectField id="lb-k" label="النوع" options={Object.entries(BOOK_KIND_LABEL).map(([value, label]) => ({ value, label }))} value={kind} onChange={(e) => setKind(e.target.value as BookKind)} />
          <div className="field"><label htmlFor="lb-t">العنوان (اختياري)</label><input id="lb-t" className="input" maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={`${subName} — ${BOOK_KIND_LABEL[kind]}`} /></div>
          <div className="field"><label htmlFor="lb-f">ملف PDF (حتى ٥٠ ميغابايت)</label><input id="lb-f" className="input" type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
        </div>
        <div className="mg-go" style={{ marginTop: 12 }}>
          <button type="button" className="btn btn-primary" disabled={!!busy} onClick={upload}><Upload size={18} /> {busy === 'upload' ? 'جارٍ الرفع…' : 'رفع الملف'}</button>
          <small className="muted">بعد الرفع يستخرج النظام الدروس من الفهرس تلقائيًا، ثم يمكنك مراجعتها.</small>
        </div>
      </Panel>

      {edit && <LessonsEditor book={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); toast.ok('حُفظت الدروس') }} />}
      <ConfirmDialog open={!!arch} title="حذف الملف" danger confirmLabel="حذف نهائي" message={`سيُحذف «${arch?.title ?? ''}» ودروسه نهائيًا. المواد التي أُنشئت منه تبقى محفوظة.`}
        onClose={() => setArch(null)} onConfirm={async () => { if (!arch) return; try { await booksApi.remove(arch); reload(); toast.ok('حُذف الملف') } catch (e) { toast.fail(e) } setArch(null) }} />
      {toast.node}
    </div>
  )
}

type Draft = { unit: string; title: string; pageFrom: number; pageTo: number }
function LessonsEditor({ book, onClose, onSaved }: { book: Textbook; onClose: () => void; onSaved: () => void }) {
  const [rows, setRows] = useState<Draft[] | null>(null)
  const [offset, setOffset] = useState(String(book.pageOffset))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => { lessonsApi.list([book.id]).then((l) => setRows(l.map((x) => ({ unit: x.unit ?? '', title: x.title, pageFrom: x.pageFrom, pageTo: x.pageTo })))).catch((e) => setErr(String(e?.message ?? e))) }, [book.id])
  const set = (i: number, p: Partial<Draft>) => setRows((r) => r!.map((x, j) => (j === i ? { ...x, ...p } : x)))
  const save = async () => {
    if (!rows) return
    const clean = rows.filter((r) => r.title.trim())
    if (clean.some((r) => !(r.pageFrom > 0) || r.pageTo < r.pageFrom)) return setErr('تحقق من أرقام الصفحات: «إلى» يجب ألا تقل عن «من».')
    setBusy(true); setErr('')
    try {
      await booksApi.update(book.id, { pageOffset: Number(offset) || 0 })
      await lessonsApi.replace(book.id, clean.map((r) => ({ unit: r.unit.trim() || null, title: r.title.trim(), pageFrom: r.pageFrom, pageTo: r.pageTo })))
      onSaved()
    } catch (e) { setErr(e instanceof Error ? e.message : 'تعذّر الحفظ') } finally { setBusy(false) }
  }
  return (
    <Dialog open title={`دروس: ${book.title}`} onClose={onClose}
      footer={<>
        <button type="button" className="btn btn-primary" disabled={busy || !rows} onClick={save}>{busy ? 'جارٍ الحفظ…' : 'حفظ'}</button>
        <button type="button" className="btn btn-ghost" onClick={onClose}>إلغاء</button>
      </>}>
      <div className="field">
        <label htmlFor="le-off">فرق ترقيم الصفحات</label>
        <input id="le-off" className="input" type="number" style={{ maxWidth: 120 }} value={offset} onChange={(e) => setOffset(e.target.value)} />
        <span className="field-hint">رقم الصفحة في ملف PDF ناقص رقمها المطبوع في الكتاب. مثال: الصفحة المطبوعة ١ هي الصفحة ٥ في الملف ← الفرق ٤.</span>
      </div>
      {!rows ? <LoadingState rows={2} height={40} /> : (
        <div className="scroll">
          <table className="mg-lt">
            <thead><tr><th>الوحدة</th><th>الدرس</th><th>من</th><th>إلى</th><th /></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td><input className="input" aria-label="الوحدة" value={r.unit} onChange={(e) => set(i, { unit: e.target.value })} /></td>
                  <td><input className="input" aria-label="الدرس" value={r.title} onChange={(e) => set(i, { title: e.target.value })} /></td>
                  <td><input className="input num" aria-label="من صفحة" type="number" value={r.pageFrom || ''} onChange={(e) => set(i, { pageFrom: Number(e.target.value) })} /></td>
                  <td><input className="input num" aria-label="إلى صفحة" type="number" value={r.pageTo || ''} onChange={(e) => set(i, { pageTo: Number(e.target.value) })} /></td>
                  <td><button type="button" className="icon-btn" aria-label="حذف الدرس" onClick={() => setRows(rows.filter((_, j) => j !== i))}><Trash2 size={16} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <button type="button" className="btn btn-soft btn-sm" style={{ marginTop: 10 }} onClick={() => setRows((r) => [...(r ?? []), { unit: r?.at(-1)?.unit ?? '', title: '', pageFrom: (r?.at(-1)?.pageTo ?? 0) + 1, pageTo: (r?.at(-1)?.pageTo ?? 0) + 1 }])}>+ إضافة درس</button>
      {err && <p className="field-error">{err}</p>}
    </Dialog>
  )
}

/* ================= الكتب والمصادر (الإدارة والمساعدة الأكاديمية) ================= */
export function LibraryPage() {
  const { data: d, reload } = useLoader(loadAll)
  const [grade, setGrade] = useState<number | null>(null)
  const [subjectId, setSubjectId] = useState<number | null>(null)
  if (!d) return <LoadingState rows={4} />
  const active = d.classes.filter((c) => c.status === 'active')
  const grades = [...new Set(active.map((c) => c.gradeLevel).filter((g): g is number => g != null))].sort((a, b) => a - b)
  const gName = (g: number | null) => active.filter((c) => c.gradeLevel === g).map((c) => c.name).join(' / ')
  const subjOf = (g: number | null) => {
    const ids = new Set(d.links.filter((l) => active.some((c) => c.id === l.classId && c.gradeLevel === g)).map((l) => l.subjectId))
    return d.subjects.filter((x) => ids.size === 0 || ids.has(x.id))
  }
  const sName = (id: number) => d.subjects.find((x) => x.id === id)?.name ?? ''
  const pick = (g: number | null, s: number | null) => { setGrade(g); setSubjectId(s) }
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <Notice tone="info" icon={LibraryIcon}>ارفع كتب الطالب وكراسات الأنشطة وأي مصدر إضافي (PDF) لكل صف ومادة، أو احذفها. المعلمات يولّدن المواد من هذه الملفات.</Notice>
      <Panel title="أين تريد الرفع؟" icon={<Upload size={18} />}>
        <b style={{ fontSize: 14 }}>الصف</b>
        <div className="chips" style={{ margin: '6px 0 12px' }}>
          {grades.map((g) => <button key={g} type="button" className="mg-cat" aria-selected={grade === g} onClick={() => pick(g, null)}>{gName(g)}</button>)}
        </div>
        {grade != null && (
          <>
            <b style={{ fontSize: 14 }}>المادة</b>
            <div className="chips" style={{ marginTop: 6 }}>
              {subjOf(grade).map((x) => <button key={x.id} type="button" className="mg-cat" aria-selected={subjectId === x.id} onClick={() => setSubjectId(x.id)}>{x.name}</button>)}
            </div>
          </>
        )}
      </Panel>
      {grade != null && subjectId != null && <BooksPanel key={`${grade}-${subjectId}`} d={d} grade={grade} subjectId={subjectId} reload={reload} />}
      <Panel title={`كل الملفات (${num(d.books.length)})`} icon={<BookOpen size={18} />}>
        {!d.books.length ? <p className="muted">لا توجد ملفات بعد.</p> : d.books.map((b) => (
          <Row key={b.id} title={b.title} leading={<BookOpen size={18} style={{ color: 'var(--green-700)', flex: 'none' }} />}
            sub={`${gName(b.gradeLevel) || `المستوى ${b.gradeLevel}`} · ${sName(b.subjectId)} · ${BOOK_KIND_LABEL[b.kind]}${b.pageCount ? ` · ${num(b.pageCount)} صفحة` : ''}`}
            trailing={<button type="button" className="btn btn-soft btn-sm" onClick={() => { pick(b.gradeLevel, b.subjectId); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>إدارة</button>} />
        ))}
      </Panel>
    </div>
  )
}

/* ================= «الصق امتحانًا»: من Claude أو ChatGPT أو أي مكان ← يصل للطلاب على الآيباد ================= */
export function PastePage({ fixed, onSaved }: { fixed?: { classId: number; subjectId: number }; onSaved?: (m: Material) => void } = {}) {
  const { user, can } = useAuth()
  const manager = user?.role === 'admin' || user?.role === 'assistant' || can('library.add')
  const loader = useLoader(loadAll)
  const d = loader.data
  const toast = useToast()
  const pairs = useMemo(() => {
    if (!d) return []
    const raw = manager ? d.links : d.teaching.filter((t) => t.teacherId === user?.id && !t.endDate).map((t) => ({ classId: t.classId, subjectId: t.subjectId }))
    const seen = new Set<string>()
    return raw.filter((p) => { const k = `${p.classId}-${p.subjectId}`; if (seen.has(k)) return false; seen.add(k); return true })
  }, [d, manager, user])
  const [text, setText] = useState('')
  const [res, setRes] = useState<ImportResult | null>(null)
  const [err, setErr] = useState('')
  const [classId, setClassId] = useState<number | null>(fixed?.classId ?? null)
  const [subjectId, setSubjectId] = useState<number | null>(fixed?.subjectId ?? null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState<Material | null>(null)
  const [help, setHelp] = useState(false)
  const [view, setView] = useState(true) // المعاينة بتطلع أوّل اشي
  const classes = d ? d.classes.filter((c) => pairs.some((p) => p.classId === c.id)) : []
  const subjects = d && classId ? d.subjects.filter((s) => pairs.some((p) => p.classId === classId && p.subjectId === s.id)) : []
  const cls = d?.classes.find((c) => c.id === classId)
  const [fixing, setFixing] = useState(false)
  const [fstage, setFstage] = useState<Stage | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  /** رفع ملف امتحان (PDF/Word/صورة) ← إلكتروني مع صور الأسئلة */
  const fromFile = async (f: File | undefined) => {
    if (!f) return
    if (f.size > 25 * 1024 * 1024) return setErr('الملف كبير (أكثر من ٢٥ ميغا).')
    setErr(''); setRes(null); setSaved(null); setText('')
    try {
      const r = await convertExamFile(f, CLAUDE_PROMPT, setFstage)
      const p = parseClaude(JSON.stringify(r.content))
      setRes(p)
      toast.ok(`تحوّل الامتحان: ${num(p.count)} سؤال${r.images ? ` و${num(r.images)} صورة` : ''} — راجعه قبل الحفظ`)
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setFstage(null); if (fileRef.current) fileRef.current.value = '' }
  }
  const check = (v: string) => {
    setText(v); setRes(null); setErr(''); setSaved(null)
    if (!v.trim()) return
    try { setRes(parseClaude(v)) } catch (e) { setErr(e instanceof Error ? e.message : String(e)) }
  }
  /** امتحان ملصوق كنص عادي (أو صيغته معطوبة): الذكاء الاصطناعي بيحوّله للصيغة الصحيحة */
  const autoFix = async () => {
    if (!text.trim()) return
    setFixing(true); setErr('')
    try {
      const { data, error } = await supabase!.functions.invoke('exam-ai', { body: { action: 'convert', text, spec: CLAUDE_PROMPT } })
      if (error) { let m = 'تعذّر التحويل.'; try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) m = j.error } catch { /* */ } throw new Error(m) }
      if (data?.error) throw new Error(data.error)
      const r = parseClaude(JSON.stringify(data.content))
      setRes(r); toast.ok(`تحوّل الامتحان: ${num(r.count)} سؤال — راجعه قبل الحفظ`)
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setFixing(false) }
  }
  const pasteNow = async () => { try { check(await navigator.clipboard.readText()) } catch { toast.fail(new Error('اضغط مطوّلًا داخل المربع واختر «لصق».')) } }
  const copyPrompt = async () => { try { await navigator.clipboard.writeText(CLAUDE_PROMPT); toast.ok('نُسخت التعليمات') } catch { setHelp(true) } }
  const preview = useMemo(() => (res ? buildMaterialDoc(res.content as Material['content'], { key: true, version: 'A', interactive: false, preview: true }) : ''), [res])
  const save = async () => {
    if (!res || !classId || !subjectId || !cls?.gradeLevel) return
    setBusy(true)
    try { const m = await materialsApi.importContent({ classId, subjectId, gradeLevel: cls.gradeLevel, content: res.content }); if (onSaved) { reset(); onSaved(m) } else setSaved(m) }
    catch (e) { toast.fail(e) } finally { setBusy(false) }
  }
  const reset = () => { setText(''); setRes(null); setSaved(null); setErr('') }
  return (
    <>
      {!fixed && <PageHeader title="الصق امتحانًا" subtitle="جهّز الامتحان في Claude أو ChatGPT، الصقه هنا، فيصل للطلاب على الآيباد ويُصحَّح تلقائيًا." icon={FileText} />}
      <LiveOnly>
        {loader.loading ? <LoadingState rows={3} height={110} /> : loader.error ? <ErrorMessage message={loader.error} onRetry={loader.reload} /> : (
          <div className="mg-paste">
            <Panel title="١. الصق الامتحان">
              <div className="chips" style={{ marginBottom: 10 }}>
                <button type="button" className="btn btn-primary" onClick={pasteNow}>📋 الصق من الحافظة</button>
                {text && <button type="button" className="btn btn-ghost" onClick={reset}>مسح</button>}
                <button type="button" className="btn btn-ghost" onClick={() => setHelp((x) => !x)}>{help ? 'إخفاء الشرح' : 'كيف أجهّز الامتحان؟'}</button>
              </div>
              {help && (
                <Notice tone="info">
                  <div style={{ lineHeight: 1.9 }}>
                    أعدّ الامتحان في Claude أو ChatGPT كما تريد. في آخر المحادثة الصق «تعليمات الصيغة» واكتب تحته: «حوّل الامتحان الذي عملناه إلى هذه الصيغة دون تغيير الأسئلة». انسخ الرد وارجع هنا.
                    <div className="chips" style={{ marginTop: 8 }}><button type="button" className="btn btn-soft" onClick={copyPrompt}>انسخ تعليمات الصيغة</button></div>
                    <textarea className="input" readOnly rows={6} value={CLAUDE_PROMPT} style={{ marginTop: 8, fontSize: 12 }} onFocus={(e) => e.target.select()} />
                  </div>
                </Notice>
              )}
              <div className="mg-file">
                <input ref={fileRef} type="file" hidden accept=".pdf,.docx,.doc,image/*,application/pdf" onChange={(e) => fromFile(e.target.files?.[0])} />
                <button type="button" className="btn btn-primary" disabled={!!fstage} onClick={() => fileRef.current?.click()}>📄 {fstage === 'read' ? 'جارٍ قراءة الملف…' : fstage === 'ai' ? 'جارٍ تحويل الأسئلة… (حتى دقيقتين)' : fstage === 'images' ? 'جارٍ قصّ الصور ورفعها…' : 'ارفع ملف الامتحان (PDF · Word · صورة)'}</button>
                <small className="muted">تتحوّل الأسئلة إلى إلكترونية، وتُقصّ صورها من الملف وتُرفق كل صورة بسؤالها. حتى ١٠ صفحات.</small>
              </div>
              <div className="mg-or"><span>أو الصق النص</span></div>
              <textarea className="input" rows={7} dir="auto" placeholder="الصق الامتحان هنا بأي شكل: نص عادي أو صيغة JSON" value={text} onChange={(e) => check(e.target.value)} style={{ resize: 'vertical', fontFamily: 'monospace', fontSize: 13 }} />
              {err && <div style={{ marginTop: 10 }}><Notice tone="warn">{err}</Notice></div>}
              {text.trim().length > 20 && !res && !saved && (
                <div className="chips" style={{ marginTop: 10 }}>
                  <button type="button" className="btn btn-primary" disabled={fixing} onClick={autoFix}>✨ {fixing ? 'جارٍ التحويل… (حتى دقيقة)' : 'حوّله تلقائيًا إلى إلكتروني'}</button>
                  <small className="muted" style={{ alignSelf: 'center' }}>الصق الامتحان بأي شكل (نص عادي من Claude أو ChatGPT أو Word) والنظام يرتّبه.</small>
                </div>
              )}
            </Panel>

            {res && !saved && (
              <>
                <Panel title="٢. تأكّد من الامتحان">
                  <div className="mg-paste-sum">
                    <div><small>العنوان</small><b>{res.content.title}</b></div>
                    <div><small>الأسئلة</small><b>{num(res.count)}</b></div>
                    <div><small>العلامة</small><b>{num(res.total)}</b></div>
                    <div><small>النوع</small><b>{KIND_LABEL[res.content.kind as MaterialKind] ?? res.content.kind}{res.content.passage ? ' + نص قراءة' : ''}</b></div>
                  </div>
                  {res.warnings.length > 0 && <Notice tone="warn"><ul style={{ margin: 0, paddingInlineStart: 18 }}>{res.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></Notice>}
                  <div className="chips" style={{ marginTop: 10 }}><button type="button" className="btn btn-soft" onClick={() => setView((x) => !x)}>{view ? 'إخفاء المعاينة' : 'معاينة مع الإجابات'}</button></div>
                  {view && <iframe className="mg-frame" title="معاينة" srcDoc={preview} sandbox="allow-scripts" style={{ marginTop: 10 }} />}
                </Panel>
                {fixed ? (
                  <button type="button" className="btn btn-primary" disabled={busy || cls?.gradeLevel == null} onClick={save}>{busy ? 'جارٍ الحفظ…' : '٣. احفظ المادة'}</button>
                ) : <Panel title="٣. لأي صف؟">
                  <div className="mg-paste-pick">
                    <SelectField id="pp-c" label="الصف" placeholder="اختر الصف" value={classId ?? ''} onChange={(e) => { setClassId(Number(e.target.value) || null); setSubjectId(null) }}
                      options={classes.map((c) => ({ value: String(c.id), label: c.name }))} />
                    <SelectField id="pp-s" label="المادة" placeholder={classId ? 'اختر المادة' : 'اختر الصف أولًا'} value={subjectId ?? ''} disabled={!classId} onChange={(e) => setSubjectId(Number(e.target.value) || null)}
                      options={subjects.map((s) => ({ value: String(s.id), label: s.name }))} />
                  </div>
                  {cls && cls.gradeLevel == null && <Notice tone="warn">لم يُحدَّد مستوى هذا الصف في إعدادات نظام بنان.</Notice>}
                  <button type="button" className="btn btn-primary" style={{ marginTop: 12 }} disabled={busy || !classId || !subjectId || cls?.gradeLevel == null} onClick={save}>
                    <Send size={17} /> {busy ? 'جارٍ الحفظ…' : 'احفظ وأرسل للطلاب'}
                  </button>
                </Panel>}
              </>
            )}

            {saved && (
              <>
                <Notice tone="ok">حُفظ «{saved.title}». حدّد الآن موعد المهمة وأرسلها، فتظهر للطلاب على الآيباد في «مهامي».</Notice>
                <div className="chips"><button type="button" className="btn btn-ghost" onClick={reset}>الصق امتحانًا آخر</button></div>
                <SendToStudents material={{ id: saved.id, title: saved.title, kind: saved.kind, classId: saved.classId, subjectId: saved.subjectId, content: saved.content }} onClose={reset} />
              </>
            )}
          </div>
        )}
      </LiveOnly>
      {toast.node}
    </>
  )
}
