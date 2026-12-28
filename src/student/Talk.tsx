/** 🗣️ محادثة الإنجليزية من حساب الطالب. الشاشة نفسها في features/paths/TalkPlay، ويجرّبها الطاقم من «البرامج». */
import { TalkPlay } from '../features/paths/TalkPlay'
import type { TalkStep } from '../features/paths/TalkPlay'
import { sb } from './core'

async function rpc<T>(fn: string, args: object): Promise<T> {
  const { data, error } = await sb!.rpc(fn, args)
  if (error) throw new Error(/fetch|network/i.test(error.message) ? 'لا يوجد إنترنت. تأكد من الاتصال، ثم حاول مرة أخرى.' : error.message)
  return data as T
}
const load = (step: number) => rpc<TalkStep>('talk_get', { p_step: step })
const save = (step: number, part: string, log: object[], secs: number) => rpc('talk_save', { p_step: step, p_part: part, p_log: log, p_secs: secs })
export const Talk = ({ step, onExit }: { step: number; onExit: () => void }) => <TalkPlay step={step} load={load} save={save} onExit={onExit} />
