import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// 版本号以 package.json 为唯一来源，编译期注入，页面只负责展示
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string
}

// https://vite.dev/config/
export default defineConfig({
  base: '/',
  plugins: [react(), tailwindcss()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 900,
  },
  // 本地开发时把配置存档接口转给 npm run store 起的服务（server/config-store.mjs）
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:8787',
    },
  },
})
