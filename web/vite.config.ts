import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // 어떤 하위 경로에 올려도 동작하는 정적 파일을 만든다
  base: './',
  plugins: [react()],
  // 글꼴 조각을 CSS 에 박지 않는다. 필요한 글자 조각만 내려받게 한다
  build: { assetsInlineLimit: 0 },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
