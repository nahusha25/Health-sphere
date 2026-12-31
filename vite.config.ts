import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': {
        target: process.env.VITE_FRAPPE_URL || 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
      '/socket.io': {
        target: process.env.VITE_FRAPPE_URL || 'http://127.0.0.1:9000',
        ws: true,
        changeOrigin: true,
      },
    },
  },
})
