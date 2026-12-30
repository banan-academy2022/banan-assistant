/**
 * 🏆 لغتي المتقدّمة (الخامس–السابع): فهم المقروء بالمهارات، سرعة القراءة (صامتة بتايمر وجهريّة مسجّلة)،
 * الإملاء المتقدّم، و«طريق الكاتب» خطوة خطوة حتّى يكتب الطالب صحيحًا، وورشة الكتابة الحرّة.
 * يعمل بوضعَي الآيباد واللاب توب (تختاره المعلمة للصفّ).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  GRADE_LABEL, colloquial, PROMPTS, PROMPT_REQ, READ, RUBRIC, VOCAB, SELF_CHECK, SKILL_LABEL, SPEED, SPELL, STEPS, TAG_COLOR, XSETS,
  checkWriting, judgeLit, minFor, speedBand, wordCount, wordsIn,
} from '../features/lit/bank'
import type { Grade, Passage, Prompt, Skill, SpeedP, SpStage, WStep, XItemId, XSet } from '../features/lit/bank'
import { DEVICE, N, sb, tone } from './core'
import { Question, shuffle, speak } from './Spelling'
import { Journey } from './Journey'
import { Levels } from './Levels'
import type { JState } from './Journey'
import './spelling.css'
import './lit.css'

interface Cfg { junior?: boolean; device: string; grades: number[]; grade: number; target: number; tracks: string[]; aiAloud: boolean; timing?: Timing; reveal?: typeof REV }
interface Writing { id: number; prompt_id: string; blocks: string[]; status: 'new' | 'reviewed' | 'redo'; pass?: boolean; scores: Record<string, number> | null; mark: number | null; feedback: string | null; words: number; created_at: string; reviewed_at: string | null }
interface Aloud { id: number; passage_id: string; secs: number; status: string; wcpm: number | null; acc: number | null; note: string | null; created_at: string }
interface Prog { journey?: JState; read: Record<string, number>; skills: Record<string, [number, number]>; spell: Record<string, number>; ex: Record<string, number>; steps: Record<string, { sent?: boolean }>; speed: { id: string; wpm: number; acc: number; at: string }[]; best: number }
interface Data { cfg: Cfg; steps?: string[] | null; ms?: number; mm?: number; time?: { open: boolean; dailyLeft: number | null; used: number }; prog: Prog; writings: Writing[]; aloud: Aloud[] }
interface Fin { hidden?: boolean; passed?: boolean; correct: number; total: number; stars: number; res: { id: string; ok: boolean; right: string }[]; wpm: number | null; secs: number | null; counted: boolean; best: number }

export async function call<T>(body: Record<string, unknown>): Promise<T> {
  if (!sb) throw new Error('الموقع غير متصل.')
  const { data, error } = await sb.functions.invoke('lit', { body })
  if (error) {
    let msg = 'تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.'
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error } catch { /* */ }
    throw new Error(msg)
  }
  if (data?.error) throw new Error(data.error)
  return data as T
}
/** الخادم يعيد صحّ/خطأ فقط، والصواب نعرضه من البنك */
const finish = (b: Record<string, unknown>) => call<Fin>({ ...b, dur: dur() }).then((r) => ({ ...r, res: r.res.map((x) => ({ ...x, right: x.right ?? judgeLit(x.id, null)?.right ?? '' })) }))
export const S = {
  key: () => tone(700, 0.035, 0, 'sine'),
  ok: () => { tone(784, 0.09, 0, 'sine'); tone(1175, 0.12, 0.07, 'sine') },
  no: () => tone(196, 0.22, 0, 'square'),
  up: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.32, i * 0.11)),
}
const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n)
const mmss = (s: number) => `${N(Math.floor(s / 60))}:${String(Math.floor(s % 60)).padStart(2, '0').replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d])}`
const isL = () => DEVICE === 'laptop'
/* ===== ⏱️ التحكم بالوقت (من إعدادات الصفّ) ===== */
interface Timing { lt?: Record<string, number>; read?: number; write?: number; silent?: number; aloud?: number; q?: { spell?: number; ex?: number; read?: number }; open?: { days: number[]; from: string; to: string } | null; daily?: number }
export let TM: Timing = {}
/** 👁️ ما يظهر للطالب (تحدّده المعلّمة)، وعتبات الإتقان */
export let REV = { instant: true, score: true, marks: true }
let MS = 2, MM = 7
export let T0 = Date.now()
export const resetT0 = () => { T0 = Date.now() }
/** مدّة النشاط الحاليّ بالثواني (تُحسب من الحدّ اليوميّ) */
export const dur = () => { const s = Math.round((Date.now() - T0) / 1000); T0 = Date.now(); return s }
/** عدّاد تنازليّ: total بالثواني (صفر = بلا حدّ)، ويُعاد عند تغيّر key، وينادي onEnd عند الصفر */
export function useCountdown(total: number | undefined, key: unknown, onEnd: () => void, run = true) {
  const [left, setLeft] = useState(total ?? 0)
  const end = useRef(onEnd); end.current = onEnd
  useEffect(() => {
    if (!total || !run) return
    const t0 = Date.now(); setLeft(total)
    const id = setInterval(() => { const l = Math.max(0, total - (Date.now() - t0) / 1000); setLeft(l); if (l <= 0) { clearInterval(id); end.current() } }, 250)
    return () => clearInterval(id)
  }, [total, key, run])
  return total ? left : null
}
export function Clock({ left, total }: { left: number | null; total?: number }) {
  if (left == null || !total) return null
  return <span className={'lt-timer' + (left < Math.max(10, total * 0.2) ? ' low' : '')}>⏳ {mmss(Math.ceil(left))}</span>
}
export function QBar({ left, total }: { left: number | null; total?: number }) {
  if (left == null || !total) return null
  return <div className={'lt-qbar' + (left < total * 0.3 ? ' low' : '')}><i style={{ width: `${(left / total) * 100}%` }} /><span>{N(Math.ceil(left))} ث</span></div>
}
const DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
const draftKey = (id: string) => `lit-draft-${id}`

type View =
  | { k: 'hub' } | { k: 'more' } | { k: 'readList' } | { k: 'read'; p: Passage } | { k: 'speedList' } | { k: 'silent'; p: SpeedP } | { k: 'aloud'; p: SpeedP }
  | { k: 'spellList' } | { k: 'vocabList' } | { k: 'spell'; s: SpStage } | { k: 'path' } | { k: 'step'; s: WStep } | { k: 'ex'; x: XSet; back: View }
  | { k: 'journey'; skill: 'c' | 'w'; n?: number } | { k: 'write'; s: WStep; fromJ?: boolean; fromL?: boolean } | { k: 'freeList' } | { k: 'free'; p: Prompt } | { k: 'mine' }

export function Lit({ onExit, start }: { onExit: () => void; start?: string }) {
  const [d, setD] = useState<Data | null>(null)
  const [err, setErr] = useState('')
  const [v, setV] = useState<View>({ k: 'hub' })
  const load = useCallback(() => call<Data>({ action: 'get' }).then((x) => { TM = x.cfg.timing ?? {}; REV = x.cfg.reveal ?? REV; MS = x.ms ?? 2; MM = x.mm ?? 7; setD(x) }).catch((e) => setErr(e.message)), [])
  useEffect(() => { load() }, [load])
  useEffect(() => { window.scrollTo({ top: 0 }) }, [v])
  const go = (x: View) => { S.key(); T0 = Date.now(); setV(x) }
  if (err && !d) return <div className="lt"><div className="sl-err">{err} <button type="button" onClick={() => { setErr(''); load() }}>أعد المحاولة</button></div><button type="button" className="sl-x" onClick={onExit}>→ رجوع</button></div>
  if (!d) return <div className="lt"><div className="sl-load">…</div></div>
  const g = d.cfg.grades as Grade[]
  const mine = <T extends { g: Grade }>(xs: T[]) => xs.filter((x) => g.includes(x.g))
  const back = (to: View = { k: 'hub' }) => () => { load(); setV(to) }

  const isLv = !!d.steps || [5, 6].includes(Number(d.cfg.grade)) && !d.cfg.junior
  if (isLv && v.k === 'hub') return <Levels steps={d.steps ?? null} start={start && d.steps?.includes(start) ? { s: start[0], n: +start[1] } : undefined} jr={(d.prog.journey ?? {}) as never} writings={d.writings} aloud={(d.aloud ?? []) as never} aiAloud={!!d.cfg.aiAloud} unlocks={(d as { unlocks?: string[] }).unlocks ?? []} blocked={!!d.time && (!d.time.open || d.time.dailyLeft === 0)} reload={load} onBack={onExit} onMore={d.steps ? undefined : () => go({ k: 'more' })} onWrite={(t) => go({ k: 'write', s: t, fromL: true })} />
  if (v.k === 'journey' && v.skill === 'w') return <Journey key="w" skill="w" jr={d.prog.journey ?? {}} writings={d.writings} start={v.n} blocked={!!d.time && (!d.time.open || d.time.dailyLeft === 0)} reload={load} onBack={back()} onChallenge={() => go({ k: 'freeList' })} onWrite={(n) => go({ k: 'write', s: STEPS[n - 1], fromJ: true })} />
  if (v.k === 'journey' || (d.cfg.junior && v.k === 'hub')) return <Journey key="c" skill="c" jr={d.prog.journey ?? {}} blocked={!!d.time && (!d.time.open || d.time.dailyLeft === 0)} reload={load} onBack={d.cfg.junior ? onExit : back()} onChallenge={d.cfg.junior ? undefined : () => go({ k: 'readList' })} />
  if (v.k === 'read') return <ReadPlay p={v.p} onBack={back({ k: 'readList' })} />
  if (v.k === 'silent') return <Silent p={v.p} target={d.cfg.target} history={d.prog.speed} onBack={back({ k: 'speedList' })} />
  if (v.k === 'aloud') return <AloudRec p={v.p} ai={d.cfg.aiAloud} onBack={back({ k: 'speedList' })} />
  if (v.k === 'spell') return <SpellPlay s={v.s} onBack={back({ k: 'spellList' })} />
  if (v.k === 'ex') return <ExPlay x={v.x} onBack={back(v.back)} />
  if (v.k === 'write') return <Studio step={v.s} grade={d.cfg.grade as Grade} last={d.writings.find((w) => w.prompt_id === v.s.id)} onBack={back(v.fromL ? { k: 'hub' } : v.fromJ ? { k: 'journey', skill: 'w', n: v.s.n } : { k: 'step', s: v.s })} />
  if (v.k === 'free') return <FreeStudio p={v.p} grade={d.cfg.grade as Grade} onBack={back({ k: 'freeList' })} />

  const P = d.prog
  /** 🎯 الإتقان بحزم: تدريب بنجمتين فأكثر + كتابة صحّحتها المعلّمة بعلامة الإتقان (٧/١٠) */
  const stepState = (s: WStep) => {
    const prac = s.practice.every((x) => (P.ex[x] ?? 0) >= MS)
    const ws = d.writings.filter((w) => w.prompt_id === s.id)
    const last = ws[0]
    const mastered = ws.some((w) => w.pass)
    const pending = last?.status === 'new'
    const rewrite = !!last && !mastered && !pending
    return { prac, last, pending, rewrite, mastered, done: prac && mastered }
  }
  const stepOpen = (s: WStep) => s.n === 1 || stepState(STEPS[s.n - 2]).done
  const newFb = d.writings.filter((w) => w.status !== 'new' && w.reviewed_at && Date.now() - Date.parse(w.reviewed_at) < 7 * 86400_000).length
  const top = (t: string, sub: string, to: View = { k: 'hub' }) => (
    <header className="sl-top">
      <button type="button" className="sl-x" onClick={() => (v.k === 'hub' ? onExit() : go(to))}>→ رجوع</button>
      <div className="sl-brand"><b>{t}</b><small>{sub}</small></div>
      <span className="sl-chip">الصفّ {g.map((x) => GRADE_LABEL[x]).join(' · ')}</span>
    </header>
  )
  const on = (t: string) => d.cfg.tracks.includes(t)

  const T = d.time
  const closed = T ? !T.open : false, dayDone = T?.dailyLeft === 0
  const blocked = closed || dayDone
  const openTxt = TM.open?.days?.length ? `${TM.open.days.map((x) => DAYS[x]).join('، ')} · من ${TM.open.from} إلى ${TM.open.to}` : ''
  if (v.k === 'hub' || v.k === 'more') {
    const readStars = mine(READ).reduce((a, p) => a + (P.read[p.id] ?? 0), 0), readMax = mine(READ).length * 3
    const spStars = mine(SPELL).reduce((a, p) => a + (P.spell[p.id] ?? 0), 0), spMax = mine(SPELL).length * 3
    const lastW = P.speed[P.speed.length - 1]?.wpm
    return (
      <div className="lt">
        {top('🏆 لغتي المتقدّمة', 'أقرأ بفهم… أكتب بإبداع')}
        {closed && <div className="lt-lock">🔒 <b>الأنشطة مغلقة الآن.</b> تفتح: {openTxt}</div>}
        {dayDone && <div className="lt-lock">🌙 <b>انتهى وقت تدريبك لليوم ({N(TM.daily ?? 0)} دقيقة).</b> أحسنت! أكمل غدًا.</div>}
        {!blocked && T?.dailyLeft != null && <div className="lt-left">⏳ بقي لك اليوم <b>{N(Math.ceil(T.dailyLeft / 60))}</b> دقيقة من التدريب</div>}
        {!isLv && <>
        <button type="button" className="lt-hero jr-heroBtn" disabled={blocked} onClick={() => go({ k: 'journey', skill: 'c' })}>
            <div className="lt-hero-ic">📖</div>
            <div className="lt-hero-tx"><b>فهم المقروء خطوة بخطوة</b><small>٨ درجات: من «من؟ وماذا؟» حتّى الاستنتاج · تبدأ من درجتك</small>
              <div className="lt-road">{Array.from({ length: 8 }, (_, k) => <i key={k} className={(P.journey?.c?.lv ?? 1) > k + 1 ? 'on' : (P.journey?.c?.lv ?? 1) === k + 1 && P.journey?.c?.placed ? 'cur' : ''} />)}</div>
            </div>
            <span className="lt-hero-n">{P.journey?.c?.placed ? `${N(Math.min(8, (P.journey.c.lv ?? 1) - 1))}/${N(8)}` : 'ابدأ'}</span>
          </button>
        {on('write') && (
          <button type="button" className="lt-hero jr-heroW" disabled={blocked} onClick={() => go({ k: 'journey', skill: 'w' })}>
            <div className="lt-hero-ic">✍️</div>
            <div className="lt-hero-tx"><b>التعبير خطوة بخطوة</b><small>٩ درجات: من الجملة التامّة إلى المقالة المقنعة · تبدأ من درجتك</small>
              <div className="lt-road">{STEPS.map((x) => <i key={x.id} className={(P.journey?.w?.lv ?? 1) > x.n ? 'on' : (P.journey?.w?.lv ?? 1) === x.n && P.journey?.w?.placed ? 'cur' : ''} />)}</div>
            </div>
            <span className="lt-hero-n">{P.journey?.w?.placed ? `${N(Math.min(9, (P.journey.w.lv ?? 1) - 1))}/${N(9)}` : 'ابدأ'}</span>
          </button>
        )}
        </>}
        <div className="lt-cards">
          {on('read') && <button type="button" className="lt-card c1" disabled={blocked} onClick={() => go({ k: 'readList' })}><span>📖</span><b>فهم المقروء</b><small>{N(mine(READ).length)} نصوص · ⭐ {N(readStars)}/{N(readMax)}</small></button>}
          {on('speed') && <button type="button" className="lt-card c2" disabled={blocked} onClick={() => go({ k: 'speedList' })}><span>⏱️</span><b>سرعة القراءة</b><small>{P.best ? `أفضل سرعة ${N(P.best)} ك/د · هدفك ${N(d.cfg.target)}` : `هدفك ${N(d.cfg.target)} كلمة في الدقيقة`}{lastW ? '' : ''}</small></button>}
          {on('vocab') && <button type="button" className="lt-card c6" disabled={blocked} onClick={() => go({ k: 'vocabList' })}><span>📚</span><b>الثروة اللغويّة</b><small>مرادفات · أضداد · جموع · تعبيرات · ⭐ {N(mine(VOCAB).reduce((a, x) => a + (P.ex[x.id] ?? 0), 0))}</small></button>}
          {on('spell') && <button type="button" className="lt-card c3" disabled={blocked} onClick={() => go({ k: 'spellList' })}><span>✍️</span><b>الإملاء المتقدّم</b><small>{N(mine(SPELL).length)} درسًا · ⭐ {N(spStars)}/{N(spMax)}</small></button>}
          {on('write') && <button type="button" className="lt-card c4" disabled={blocked} onClick={() => go({ k: 'freeList' })}><span>🖋️</span><b>ورشة الكتابة الحرّة</b><small>موضوعات لصفّك</small></button>}
          {on('write') && <button type="button" className="lt-card c5" onClick={() => go({ k: 'mine' })}><span>📂</span><b>كتاباتي وملاحظات معلّمتي</b><small>{N(d.writings.length)} كتابة{newFb ? ` · 🔔 ${N(newFb)} ملاحظة جديدة` : ''}</small></button>}
        </div>
        <Skills p={P} />
      </div>
    )
  }

  if (v.k === 'readList') return (
    <div className="lt">
      {top('📖 فهم المقروء', 'اقرأ النصّ جيّدًا، ثمّ أجب. ارجع إلى النصّ دائمًا!')}
      <Skills p={P} />
      {g.map((gr) => (
        <section key={gr}><h3 className="lt-h">نصوص الصفّ {GRADE_LABEL[gr]}</h3>
          <div className="lt-list">{READ.filter((p) => p.g === gr).map((p) => (
            <button type="button" key={p.id} className="lt-item" onClick={() => go({ k: 'read', p })}>
              <span className="ic">{p.icon}</span><div><b>{p.title}</b><small>{p.kind} · {N(wordCount(p.text))} كلمة · {N(p.q.length)} أسئلة</small></div><i className="st">{stars(P.read[p.id] ?? 0)}</i>
            </button>))}</div>
        </section>
      ))}
    </div>
  )

  if (v.k === 'speedList') {
    const hist = P.speed.slice(-12)
    const band = P.speed.length ? speedBand(hist[hist.length - 1].wpm, d.cfg.target) : null
    return (
      <div className="lt">
        {top('⏱️ سرعة القراءة', 'اقرأ بسرعتك الطبيعيّة مع الفهم')}
        <div className="lt-speedcard">
          <div><small>أفضل سرعة</small><b>{P.best ? N(P.best) : '—'}</b><small>كلمة/دقيقة</small></div>
          <div><small>هدفك</small><b>{N(d.cfg.target)}</b><small>كلمة/دقيقة</small></div>
          <div><small>آخر مستوى</small><b>{band ? band.icon : '—'}</b><small>{band?.label ?? 'لم تبدأ بعد'}</small></div>
        </div>
        {hist.length > 1 && <Spark xs={hist.map((h) => h.wpm)} target={d.cfg.target} />}
        <p className="lt-note">🤫 <b>صامتة:</b> يظهر النصّ ويبدأ الوقت، اقرأ بعينيك ثمّ اضغط «انتهيت» وأجب عن ٤ أسئلة. لا تُحسب السرعة إلّا إذا فهمت (٣ من ٤ على الأقلّ).<br />🎙️ <b>جهريّة:</b> اقرأ بصوت واضح وسجّل قراءتك، وستستمع إليها معلّمتك وتقيس طلاقتك.</p>
        {g.map((gr) => (
          <section key={gr}><h3 className="lt-h">نصوص الصفّ {GRADE_LABEL[gr]}</h3>
            <div className="lt-list">{SPEED.filter((p) => p.g === gr).map((p) => {
              const tries = P.speed.filter((x) => x.id === p.id), best = tries.length ? Math.max(...tries.map((x) => x.wpm)) : 0
              const al = d.aloud.find((a) => a.passage_id === p.id)
              return (
                <div key={p.id} className="lt-item lt-sp">
                  <span className="ic">{p.icon}</span><div><b>{p.title}</b><small>{N(wordCount(p.text))} كلمة{best ? ` · أفضل ${N(best)} ك/د` : ''}{al ? ` · 🎙️ ${al.status === 'reviewed' ? `طلاقتك ${N(al.wcpm ?? 0)} ك/د` : 'بانتظار المعلّمة'}` : ''}</small></div>
                  <div className="lt-two"><button type="button" onClick={() => go({ k: 'silent', p })}>🤫 صامتة</button><button type="button" onClick={() => go({ k: 'aloud', p })}>🎙️ جهريّة</button></div>
                </div>
              )
            })}</div>
          </section>
        ))}
      </div>
    )
  }

  if (v.k === 'spellList') return (
    <div className="lt">
      {top('✍️ الإملاء المتقدّم', 'قواعد إملاء الصفوف العليا')}
      {g.map((gr) => (
        <section key={gr}><h3 className="lt-h">دروس الصفّ {GRADE_LABEL[gr]}</h3>
          <div className="sl-grid">{SPELL.filter((s) => s.g === gr).map((s) => (
            <button type="button" key={s.id} className={'sl-stage' + ((P.spell[s.id] ?? 0) ? ' won' : '')} style={{ ['--lv' as string]: '#1f7a8c' }} onClick={() => go({ k: 'spell', s })}>
              <span className="sl-ic">{s.icon}</span><b>{s.title}</b><small className="sl-st">{stars(P.spell[s.id] ?? 0)}</small>
            </button>))}</div>
        </section>
      ))}
    </div>
  )

  if (v.k === 'vocabList') return (
    <div className="lt">
      {top('📚 الثروة اللغويّة', 'كلّ كلمة جديدة كنز في كتابتك')}
      {g.map((gr) => (
        <section key={gr}><h3 className="lt-h">مفردات الصفّ {GRADE_LABEL[gr]}</h3>
          <div className="lt-list">{VOCAB.filter((x) => x.g === gr).map((x) => (
            <button type="button" key={x.id} className="lt-item" onClick={() => go({ k: 'ex', x, back: v })}><span className="ic">{x.icon}</span><div><b>{x.title}</b><small>{N(x.items.length)} أسئلة</small></div><i className="st">{stars(P.ex[x.id] ?? 0)}</i></button>
          ))}</div>
        </section>
      ))}
    </div>
  )

  if (v.k === 'path') return (
    <div className="lt">
      {top('🧭 طريق الكاتب', 'خطوة بعد خطوة… حتّى تكتب كالكتّاب')}
      <div className="lt-path">
        {STEPS.map((s) => {
          const st = stepState(s), open = stepOpen(s)
          const lab = !open ? '🔒 مقفلة' : st.done ? `🏅 أتقنتها${REV.marks && st.last?.mark != null ? ` (${N(Number(st.last.mark))}/١٠)` : ''}` : st.pending ? '⏳ عند المعلّمة' : st.rewrite && st.prac ? '✏️ أعد الكتابة' : st.prac ? '✍️ اكتب الآن' : '📘 الدرس والتدريب'
          return (
            <button type="button" key={s.id} className={'lt-node' + (st.done ? ' done' : open ? ' open' : ' lock')} disabled={!open} onClick={() => go({ k: 'step', s })}>
              <span className="n">{st.done ? '✓' : N(s.n)}</span>
              <span className="ic">{s.icon}</span>
              <div><b>{s.title}</b><small>{s.goal}</small></div>
              <i>{lab}</i>
            </button>
          )
        })}
      </div>
    </div>
  )

  if (v.k === 'step') {
    const s = v.s, st = stepState(s)
    return (
      <div className="lt">
        {top(`${s.icon} الخطوة ${N(s.n)}: ${s.title}`, s.goal, { k: 'path' })}
        <section className="lt-lesson">
          <h3>① الدرس</h3>
          <p className="lt-rule">💡 {s.rule}</p>
          <ul className="lt-points">{s.points.map((x) => <li key={x}>{x}</li>)}</ul>
          <Model s={s} />
          <div className="lt-how"><b>🪜 خطوات الكتابة: هكذا أكتب</b><ol>{s.how.map((x) => <li key={x}>{x}</li>)}</ol></div>
        </section>
        <section className="lt-lesson">
          <h3>② التدريب {st.prac ? '✅' : ''}</h3>
          <p className="muted">أتقن التدريب (نجمتان ★★ على الأقلّ) لتنتقل إلى الكتابة.</p>
          <div className="lt-list">{s.practice.map((id) => { const x = XSETS.find((y) => y.id === id)!; return (
            <button type="button" key={id} className="lt-item" onClick={() => go({ k: 'ex', x, back: v })}><span className="ic">{x.icon}</span><div><b>{x.title}</b><small>{N(x.items.length)} أسئلة</small></div><i className="st">{stars(P.ex[id] ?? 0)}</i></button>
          ) })}</div>
        </section>
        <section className="lt-lesson">
          <h3>③ الكتابة الموجّهة</h3>
          <p><b>{s.task.title}:</b> {s.task.task}</p>
          <p className="muted">🎯 تتقن هذه الخطوة حين تصحّح معلّمتك كتابتك بعلامة الإتقان، فتنفتح الخطوة التالية.</p>
          {st.last && <Feedback w={st.last} />}
          <button type="button" className="sl-go" disabled={!st.prac || st.pending} onClick={() => go({ k: 'write', s })}>
            {!st.prac ? '🔒 أتقن التدريب أوّلًا' : st.pending ? '⏳ بانتظار تصحيح معلّمتك' : st.rewrite ? '✏️ أعد الكتابة' : st.mastered ? '✍️ اكتب محاولة جديدة' : '✍️ ابدأ الكتابة'}
          </button>
        </section>
      </div>
    )
  }

  if (v.k === 'freeList') return (
    <div className="lt">
      {top('🖋️ ورشة الكتابة الحرّة', 'كلّ موضوع يُفتح بعد إتقان مهارته في طريق الكاتب')}
      {g.map((gr) => (
        <section key={gr}><h3 className="lt-h">موضوعات الصفّ {GRADE_LABEL[gr]}</h3>
          <div className="lt-list">{PROMPTS.filter((p) => p.g === gr).map((p) => {
            const w = d.writings.find((x) => x.prompt_id === p.id), req = STEPS.find((s) => s.id === PROMPT_REQ[p.id])
            const lock = !!req && !stepState(req).done && (P.journey?.w?.lv ?? 0) <= req.n
            return (
              <button type="button" key={p.id} className={'lt-item' + (lock ? ' lock' : '')} disabled={lock || w?.status === 'new'} onClick={() => go({ k: 'free', p })}>
                <span className="ic">{lock ? '🔒' : p.icon}</span><div><b>{p.title}</b><small>{lock ? `يُفتح بعد إتقان الخطوة ${N(req!.n)}: ${req!.title}` : `${p.kind} · ${N(minFor(p.min, gr))} كلمة على الأقلّ`}</small></div>
                <i className="st sm">{w ? (w.status === 'new' ? '⏳' : w.pass ? `🏅${REV.marks && w.mark != null ? ` ${N(Number(w.mark))}/١٠` : ''}` : '✏️') : ''}</i>
              </button>) })}</div>
        </section>
      ))}
    </div>
  )

  // كتاباتي
  return (
    <div className="lt">
      {top('📂 كتاباتي', 'ملاحظات معلّمتك على ما كتبت')}
      {!d.writings.length ? <p className="sl-note">لم تسلّم أيّ كتابة بعد. ابدأ من «طريق الكاتب» 🧭</p> : d.writings.map((w) => {
        const t = STEPS.find((s) => s.id === w.prompt_id)?.task.title ?? PROMPTS.find((p) => p.id === w.prompt_id)?.title ?? ''
        return (
          <div key={w.id} className="lt-wcard">
            <div className="lt-whead"><b>{t}</b><small>{new Date(w.created_at).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' })} · {N(w.words)} كلمة</small></div>
            <div className="lt-wbody">{(w.blocks ?? []).filter(Boolean).map((b, k) => <p key={k}>{b}</p>)}</div>
            <Feedback w={w} />
          </div>
        )
      })}
    </div>
  )
}

/* ===== مهارات الفهم ===== */
function Skills({ p }: { p: Prog }) {
  const ks = (Object.keys(SKILL_LABEL) as Skill[]).filter((k) => p.skills[k]?.[1])
  if (!ks.length) return null
  return (
    <div className="lt-skills"><b>🎯 مهاراتي في الفهم</b>
      {ks.map((k) => { const [r, t] = p.skills[k]; const pc = Math.round((r / t) * 100); return (
        <div key={k} className="lt-sk"><span>{SKILL_LABEL[k]}</span><div className="bar"><i style={{ width: `${pc}%`, background: pc >= 80 ? '#2e7d4f' : pc >= 60 ? '#e0a526' : '#d9534f' }} /></div><small>{N(pc)}٪</small></div>
      ) })}
    </div>
  )
}
function Spark({ xs, target }: { xs: number[]; target: number }) {
  const W = 300, H = 70, max = Math.max(target * 1.3, ...xs), x = (i: number) => 10 + (i * (W - 20)) / Math.max(1, xs.length - 1), y = (v: number) => H - 8 - (v / max) * (H - 16)
  return (
    <svg className="lt-spark" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="تطوّر سرعتي">
      <line x1="0" x2={W} y1={y(target)} y2={y(target)} stroke="#e0a526" strokeDasharray="4 4" />
      <polyline fill="none" stroke="#1f7a8c" strokeWidth="3" points={xs.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
      {xs.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r="3.5" fill="#1f7a8c" />)}
    </svg>
  )
}

/* ===== النموذج الملوّن ===== */
export function Model({ s }: { s: WStep }) {
  const tags = [...new Set(s.model.segs.map((x) => x.tag).filter(Boolean))] as string[]
  return (
    <div className="lt-model">
      <small>📄 نموذج: {s.model.title}</small>
      <p>{s.model.segs.map((x, k) => x.tag ? <mark key={k} style={{ ['--c' as string]: TAG_COLOR[x.tag] ?? '#2e7d4f' }} title={x.tag}>{x.t}</mark> : <span key={k}>{x.t}</span>)}</p>
      <div className="lt-legend">{tags.map((t) => <span key={t} style={{ ['--c' as string]: TAG_COLOR[t] ?? '#2e7d4f' }}>{t}</span>)}</div>
    </div>
  )
}
function Feedback({ w }: { w: Writing }) {
  if (w.status === 'new') return <p className="lt-fb wait">⏳ سلّمت هذه الكتابة، وهي الآن عند معلّمتك.</p>
  return (
    <div className={'lt-fb ' + (w.pass ? 'reviewed' : 'redo')}>
      <b>{w.pass ? `🏅 أتقنت!${w.mark != null ? ` علامتك ${N(Number(w.mark))} من ١٠` : ''}` : w.status === 'redo' ? '✏️ تطلب معلّمتك إعادة الكتابة' : `✏️ لم تصل إلى الإتقان بعد${w.mark != null ? ` (${N(Number(w.mark))} من ١٠، والمطلوب ${N(MM)})` : ''}: أعد الكتابة مستفيدًا من الملاحظات`}</b>
      {w.scores && <div className="lt-rub">{RUBRIC.map((r) => <span key={r.k}>{r.label}: <i>{N(Number(w.scores?.[r.k] ?? 0))}/{N(r.max)}</i></span>)}</div>}
      {w.feedback && <p>💬 {w.feedback}</p>}
    </div>
  )
}

/** نتيجة دون أرقام حين تُخفي المعلّمة العلامات */
function Hidden({ ok, okText, failText, onAgain, onBack, backText }: { ok: boolean; okText: string; failText: string; onAgain?: () => void; onBack: () => void; backText: string }) {
  return (
    <div className="lt"><div className="sl-card">
      <div className="sl-big">{ok ? '✅' : '🔁'}</div>
      <h2>{ok ? okText : failText}</h2>
      <p className="muted">النتائج التفصيليّة عند معلّمتك 👩‍🏫</p>
      <div className="sl-btns">{!ok && onAgain && <button type="button" className="sl-go" onClick={onAgain}>حاول مرّة أخرى</button>}<button type="button" className="sl-go ghost" onClick={onBack}>{backText}</button></div>
    </div></div>
  )
}

/* ===== فهم المقروء ===== */
function ReadPlay({ p, onBack }: { p: Passage; onBack: () => void }) {
  const [i, setI] = useState(0)
  const [given, setGiven] = useState<Record<string, string>>({})
  const [shown, setShown] = useState<null | { ok: boolean }>(null)
  const [fin, setFin] = useState<Fin | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [showText, setShowText] = useState(true)
  const q = p.q[i], id = `${p.id}-${i}`
  const opts = useMemo(() => shuffle(q.o), [id]) // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (o: string) => { if (shown) return; const ok = o === q.o[0]; setGiven((g) => ({ ...g, [id]: o })); setShown({ ok }); if (!REV.instant) S.key(); else if (ok) S.ok(); else S.no() }
  useEffect(() => {
    if (!isL()) return
    const h = (e: KeyboardEvent) => { const k = Number(e.key); if (k >= 1 && k <= opts.length) pick(opts[k - 1]); else if (e.key === 'Enter' && shown) next() }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }) // eslint-disable-line react-hooks/exhaustive-deps
  const next = async () => {
    if (i + 1 < p.q.length) { setI(i + 1); setShown(null); return }
    setBusy(true)
    try { const r = await finish({ action: 'finish', track: 'read', item: p.id, ans: p.q.map((_, k) => ({ id: `${p.id}-${k}`, given: given[`${p.id}-${k}`] ?? '' })) }); if (r.stars) S.up(); setFin(r) }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  const tq = TM.q?.read, tAll = TM.read ? TM.read * 60 : undefined
  const qLeft = useCountdown(tq, id, () => pick(''), !shown && !fin && !busy)
  const allLeft = useCountdown(tAll, p.id, async () => {
    setBusy(true)
    try { const r = await finish({ action: 'finish', track: 'read', item: p.id, ans: p.q.map((_, k) => ({ id: `${p.id}-${k}`, given: given[`${p.id}-${k}`] ?? '' })) }); setFin(r) }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }, !fin)
  const text = <article className="lt-passage"><h2>{p.icon} {p.title}</h2>{p.text.split('\n').map((x, k) => <p key={k}>{x}</p>)}</article>
  if (fin?.hidden) return <Hidden ok={!!fin.passed} okText="سلّمت إجاباتك ✅" failText="سلّمت إجاباتك. اقرأ النصّ مرّة أخرى بتمعّن" onAgain={() => { setFin(null); setI(0); setGiven({}); setShown(null) }} onBack={onBack} backText="النصوص" />
  if (fin) {
    const bySkill: Record<string, [number, number]> = {}
    fin.res.forEach((r) => { const s = p.q[Number(r.id.split('-')[1])].s; const v = bySkill[s] ?? [0, 0]; bySkill[s] = [v[0] + (r.ok ? 1 : 0), v[1] + 1] })
    return (
      <div className="lt"><div className="sl-card">
        <div className="sl-big">{fin.stars === 3 ? '🏆' : fin.stars ? '🌟' : '💪'}</div>
        <h2>{fin.stars ? 'أحسنت!' : 'اقرأ النصّ مرّة أخرى وحاول من جديد'}</h2>
        <div className="sl-stars">{stars(fin.stars)}</div>
        <p className="sl-score">{N(fin.correct)} من {N(fin.total)}</p>
        <div className="lt-skills inl">{Object.entries(bySkill).map(([k, [r, t]]) => <div key={k} className="lt-sk"><span>{SKILL_LABEL[k as Skill]}</span><small>{N(r)}/{N(t)} {r === t ? '✅' : '⚠️'}</small></div>)}</div>
        <div className="sl-btns"><button type="button" className="sl-go" onClick={() => { setFin(null); setI(0); setGiven({}); setShown(null) }}>أعد المحاولة</button><button type="button" className="sl-go ghost" onClick={onBack}>النصوص</button></div>
      </div></div>
    )
  }
  return (
    <div className={'lt lt-play' + (isL() ? ' lt-wide' : '')}>
      <header className="sl-top">
        <button type="button" className="sl-x" onClick={onBack}>✕</button>
        <div className="sl-prog"><i style={{ width: `${((i + (shown ? 1 : 0)) / p.q.length) * 100}%` }} /></div>
        <Clock left={allLeft} total={tAll} />
        <span className="sl-chip">{N(i + 1)}/{N(p.q.length)}</span>
      </header>
      <div className="lt-split">
        <div className="lt-textcol">{!isL() && <button type="button" className="lt-toggle" onClick={() => setShowText((x) => !x)}>{showText ? 'أخفِ النصّ ▲' : '📖 أظهر النصّ ▼'}</button>}{(isL() || showText) && text}</div>
        <div className="sl-q" key={id}>
          <span className="lt-skill">{SKILL_LABEL[q.s]}</span>
          {!shown && <QBar left={qLeft} total={tq} />}
          <p className="sl-ask2">{q.q}</p>
          <div className="lt-opts">{opts.map((o, k) => (
            <button type="button" key={o} disabled={!!shown} className={!REV.instant ? (given[id] === o ? 'sel' : '') : given[id] === o ? (o === q.o[0] ? 'ok' : 'no') : shown && o === q.o[0] ? 'ok' : ''} onClick={() => { S.key(); pick(o) }}>{isL() && <kbd>{k + 1}</kbd>}{o}</button>
          ))}</div>
          {shown && (
            <div className={'sl-fb ' + (!REV.instant ? 'neu' : shown.ok ? 'ok' : 'no')}>
              <b>{!REV.instant ? '✓ سُجّلت إجابتك' : shown.ok ? 'إجابة صحيحة 🌟' : given[id] === '' ? '⏰ انتهى وقت السؤال' : 'انتبه 💡'}</b>
              {REV.instant && !shown.ok && <span>الصواب: <strong>{q.o[0]}</strong></span>}
              {REV.instant && q.w && <small>🔍 {q.w}</small>}
              <button type="button" className="sl-go sm" disabled={busy} onClick={next}>{i + 1 < p.q.length ? 'التالي ←' : busy ? '…' : 'النتيجة'}</button>
            </div>
          )}
          {err && <div className="sl-err">{err}</div>}
        </div>
      </div>
    </div>
  )
}

/* ===== السرعة الصامتة ===== */
function Silent({ p, target, history, onBack }: { p: SpeedP; target: number; history: Prog['speed']; onBack: () => void }) {
  const [phase, setPhase] = useState<'intro' | 'read' | 'q' | 'res'>('intro')
  const t0 = useRef(0), [ms, setMs] = useState(0), [tick, setTick] = useState(0)
  const [given, setGiven] = useState<Record<string, string>>({})
  const [fin, setFin] = useState<Fin | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (phase !== 'read') return; const t = setInterval(() => setTick(Date.now() - t0.current), 250); return () => clearInterval(t) }, [phase])
  const opts = useMemo(() => p.q.map((q) => shuffle(q.o)), [p.id])
  const words = wordCount(p.text)
  const rLeft = useCountdown(TM.silent, phase, () => { setMs(Date.now() - t0.current); setPhase('q') }, phase === 'read')
  const send = async () => {
    setBusy(true); setErr('')
    try { const r = await finish({ action: 'finish', track: 'speed', item: p.id, ms, ans: p.q.map((_, k) => ({ id: `${p.id}-${k}`, given: given[`${p.id}-${k}`] ?? '' })) }); setFin(r); setPhase('res'); if (r.counted) S.up() }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  if (phase === 'intro') return (
    <div className="lt"><div className="sl-card">
      <div className="sl-big">🤫⏱️</div><h2>{p.title}</h2>
      <p className="sl-tip">عندما تضغط «ابدأ» يظهر النصّ ويبدأ الوقت. اقرأ بعينيك بسرعتك الطبيعيّة <b>مع الفهم</b>، ثمّ اضغط «انتهيت». بعدها ٤ أسئلة بلا نصّ.</p>
      <p className="muted">{N(words)} كلمة · هدفك {N(target)} كلمة في الدقيقة{TM.silent ? ` · الوقت الأقصى ${mmss(TM.silent)}` : ''}</p>
      <div className="sl-btns"><button type="button" className="sl-go" onClick={() => { t0.current = Date.now(); setPhase('read') }}>ابدأ ▶</button><button type="button" className="sl-go ghost" onClick={onBack}>رجوع</button></div>
    </div></div>
  )
  if (phase === 'read') return (
    <div className="lt lt-play">
      <header className="sl-top"><button type="button" className="sl-x" onClick={onBack}>✕</button><div className="sl-brand"><b>{p.title}</b></div><span className="lt-timer">⏱ {mmss(tick / 1000)}</span>{rLeft != null && <Clock left={rLeft} total={TM.silent} />}</header>
      <article className="lt-passage big">{p.text}</article>
      <button type="button" className="sl-go lt-done" onClick={() => { setMs(Date.now() - t0.current); setPhase('q') }}>انتهيت ✓</button>
    </div>
  )
  if (phase === 'q') {
    const all = p.q.every((_, k) => given[`${p.id}-${k}`])
    return (
      <div className="lt lt-play">
        <header className="sl-top"><div className="sl-brand"><b>أسئلة الفهم</b><small>أجب دون الرجوع إلى النصّ</small></div><span className="sl-chip">⏱ {mmss(ms / 1000)}</span></header>
        {p.q.map((q, k) => { const id = `${p.id}-${k}`; return (
          <div key={id} className="sl-q"><p className="sl-ask2">{N(k + 1)}. {q.q}</p>
            <div className="lt-opts">{opts[k].map((o) => <button type="button" key={o} className={given[id] === o ? 'sel' : ''} onClick={() => { S.key(); setGiven((g) => ({ ...g, [id]: o })) }}>{o}</button>)}</div>
          </div>) })}
        {err && <div className="sl-err">{err}</div>}
        <button type="button" className="sl-go" disabled={!all || busy} onClick={send}>{busy ? '…' : 'النتيجة'}</button>
      </div>
    )
  }
  if (fin?.hidden) return <Hidden ok={!!fin.passed} okText="سُجّلت قراءتك ✅" failText="سُجّلت قراءتك. ركّز على المعنى أكثر في المرّة القادمة" onBack={onBack} backText="النصوص" />
  const band = fin?.wpm ? speedBand(fin.wpm, target) : null
  const xs = [...history.map((h) => h.wpm), ...(fin?.counted && fin.wpm ? [fin.wpm] : [])].slice(-12)
  return (
    <div className="lt"><div className="sl-card">
      <div className="sl-big">{fin?.counted ? band?.icon : '🔁'}</div>
      <h2>{fin?.counted ? `${N(fin.wpm ?? 0)} كلمة في الدقيقة` : 'السرعة لم تُحتسب هذه المرّة'}</h2>
      {fin?.counted ? <p className="sl-tip">{band?.label} · فهمك {N(fin.correct)}/{N(fin.total)} · أفضل سرعة لك {N(fin.best)}</p>
        : <p className="sl-tip">أجبت {N(fin?.correct ?? 0)} من {N(fin?.total ?? 4)}. السرعة بلا فهم لا تفيد؛ اقرأ بتمهّل أكثر قليلًا وركّز على المعنى 💡</p>}
      {fin?.res.filter((r) => !r.ok).map((r) => <p key={r.id} className="lt-miss">✗ {p.q[Number(r.id.split('-')[1])].q} ← <b>{r.right}</b></p>)}
      {xs.length > 1 && <Spark xs={xs} target={target} />}
      <div className="sl-btns"><button type="button" className="sl-go ghost" onClick={onBack}>النصوص</button></div>
    </div></div>
  )
}

/* ===== القراءة الجهريّة المسجّلة (مع تصحيح الذكاء الاصطناعي إن فعّلته المعلمة) ===== */
interface Check { hidden?: boolean; pass?: boolean; invalid?: boolean; late?: boolean; errors?: { i: number; word: string; said: string; type: string }[]; wrong?: number; allowed?: number; acc?: number; wcpm?: number; secs?: number; note?: string; fallback?: boolean }
export function AloudRec({ p, ai, onBack }: { p: SpeedP; ai: boolean; onBack: () => void }) {
  const [phase, setPhase] = useState<'intro' | 'rec' | 'review' | 'checking' | 'result' | 'sent'>('intro')
  const [err, setErr] = useState('')
  const [sec, setSec] = useState(0)
  const [url, setUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(1)
  const [limit, setLimit] = useState<number | null>(null) // بعد الرفض: يعيد القراءة ضمن وقت محاولته الأولى
  const [res, setRes] = useState<Check | null>(null)
  const lim = limit && TM.aloud ? Math.min(limit, TM.aloud) : limit ?? (TM.aloud || null)
  const rec = useRef<MediaRecorder | null>(null), chunks = useRef<Blob[]>([]), blob = useRef<Blob | null>(null), t0 = useRef(0), stream = useRef<MediaStream | null>(null), took = useRef(0)
  const stop = useCallback(() => { took.current = (Date.now() - t0.current) / 1000; setSec(took.current); if (rec.current?.state === 'recording') rec.current.stop() }, [])
  useEffect(() => {
    if (phase !== 'rec') return
    const t = setInterval(() => { const s = (Date.now() - t0.current) / 1000; setSec(s); if (lim && s >= lim) stop() }, 200)
    return () => clearInterval(t)
  }, [phase, lim, stop])
  useEffect(() => () => { stream.current?.getTracks().forEach((t) => t.stop()) }, [])
  const words = useMemo(() => p.text.split(/\s+/).filter((w) => /[ء-ي]/.test(w)), [p.id])
  const start = async () => {
    setErr('')
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true }); stream.current = s
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac'].find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(m))
      const r = new MediaRecorder(s, mime ? { mimeType: mime, audioBitsPerSecond: 48000 } : undefined); rec.current = r; chunks.current = []
      r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data) }
      r.onstop = () => { const b = new Blob(chunks.current, { type: r.mimeType || 'audio/webm' }); blob.current = b; setUrl((u) => { if (u) URL.revokeObjectURL(u); return URL.createObjectURL(b) }); s.getTracks().forEach((t) => t.stop()); setPhase('review') }
      r.start(); t0.current = Date.now(); setSec(0); setPhase('rec')
    } catch (e) {
      const n = (e as { name?: string })?.name
      setErr(n === 'NotFoundError' ? 'لا يوجد ميكروفون في هذا الجهاز. صِل سمّاعة فيها ميكروفون ثمّ حاول.' : 'MIC')
    }
  }
  const send = async () => {
    if (!blob.current || !sb) return
    setBusy(true); setErr('')
    try {
      const mime = blob.current.type || 'audio/webm'
      const { path, token } = await call<{ path: string; token: string }>({ action: 'aloud_url', passage: p.id, mime })
      const up = await sb.storage.from('lit-audio').uploadToSignedUrl(path, token, blob.current, { contentType: mime.split(';')[0] })
      if (up.error) throw new Error('تعذّر رفع التسجيل. تأكّد من الإنترنت وحاول مرّة أخرى.')
      const secs = Math.max(5, Math.round(took.current))
      if (!ai) { await call({ action: 'aloud_done', passage: p.id, path, secs, dur: dur() }); S.up(); setPhase('sent'); return }
      setPhase('checking')
      const r = await call<Check>({ action: 'aloud_check', passage: p.id, path, secs, attempt, limit: lim, dur: dur() })
      if (r.fallback) { S.up(); setPhase('sent'); return }
      setRes(r); setPhase('result')
      if (r.pass) S.up(); else { S.no(); if (!limit) setLimit(secs) }
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setPhase('review') } finally { setBusy(false) }
  }
  const again = () => { setAttempt((a) => a + 1); setRes(null); setPhase('intro') }
  if (phase === 'sent') return <div className="lt"><div className="sl-card"><div className="sl-big">📨</div><h2>وصل تسجيلك إلى معلّمتك</h2><p className="sl-tip">ستستمع إليه وتحسب طلاقتك (الكلمات الصحيحة في الدقيقة) وتكتب لك ملاحظتها.</p><button type="button" className="sl-go" onClick={onBack}>حسنًا</button></div></div>
  if (phase === 'checking') return <div className="lt"><div className="sl-card"><div className="sl-big lt-pulse">🎧</div><h2>نستمع إلى قراءتك…</h2><p className="muted">نقارن كلّ كلمة بالنصّ. لحظات من فضلك.</p></div></div>
  if (phase === 'result' && res) {
    const bad = new Map((res.errors ?? []).map((e) => [e.i, e]))
    return (
      <div className="lt lt-play">
        <div className="sl-card">
          <div className="sl-big">{res.pass ? '🏅' : res.invalid ? '🔇' : res.late ? '⏱️' : '🔁'}</div>
          <h2>{res.pass ? 'قراءة صحيحة! أحسنت' : res.invalid ? 'لم نستطع سماع قراءتك بوضوح' : res.late ? 'تجاوزت الوقت المحدّد' : 'قراءة غير مقبولة بعد: فيها أخطاء'}</h2>
          {res.hidden && !res.pass && !res.invalid && !res.late && <p className="sl-tip">قراءتك تحتاج إلى إعادة. اقرأ بتمهّل ووضوح، وأعد القراءة خلال {mmss(lim ?? res.secs ?? 0)} على الأكثر.</p>}
          {res.pass && !res.hidden && <p className="sl-tip">دقّتك {N(res.acc ?? 0)}٪ · طلاقتك {N(res.wcpm ?? 0)} كلمة صحيحة في الدقيقة · الوقت {mmss(res.secs ?? 0)}</p>}
          {!res.pass && !res.invalid && !res.late && <p className="sl-tip">أخطأت في {N(res.wrong ?? 0)} {(res.wrong ?? 0) > 10 ? 'كلمة' : 'كلمات'}، والمسموح {N(res.allowed ?? 0)}. انظر إلى الكلمات الملوّنة بالأحمر، ودرّب نفسك عليها، ثمّ أعد القراءة <b>خلال {mmss(limit ?? res.secs ?? 0)}</b> على الأكثر.</p>}
          {res.late && <p className="sl-tip">عليك أن تقرأ النصّ كاملًا خلال {mmss(limit ?? 0)}. حاول مرّة أخرى بتركيز.</p>}
          {res.invalid && <p className="sl-tip">اقرأ بصوت أعلى، وقرّب الجهاز منك، في مكان هادئ.</p>}
          {res.note && <p>💬 {res.note}</p>}
        </div>
        {!res.invalid && (res.errors?.length ?? 0) > 0 && (
          <article className="lt-passage big lt-marked">{words.map((w, i) => { const e = bad.get(i); return <span key={i}>{e ? <mark title={e.said}>{w}</mark> : w} </span> })}</article>
        )}
        {(res.errors?.length ?? 0) > 0 && <div className="lt-errs">{res.errors!.slice(0, 20).map((e, k) => <span key={k}><b>{e.word}</b> ← قلتَ: {e.said || '(حذف)'} <i>{e.type}</i></span>)}</div>}
        <div className="sl-btns">
          {!res.pass && <button type="button" className="sl-go" onClick={again}>🎙️ أعد القراءة{limit ? ` خلال ${mmss(limit)}` : ''}</button>}
          <button type="button" className="sl-go ghost" onClick={onBack}>{res.pass ? 'حسنًا' : 'لاحقًا'}</button>
        </div>
      </div>
    )
  }
  const left = lim ? Math.max(0, lim - sec) : null
  return (
    <div className="lt lt-play">
      <header className="sl-top"><button type="button" className="sl-x" onClick={onBack}>✕</button><div className="sl-brand"><b>🎙️ {p.title}</b><small>{ai ? '🤖 يصحّحها الذكاء الاصطناعيّ فورًا' : 'تستمع إليها معلّمتك'}{attempt > 1 ? ` · المحاولة ${N(attempt)}` : ''}</small></div>{phase === 'rec' && <span className={'lt-timer rec' + (left != null && left < 10 ? ' low' : '')}>● {left != null ? `بقي ${mmss(left)}` : mmss(sec)}</span>}</header>
      {phase === 'intro' && <p className="lt-note">🎧 اجلس في مكان هادئ وقرّب الجهاز منك. اضغط «ابدأ التسجيل» ثمّ اقرأ النصّ كاملًا بصوت واضح، واضغط «انتهيت» بعد آخر كلمة.{lim ? <><br />⏱️ <b>عليك أن تنهي القراءة خلال {mmss(lim)}</b>{limit ? ' (وقت محاولتك الأولى)' : ''}، وسيتوقّف التسجيل تلقائيًّا بعدها.</> : null}</p>}
      <article className="lt-passage big">{p.text}</article>
      {err === 'MIC' ? (
        <div className="lt-mic">
          <b>🎙️ نحتاج إذنك لاستعمال الميكروفون</b>
          <p>اضغط «اسمح / Allow» عندما يسألك المتصفّح. وإن كنت رفضت سابقًا:</p>
          <ul>
            <li><b>آيباد (Safari):</b> اضغط «ᴀA» في شريط العنوان ← إعدادات موقع الويب ← الميكروفون ← سماح. أو: الإعدادات ← Safari ← الميكروفون ← اسأل.</li>
            <li><b>الحاسوب المحمول (Chrome / Edge):</b> اضغط رمز القفل 🔒 بجانب العنوان ← الميكروفون ← سماح، ثمّ حدّث الصفحة.</li>
          </ul>
          <button type="button" className="sl-go" onClick={() => { setErr(''); start() }}>🔁 حاول مرّة أخرى</button>
        </div>
      ) : err ? <div className="sl-err">{err}</div> : null}
      {phase === 'intro' && err !== 'MIC' && <button type="button" className="sl-go lt-done" onClick={start}>🎙️ اسمح بالميكروفون وابدأ التسجيل</button>}
      {phase === 'rec' && <button type="button" className="sl-go lt-done stop" onClick={stop}>⏹ انتهيت</button>}
      {phase === 'review' && url && (
        <div className="lt-review">
          <audio controls src={url} />
          <div className="sl-btns"><button type="button" className="sl-go" disabled={busy} onClick={send}>{busy ? 'يُرسل…' : ai ? '🤖 صحّح قراءتي' : '📨 أرسل لمعلّمتي'}</button><button type="button" className="sl-go ghost" disabled={busy} onClick={() => setPhase('intro')}>🔁 أعد التسجيل</button></div>
        </div>
      )}
    </div>
  )
}

/* ===== الإملاء المتقدّم (محرّك السلّم نفسه) ===== */
function SpellPlay({ s, onBack }: { s: SpStage; onBack: () => void }) {
  const [phase, setPhase] = useState<'intro' | 'play'>('intro')
  const items = useMemo(() => shuffle(s.items).slice(0, 10), [s.id, phase]) // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0)
  const [given, setGiven] = useState<Record<string, unknown>>({})
  const [shown, setShown] = useState<null | { ok: boolean; right: string }>(null)
  const [fin, setFin] = useState<Fin | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const onTime = useRef(() => {})
  const qLeft = useCountdown(TM.q?.spell, `${phase}-${i}`, () => onTime.current(), phase === 'play' && !shown && !fin)
  if (phase === 'intro') return (
    <div className="lt"><div className="sl-card">
      <div className="sl-big">{s.icon}</div><h2>{s.title}</h2>
      <p className="sl-tip">💡 {s.tip}</p><div className="sl-ex">{s.example}</div>
      <p className="muted">جولة من {N(Math.min(10, s.items.length))} أسئلة{isL() ? ' · ⌨️ اختر بالأرقام واكتب بلوحة المفاتيح' : ''}</p>
      <div className="sl-btns"><button type="button" className="sl-go" onClick={() => setPhase('play')}>ابدأ</button><button type="button" className="sl-go ghost" onClick={onBack}>رجوع</button></div>
    </div></div>
  )
  if (fin?.hidden) return <Hidden ok={!!fin.passed} okText="أنهيت الجولة ✅" failText="أنهيت الجولة. راجع القاعدة وتدرّب مرّة أخرى" onAgain={() => { setFin(null); setI(0); setGiven({}); setShown(null); setPhase('intro') }} onBack={onBack} backText="الدروس" />
  if (fin) return (
    <div className="lt"><div className="sl-card">
      <div className="sl-big">{fin.stars === 3 ? '🏆' : fin.stars ? '🌟' : '💪'}</div>
      <h2>{fin.stars ? 'أحسنت!' : 'راجع القاعدة وحاول مرّة أخرى'}</h2><div className="sl-stars">{stars(fin.stars)}</div>
      <p className="sl-score">{N(fin.correct)} من {N(fin.total)}</p>
      <div className="sl-review">{fin.res.filter((r) => !r.ok).map((r) => <div key={r.id}><span className="ok">✓ {r.right}</span></div>)}</div>
      <div className="sl-btns"><button type="button" className="sl-go" onClick={() => { setFin(null); setI(0); setGiven({}); setShown(null); setPhase('intro') }}>مرّة أخرى</button><button type="button" className="sl-go ghost" onClick={onBack}>الدروس</button></div>
    </div></div>
  )
  const it = items[i]
  const check = (val: unknown) => { if (shown) return; const j = judgeLit(it.id, val)!; setGiven((g) => ({ ...g, [it.id]: val })); setShown(j); if (!REV.instant) S.key(); else if (j.ok) S.ok(); else S.no() }
  onTime.current = () => check('')
  const next = async () => {
    if (i + 1 < items.length) { setI(i + 1); setShown(null); return }
    setBusy(true)
    try { const r = await finish({ action: 'finish', track: 'spell', item: s.id, ans: items.map((x) => ({ id: x.id, given: given[x.id] ?? '' })) }); if (r.stars) S.up(); setFin(r) }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  const say = 'say' in it ? it.say : null
  return (
    <div className="sl sl-play">
      <header className="sl-top"><button type="button" className="sl-x" onClick={onBack}>✕</button><div className="sl-prog"><i style={{ width: `${((i + (shown ? 1 : 0)) / items.length) * 100}%` }} /></div><span className="sl-chip">{N(i + 1)}/{N(items.length)}</span></header>
      <div className="sl-q" key={it.id}>
        {!shown && <QBar left={qLeft} total={TM.q?.spell} />}
        {/* @ts-expect-error بنية الأسئلة مطابقة لأنواع السلّم (اختيار/كتابة/اكتشف الخطأ) */}
        <Question it={it} disabled={!!shown} onAnswer={check} neutral={!REV.instant} />
        {shown && (
          <div className={'sl-fb ' + (!REV.instant ? 'neu' : shown.ok ? 'ok' : 'no')}>
            <b>{!REV.instant ? '✓ سُجّلت إجابتك' : shown.ok ? 'أحسنت! 🌟' : given[it.id] === '' ? '⏰ انتهى وقت السؤال' : 'انتبه 💡'}</b>
            {REV.instant && !shown.ok && <span>الصواب: <strong>{shown.right}</strong></span>}
            {REV.instant && !shown.ok && say && <button type="button" onClick={() => speak(say, 0.6)}>🔊 اسمعها مرّة أخرى</button>}
            <button type="button" className="sl-go sm" disabled={busy} onClick={next}>{i + 1 < items.length ? 'التالي ←' : busy ? '…' : 'النتيجة'}</button>
          </div>
        )}
        {err && <div className="sl-err">{err}</div>}
      </div>
    </div>
  )
}

/* ===== تمارين التعبير الموجّهة ===== */
function ExPlay({ x, onBack }: { x: XSet; onBack: () => void }) {
  const [i, setI] = useState(-1)
  const [given, setGiven] = useState<Record<string, unknown>>({})
  const [shown, setShown] = useState<null | { ok: boolean; right: string }>(null)
  const [fin, setFin] = useState<Fin | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const onTime = useRef(() => {})
  const qLeft = useCountdown(TM.q?.ex, i, () => onTime.current(), i >= 0 && !shown && !fin)
  if (i < 0) return (
    <div className="lt"><div className="sl-card">
      <div className="sl-big">{x.icon}</div><h2>{x.title}</h2><p className="sl-tip">💡 {x.tip}</p>
      <div className="sl-btns"><button type="button" className="sl-go" onClick={() => setI(0)}>ابدأ التدريب</button><button type="button" className="sl-go ghost" onClick={onBack}>رجوع</button></div>
    </div></div>
  )
  const passed = fin ? (fin.passed ?? fin.stars >= MS) : false
  if (fin?.hidden) return <Hidden ok={passed} okText="🏅 أتقنت التدريب!" failText="لم تصل إلى الإتقان بعد. راجع الدرس وتدرّب مرّة أخرى" onAgain={() => { setFin(null); setI(0); setGiven({}); setShown(null) }} onBack={onBack} backText={passed ? 'تابع ←' : 'رجوع'} />
  if (fin) return (
    <div className="lt"><div className="sl-card">
      <div className="sl-big">{passed ? '🏅' : '💪'}</div><h2>{passed ? 'أتقنت التدريب!' : `لم تصل إلى الإتقان بعد: تحتاج ${MS === 3 ? 'ثلاث نجوم' : 'نجمتين'} على الأقلّ`}</h2>
      <div className="sl-stars">{stars(fin.stars)}</div><p className="sl-score">{N(fin.correct)} من {N(fin.total)}</p>
      <div className="sl-btns">{fin.stars < 3 && <button type="button" className="sl-go" onClick={() => { setFin(null); setI(0); setGiven({}); setShown(null) }}>حاول مرّة أخرى</button>}<button type="button" className="sl-go ghost" onClick={onBack}>{passed ? 'تابع ←' : 'رجوع'}</button></div>
    </div></div>
  )
  const it = x.items[i]
  const check = (val: unknown) => { if (shown) return; const j = judgeLit(it.id, val)!; setGiven((g) => ({ ...g, [it.id]: val })); setShown(j); if (!REV.instant) S.key(); else if (j.ok) S.ok(); else S.no() }
  onTime.current = () => check('')
  const next = async () => {
    if (i + 1 < x.items.length) { setI(i + 1); setShown(null); return }
    setBusy(true)
    try { const r = await finish({ action: 'finish', track: 'ex', item: x.id, ans: x.items.map((y) => ({ id: y.id, given: given[y.id] ?? '' })) }); if (r.stars) S.up(); setFin(r) }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  return (
    <div className="lt lt-play">
      <header className="sl-top"><button type="button" className="sl-x" onClick={onBack}>✕</button><div className="sl-prog"><i style={{ width: `${((i + (shown ? 1 : 0)) / x.items.length) * 100}%` }} /></div><span className="sl-chip">{N(i + 1)}/{N(x.items.length)}</span></header>
      <div className="sl-q" key={it.id}>
        {!shown && <QBar left={qLeft} total={TM.q?.ex} />}
        <XQ it={it} disabled={!!shown} onAnswer={check} />
        {shown && (
          <div className={'sl-fb ' + (!REV.instant ? 'neu' : shown.ok ? 'ok' : 'no')}>
            <b>{!REV.instant ? '✓ سُجّلت إجابتك' : shown.ok ? 'ممتاز! 🌟' : given[it.id] === '' ? '⏰ انتهى وقت السؤال' : 'انتبه 💡'}</b>
            {REV.instant && !shown.ok && <span>الصواب: <strong>{shown.right}</strong></span>}
            <button type="button" className="sl-go sm" disabled={busy} onClick={next}>{i + 1 < x.items.length ? 'التالي ←' : busy ? '…' : 'النتيجة'}</button>
          </div>
        )}
        {err && <div className="sl-err">{err}</div>}
      </div>
    </div>
  )
}
export function XQ({ it, disabled, onAnswer }: { it: XItemId; disabled: boolean; onAnswer: (v: unknown) => void }) {
  const [pick, setPick] = useState<unknown>(null)
  const opts = useMemo(() => (it.t === 'mcq' ? shuffle(it.o) : []), [it.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const pool = useMemo(() => (it.t === 'order' ? shuffle(it.s.map((s, k) => ({ s, k }))) : it.t === 'gap' ? shuffle(it.box.map((s, k) => ({ s, k }))) : []), [it.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const [seq, setSeq] = useState<number[]>([])
  if (it.t === 'mcq') return (
    <>
      <p className="sl-ask2">{it.q}</p>
      <div className="lt-opts">{opts.map((o) => <button type="button" key={o} disabled={disabled} className={!REV.instant ? (pick === o ? 'sel' : '') : pick === o ? (o === it.o[0] ? 'ok' : 'no') : disabled && o === it.o[0] ? 'ok' : ''} onClick={() => { S.key(); setPick(o); onAnswer(o) }}>{o}</button>)}</div>
    </>
  )
  if (it.t === 'odd') return (
    <>
      <p className="sl-ask2">{it.q ?? '🔎 اضغط على الجملة الخارجة عن موضوع الفقرة:'}</p>
      <div className="lt-opts col">{it.s.map((s, k) => <button type="button" key={k} disabled={disabled} className={!REV.instant ? (pick === k ? 'sel' : '') : pick === k ? (k === it.x ? 'ok' : 'no') : disabled && k === it.x ? 'ok' : ''} onClick={() => { S.key(); setPick(k); onAnswer(k) }}>{s}</button>)}</div>
    </>
  )
  if (it.t === 'order') {
    const put = (k: number) => { if (disabled) return; S.key(); const n = [...seq, k]; setSeq(n); if (n.length === it.s.length) onAnswer(n.map((j) => it.s[j])) }
    const words = it.s.every((s) => !s.includes(' '))
    return (
      <>
        <p className="sl-ask2">{it.q ?? 'رتّب الجمل لتكوّن فقرة مترابطة: اضغط عليها بالترتيب الصحيح'}</p>
        <div className={'lt-seq' + (words ? ' words' : '')}>{it.s.map((_, k) => <span key={k} className={seq[k] != null ? 'on' : ''}>{seq[k] != null ? <>{!words && <i>{N(k + 1)}</i>}{it.s[seq[k]]}</> : '…'}</span>)}</div>
        <div className={'lt-pool' + (words ? ' words' : '')}>{pool.map(({ s, k }) => <button type="button" key={k} disabled={disabled || seq.includes(k)} onClick={() => put(k)}>{s}</button>)}</div>
        {!disabled && seq.length > 0 && <button type="button" className="sl-undo" onClick={() => setSeq(seq.slice(0, -1))}>↩ تراجع</button>}
      </>
    )
  }
  // gap
  const parts = it.text.split('[]')
  const fill = (k: number) => { if (disabled) return; const word = it.box[k]; const used = seq.length; if (used >= it.a.length) return; S.key(); const n = [...seq, k]; setSeq(n); void word; if (n.length === it.a.length) onAnswer(n.map((j) => it.box[j])) }
  return (
    <>
      <p className="sl-ask2">{it.q ?? 'أكمل الفراغات بالكلمات المناسبة من المستطيل بالترتيب:'}</p>
      <p className="lt-gap">{parts.map((p, k) => <span key={k}>{p}{k < parts.length - 1 && <b className={seq[k] != null ? 'on' : ''} onClick={() => !disabled && seq.length > k && setSeq(seq.slice(0, k))}>{seq[k] != null ? it.box[seq[k]] : '……'}</b>}</span>)}</p>
      <div className="lt-pool box">{pool.map(({ s, k }) => <button type="button" key={k} disabled={disabled || seq.includes(k)} onClick={() => fill(k)}>{s}</button>)}</div>
    </>
  )
}

/* ===== استوديو الكتابة الموجّهة (طريق الكاتب) ===== */
function Studio({ step, grade, last, onBack }: { step: WStep; grade: Grade; last?: Writing; onBack: () => void }) {
  const init = (): string[] => {
    try { const s = JSON.parse(localStorage.getItem(draftKey(step.id)) ?? 'null'); if (Array.isArray(s)) return s } catch { /* */ }
    if (last?.status === 'redo' && Array.isArray(last.blocks)) return step.task.blocks.map((_, k) => last.blocks[k] ?? '')
    return step.task.blocks.map(() => '')
  }
  const [bl, setBl] = useState<string[]>(init)
  const [review, setReview] = useState(false)
  const [ticks, setTicks] = useState<boolean[]>(SELF_CHECK.map(() => false))
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [done, setDone] = useState(false)
  const set = (k: number, t: string) => { const n = bl.map((x, j) => (j === k ? t : x)); setBl(n); try { localStorage.setItem(draftKey(step.id), JSON.stringify(n)) } catch { /* */ } }
  const checks = checkWriting(step, bl, grade)
  const ready = checks.every((c) => c.ok)
  const send = async () => {
    setBusy(true); setErr('')
    try { await call({ action: 'write', prompt: step.id, blocks: bl, dur: dur() }); try { localStorage.removeItem(draftKey(step.id)) } catch { /* */ } S.up(); setDone(true) }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  const wLeft = useCountdown(TM.write ? TM.write * 60 : undefined, step.id, () => { setErr('⏰ انتهى وقت الكتابة، سُلّم ما كتبته تلقائيًّا.'); send() }, !done)
  if (done) return <div className="lt"><div className="sl-card"><div className="sl-big">🎉</div><h2>سلّمت كتابتك!</h2><p className="sl-tip">انفتحت لك الخطوة التالية في طريق الكاتب، وستصلك ملاحظات معلّمتك في «كتاباتي».</p><button type="button" className="sl-go" onClick={onBack}>حسنًا</button></div></div>
  return (
    <div className={'lt lt-play' + (isL() ? ' lt-wide' : '')}>
      <header className="sl-top"><button type="button" className="sl-x" onClick={onBack}>→ الدرس</button><div className="sl-brand"><b>{step.icon} {step.task.title}</b><small>{step.task.task}</small></div><Clock left={wLeft} total={TM.write ? TM.write * 60 : undefined} /><span className="sl-chip">{N(wordsIn(bl.join(' ')))} كلمة</span></header>
      {last?.status === 'redo' && <Feedback w={last} />}
      <div className="lt-studio">
        <div className="lt-blocks">
          {step.task.blocks.map((b, k) => (
            <label key={k} className="lt-block">
              <span><b>{N(k + 1)}. {b.label}</b><small>{N(wordsIn(bl[k]))} كلمة</small></span>
              <textarea dir="rtl" lang="ar" rows={isL() ? 3 : 2} spellCheck={false} autoCorrect="off" autoCapitalize="off" autoComplete="off" placeholder={b.hint} value={bl[k]} onChange={(e) => set(k, e.target.value)} />
            </label>
          ))}
        </div>
        <aside className="lt-side">
          <div className="lt-how"><b>🪜 خطوات الكتابة</b><ol>{step.how.map((x) => <li key={x}>{x}</li>)}</ol></div>
          <Model s={step} />
          {colloquial(bl.join(' ')).length > 0 && <div className="lt-colloq"><b>🗣️ كاشف العامّيّة: اكتب هذه الكلمات بالفصحى</b>{colloquial(bl.join(' ')).map((c) => <span key={c.w}><s>{c.w}</s> ← {c.fix}</span>)}</div>}
          <div className="lt-check"><b>✅ قائمة التحقّق</b>{checks.map((c) => <span key={c.label} className={c.ok ? 'ok' : ''}>{c.ok ? '✔' : '○'} {c.label}</span>)}</div>
          <div className="lt-preview"><b>👁️ نصّك كاملًا</b><p>{bl.filter(Boolean).join(' ') || '…'}</p></div>
        </aside>
      </div>
      {!review ? <button type="button" className="sl-go" disabled={!ready} onClick={() => setReview(true)}>{ready ? 'راجع وسلّم ←' : 'أكمل قائمة التحقّق أوّلًا'}</button> : (
        <div className="lt-self">
          <b>🪞 قبل التسليم، راجع نفسك:</b>
          {SELF_CHECK.map((c, k) => <label key={c}><input type="checkbox" checked={ticks[k]} onChange={(e) => setTicks(ticks.map((t, j) => (j === k ? e.target.checked : t)))} /> {c}</label>)}
          {err && <div className="sl-err">{err}</div>}
          <div className="sl-btns"><button type="button" className="sl-go" disabled={busy || !ticks.every(Boolean)} onClick={send}>{busy ? '…' : '📨 سلّم لمعلّمتي'}</button><button type="button" className="sl-go ghost" onClick={() => setReview(false)}>أعدّل</button></div>
        </div>
      )}
    </div>
  )
}

/* ===== الكتابة الحرّة ===== */
function FreeStudio({ p, grade, onBack }: { p: Prompt; grade: Grade; onBack: () => void }) {
  const [t, setT] = useState(() => { try { return localStorage.getItem(draftKey(p.id)) ?? '' } catch { return '' } })
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [done, setDone] = useState(false)
  const min = minFor(p.min, grade), w = wordsIn(t)
  const used = p.words.filter((x) => t.includes(x))
  const set = (x: string) => { setT(x); try { localStorage.setItem(draftKey(p.id), x) } catch { /* */ } }
  const send = async () => {
    setBusy(true); setErr('')
    try { await call({ action: 'write', prompt: p.id, blocks: [t], dur: dur() }); try { localStorage.removeItem(draftKey(p.id)) } catch { /* */ } S.up(); setDone(true) }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  const wLeft = useCountdown(TM.write ? TM.write * 60 : undefined, p.id, () => { setErr('⏰ انتهى وقت الكتابة، سُلّم ما كتبته تلقائيًّا.'); send() }, !done)
  if (done) return <div className="lt"><div className="sl-card"><div className="sl-big">🎉</div><h2>سلّمت كتابتك!</h2><p className="sl-tip">ستصلك ملاحظات معلّمتك في «كتاباتي».</p><button type="button" className="sl-go" onClick={onBack}>حسنًا</button></div></div>
  return (
    <div className={'lt lt-play' + (isL() ? ' lt-wide' : '')}>
      <header className="sl-top"><button type="button" className="sl-x" onClick={onBack}>→ رجوع</button><div className="sl-brand"><b>{p.icon} {p.title}</b><small>{p.kind}</small></div><Clock left={wLeft} total={TM.write ? TM.write * 60 : undefined} /><span className="sl-chip">{N(w)}/{N(min)} كلمة</span></header>
      <p className="lt-note">{p.task}</p>
      <div className="lt-studio">
        <textarea className="lt-free" dir="rtl" lang="ar" spellCheck={false} autoCorrect="off" autoCapitalize="off" autoComplete="off" rows={isL() ? 14 : 10} value={t} onChange={(e) => set(e.target.value)} placeholder="ابدأ الكتابة هنا…" />
        <aside className="lt-side">
          <div className="lt-check"><b>🗺️ مخطّطك</b>{p.plan.map((x) => <span key={x}>• {x}</span>)}</div>
          <div className="lt-check"><b>🔑 كلمات تساعدك</b><div className="lt-chips">{p.words.map((x) => <span key={x} className={used.includes(x) ? 'ok' : ''}>{x}</span>)}</div></div>
        </aside>
      </div>
      {err && <div className="sl-err">{err}</div>}
      <button type="button" className="sl-go" disabled={busy || w < min} onClick={send}>{w < min ? `اكتب ${N(min - w)} كلمة أخرى على الأقلّ` : busy ? '…' : '📨 سلّم لمعلّمتي'}</button>
    </div>
  )
}
