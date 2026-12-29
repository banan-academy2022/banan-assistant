/** الوحدات التي لها أهداف: مادتها ودروسها (path_stations.id) ودالة كل درس. المصدر الوحيد في الواجهة، ونظيره في الخادم supabase/functions/skills/units.ts */
export interface GoalUnit { id: number; subj: string; th: 'math' | 'ar' | 'en' | 'sci'; from: number; to: number; grade: number; /** صفوف أخرى تدرس الوحدة نفسها */ also?: number[]; /** أول درس في كل دالة من دوال الوحدة */ parts: string[] }
const M = 'الرياضيات', A = 'اللغة العربية', E = 'اللغة الإنجليزية'
export const UNITS: GoalUnit[] = [
  { id: 1, subj: M, th: 'math', from: 1, to: 6, grade: 7, parts: ['1', '2', '3', '4', '5', '6'] },
  { id: 2, subj: A, th: 'ar', from: 7, to: 10, grade: 7, parts: ['7', '8', '9', '10'] },
  { id: 3, subj: E, th: 'en', from: 11, to: 14, grade: 7, parts: ['11', '12', '13', '14'] },
  { id: 4, subj: 'العلوم', th: 'sci', from: 15, to: 18, grade: 7, parts: ['15', '16', '17', '18'] },
  { id: 5, subj: M, th: 'math', from: 19, to: 22, grade: 6, also: [5], parts: ['19', '20', '21'] },
  { id: 6, subj: A, th: 'ar', from: 23, to: 26, grade: 6, parts: ['23', '24', '25', '26'] },
  { id: 7, subj: E, th: 'en', from: 27, to: 30, grade: 6, parts: ['27', '29'] },
  { id: 8, subj: M, th: 'math', from: 31, to: 33, grade: 3, parts: ['31', '33'] },
  { id: 9, subj: A, th: 'ar', from: 34, to: 37, grade: 3, parts: ['34', '36'] },
  { id: 10, subj: E, th: 'en', from: 38, to: 40, grade: 3, parts: ['38'] },
  { id: 11, subj: A, th: 'ar', from: 41, to: 44, grade: 5, parts: ['41', '42', '44'] },
  { id: 12, subj: E, th: 'en', from: 45, to: 48, grade: 5, parts: ['45', '47'] },
  { id: 13, subj: A, th: 'ar', from: 49, to: 52, grade: 4, parts: ['49', '50', '51'] },
  { id: 14, subj: M, th: 'math', from: 53, to: 57, grade: 4, parts: ['53', '55'] },
  { id: 15, subj: E, th: 'en', from: 58, to: 60, grade: 4, parts: ['58'] },
  { id: 16, subj: 'العلوم', th: 'sci', from: 61, to: 63, grade: 4, parts: ['61', '62'] },
]
/** وحدة الدرس من رقمه */
export const unitAt = (lesson: number) => UNITS.find((u) => lesson >= u.from && lesson <= u.to) ?? UNITS[0]
const FN: [number, string][] = [[1, ''], [2, '-y'], [3, '-t'], [4, '-b'], [5, '-z'], [6, '-k'], [7, '-c'], [8, '-u'], [9, '-d'], [10, '-a7'], [11, '-e'], [12, '-e7'], [13, '-f'], [14, '-f4'], [15, '-g'], [16, '-h'], [17, '-i'], [18, '-j'], [19, '-l'], [20, '-l2'], [22, '-w'], [23, '-m'], [24, '-x'], [25, '-m5'], [26, '-m6'], [28, '-n'], [30, '-n6'], [32, '-o'], [33, '-o2'], [35, '-p'], [37, '-p2'], [40, '-q'], [41, '-r'], [43, '-v'], [44, '-r4'], [46, '-s'], [48, '-s5'], [49, '-a4'], [50, '-a42'], [52, '-b4'], [54, '-m4'], [57, '-m42'], [60, '-e4'], [61, '-s4'], [63, '-t4']]
/** هل يدرس الصف هذه الوحدة؟ grade: الصف المسجّل لها */
export const unitIn = (id: number, grade: number, own: number) => own === grade || !!UNITS.find((u) => u.id === id)?.also?.includes(grade)
/** رقم الهدف يبدأ برقم الدرس، وعليه تُختار الدالة */
export const goalFn = (goal: string) => 'skills' + (FN.find(([to]) => parseInt(goal) <= to) ?? FN[FN.length - 1])[1]
/** أساسيات «تذكّر»: b1..b8 للسابع، وb6m1 لرياضيات السادس وb3a2 لعربي الثالث… */
export const basicUnit = (g: string) => { const m = g.match(/^b(\d)([mae])/); if (m) return UNITS.find((u) => u.grade === +m[1] && u.th === ({ m: 'math', a: 'ar', e: 'en' } as const)[m[2] as 'm'])!; return UNITS[({ b1: 0, b2: 0, b3: 0, b4: 1, b5: 1 } as Record<string, number>)[g] ?? 2] }
