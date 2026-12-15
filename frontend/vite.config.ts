/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Hệ thống chạy bằng Docker Compose (xem backend/README.md). API chặn thao tác ghi có
// header Origin khác PUBLIC_BASE_URL, nên proxy khi phát triển phải ghi đè Origin.
const backend = process.env.WW_BACKEND_URL ?? 'http://localhost:8080'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api/v1': {
        target: backend,
        configure: (proxy) => {
          proxy.on('proxyReq', (request) => request.setHeader('origin', backend))
        },
      },
    },
  },
  build: {
    // Không phát hành source map: trang công khai, không cần lộ mã nguồn gốc.
    sourcemap: false,
    rolldownOptions: {
      output: {
        // Thư viện ít đổi nằm ở gói riêng: lần cập nhật sau trình duyệt dùng lại bản đã lưu.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/ },
            { name: 'vendor', test: /node_modules[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    restoreMocks: true,
    unstubGlobals: true,
  },
})
