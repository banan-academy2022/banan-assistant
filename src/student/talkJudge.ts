/**
 * الحكم على كلام الطالب بالإنجليزية. أذنان مستقلتان تكتبان ما سمعتا:
 * الكلمة «مسموعة» إن سمعتها إحداهما، و«غير واضحة» إن لم تسمعها أيٌّ منهما. وأخطاء القواعد الشائعة فقط تُصحَّح، بالجملة الصحيحة وسبب قصير.
 * لا مدح إلا لما يستحق، ولا يُقال «خطأ» في اللفظ لأن الجهاز قد يخطئ.
 */
const NUM: Record<string, string> = { '1': 'one', '2': 'two', '3': 'three', '4': 'four', '5': 'five', '6': 'six', '7': 'seven', '8': 'eight', '9': 'nine', '10': 'ten', '11': 'eleven', '12': 'twelve', '13': 'thirteen', '14': 'fourteen', '30': 'thirty', '50': 'fifty', '60': 'sixty', '70': 'seventy', '90': 'ninety' }
const LONG: [RegExp, string][] = [[/\bt v\b/g, 'tv'], [/\bcan't\b|\bcannot\b/g, 'can not'], [/\bwon't\b/g, 'will not'], [/n't\b/g, ' not'], [/\b(what|where|who|how|that|there|it|he|she|name|when)'s\b/g, '$1 is'], [/'m\b/g, ' am'], [/'re\b/g, ' are'], [/'ve\b/g, ' have'], [/'ll\b/g, ' will'], [/'d\b/g, ' would']]
/** كلمات تُنطق نطقًا واحدًا أو تُكتب بطريقتين: لا يصحّ أن تُحسب خطأ */
const SAME = [['meet', 'meat'], ['new', 'knew'], ['here', 'hear'], ['four', 'for'], ['two', 'to', 'too'], ['one', 'won'], ['there', 'their'], ['our', 'hour'], ['hours', 'ours'], ['write', 'right'], ['by', 'buy', 'bye'], ['eight', 'ate'], ['no', 'know'], ['week', 'weak'], ['sea', 'see'], ['son', 'sun'], ['favourite', 'favorite', 'favourites', 'favorites'], ['maths', 'math'], ['mum', 'mom'], ['colour', 'color'], ['practise', 'practice'], ['i', 'eye'], ['really', 'rarely'], ['ok', 'okay'], ['grey', 'gray']]
const KEY = new Map(SAME.flatMap((g) => g.map((w) => [w, g[0]] as const)))
const NAMES = /^(omar|sami|maryam|hebron|maqluba|ramallah|nablus|jerusalem|bethlehem|jericho|lina|adam|hala|rami|yousef|sara)$/
const clean = (t: string) => t.toLowerCase().replace(/[’‘`]/g, "'").replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim()
/** كلمات النص بصورة موحّدة: I'm تصير i am، و4 تصير four */
export function wordsOf(t: string): string[] { let s = clean(t); for (const [a, b] of LONG) s = s.replace(a, b); return s.split(' ').map((w) => w.replace(/^'+|'+$/g, '')).filter(Boolean).map((w) => NUM[w] ?? w) }
const eq = (a: string, b: string) => a === b || (KEY.get(a) ?? a) === (KEY.get(b) ?? b)
export const has = (text: string, k: string) => { const w = clean(text).split(' ').concat(wordsOf(text)), ks = k.split('|'); return w.some((x) => ks.some((y) => eq(x, y))) }

/** أي كلمات الجملة المطلوبة سُمعت بترتيبها */
function hits(exp: string[], got: string[]): boolean[] {
  const n = exp.length, m = got.length, T = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) T[i][j] = eq(exp[i], got[j]) ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1])
  const ok = new Array<boolean>(n).fill(false)
  for (let i = 0, j = 0; i < n && j < m;) { if (eq(exp[i], got[j])) { ok[i] = true; i++; j++ } else if (T[i + 1][j] >= T[i][j + 1]) i++; else j++ }
  return ok
}
export interface Word { w: string; ok: boolean }
/** كلمات الجملة كما تُعرض، وأيها سُمعت في محاولة واحدة على الأقل. heard: ما كتبته الأذنان في كل المحاولات */
export function check(line: string, heard: string[]): Word[] {
  const show = line.split(/\s+/).filter(Boolean), exp: string[] = [], own: number[] = []
  show.forEach((s, i) => { for (const w of wordsOf(s)) { exp.push(w); own.push(i) } })
  const got = new Array<boolean>(exp.length).fill(false)
  for (const h of heard) hits(exp, wordsOf(h)).forEach((x, i) => { if (x) got[i] = true })
  // أسماء العلم لا يعرفها الجهاز جيدًا
  return show.map((w, i) => ({ w, ok: exp.every((e, k) => own[k] !== i || got[k] || NAMES.test(e)) }))
}
/** هل اتفقت الأذنان على ما قيل؟ إن اختلفتا كثيرًا فالكلام غير واضح (٠ إلى ١) */
export function clear(heard: string[]): number {
  if (heard.length < 2) return 1
  const a = wordsOf(heard[0]), b = wordsOf(heard[1]); if (!a.length || !b.length) return 0
  return (2 * hits(a, b).filter(Boolean).length) / (a.length + b.length)
}

/* ===== أخطاء القواعد الشائعة ===== */
const V: [string, string, string, string][] = ([['like'], ['love'], ['have', 'has', 'having', 'had'], ['go', 'goes', 'going', 'went'], ['play', 'plays', 'playing', 'played'], ['want'], ['live', 'lives', 'living', 'lived'], ['eat', 'eats', 'eating', 'ate'], ['help', 'helps', 'helping', 'helped'], ['work', 'works', 'working', 'worked'], ['study', 'studies', 'studying', 'studied'], ['watch', 'watches', 'watching', 'watched'], ['read', 'reads', 'reading', 'read'], ['speak', 'speaks', 'speaking', 'spoke'], ['get', 'gets', 'getting', 'got'], ['make', 'makes', 'making', 'made'], ['do', 'does', 'doing', 'did'], ['need'], ['come', 'comes', 'coming', 'came'], ['walk', 'walks', 'walking', 'walked'], ['sleep', 'sleeps', 'sleeping', 'slept'], ['swim', 'swims', 'swimming', 'swam'], ['draw', 'draws', 'drawing', 'drew'], ['write', 'writes', 'writing', 'wrote'], ['listen', 'listens', 'listening', 'listened'], ['cook', 'cooks', 'cooking', 'cooked'], ['drink', 'drinks', 'drinking', 'drank'], ['visit', 'visits', 'visiting', 'visited'], ['clean', 'cleans', 'cleaning', 'cleaned'], ['prefer', 'prefers', 'preferring', 'preferred'], ['wake', 'wakes', 'waking', 'woke'], ['take', 'takes', 'taking', 'took'], ['learn', 'learns', 'learning', 'learned'], ['talk', 'talks', 'talking', 'talked'], ['see', 'sees', 'seeing', 'saw'], ['practise', 'practises', 'practising', 'practised']] as string[][])
  .map((x) => [x[0], x[1] ?? x[0] + 's', x[2] ?? x[0].replace(/e$/, '') + 'ing', x[3] ?? x[0].replace(/e$/, '') + 'ed'])
const alt = (i: number, f = (_: string) => true) => V.map((v) => v[i]).filter(f).join('|')
const base = (w: string, i: number) => V.find((v) => v[i] === w)?.[0] ?? w, form = (w: string, i: number) => V.find((v) => v[0] === w)?.[i] ?? w
const KIN = 'my (?:best )?(?:friend|brother|sister|father|dad|mother|mum|mom|teacher|cousin|grandma|grandfather|uncle)'
const BE: Record<string, string> = { i: 'am', he: 'is', she: 'is', it: 'is', we: 'are', they: 'are', you: 'are' }
const ADV = '(?:always |usually |often |sometimes |never |really |also )?'
/** قبل الضمير: فعل مساعد يعني أن الجملة سؤال أو تابع، فلا نحكم */
const FREE = '(?<!\\b(?:do|does|did|can|could|will|would|should|must|let|make|makes|help|helps|see|when did|and|me|to) )'
type Rule = [RegExp, (...m: string[]) => string, string]
const R: Rule[] = [
  [new RegExp(`${FREE}\\b(he|she|${KIN}) (do not|don't|do n't) `, 'g'), (_, a) => `${a} doesn't `, 'مع he وshe نقول doesn\'t.'],
  [new RegExp(`\\b(doesn't|don't|didn't) (${alt(1)})\\b`, 'g'), (_, a, b) => `${a} ${base(b, 1)}`, 'بعد don\'t وdoesn\'t يأتي الفعل بلا s.'],
  [new RegExp(`\\b(didn't) (${alt(3, (w) => w !== 'read')})\\b`, 'g'), (_, a, b) => `${a} ${base(b, 3)}`, 'بعد didn\'t يأتي الفعل كما هو: go وليس went.'],
  [new RegExp(`\\b(i have|i've got) (\\w+) years(?: old|$)`, 'g'), (_, _a, n) => `i'm ${n} years old`, 'للعمر نقول I\'m، وليس I have.'],
  [new RegExp(`\\b(he|she|${KIN}) (?:has|have) (\\w+) years(?: old|$)`, 'g'), (_, a, n) => `${a} is ${n} years old`, 'للعمر نقول is، وليس has.'],
  [/\b(i am|i'm) agree\b/g, () => 'i agree', 'نقول I agree بلا am.'],
  [new RegExp(`${FREE}\\b(i am|i'm) (${alt(0, (w) => !/^(clean|work|walk|talk|drink|help|need|study|sleep)$/.test(w))}) `, 'g'), (_, _a, b) => `i ${b} `, 'لا يجتمع am مع الفعل: I play، أو I\'m playing.'],
  [new RegExp(`\\b(he|she)(?: is|'s) (${alt(0, (w) => !/^(clean|work|walk|talk|drink|help|need|study|sleep)$/.test(w))}) `, 'g'), (_, a, b) => `${a} ${form(b, 1)} `, 'لا يجتمع is مع الفعل: he plays، أو he\'s playing.'],
  [new RegExp(`${FREE}\\b(he|she|${KIN}) (${ADV})(${alt(0, (w) => w !== 'read')})\\b`, 'g'), (_, a, m, b) => `${a} ${m ?? ''}${form(b, 1)}`, 'مع he وshe يأخذ الفعل s.'],
  [new RegExp(`\\b(i|we|they) (${ADV})(${alt(1)})\\b`, 'g'), (_, a, m, b) => `${a} ${m ?? ''}${base(b, 1)}`, 'مع I وwe وthey يأتي الفعل بلا s.'],
  [new RegExp(`(?<!\\b(?:am|is|are|was|were|see|watch|hear) )\\b(i|we|they|he|she) (${alt(2)})\\b`, 'g'), (_, a, b) => `${a} ${BE[a]} ${b}`, 'قبل الفعل الذي ينتهي بـ ing نضع am أو is أو are.'],
  [/(?<!\b(?:of|with|for|to|and) )\b(they|we|you) is\b/g, (_, a) => `${a} are`, 'مع they وwe وyou نقول are.'],
  [/(?<!\band )\b(he|she|it) are\b/g, (_, a) => `${a} is`, 'مع he وshe وit نقول is.'],
  [new RegExp(`\\b(${KIN}) (?:he|she)(?: is|'s)\\b`, 'g'), (_, a) => `${a} is`, 'نكتفي بواحد: my friend is، بلا he.'],
  [/\bbecause is\b/g, () => 'because it is', 'نقول because it is.'],
  [new RegExp(`(?:^)me (${alt(0)})\\b`, 'g'), (_, b) => `i ${b}`, 'في أول الجملة نقول I، وليس me.'],
  [new RegExp(`\\b(i) (?:no|not) (${alt(0)})\\b`, 'g'), (_, a, b) => `${a} don't ${b}`, 'للنفي نقول I don\'t.'],
  [new RegExp(`\\byesterday (i|we|he|she|they) (${alt(0, (w) => w !== 'read')}|${alt(1, (w) => w !== 'reads')})\\b`, 'g'), (_, a, b) => `yesterday ${a} ${form(base(b, 1), 3)}`, 'مع yesterday يأتي الفعل في الماضي.'],
  [new RegExp(`^(i|we|he|she|they) (go|play|eat|watch|see|have|visit|study)( [a-z' ]*\\byesterday)\\b`, 'g'), (_, a, b, c) => `${a} ${form(b, 3)}${c}`, 'مع yesterday يأتي الفعل في الماضي.'],
  [/\b(like|love|enjoy|likes|loves) (play|go|read|swim|watch|eat|draw|cook|write|listen)\b/g, (_, a, b) => `${a} ${form(b, 2)}`, 'بعد like وlove نضيف ing إلى الفعل.'],
  [/\bmore (better|easier|bigger|smaller|older|harder|faster)\b/g, (_, a) => a, 'لا نضع more قبل better وأمثالها.'],
  [/\b(two|three|four|five|six|seven|eight|nine|ten) (brother|sister|friend|book|game|hour|cousin|teacher|lesson|day|minute)\b/g, (_, a, b) => `${a} ${b}s`, 'بعد العدد يأخذ الاسم s.'],
  [/\b(go|goes|went|going|come|comes) to home\b/g, (_, a) => `${a} home`, 'نقول go home بلا to.'],
]
const nice = (s: string) => { const t = s.replace(/\bi\b/g, 'I').replace(/\bi'/g, "I'").replace(/\b(english|arabic|friday|saturday|sunday|monday|tuesday|wednesday|thursday|hebron|ramallah|nablus|omar|sami|maryam|adam|lina|hala|jericho|ramallah|turkey)(s?)\b/g, (_, a: string, b: string) => a[0].toUpperCase() + a.slice(1) + b); return t[0].toUpperCase() + t.slice(1) + '.' }
const back = (t: string) => clean(t).replace(/\b(do|does|did) not\b/g, "$1n't").replace(/\bmom\b/g, 'mum').split(' ').map((w) => NUM[w] ?? w).join(' ')
function apply(t: string) { let s = back(t); const why: string[] = []; for (const [re, to, say] of R) { const x = s.replace(re, (...m) => to(...(m as string[]).map((y) => y ?? ''))); if (x !== s) { why.push(say); s = x } } return { s, why } }
export interface Fix { line: string; why: string }
/** الجملة الصحيحة إن كان فيما سُمع خطأ شائع، وإلا null */
export function grammar(heard: string[]): Fix | null {
  if (!heard.length) return null
  const all = heard.map((t) => ({ ...apply(t), was: back(t).split(' ') })), x = all.find((y) => y.why.length); if (!x) return null
  // ما سمعه الجهاز بوضوح نعرضه كاملًا، وإلا فالجزء الذي فيه التصحيح فقط
  const w = x.s.split(' '); if (w.length <= 11 && clear(heard) >= 0.75) return { line: nice(x.s), why: x.why[0] }
  let i = 0; while (i < w.length - 1 && w[i] === x.was[i]) i++
  return { line: nice(w.slice(Math.max(0, i - 2), i + 4).join(' ')), why: x.why[0] }
}

export interface Verdict { n: number; full: boolean; topic: boolean; more: boolean; clear: boolean; fix: Fix | null }
export function judge(heard: string[], k?: string): Verdict {
  const w = wordsOf(heard[0] ?? '')
  return { n: w.length, full: w.length >= 4, topic: !k || heard.some((t) => has(t, k)), more: w.length >= 9 || /\b(because|but|so|then|when|with|and)\b/.test(w.join(' ')), clear: clear(heard) >= 0.45, fix: grammar(heard) }
}
