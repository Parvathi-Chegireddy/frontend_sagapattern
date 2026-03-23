import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:1013',
        changeOrigin: true,
        secure: false,
        configure: (proxy) => {
          proxy.on('proxyRes', (proxyRes) => {
            const cookies = proxyRes.headers['set-cookie']
            if (cookies) {
              // Remove Secure flag for local dev (no HTTPS)
              proxyRes.headers['set-cookie'] = cookies.map(c =>
                c.replace(/;\s*Secure/gi, '')
              )
            }
          })
        },
      },
      '/login': {
        target: 'http://localhost:1013',
        changeOrigin: true,
        secure: false,
      },
      // NOTE: /oauth2/authorization/* goes as a direct browser redirect
      // to http://localhost:1013 — NOT proxied through Vite
    },
  },
})
