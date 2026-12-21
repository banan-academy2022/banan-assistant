/* قوالب الملفات المستقلة للمواد المولّدة (ورقة عمل/امتحان/كويز، عرض، لعبة).
 * كل مادة تتحول إلى صفحة HTML واحدة تعمل وحدها: تُعرض داخل النظام، وتُطبع أو تُنزَّل.
 * مصادر القوالب في مجلد tpl/ وتُضمَّن كنص عند البناء. */
import baseCss from './tpl/base.css?raw'
import sheetCss from './tpl/sheet.css?raw'
import aidCss from './tpl/aid.css?raw'
import gameCss from './tpl/game.css?raw'
import commonJs from './tpl/common.js?raw'
import sheetJs from './tpl/sheet.js?raw'
import aidJs from './tpl/aid.js?raw'
import gameJs from './tpl/game.js?raw'
import printCss from './tpl/print.css?raw'
import printJs from './tpl/print.js?raw'
import { LOGO_DATA_URI } from './logo'

export type MaterialKind = 'aid' | 'game' | 'worksheet' | 'exam' | 'quiz' | 'print'
export type GameMode = 'levels' | 'race' | 'memory'
export type ExamType = 'daily' | 'twoMonth' | 'final'

export const KIND_LABEL: Record<MaterialKind, string> = {
  aid: 'عرض تفاعلي', game: 'لعبة تفاعلية', worksheet: 'ورقة عمل', exam: 'امتحان', quiz: 'كويز', print: 'مطبوعة',
}
export const EXAM_LABEL: Record<ExamType, string> = { daily: 'امتحان يومي', twoMonth: 'امتحان الشهرين', final: 'الامتحان النهائي' }
export const GAME_MODE_LABEL: Record<GameMode, string> = { levels: 'مستويات متدرجة', race: 'سباق الفريقين', memory: 'بطاقات الذاكرة' }

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export interface DocOptions {
  key?: boolean
  preview?: boolean
  /** نموذج الامتحان/الكويز: أ (الأصلي) أو ب (ترتيب مختلف) */
  version?: 'A' | 'B'
  /** طريقة اللعب، وللكويز: 'levels' تعني عرضه تفاعليًا على الشاشة */
  mode?: GameMode
  /** للكويز: عرض تفاعلي على الشاشة بدل الورقة */
  interactive?: boolean
}

/** يبني صفحة HTML مستقلة من محتوى المادة */
/** نشاط HTML من المعلمة: يُعرض دائمًا في إطار معزول؛ التخزين المحلي غير متاح هناك فنضع بديلًا في الذاكرة */
const LS_SHIM = '<script>(function(){try{window.localStorage.getItem("x")}catch(e){var mk=function(){var m={};return{getItem:function(k){return k in m?m[k]:null},setItem:function(k,v){m[k]=String(v)},removeItem:function(k){delete m[k]},clear:function(){m={}},key:function(i){return Object.keys(m)[i]||null},get length(){return Object.keys(m).length}}};try{Object.defineProperty(window,"localStorage",{value:mk()});Object.defineProperty(window,"sessionStorage",{value:mk()})}catch(_){}}})()</script>'
export const activityDoc = (html: string) => (/<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + LS_SHIM) : LS_SHIM + html)
/** غلاف آمن لفتح النشاط بشاشة كاملة أو تنزيله: النشاط نفسه داخل إطار معزول */
export const activityShell = (title: string, html: string) => `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title.replace(/[<>&"]/g, '')}</title><style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%;display:block}</style></head><body><iframe sandbox="allow-scripts allow-forms allow-modals" allow="autoplay; fullscreen" srcdoc="${activityDoc(html).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></iframe></body></html>`

export function buildMaterialDoc(content: Record<string, unknown> & { kind: MaterialKind; title?: string }, opt: DocOptions = {}): string {
  if (content.format === 'html') return opt.preview ? activityDoc(String(content.html ?? '')) : activityShell(String(content.title ?? 'نشاط'), String(content.html ?? ''))
  const sheetKinds = ['exam', 'worksheet', 'quiz']
  const asGame = content.kind === 'game' || (content.kind === 'quiz' && opt.interactive)
  const k = asGame ? 'game' : content.kind === 'print' ? 'print' : sheetKinds.includes(content.kind) ? 'sheet' : 'aid'
  const css = baseCss + ({ sheet: sheetCss, aid: aidCss, game: gameCss, print: printCss })[k]
  const js = commonJs + ({ sheet: sheetJs, aid: aidJs, game: gameJs, print: printJs })[k]
  // الأسئلة المحذوفة لا تظهر في المعاينة ولا الطباعة
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const clean = (c: any) => ({ ...c,
    ...(Array.isArray(c.sections) ? { sections: c.sections.filter((x: any) => !x?.removed).map((x: any) => (Array.isArray(x.items) ? { ...x, items: x.items.filter((i: any) => !i?.removed) } : x)) } : {}),
    ...(Array.isArray(c.levels) ? { levels: c.levels.map((l: any) => ({ ...l, questions: (l.questions ?? []).filter((i: any) => !i?.removed) })) } : {}) })
  /* eslint-enable @typescript-eslint/no-explicit-any */
  const data = JSON.stringify(clean(content)).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, ' ')
  const o = JSON.stringify({
    kind: content.kind, key: !!opt.key, preview: !!opt.preview,
    logo: k === 'sheet' || k === 'print' ? LOGO_DATA_URI : undefined,
    version: k === 'sheet' && (content.kind === 'exam' || content.kind === 'quiz') ? (opt.version ?? 'A') : undefined,
    seed: opt.version === 'B' ? 7919 : 0,
    mode: asGame ? (content.kind === 'quiz' ? 'levels' : opt.mode ?? 'levels') : undefined,
  })
  return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>' + esc(content.title) + '</title>'
    + '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;700&family=Readex+Pro:wght@500;700&display=swap" rel="stylesheet">'
    + '<style>' + css + '</style></head><body><div id="app"></div>'
    + '<script>const DATA=' + data + ';const OPTS=' + o + ';</' + 'script><script>' + js + '</' + 'script></body></html>'
}
