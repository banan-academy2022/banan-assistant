/**
 * اتصال Supabase.
 * يعمل التطبيق بوضعين:
 * - وضع حقيقي: عند توفر VITE_SUPABASE_URL و VITE_SUPABASE_PUBLISHABLE_KEY (نسخة النشر).
 * - وضع تجريبي: بدونهما (نسخة المعاينة) ببيانات وهمية.
 * المفتاح المنشور (publishable) آمن في المتصفح؛ الحماية الفعلية في سياسات RLS بقاعدة البيانات.
 */
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const isLive = Boolean(url && key)
export const supabase = isLive ? createClient(url!, key!) : null
