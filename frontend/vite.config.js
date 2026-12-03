import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    target: 'chrome88',
    cssTarget: 'chrome88',
    outDir: '../client/dist',
    emptyOutDir: true,
    sourcemap: false,
  },
})

