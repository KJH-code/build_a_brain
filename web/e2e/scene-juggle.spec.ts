import { type Page, expect, test } from '@playwright/test'
import { encodeCircuit } from '../src/core/codec.ts'
import type { Circuit } from '../src/core/types.ts'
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

/** 저장본에 회로를 심고 레벨을 연다 */
async function openWith(page: Page, id: string, circuit: Circuit) {
  await page.addInitScript(([levelId, code]) => {
    const ids = [1, 2, 3, 4, 5].flatMap((chapter) => [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `${chapter}-${n}`))
    const levels = Object.fromEntries(ids.map((key) => [key, { circuit: key === levelId ? code : null, best: null, cleared: true }]))
    localStorage.setItem('reflex/v1', JSON.stringify({ v: 1, levels, sandbox: null }))
  }, [id, encodeCircuit(circuit)])
  await openLevel(page, id)
  await expect(page.locator('[data-wire-index]')).toHaveCount(circuit.wires.length)
}

for (const [id, done] of [
  ['4-3', '공을 모두 돌렸어요'], ['4-4', '갈매기 몫을 떼어 줬어요'], ['4-5', '갈매기가 언제 와도 괜찮아요'],
]) {
  test(`${id}: 해답이면 공연이 끝까지 가고 결과가 뜬다`, async ({ page }) => {
    test.setTimeout(120_000)
    const { reference, cases } = findLevel(id)!
    await openWith(page, id, reference)
    await expect(button(page)).toHaveText('해보기')
    await page.getByRole('combobox', { name: '속도' }).selectOption('4')
    await button(page).click()
    await expect(button(page)).toHaveText('건너뛰기')
    await expect(page.getByRole('heading', { name: done })).toBeVisible({ timeout: 90_000 })
    await expect(page.locator('[data-verdict="pass"]')).toHaveCount(cases.length)
  })

  test(`${id}: 장면과 버튼이 한 화면에 있다`, async ({ page }) => {
    await openLevel(page, id)
    await expect(scene(page)).toBeInViewport({ ratio: 0.99 })
    await expect(button(page)).toBeInViewport({ ratio: 0.99 })
    await verify(page)
    await expect(page.getByTestId('reason')).toBeVisible()
    await expect(scene(page)).toBeInViewport({ ratio: 0.99 })
  })
}

test('빈 판이면 공을 들고만 있다가 크림 파이를 맞는다', async ({ page }) => {
  await openLevel(page, '4-3')
  await button(page).click()
  await expect(page.getByTestId('reason')).toContainText('공을 들고만 있다가 크림 파이를 맞았어요', { timeout: 20_000 })
  await expect(page.getByTestId('tick')).toHaveText('21')
  await expect(scene(page)).toHaveAttribute('aria-label', /크림 파이/)
})

test('잊기를 잇지 않으면 갈매기가 모자를 쫀다', async ({ page }) => {
  const { reference } = findLevel('4-4')!
  const forget = reference.nodes.find((n) => n.label === 'forget')!
  await openWith(page, '4-4', { ...reference, wires: reference.wires.filter((w) => w.src !== forget.id) })
  await verify(page)
  await expect(page.getByTestId('reason')).toContainText('갈매기가 모자를 쪼았어요')
})
