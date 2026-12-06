/**
 * مولّد المواد — المعلمة تختار الصف ← الكتاب ← الدرس ← نوع المادة، والنظام يبني المادة من صفحات الكتاب.
 * الإدارة ترفع كتب كل صف ومادة مرة واحدة من تبويب «مكتبة الكتب».
 */
import { BookOpen, ClipboardCheck, Zap, Download, ExternalLink, FileText, Gamepad2, Presentation, Sparkles, Trash2, Upload, Wand2 } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { Checkbox, ConfirmDialog, Dialog, EmptyState, ErrorMessage, LoadingState, Notice, PageHeader, Panel, Row, SelectField, StatusBadge, Tabs } from '../../components/ui'
import { LiveOnly, loadAcademic, nameOf, useLoader, useToast } from '../../pages/admin/shared'
import type { AcademicData } from '../../pages/admin/shared'
import { formatLongDate, num } from '../../lib/dates'
import { BOOK_KIND_LABEL, booksApi, lessonsApi, materialsApi } from './api'
import type { BookKind, Difficulty, Lesson, Material, Textbook } from './api'
import { EXAM_LABEL, GAME_MODE_LABEL, KIND_LABEL, buildMaterialDoc } from './templates'
import type { ExamType, GameMode, MaterialKind } from './templates'
import './materials.css'

const KINDS: { id: MaterialKind | 'auto'; label: string; hint: string; icon: LucideIcon }[] = [
  { id: 'auto', label: 'اقتراح تلقائي', hint: 'النظام يختار الأنسب للدرس', icon: Sparkles },
  { id: 'aid', label: 'عرض تفاعلي', hint: 'شرائح شرح لشاشة الصف', icon: Presentation },
  { id: 'game', label: 'لعبة تفاعلية', hint: 'مستويات، سباق فريقين، بطاقات ذاكرة', icon: Gamepad2 },
  { id: 'quiz', label: 'كويز', hint: 'أسئلة سريعة: ورقي أو على الشاشة', icon: Zap },
  { id: 'worksheet', label: 'ورقة عمل', hint: 'جاهزة للطباعة', icon: FileText },
  { id: 'exam', label: 'امتحان', hint: 'تحدّد عدد الأسئلة والعلامة — نموذجان', icon: ClipboardCheck },
]
const LEVELS: { id: Difficulty; label: string }[] = [{ id: 'easy', label: 'مبسّط' }, { id: 'normal', label: 'عادي' }, { id: 'hard', label: 'متقدّم' }]
const MARK_PRESETS = [10, 20, 30, 40]

interface MgData extends AcademicData { books: Textbook[] }
async function loadAll(): Promise<MgData> {
  const [a, books] = await Promise.all([loadAcademic(), booksApi.list()])
  return { ...a, books }
}

export function MaterialsPage() {
  const { user, can } = useAuth()
  const manager = user?.role === 'admin' || user?.role === 'assistant' || can('library.add')
  const [tab, setTab] = useState<'make' | 'library'>('make')
  const loader = useLoader(loadAll)
  return (
    <>
      <PageHeader title="مولّد المواد" subtitle="عروض وألعاب تفاعلية وأوراق عمل وامتحانات تُبنى من كتاب الصف." icon={Wand2} />
      <LiveOnly>
        {manager && <div style={{ marginBottom: 14 }}><Tabs tabs={[{ id: 'make', label: 'إنشاء مادة' }, { id: 'library', label: 'مكتبة الكتب', count: loader.data?.books.length }]} value={tab} onChange={setTab} /></div>}
        {loader.loading ? <LoadingState rows={3} height={90} /> : loader.error ? <ErrorMessage message={loader.error} onRetry={loader.reload} />
          : tab === 'library' && manager ? <Library d={loader.data!} reload={loader.reload} />
          : <Maker d={loader.data!} manager={manager} />}
      </LiveOnly>
    </>
  )
}

/* ================= إنشاء مادة ================= */
function Maker({ d, manager }: { d: MgData; manager: boolean }) {
  const { user } = useAuth()
  const toast = useToast()
  // الصفوف والمواد المتاحة: المعلمة من تكليفاتها، والإدارة من كل ربط صف/مادة
  const targets = useMemo(() => {
    const pairs = manager ? d.links : d.teaching.filter((t) => t.teacherId === user?.id && !t.endDate).map((t) => ({ classId: t.classId, subjectId: t.subjectId }))
    const seen = new Set<string>()
    return pairs.filter((p) => { const k = `${p.classId}-${p.subjectId}`; if (seen.has(k)) return false; seen.add(k); return true })
      .map((p) => ({ ...p, cls: d.classes.find((c) => c.id === p.classId), subject: d.subjects.find((s) => s.id === p.subjectId) }))
      .filter((p) => p.cls && p.subject && p.cls.status === 'active')
      .sort((a, b) => a.cls!.sortOrder - b.cls!.sortOrder)
  }, [d, manager, user])
  const [tk, setTk] = useState('')
  const target = targets.find((t) => `${t.classId}-${t.subjectId}` === tk)
  const grade = target?.cls?.gradeLevel ?? null
  const books = target && grade != null ? d.books.filter((b) => b.gradeLevel === grade && b.subjectId === target.subjectId) : []
  const [bookId, setBookId] = useState<number | null>(null)
  const book = books.find((b) => b.id === bookId) ?? (books.length === 1 ? books[0] : undefined)
  const [lessons, setLessons] = useState<Lesson[]>([])
  const [lessonId, setLessonId] = useState<number | null>(null)
  const [byPages, setByPages] = useState(false)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [kind, setKind] = useState<MaterialKind | 'auto'>('auto')
  const [note, setNote] = useState('')
  const [level, setLevel] = useState<Difficulty>('normal')
  const [qCount, setQCount] = useState('')
  const [marks, setMarks] = useState('')
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<Material | null>(null)
  const [history, setHistory] = useState<Material[]>([])
  const [del, setDel] = useState<Material | null>(null)

  useEffect(() => { setLessonId(null); setLessons([]); if (book) lessonsApi.list([book.id]).then((l) => { setLessons(l); setByPages(!l.length) }).catch(() => setByPages(true)) }, [book?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setBookId(null); setHistory([]); if (target && grade != null) materialsApi.list(grade, target.subjectId).then(setHistory).catch(() => {}) }, [tk]) // eslint-disable-line react-hooks/exhaustive-deps

  const graded = kind === 'exam' || kind === 'quiz'
  const defCount = kind === 'quiz' ? 8 : 12
  const defMarks = kind === 'quiz' ? 10 : 20
  const lesson = lessons.find((l) => l.id === lessonId)
  const range = byPages ? { a: Number(from), b: Number(to || from) } : lesson ? { a: lesson.pageFrom, b: lesson.pageTo } : null
  const valid = !!(target && book && range && range.a > 0 && range.b >= range.a)
  const tooMany = !!range && range.b - range.a + 1 > 8

  const generate = async () => {
    if (!valid || !target || !book || !range) return
    setBusy(true)
    try {
      const m = await materialsApi.generate({ textbookId: book.id, lessonId: byPages ? null : lessonId, classId: target.classId, pageFrom: range.a, pageTo: range.b, kind, note: note.trim(), difficulty: level, ...(graded ? { questionCount: Number(qCount) || defCount, totalMarks: Number(marks) || defMarks } : {}) })
      setHistory((h) => [m, ...h])
      setOpen(m)
    } catch (e) { toast.fail(e) } finally { setBusy(false) }
  }

  if (!targets.length) return <EmptyState icon={BookOpen} title="لا توجد صفوف مسندة إليكِ بعد" text="تُحدَّد الصفوف والمواد من الإدارة ضمن التكليفات التدريسية." />

  const units = lessons.reduce<{ unit: string; items: Lesson[] }[]>((acc, l) => {
    const u = l.unit || 'الدروس'
    const g = acc.find((x) => x.unit === u)
    if (g) g.items.push(l); else acc.push({ unit: u, items: [l] })
    return acc
  }, [])

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <section className="card" style={{ padding: 'clamp(16px,3vw,26px)' }}>
        <div className="mg-steps">
          <div className="mg-step">
            <span className="mg-num">١</span>
            <div>
              <h3>اختر الصف والمادة</h3>
              <div className="mg-targets">
                {targets.map((t) => {
                  const k = `${t.classId}-${t.subjectId}`
                  const n = d.books.filter((b) => b.gradeLevel === t.cls!.gradeLevel && b.subjectId === t.subjectId).length
                  return (
                    <button key={k} type="button" className="mg-pick" aria-pressed={tk === k} onClick={() => setTk(k)}>
                      <b>{t.cls!.name}</b>
                      <small>{t.subject!.name} · {n ? `${num(n)} ملف` : 'لا كتب بعد'}</small>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {target && (
            <div className="mg-step">
              <span className="mg-num">٢</span>
              <div>
                <h3>الكتاب والدرس</h3>
                {grade == null ? <Notice tone="warn">لم يُحدَّد مستوى هذا الصف في الإعدادات، فلا يمكن ربطه بالكتب. تواصل مع الإدارة.</Notice>
                  : !books.length ? <Notice tone="warn" title="لم تُرفع كتب لهذا الصف والمادة بعد">تُرفع الكتب من الإدارة في تبويب «مكتبة الكتب».</Notice>
                  : (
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
                      {book && (
                        <>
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
                                      {l.title}<small>ص {num(l.pageFrom)}–{num(l.pageTo)}</small>
                                    </button>
                                  ))}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="mg-range">
                              <div className="field"><label htmlFor="mg-from">من صفحة</label><input id="mg-from" className="input" type="number" min={1} inputMode="numeric" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
                              <div className="field"><label htmlFor="mg-to">إلى صفحة</label><input id="mg-to" className="input" type="number" min={1} inputMode="numeric" value={to} onChange={(e) => setTo(e.target.value)} /></div>
                              <small className="muted">أرقام الصفحات كما هي مطبوعة في الكتاب.</small>
                            </div>
                          )}
                          {tooMany && <small className="muted">سيُؤخذ أول ٨ صفحات فقط حتى تبقى المادة مركّزة.</small>}
                        </>
                      )}
                    </div>
                  )}
              </div>
            </div>
          )}

          {book && (
            <div className="mg-step">
              <span className="mg-num">٣</span>
              <div>
                <h3>نوع المادة</h3>
                <div className="mg-kinds">
                  {KINDS.map((k) => (
                    <button key={k.id} type="button" className="mg-pick" aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>
                      <k.icon size={24} /><b>{k.label}</b><small>{k.hint}</small>
                    </button>
                  ))}
                </div>
                {graded && (
                  <div className="mg-range" style={{ marginTop: 12 }}>
                    <div className="field"><label htmlFor="mg-qc">عدد الأسئلة</label>
                      <input id="mg-qc" className="input" type="number" min={3} max={40} inputMode="numeric" placeholder={String(defCount)} value={qCount} onChange={(e) => setQCount(e.target.value)} /></div>
                    <div className="field"><label htmlFor="mg-mk">العلامة من</label>
                      <input id="mg-mk" className="input" type="number" min={1} max={100} inputMode="numeric" placeholder={String(defMarks)} value={marks} onChange={(e) => setMarks(e.target.value)} /></div>
                    <div className="chips">
                      {MARK_PRESETS.map((n) => (
                        <button key={n} type="button" className="mg-pick" style={{ minHeight: 44, padding: '6px 14px' }} aria-pressed={(Number(marks) || defMarks) === n} onClick={() => setMarks(String(n))}><b style={{ fontSize: 15 }}>{num(n)}</b></button>
                      ))}
                    </div>
                  </div>
                )}
                <div style={{ marginTop: 12 }}>
                  <b style={{ fontSize: 15 }}>المستوى</b>
                  <div style={{ marginTop: 6 }}><Tabs tabs={LEVELS} value={level} onChange={setLevel} /></div>
                </div>
                <div className="field" style={{ marginTop: 12 }}>
                  <label htmlFor="mg-note">ملاحظة للنظام (اختياري)</label>
                  <input id="mg-note" className="input" maxLength={300} placeholder="مثلًا: ركّز على المفردات الجديدة، أو اجعل الأسئلة أسهل" value={note} onChange={(e) => setNote(e.target.value)} />
                </div>
              </div>
            </div>
          )}
        </div>
        {book && (
          <div className="mg-go" style={{ marginTop: 18 }}>
            <button type="button" className="btn btn-primary" disabled={!valid || busy} onClick={generate}><Wand2 size={18} /> {busy ? 'جارٍ الإنشاء…' : 'أنشئ المادة'}</button>
            {busy ? <span className="mg-wait"><span className="mg-spin" /> يقرأ النظام صفحات الدرس ويبني المادة… عادةً أقل من دقيقة.</span>
              : !valid && <small className="muted">{byPages ? 'اكتب أرقام الصفحات.' : 'اختر الدرس.'}</small>}
          </div>
        )}
      </section>

      {target && history.length > 0 && (
        <Panel title={`مواد ${target.cls!.name} — ${target.subject!.name}`}>
          {history.map((m) => (
            <Row key={m.id} title={m.title} onClick={() => setOpen(m)}
              sub={`${nameOf(d.staff, m.createdBy)} · ${formatLongDate(new Date(m.createdAt))}${m.pageFrom ? ` · ص ${num(m.pageFrom)}–${num(m.pageTo ?? m.pageFrom)}` : ''}`}
              trailing={<>
                <StatusBadge tone="info">{KIND_LABEL[m.kind]}</StatusBadge>
                {(m.createdBy === user?.id || manager) && (
                  <span role="button" tabIndex={0} aria-label="حذف" className="icon-btn" onClick={(e) => { e.stopPropagation(); setDel(m) }}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); setDel(m) } }}><Trash2 size={17} /></span>
                )}
              </>} />
          ))}
        </Panel>
      )}

      {open && <Viewer m={open} onClose={() => setOpen(null)} onChange={(m) => { setOpen(m); setHistory((h) => h.map((x) => (x.id === m.id ? m : x))) }} canEdit={open.createdBy === user?.id || manager} />}
      <ConfirmDialog open={!!del} title="حذف المادة" danger confirmLabel="حذف" message={`سيتم حذف «${del?.title ?? ''}» نهائيًا.`}
        onClose={() => setDel(null)} onConfirm={async () => {
          if (!del) return
          try { await materialsApi.remove(del.id); setHistory((h) => h.filter((x) => x.id !== del.id)); toast.ok('حُذفت المادة') } catch (e) { toast.fail(e) }
          setDel(null)
        }} />
      {toast.node}
    </div>
  )
}

/* ================= عرض المادة ================= */
function Viewer({ m, onClose, onChange, canEdit }: { m: Material; onClose: () => void; onChange: (m: Material) => void; canEdit: boolean }) {
  const toast = useToast()
  const isSheet = m.kind === 'worksheet' || m.kind === 'exam' || m.kind === 'quiz'
  const hasVersions = m.kind === 'exam' || m.kind === 'quiz'
  const [key, setKey] = useState(false)
  const [version, setVersion] = useState<'A' | 'B'>('A')
  const [mode, setMode] = useState<GameMode>('levels')
  const [screen, setScreen] = useState(false)
  const opts = { key, version, mode, interactive: m.kind === 'quiz' && screen }
  const printable = isSheet && !opts.interactive
  const [req, setReq] = useState('')
  const [busy, setBusy] = useState(false)
  const doc = useMemo(() => buildMaterialDoc(m.content, { ...opts, preview: true }), [m, key, version, mode, screen]) // eslint-disable-line react-hooks/exhaustive-deps
  const fullDoc = () => new Blob([buildMaterialDoc(m.content, { ...opts, preview: false })], { type: 'text/html;charset=utf-8' })
  const openFull = () => { const u = URL.createObjectURL(fullDoc()); window.open(u, '_blank'); setTimeout(() => URL.revokeObjectURL(u), 60000) }
  const download = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(fullDoc())
    a.download = `${KIND_LABEL[m.kind]}${hasVersions && !opts.interactive ? (version === 'B' ? ' نموذج ب' : ' نموذج أ') : ''}${m.kind === 'game' ? ' - ' + GAME_MODE_LABEL[mode] : ''} - ${m.title}`.replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 80) + '.html'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  }
  const revise = async () => {
    if (!req.trim()) return
    setBusy(true)
    try { onChange(await materialsApi.revise(m.id, req.trim())); setReq(''); toast.ok('تم التعديل') } catch (e) { toast.fail(e) } finally { setBusy(false) }
  }
  return (
    <Dialog open title={m.title} onClose={onClose}>
      <div className="mg-viewer">
        <div className="mg-vhead">
          <StatusBadge tone="info">{m.kind === 'exam' && typeof m.content.examType === 'string' ? EXAM_LABEL[m.content.examType as ExamType] ?? KIND_LABEL[m.kind] : KIND_LABEL[m.kind]}</StatusBadge>
          <div className="chips" style={{ alignItems: 'center' }}>
            {m.kind === 'game' && <Tabs tabs={(Object.keys(GAME_MODE_LABEL) as GameMode[]).map((id) => ({ id, label: GAME_MODE_LABEL[id] }))} value={mode} onChange={setMode} />}
            {m.kind === 'quiz' && <Tabs tabs={[{ id: 'paper', label: 'ورقي' }, { id: 'screen', label: 'على الشاشة' }]} value={screen ? 'screen' : 'paper'} onChange={(v) => setScreen(v === 'screen')} />}
            {hasVersions && !opts.interactive && <Tabs tabs={[{ id: 'A', label: 'نموذج أ' }, { id: 'B', label: 'نموذج ب' }]} value={version} onChange={setVersion} />}
            {printable && <Checkbox checked={key} onChange={setKey} label="مع مفتاح الإجابة" />}
            <button type="button" className="btn btn-soft" onClick={openFull}><ExternalLink size={17} /> {printable ? 'فتح للطباعة' : 'فتح بشاشة كاملة'}</button>
            <button type="button" className="btn btn-ghost" onClick={download}><Download size={17} /> تنزيل</button>
          </div>
        </div>
        <iframe className="mg-frame" title={m.title} srcDoc={doc} sandbox="allow-scripts" />
        {canEdit && (
          <div className="mg-revise">
            <input className="input" maxLength={300} placeholder="تعديل سريع: مثلًا زِد سؤال مزاوجة، أو اجعل اللعبة أسهل" value={req} onChange={(e) => setReq(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && revise()} />
            <button type="button" className="btn btn-primary" disabled={busy || !req.trim()} onClick={revise}>{busy ? 'جارٍ التعديل…' : 'طبّق التعديل'}</button>
          </div>
        )}
        <small className="muted">راجع المادة قبل استخدامها مع الطلاب. الملف المنزَّل يعمل وحده على أي جهاز أو شاشة صف.</small>
      </div>
      {toast.node}
    </Dialog>
  )
}

/* ================= مكتبة الكتب (الإدارة) ================= */
function Library({ d, reload }: { d: MgData; reload: () => void }) {
  const toast = useToast()
  const grades = useMemo(() => {
    const m = new Map<number, string[]>()
    d.classes.filter((c) => c.status === 'active' && c.gradeLevel != null).forEach((c) => m.set(c.gradeLevel!, [...(m.get(c.gradeLevel!) ?? []), c.name]))
    return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([g, names]) => ({ value: g, label: names.join(' / ') }))
  }, [d.classes])
  const subjects = d.subjects.filter((s) => s.status === 'active')
  const [g, setG] = useState('')
  const [s, setS] = useState('')
  const [kind, setKind] = useState<BookKind>('book')
  const [title, setTitle] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState('')
  const [edit, setEdit] = useState<Textbook | null>(null)
  const [arch, setArch] = useState<Textbook | null>(null)
  const gradeLabel = (n: number) => grades.find((x) => x.value === n)?.label ?? `المستوى ${num(n)}`
  const subName = (id: number) => d.subjects.find((x) => x.id === id)?.name ?? ''

  const detect = async (b: Textbook) => {
    setBusy(`detect-${b.id}`)
    try { const r = await booksApi.detectLessons(b.id); toast.ok(r.count ? `استُخرج ${num(r.count)} درسًا — راجعها` : 'لم يُعثر على فهرس واضح. أضف الدروس يدويًا أو استخدم «حسب الصفحات».'); reload() }
    catch (e) { toast.fail(e); reload() } finally { setBusy('') }
  }
  const upload = async () => {
    if (!g || !s || !file) return toast.fail(new Error('اختر الصف والمادة والملف.'))
    setBusy('upload')
    try {
      const b = await booksApi.upload({ file, gradeLevel: Number(g), subjectId: Number(s), kind, title: title.trim() || `${BOOK_KIND_LABEL[kind]} — ${subName(Number(s))} — ${gradeLabel(Number(g))}` })
      setFile(null); setTitle('')
      toast.ok('رُفع الملف. جارٍ استخراج الدروس من الفهرس…')
      reload()
      await detect(b)
    } catch (e) { toast.fail(e) } finally { setBusy('') }
  }

  const byGrade = grades.map((gr) => ({ ...gr, books: d.books.filter((b) => b.gradeLevel === gr.value) })).filter((x) => x.books.length)
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <Panel title="رفع كتاب أو كراسة" icon={<Upload size={18} />}>
        <div className="form-grid">
          <SelectField id="lb-g" label="الصف" placeholder="اختر" options={grades} value={g} onChange={(e) => setG(e.target.value)} />
          <SelectField id="lb-s" label="المادة" placeholder="اختر" options={subjects.map((x) => ({ value: x.id, label: x.name }))} value={s} onChange={(e) => setS(e.target.value)} />
          <SelectField id="lb-k" label="النوع" options={Object.entries(BOOK_KIND_LABEL).map(([value, label]) => ({ value, label }))} value={kind} onChange={(e) => setKind(e.target.value as BookKind)} />
          <div className="field"><label htmlFor="lb-t">العنوان (اختياري)</label><input id="lb-t" className="input" maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثلًا: العلوم — الجزء الأول" /></div>
          <div className="field"><label htmlFor="lb-f">ملف PDF (حتى ٥٠ ميغابايت)</label><input id="lb-f" className="input" type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
        </div>
        <div className="mg-go" style={{ marginTop: 12 }}>
          <button type="button" className="btn btn-primary" disabled={!!busy} onClick={upload}><Upload size={18} /> {busy === 'upload' ? 'جارٍ الرفع…' : 'رفع الملف'}</button>
          <small className="muted">الكتاب الواحد يخدم كل شُعب الصف. بعد الرفع يستخرج النظام الدروس من الفهرس تلقائيًا.</small>
        </div>
      </Panel>

      {!byGrade.length ? <EmptyState icon={BookOpen} title="لا توجد كتب بعد" text="ارفع كتاب كل مادة لكل صف مرة واحدة، لتظهر للمعلمات مباشرة." /> : byGrade.map((gr) => (
        <Panel key={gr.value} title={gr.label}>
          {gr.books.map((b) => (
            <Row key={b.id} title={b.title} leading={<BookOpen size={20} style={{ color: 'var(--green-700)', flex: 'none' }} />}
              sub={`${subName(b.subjectId)} · ${BOOK_KIND_LABEL[b.kind]}${b.pageCount ? ` · ${num(b.pageCount)} صفحة` : ''}`}
              trailing={<div className="chips" style={{ justifyContent: 'flex-end' }}>
                <StatusBadge tone={b.lessonsStatus === 'ready' ? 'ok' : b.lessonsStatus === 'failed' ? 'warn' : 'neutral'}>
                  {busy === `detect-${b.id}` ? 'جارٍ الاستخراج…' : b.lessonsStatus === 'ready' ? 'الدروس جاهزة' : b.lessonsStatus === 'failed' ? 'بدون فهرس' : 'بانتظار الدروس'}
                </StatusBadge>
                <button type="button" className="btn btn-soft btn-sm" onClick={() => setEdit(b)}>الدروس</button>
                <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => detect(b)}>استخراج تلقائي</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={async () => { const u = await booksApi.fileUrl(b.storagePath); if (u) window.open(u, '_blank') }}>فتح</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setArch(b)} aria-label="أرشفة"><Trash2 size={16} /></button>
              </div>} />
          ))}
        </Panel>
      ))}

      {edit && <LessonsEditor book={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); toast.ok('حُفظت الدروس') }} />}
      <ConfirmDialog open={!!arch} title="أرشفة الكتاب" confirmLabel="أرشفة" message="سيختفي الكتاب من قائمة المعلمات، وتبقى المواد التي أُنشئت منه محفوظة."
        onClose={() => setArch(null)} onConfirm={async () => { if (!arch) return; try { await booksApi.archive(arch.id); reload(); toast.ok('أُرشف الكتاب') } catch (e) { toast.fail(e) } setArch(null) }} />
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
