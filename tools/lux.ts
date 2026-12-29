// ألوان «حبر وذهبي» لصفحة الطالب. لا تغيّر ملفات CSS نفسها: كل لون من ألوان الشعار القديمة
// يصير var(--lx-…, اللون القديم)، والقيم الجديدة لا تعمل إلا مع html.lux (تضعه StudentApp).
// ألوان «صحيح/خطأ» لا تتغيّر حتى لا يختلط الذهبي بمعنى الإجابة.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import postcss from 'postcss'
import type { Plugin } from 'vite'

const DIRS = ['src/student', 'src/features/paths']
const SEM = /\.(ok|no|bad|good|won|wrong|right|hit|miss|tk-ok|tk-no|tk-fix|gd-good|sel)\b/
type Role = 'b' | 'c' | 'r'
const ROLE: Record<string, Role> = { color: 'c', fill: 'r', stroke: 'r' }
const role = (p: string): Role => ROLE[p] ?? (/^(border|outline)/.test(p) ? 'r' : 'b')
const ALIAS: Record<string, string> = { g1: '#3a374b', g2: '#4b7550', g3: '#dfe8df' }

const hsl = (h: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m, l = (M + m) / 2
  return { h: !d ? 0 : M === r ? ((g - b) / d * 60 + 360) % 360 : M === g ? (b - r) / d * 60 + 120 : (r - g) / d * 60 + 240, s: d ? d / (1 - Math.abs(2 * l - 1)) : 0, l }
}
const hex = (h: number, s: number, l: number) => '#' + [0, 8, 4].map((n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0') }).join('')

/** اللون الجديد للون قديم حسب مكانه، أو فارغ إن لم يكن من ألوان الشعار القديمة */
export function lux(c: string, r: Role): string | null {
  const { h, s, l } = hsl(c)
  if (h >= 85 && h <= 165 && s > .02) {
    if (l > .8) return r === 'c' ? '#f8f3e8' : r === 'r' ? '#e4d9c1' : l > .95 ? '#faf8f3' : s > .14 ? '#f3e8cd' : hex(42, .32, Math.min(l + .01, .95))
    if (l > .6) return r === 'r' ? '#d3c096' : '#e3ca8f'
    if (r === 'c') return l < .3 ? '#5b430f' : '#76561a'
    return l < .29 ? '#92722f' : '#c9a65b'
  }
  if (h >= 235 && h <= 275 && s < .3 && l < .36 && r === 'b') return l > .29 ? '#2b2838' : l > .2 ? '#2b2838' : '#1f1c29'
  return null
}

const key = (c: string, r: Role) => `--lx-${r}${c.slice(1)}`
const long = (c: string) => (c.length < 6 ? '#' + [...c.slice(1)].map((x) => x + x).join('') : c).toLowerCase()

function run(css: string, defs: Map<string, string>, from?: string) {
  const root = postcss.parse(css, { from })
  root.walkDecls((d) => {
    const rule = d.parent as postcss.Rule
    if (d.prop.startsWith('--') || !rule.selector) return
    if (/url\(|gradient\(/.test(d.value) && !/var\(--g[123]\)/.test(d.value)) return
    if (rule.selector.split(',').some((x) => SEM.test(x))) return
    const r = role(d.prop)
    d.value = d.value.replace(/var\(--(g[123])\)|#[0-9a-f]{3,8}\b/gi, (m, g: string) => {
      const full = g ? ALIAS[g] : long(m), base = full.slice(0, 7), a = full.slice(7), to = lux(base, r)
      if (!to) return m
      const k = key(base, r) + a; defs.set(k, to + a); return `var(${k},${m})`
    })
  })
  // الكتابة البيضاء فوق زر أخضر تصير حبرًا فوق الذهبي
  root.walkRules((x) => {
    const bg = x.nodes.find((n) => n.type === 'decl' && /^background(-color)?$/.test(n.prop)) as postcss.Declaration | undefined
    const k = bg?.value.match(/^var\((--lx-b[0-9a-f]+)/)?.[1]
    if (k && defs.get(k) === '#c9a65b') x.walkDecls('color', (c) => { if (/^#fff(fff)?$/i.test(c.value)) { defs.set('--lx-on', '#2b2838'); c.value = `var(--lx-on,${c.value})` } })
  })
  return root.toString()
}

export function luxPlugin(): Plugin {
  return {
    name: 'banan-lux', enforce: 'pre',
    transform(code, id) {
      const f = id.split('?')[0]
      if (!f.endsWith('.css') || !DIRS.some((d) => f.includes('/' + d + '/'))) return
      if (!f.endsWith('/lux.css')) return { code: run(code, new Map(), f), map: null }
      const defs = new Map<string, string>()
      for (const d of DIRS.filter((x) => existsSync(x))) for (const n of readdirSync(d)) if (n.endsWith('.css') && n !== 'lux.css') run(readFileSync(`${d}/${n}`, 'utf8'), defs)
      return { code: `.lux{${[...defs].map(([k, v]) => `${k}:${v}`).join(';')}}\n${code}`, map: null }
    },
  }
}
