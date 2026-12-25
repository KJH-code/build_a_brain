import { type Page, expect, test } from '@playwright/test'
import { encodeCircuit } from '../src/core/codec.ts'
import { findLevel } from '../src/levels/index.ts'
import { collectErrors, expectNoSideways, openLevel, verify } from './helpers.ts'

let errors: string[] = []
test.beforeEach(({ page }) => { errors = collectErrors(page) })
test.afterEach(async ({ page }) => {
  await expectNoSideways(page)
  expect(errors).toEqual([])
})

const button = (page: Page) => page.getByTestId('verify')
const scene = (page: Page) => page.getByTestId('scene')
const reason = (page: Page) => page.getByTestId('reason')

const LEVELS = [
  { id: '3-1', done: '천둥을 알아챘어요', tick: '12', bad: '천둥이 치는데 숨지 못해 털이 곤두섰어요' },
  { id: '3-2', done: '배가 시원해졌어요', tick: '9', bad: '배를 긁어도 뒷발이 꼼짝하지 않았어요' },
  { id: '4-1', done: '손가락을 꼭 잡았어요', tick: '18', bad: '손을 쥐지 않아 손가락이 그냥 빠져나갔어요' },
  { id: '4-2', done: '쥐고 놓을 줄 알아요', tick: '24', bad: '줄이 손에 닿았는데 쥐지 않아 풍선이 날아갔어요' },
]

for (const { id, done, tick, bad } of LEVELS) {
  test(`${id}: 참조 해답이면 케이스를 모두 보여준 뒤에 좋은 결말이 뜬다`, async ({ page }) => {
    test.setTimeout(90_000)
    const level = findLevel(id)!
    await page.goto(`/#/level/${id}/s/${encodeCircuit(level.reference)}`)
    await expect(button(page)).toHaveText('해보기')
    await button(page).click()
    await expect(button(page)).toHaveText('건너뛰기')
    await expect(page.getByRole('heading', { name: done })).toBeVisible({ timeout: 60_000 })
    await expect(page.locator('[data-verdict="pass"]')).toHaveCount(level.cases.length)
  })

  test(`${id}: 빈 판이면 나쁜 결말에서 멈춘다`, async ({ page }) => {
    await openLevel(page, id)
    await button(page).click()
    await expect(reason(page)).toContainText(bad, { timeout: 20_000 })
    await expect(page.getByTestId('tick')).toHaveText(tick)
    await expect(scene(page)).toHaveAttribute('aria-label', bad)
  })

  test(`${id}: 장면과 판과 버튼이 한 화면에 있다`, async ({ page }) => {
    await openLevel(page, id)
    const room = page.viewportSize()!.height
    const inView = async () => {
      await expect(scene(page)).toBeInViewport({ ratio: 0.99 })
      await expect(button(page)).toBeInViewport({ ratio: 0.99 })
      expect((await page.getByTestId('board').boundingBox())!.height).toBeGreaterThanOrEqual(room * 0.4)
    }
    await inView()
    await verify(page)
    await expect(reason(page)).toBeVisible()
    await inView()
  })
}
