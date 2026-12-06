import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// يُبنى التطبيق كملف HTML واحد لأغراض المعاينة.
// عند النشر الفعلي يمكن إزالة viteSingleFile والاكتفاء بالبناء العادي.
export default defineConfig({
  plugins: [react(), viteSingleFile()],
})
