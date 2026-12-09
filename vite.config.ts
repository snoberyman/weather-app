/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'


// https://vite.dev/config/
export default defineConfig({
  plugins: [react(),tailwindcss(),],
  server: {
    port: 5173
  },
  // jsdom lets component tests run without a browser; the setup file adds DOM matchers.
  test: {
    environment: 'jsdom',
    setupFiles: ['src/test/setup.ts'],
  },
})
