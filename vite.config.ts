import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import labkhoj from './vite-plugin-labkhoj'
import lanAccess from './vite-plugin-lan'

export default defineConfig({
  root: 'web',
  // lanAccess goes first: its access check must run before anything is served.
  plugins: [lanAccess(), react(), labkhoj()],
  server: { port: 5173, allowedHosts: ['labkhoj', 'labkhoj.test'] },
})
