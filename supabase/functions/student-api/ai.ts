// تصحيح الأسئلة المفتوحة بـ Gemini مقابل الإجابة النموذجية. لا يُرسل اسم الطالب ولا أي معرّف له.
export type ShortItem = { k: string; q: string; model: string; ans: string; of: number }
export async function aiGrade(items: ShortItem[], timeout = 25_000): Promise<Record<string, { got: number; why?: string }> | null> {
  const key = Deno.env.get('GEMINI_API_KEY')
  if (!key || !items.length) return null
  const prompt = `أنت معلم فلسطيني خبير تصحّح إجابات طلاب المرحلة الأساسية عن أسئلة مفتوحة.
اعتمد الإجابة النموذجية مرجعًا: امنح العلامة إذا أدّت إجابة الطالب المعنى نفسه بكلماته، ولو اختلفت الصياغة.
- العلامة من 0 إلى العلامة الكاملة (of) بخطوات 0.5. الإجابة الكاملة المعنى = كاملة، الناقصة = جزئية بحسب ما تحقّق من عناصر الإجابة النموذجية، الخاطئة أو الخارجة عن السؤال = 0.
- لا تخصم على الأخطاء الإملائية أو النحوية إلا إذا كان السؤال يقيسها.
- إذا كان السؤال يطلب رأيًا أو مثالًا من الطالب فاقبل أي إجابة منطقية مرتبطة بالسؤال.
- "why": سبب قصير بالعربية (أقل من ١٢ كلمة) يفهمه المعلم.
أعد JSON فقط: {"r":[{"k":"…","got":رقم,"why":"…"}]}
الإجابات:
${JSON.stringify(items)}`
  const models = [Deno.env.get('GEMINI_MODEL'), 'gemini-flash-latest', 'gemini-2.5-flash'].filter(Boolean) as string[]
  const end = Date.now() + timeout
  for (const m of [...new Set(models)]) {
    const left = end - Date.now()
    if (left < 3000) break
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
        method: 'POST', signal: AbortSignal.timeout(left),
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.1 } }),
      })
      if (!res.ok) { console.error('aiGrade', m, res.status); continue }
      const out = await res.json()
      const t: string = out?.candidates?.[0]?.content?.parts?.map((p: { text?: string; thought?: boolean }) => (p.thought ? '' : p.text ?? '')).join('') ?? ''
      const j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1))
      const map: Record<string, { got: number; why?: string }> = {}
      for (const x of Array.isArray(j.r) ? j.r : []) if (x && typeof x.k === 'string') map[x.k] = { got: Number(x.got) || 0, why: x.why }
      return map
    } catch (e) { console.error('aiGrade', m, String(e)) }
  }
  return null
}
