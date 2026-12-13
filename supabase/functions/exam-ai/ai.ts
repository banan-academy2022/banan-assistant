// اتصال Gemini مع اختيار تلقائي للنماذج المتاحة لهذا المفتاح (لكل نموذج حصة مستقلة): Pro ← Flash ← Flash-Lite
let cache: { at: number; pro: string[]; flash: string[] } | null = null
const ver = (n: string) => (n.match(/gemini-([\d.]+)/)?.[1] ?? '0').split('.').map(Number)
const newer = (a: string, b: string) => { const x = ver(a), y = ver(b); for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (y[i] ?? 0) - (x[i] ?? 0); return 0 }
async function models(key: string) {
  if (cache && Date.now() - cache.at < 3 * 3600_000) return cache
  let names: string[] = []
  try {
    const j = await (await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=300', { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(6000) })).json()
    names = (j.models ?? []).filter((m: { supportedGenerationMethods?: string[] }) => m.supportedGenerationMethods?.includes('generateContent')).map((m: { name: string }) => m.name.replace(/^models\//, ''))
  } catch (e) { console.error('models', String(e)) }
  const has = (n: string) => (names.includes(n) ? n : undefined)
  const pro = names.filter((n) => /^gemini-[\d.]+-pro$/.test(n)).sort(newer)
  const flash = names.filter((n) => /^gemini-[\d.]+-flash$/.test(n)).sort(newer)
  const lite = names.filter((n) => /^gemini-[\d.]+-flash-lite$/.test(n)).sort(newer)
  const pick = (xs: (string | undefined)[]) => [...new Set(xs.filter(Boolean) as string[])]
  cache = names.length
    ? { at: Date.now(), pro: pick([pro[0], has('gemini-pro-latest')]), flash: pick([Deno.env.get('GEMINI_MODEL'), flash[0], has('gemini-flash-latest'), lite[0], has('gemini-flash-lite-latest'), flash[1], lite[1]]) }
    : { at: Date.now(), pro: ['gemini-pro-latest'], flash: ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-3.5-flash-lite'] }
  return cache
}
export class QuotaError extends Error {}
/** يعيد JSON من أول نموذج ينجح؛ يرمي QuotaError إن كانت كل النماذج بلا حصة */
export async function gemini(prompt: string, opt: { pro?: boolean; timeout: number; temperature?: number }, extra?: unknown[]): Promise<Record<string, unknown>> {
  const key = Deno.env.get('GEMINI_API_KEY')
  if (!key) throw new Error('no key')
  const m = await models(key)
  const list = [...new Set([...(opt.pro ? m.pro : []), ...m.flash])]
  const end = Date.now() + opt.timeout
  let quota = 0, tried = 0
  for (const model of list) {
    const left = end - Date.now()
    if (left < 4000) break
    tried++
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST', signal: AbortSignal.timeout(model.includes('pro') ? Math.max(15_000, Math.min(left - 25_000, 70_000)) : left),
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }, ...(extra ?? [])] }], generationConfig: { responseMimeType: 'application/json', temperature: opt.temperature ?? 0.2 } }),
      })
      if (!res.ok) { if (res.status === 429) quota++; if (res.status === 404) cache = null; console.error('gemini', model, res.status); continue }
      const out = await res.json()
      const t: string = out?.candidates?.[0]?.content?.parts?.map((p: { text?: string; thought?: boolean }) => (p.thought ? '' : p.text ?? '')).join('') ?? ''
      return { ...JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)), _model: model }
    } catch (e) { console.error('gemini', model, String(e)) }
  }
  if (quota && quota === tried) throw new QuotaError('quota')
  throw new Error('failed')
}

// تصحيح الأسئلة المفتوحة مقابل الإجابة النموذجية. لا يُرسل اسم الطالب ولا أي معرّف له.
export type ShortItem = { k: string; q: string; model: string; ans: string; of: number }
export async function aiGrade(items: ShortItem[], timeout = 25_000): Promise<Record<string, { got: number; why?: string }> | null> {
  if (!items.length) return null
  const prompt = `أنت معلم فلسطيني خبير تصحّح إجابات طلاب المرحلة الأساسية عن أسئلة مفتوحة.
اعتمد الإجابة النموذجية مرجعًا: امنح العلامة إذا أدّت إجابة الطالب المعنى نفسه بكلماته، ولو اختلفت الصياغة.
- العلامة من 0 إلى العلامة الكاملة (of) بخطوات 0.5. الإجابة الكاملة المعنى = كاملة، الناقصة = جزئية بحسب ما تحقّق من عناصر الإجابة النموذجية، الخاطئة أو الخارجة عن السؤال = 0.
- لا تخصم على الأخطاء الإملائية أو النحوية إلا إذا كان السؤال يقيسها.
- إذا كان السؤال يطلب رأيًا أو مثالًا من الطالب فاقبل أي إجابة منطقية مرتبطة بالسؤال.
- "why": سبب قصير بالعربية (أقل من ١٢ كلمة) يفهمه المعلم.
أعد JSON فقط: {"r":[{"k":"…","got":رقم,"why":"…"}]}
الإجابات:
${JSON.stringify(items)}`
  try {
    const j = await gemini(prompt, { timeout, temperature: 0.1 })
    const map: Record<string, { got: number; why?: string }> = {}
    for (const x of Array.isArray(j.r) ? j.r as Record<string, unknown>[] : []) if (x && typeof x.k === 'string') map[x.k] = { got: Number(x.got) || 0, why: x.why as string }
    return map
  } catch (e) { console.error('aiGrade', String(e)); return null }
}
