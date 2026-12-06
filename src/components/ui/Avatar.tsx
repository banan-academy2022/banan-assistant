/** صورة رمزية بالحرف الأول — لا تُستخدم صور الطلاب هنا حفاظًا على الخصوصية */
export function Avatar({ name, size }: { name: string; size?: 'lg' }) {
  const letter = name.trim().replace(/^(ال)/, '').charAt(0) || '؟'
  return <span className={`avatar${size ? ' ' + size : ''}`} aria-hidden="true">{letter}</span>
}
