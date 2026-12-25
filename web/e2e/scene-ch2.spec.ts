import { type Page, expect, test } from '@playwright/test'
import { encodeCircuit } from '../src/core/codec.ts'
import type { Circuit } from '../src/core/types.ts'
import { findLevel } from '../src/levels/index.ts'
import { collectErrors, expectNoSideways, openLevel, verify, wireNodes } from './helpers.ts'

let errors: string[] = []
test.beforeEach(({ page }) => { errors = collectErrors(page) })
test.afterEach(async ({ page }) => {
  await expectNoSideways(page)
  expect(errors).toEqual([])
})

const button = (page: Page) => page.getByTestId('verify')
const scene = (page: Page) => page.getByTestId('scene')
const reason = (page: Page) => page.getByTestId('reason')
const tick = (page: Page) => page.getByTestId('tick')

/** 회로가 놓인 채로 레벨을 연다 */
async function openWith(page: Page, id: string, circuit: Circuit): Promise<void> {
  await page.addInitScript(([level, code]) => {
    const levels = Object.fromEntries(['1-1', '1-2', '1-3', '2-1', '2-2', '2-3'].map((key) => (
      [key, { circuit: key === level ? code : null, best: null, cleared: true }]
    )))
    localStorage.setItem('reflex/v1', JSON.stringify({ v: 1, levels, sandbox: null }))
  }, [id, encodeCircuit(circuit)])
  await openLevel(page, id)
  await expect(page.locator('[data-wire-index]')).toHaveCount(circuit.wires.length)
}

for (const [id, title, said] of [
  ['2-1', '놓치지 않고 돌아봤어요', '고양이가 엎드려 졸고 있어요'],
  ['2-2', '버틸 때와 쉴 때를 맞췄어요', '팔을 펴서 강아지를 막고 있어요'],
  ['2-3', '진짜 파리만 잡았어요', '개구리가 가만히 앉아 있어요'],
]) {
  test(`${id}: 참조 해답의 공연이 끝까지 가고 결과가 뜬다`, async ({ page }) => {
    test.setTimeout(60_000)
    const level = findLevel(id)!
    await openWith(page, id, level.reference)
    await expect(button(page)).toHaveText('해보기')
    await button(page).click()
    await expect(button(page)).toHaveText('건너뛰기')
    await expect(page.getByTestId('cleared')).toHaveCount(0)
    await expect(page.getByTestId('cleared')).toBeVisible({ timeout: 45_000 })
    await expect(page.getByRole('heading', { name: title })).toBeVisible()
    await expect(page.locator('[data-verdict="pass"]')).toHaveCount(level.cases.length)
    await expect(scene(page)).toHaveAttribute('aria-label', said)
  })
}

for (const [id, text, at] of [
  ['2-1', '돌아보지 않아 나비가 코에 앉았어요', '16'],
  ['2-2', '펴는 근육이 신호를 받지 못해 팔이 처지고 강아지가 덮쳤어요', '11'],
]) {
  test(`${id}: 빈 판이면 나쁜 결말에서 멈춘다`, async ({ page }) => {
    await openLevel(page, id)
    await button(page).click()
    await expect(reason(page)).toContainText(text, { timeout: 15_000 })
    await expect(tick(page)).toHaveText(at)
    await expect(scene(page)).toHaveAttribute('aria-label', text)
  })
}

test('2-3: 빈 판은 파리가 오는 케이스에서, 바로 이은 눈은 나뭇잎에서 틀린다', async ({ page }) => {
  await openLevel(page, '2-3')
  await verify(page)
  await expect(page.locator('[data-case-index="2"]')).toHaveAttribute('data-verdict', 'fail')
  await expect(reason(page)).toContainText('파리가 콧등에 앉았어요')
  await wireNodes(page, 'eye', 'react')
  await verify(page)
  await expect(page.locator('[data-case-index="0"]')).toHaveAttribute('data-verdict', 'fail')
  await expect(reason(page)).toContainText('나뭇잎을 핥았어요')
  await expect(tick(page)).toHaveText('6')
})

for (const id of ['2-1', '2-2', '2-3']) {
  test(`${id}: 장면과 판과 버튼이 한 화면에 있다`, async ({ page }) => {
    await openLevel(page, id)
    const room = page.viewportSize()!.height
    for (const shown of [false, true]) {
      if (shown) {
        await verify(page)
        await expect(reason(page)).toBeVisible()
      }
      await expect(scene(page)).toBeInViewport({ ratio: 0.99 })
      await expect(button(page)).toBeInViewport({ ratio: 0.99 })
      expect((await page.getByTestId('board').boundingBox())!.height).toBeGreaterThanOrEqual(room * 0.4)
    }
  })
}
