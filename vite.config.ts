import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// GitHub Pages serves the site under /intern-tracker/
export default defineConfig({
  plugins: [react()],
  base: '/intern-tracker/',
})
