import { type Page, expect, test } from '@playwright/test'
import { openLevel, openSandbox, verify, wireNodes } from './helpers.ts'

/** 앱 안의 창은 폰 화면보다 훨씬 낮다. 위아래 막대가 자리를 가져간다 */
const SIZES = [[412, 780], [390, 612], [375, 553], [360, 508], [844, 338], [740, 300]] as const

const parts = (page: Page) => [
  page.getByRole('button', { name: '목록' }), page.getByTestId('board'), page.getByRole('button', { name: '지우기' }),
]
const bottom = async (page: Page, name: RegExp) => {
  const box = (await page.getByRole('button', { name }).boundingBox())!
  return box.y + box.height
}

test.beforeEach(() => { test.skip(test.info().project.name !== 'phone', '폰 화면') })

for (const [width, height] of SIZES) {
  test(`${width}x${height}: 내리지 않아도 판과 모든 도구와 실행 버튼에 손이 닿는다`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    for (const id of ['1-1', '1-2', '4-6', '5-5']) {
      await openLevel(page, id)
      for (const part of parts(page)) await expect(part).toBeInViewport({ ratio: 0.99 })
      expect(await bottom(page, /^(해보기|검증)$/)).toBeLessThanOrEqual(height)
      expect((await page.getByTestId('board').boundingBox())!.height, id).toBeGreaterThanOrEqual(90)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    }
    await openSandbox(page)
    for (const part of parts(page)) await expect(part).toBeInViewport({ ratio: 0.99 })
  })

  test(`${width}x${height}: 실패한 이유가 떠도 판이 움직이지 않고, 통과하면 다음 레벨 버튼이 보인다`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await openLevel(page, '1-1')
    const before = await page.getByTestId('board').boundingBox()
    await verify(page)
    await expect(page.getByTestId('reason')).toBeInViewport({ ratio: 0.99 })
    expect(await page.getByTestId('board').boundingBox()).toEqual(before)
    await wireNodes(page, 'eye', 'lid')
    await verify(page)
    await expect(page.getByRole('button', { name: '다음 레벨' })).toBeInViewport({ ratio: 0.99 })
  })
}
