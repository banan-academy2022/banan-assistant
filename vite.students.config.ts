import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { luxPlugin } from './tools/lux'

// موقع «بنان للطلاب»: يُبنى ملفًا مستقلًا students.html بجانب موقع الطاقم (يُفتح على /students)
export default defineConfig({
  plugins: [luxPlugin(), react(), viteSingleFile()],
  build: { emptyOutDir: false, rollupOptions: { input: 'students.html' } },
})
