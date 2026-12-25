import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

const FONTS = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;600&family=Song+Myung&display=swap'
const ABOUT = 'reflex. 뉴런과 시냅스를 이어 반사 회로를 만드는 한국어 퍼즐 게임. 레벨 19개와 자유 편집기가 있고, 신호가 선을 따라 흐르는 것을 한 틱씩 보며 회로를 고친다. 옅은 종이 위의 해부학 도판처럼 생겼다. 논리 회로 퍼즐, 자동화 퍼즐, 스파이킹 뉴런 시뮬레이터.'

/** 아티팩트의 첫 화면: 글꼴은 Google Fonts 에서 받고, 진행을 받아 오는 동안 보일 글을 넣는다 */
const hostedPage: Plugin = {
  name: 'hosted-page',
  transformIndexHtml: (html) => ({
    html: html
      // claude 앱이 위쪽 막대 밑까지 그리지 않게 한다
      .replace(', viewport-fit=cover', '')
      .replace('<div id="root"></div>', '<div id="root"><p style="margin:0;padding:24px">진행을 불러오고 있어요.</p></div>'),
    tags: [
      { tag: 'meta', attrs: { name: 'claude:search', content: ABOUT }, injectTo: 'head' },
      { tag: 'link', attrs: { rel: 'stylesheet', href: FONTS }, injectTo: 'head' },
    ],
  }),
}

export default defineConfig(({ mode }) => {
  const hosted = mode === 'hosted'
  return {
    // 어떤 하위 경로에 올려도 동작하는 정적 파일을 만든다
    base: './',
    plugins: [react(), hosted && hostedPage],
    // 아티팩트에는 파일을 256개까지만 올릴 수 있는데 글꼴 조각이 그보다 많다
    resolve: hosted ? { alias: [{ find: /^@fontsource\/.*/, replacement: '/src/theme/no-font.css' }] } : {},
    build: {
      // 글꼴 조각을 CSS 에 박지 않는다. 필요한 글자 조각만 내려받게 한다
      assetsInlineLimit: 0,
      ...(hosted && {
        outDir: 'dist-hosted',
        // 이름이 그대로여야 다시 올릴 때 옛 파일이 남지 않는다
        rollupOptions: { output: { entryFileNames: 'app.js', chunkFileNames: '[name].js', assetFileNames: '[name][extname]' } },
      }),
    },
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts'],
    },
  }
})
