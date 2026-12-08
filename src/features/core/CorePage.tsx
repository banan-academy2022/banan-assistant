/**
 * المهارات الأساسية (علاج وإثراء): مسار مستقل عن الكتب والمواد، للإدارة والمساعدة الأكاديمية.
 * يُنشئ اختبارًا تشخيصيًا أو مهمة تدريب حسب المهارات (فهم المقروء، الثروة اللغوية، الإملاء، الكتابة، الحساب)،
 * بنص خارجي يكتبه النظام بالمواصفات المطلوبة، ثم تُرسل للطلاب وتُقرأ نتائجها في «مهارات الطلاب».
 */
import { Sparkles, Stethoscope, Dumbbell } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { EmptyState, LoadingState, Notice } from '../../components/ui'
import { loadAcademic, useLoader, useToast } from '../../pages/admin/shared'
import { formatLongDate, num } from '../../lib/dates'
import { materialsApi } from '../materials/api'
import type { Difficulty, Material } from '../materials/api'
import { Viewer } from '../materials/MaterialsPage'
import { CORE_SKILLS } from '../students/skills'
import '../materials/materials.css'
import './core.css'

const TEXT_TYPES = ['قصة', 'نص معلوماتي', 'وصف', 'رسالة', 'حوار']
const PASSAGE_DOMAINS = /فهم المقروء|الثروة اللغوية|الإملاء/
const LEVELS: { id: Difficulty; label: string }[] = [{ id: 'easy', label: 'علاجي (مبسّط)' }, { id: 'normal', label: 'عادي' }, { id: 'hard', label: 'إثرائي (متقدّم)' }]

export function CorePage() {
  const toast = useToast()
  const { data: d } = useLoader(loadAcademic)
  const [list, setList] = useState<Material[] | null>(null)
  const [open, setOpen] = useState<Material | null>(null)
  const [purpose, setPurpose] = useState<'diag' | 'task'>('diag')
  const [classId, setClassId] = useState<number | null>(null)
  const [skills, setSkills] = useState<string[]>([])
  const [per, setPer] = useState(3)
  const [level, setLevel] = useState<Difficulty>('normal')
  const [marks, setMarks] = useState('20')
  const [tx, setTx] = useState({ topic: '', type: 'قصة', lines: '8', goal: '' })
  const [busy, setBusy] = useState(false)

  useEffect(() => { materialsApi.listCore().then(setList).catch((e) => { toast.fail(e); setList([]) }) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const needsText = useMemo(() => skills.some((k) => PASSAGE_DOMAINS.test(k)), [skills])
  if (!d) return <LoadingState rows={4} />
  const classes = d.classes.filter((c) => c.status === 'active')
  const cname = (id: number | null) => classes.find((c) => c.id === id)?.name ?? '—'
  const toggle = (k: string) => setSkills((x) => (x.includes(k) ? x.filter((y) => y !== k) : [...x, k].slice(0, 14)))
  const toggleDomain = (dom: string, all: string[]) => setSkills((x) => {
    const keys = all.map((k) => `${dom}: ${k}`)
    const on = keys.every((k) => x.includes(k))
    return on ? x.filter((k) => !keys.includes(k)) : [...new Set([...x, ...keys])].slice(0, 14)
  })
  const valid = classId != null && skills.length > 0

  const create = async () => {
    if (!valid) return
    setBusy(true)
    try {
      const m = await materialsApi.generateCore({ classId: classId!, purpose, skills, perSkill: per, difficulty: level, totalMarks: Number(marks) || 20,
        ...(needsText ? { topic: tx.topic.trim(), textType: tx.type, lines: Number(tx.lines) || 8, goal: tx.goal.trim() } : {}) })
      setList((l) => [m, ...(l ?? [])]); setOpen(m)
    } catch (e) { toast.fail(e) } finally { setBusy(false) }
  }

  return (
    <>
      <Notice tone="info" icon={Sparkles}>«العلاج والإثراء» مسار مستقل عن الكتب والمواد لتقوية المهارات الأساسية: فهم المقروء، الثروة اللغوية، الإملاء، الكتابة، والحساب. كل شيء يُحل إلكترونيًا على التابلت ويُصحَّح تلقائيًا: ابدأ باختبار تشخيصي، ثم أرسل مهام تدريب للطلاب حسب نقاط ضعفهم.</Notice>

      <section className="core-card">
        <div className="core-purpose">
          <button type="button" aria-pressed={purpose === 'diag'} onClick={() => { setPurpose('diag'); setPer(3) }}><Stethoscope size={22} /><b>اختبار تشخيصي</b><small>يقيس كل مهارة وحدها ويكشف القوة والضعف</small></button>
          <button type="button" aria-pressed={purpose === 'task'} onClick={() => { setPurpose('task'); setPer(4) }}><Dumbbell size={22} /><b>مهمة تدريب</b><small>علاج أو إثراء لمهارات محددة</small></button>
        </div>

        <h3>١. الصف</h3>
        <div className="chips">{classes.map((c) => <button key={c.id} type="button" className="mg-cat" aria-selected={classId === c.id} onClick={() => setClassId(c.id)}>{c.name}</button>)}</div>

        <h3>٢. المهارات <small className="muted">({num(skills.length)} مختارة، حتى ١٤)</small></h3>
        <div className="core-domains">
          {CORE_SKILLS.map((g) => (
            <div key={g.domain} className="core-dom">
              <button type="button" className="core-dom-h" onClick={() => toggleDomain(g.domain, g.skills)}><span>{g.icon}</span><b>{g.domain}</b><small>الكل</small></button>
              <div className="chips">{g.skills.map((k) => { const v = `${g.domain}: ${k}`; return <button key={v} type="button" className="mg-pick mg-chip" aria-pressed={skills.includes(v)} onClick={() => toggle(v)}>{k}</button> })}</div>
            </div>
          ))}
        </div>

        {needsText && (
          <>
            <h3>٣. النص <small className="muted">نص خارجي يكتبه النظام بالمواصفات التالية</small></h3>
            <div className="mg-read">
              <div className="field"><label htmlFor="co-topic">موضوع النص</label>
                <input id="co-topic" className="input" maxLength={200} value={tx.topic} onChange={(e) => setTx({ ...tx, topic: e.target.value })} placeholder="مثال: رحلة إلى بحر يافا، الأمانة، الماء في حياتنا" /></div>
              <div className="mg-read-row">
                <div className="field"><label>نوع النص</label>
                  <div className="chips">{TEXT_TYPES.map((t) => <button key={t} type="button" className="mg-pick mg-chip" aria-pressed={tx.type === t} onClick={() => setTx({ ...tx, type: t })}>{t}</button>)}</div></div>
                <div className="field" style={{ width: 120 }}><label htmlFor="co-lines">عدد الأسطر</label>
                  <input id="co-lines" className="input" type="number" min={3} max={30} inputMode="numeric" value={tx.lines} onChange={(e) => setTx({ ...tx, lines: e.target.value })} /></div>
              </div>
              <div className="field"><label htmlFor="co-goal">هدف خاص للنص (اختياري)</label>
                <input id="co-goal" className="input" maxLength={300} value={tx.goal} onChange={(e) => setTx({ ...tx, goal: e.target.value })} placeholder="مثال: غني بكلمات فيها همزة متوسطة، أو مفردات جديدة عن البيئة" /></div>
            </div>
          </>
        )}

        <h3>{needsText ? '٤' : '٣'}. الإعدادات</h3>
        <div className="core-row">
          <div className="field"><label>المستوى</label><div className="chips">{LEVELS.map((l) => <button key={l.id} type="button" className="mg-pick mg-chip" aria-pressed={level === l.id} onClick={() => setLevel(l.id)}>{l.label}</button>)}</div></div>
          <div className="field"><label>أسئلة لكل مهارة</label><div className="chips">{[2, 3, 4, 5].map((n) => <button key={n} type="button" className="mg-pick mg-chip" aria-pressed={per === n} onClick={() => setPer(n)}>{num(n)}</button>)}</div></div>
          <div className="field" style={{ width: 110 }}><label htmlFor="co-mk">العلامة من</label><input id="co-mk" className="input" type="number" min={5} max={100} inputMode="numeric" value={marks} onChange={(e) => setMarks(e.target.value)} /></div>
        </div>

        <div className="core-go">
          <button type="button" className="btn btn-primary" disabled={!valid || busy} onClick={create}>{busy ? 'يكتب النظام الأسئلة ثم يراجع الإجابات… (دقيقة إلى دقيقتين)' : `أنشئ ${purpose === 'diag' ? 'الاختبار' : 'المهمة'} (${num(skills.length * per)} سؤالًا)`}</button>
          {!valid && <small className="muted">{classId == null ? 'اختر الصف.' : 'اختر مهارة واحدة على الأقل.'}</small>}
        </div>
      </section>

      <h3 style={{ margin: '22px 0 10px' }}>المواد السابقة</h3>
      {!list ? <LoadingState rows={2} /> : !list.length ? <EmptyState icon={Sparkles} title="لا توجد مواد بعد" text="أنشئ أول اختبار تشخيصي من الأعلى." /> : (
        <div className="core-list">
          {list.map((m) => (
            <button key={m.id} type="button" className="core-item" onClick={() => setOpen(m)}>
              <span className={'core-badge ' + (m.content.purpose === 'task' ? 'task' : 'diag')}>{m.content.purpose === 'task' ? 'تدريب' : 'تشخيصي'}</span>
              <b>{m.title}</b>
              <small>{cname(m.classId)} · {num(((m.content.skills as string[] | undefined) ?? []).length)} مهارات · {formatLongDate(new Date(m.createdAt))}</small>
            </button>
          ))}
        </div>
      )}
      {open && <Viewer m={open} canEdit onClose={() => setOpen(null)} onChange={(x) => { setOpen(x); setList((l) => (l ?? []).map((y) => (y.id === x.id ? x : y))) }} />}
      {toast.node}
    </>
  )
}
