import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  base: process.env.PAGES_BASE ? "/perplens/" : "/",
  plugins: [react()],
})
