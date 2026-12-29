import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:4100',
        changeOrigin: true,
      },
      '/runs': {
        target: 'http://127.0.0.1:4100',
        changeOrigin: true,
        // A run's report page is the React app; its report.json and artifacts still come from the server.
        bypass: (req) =>
          /^\/runs\/[\w-]+\/report(\/(index\.html)?)?(\?.*)?$/.test(req.url ?? '') ? '/index.html' : undefined,
      },
    },
  },
})
