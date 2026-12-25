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

const IDS = ['4-6', '5-1', '5-2', '5-3', '5-4', '5-5']
const scene = (page: Page) => page.getByTestId('scene')
const reason = (page: Page) => page.getByTestId('reason')

async function openWith(page: Page, id: string, circuit: Circuit): Promise<void> {
  await page.addInitScript(([level, code]) => {
    const ids = [1, 2, 3, 4, 5].flatMap((c) => [1, 2, 3, 4, 5, 6].map((n) => `${c}-${n}`))
    const levels = Object.fromEntries(ids.map((k) => [k, { circuit: k === level ? code : null, best: null, cleared: true }]))
    localStorage.setItem('reflex/v1', JSON.stringify({ v: 1, levels, sandbox: null }))
  }, [id, encodeCircuit(circuit)])
  await openLevel(page, id)
}

for (const id of IDS) {
  const level = findLevel(id)!

  test(`${id}: 해답으로 공연이 끝까지 가고 결과가 뜬다`, async ({ page }) => {
    test.setTimeout(90_000)
    await openWith(page, id, level.reference)
    await page.getByRole('combobox', { name: '속도' }).selectOption('16')
    await page.getByTestId('verify').click()
    await expect(page.getByTestId('verify')).toHaveText('건너뛰기')
    await expect(page.getByTestId('cleared')).toBeVisible({ timeout: 60_000 })
    await expect(page.locator('[data-verdict="pass"]')).toHaveCount(level.cases.length)
  })

  test(`${id}: 빈 판은 달라는 씨앗을 내놓지 않은 결말에서 멈춘다`, async ({ page }) => {
    await openLevel(page, id)
    await expect(scene(page)).toBeInViewport({ ratio: 0.99 })
    await verify(page)
    await expect(reason(page)).toContainText(id === '4-6' ? '아무 대답이 없었어요' : /내놓지 않았어요/)
    await expect(scene(page)).toHaveAttribute('aria-label', /(없었|않았)어요$/)
    await expect(scene(page)).toBeInViewport({ ratio: 0.99 })
    await expect(page.getByTestId('verify')).toBeInViewport({ ratio: 0.99 })
  })
}

test('공연하지 않고 틱을 옮겨도 볼에 담은 씨앗과 접시가 맞는다', async ({ page }) => {
  await openWith(page, '5-1', findLevel('5-1')!.reference)
  const count = (part: string) => page.locator(`[data-part="${part}"]`).evaluate((el) => (el.getAttribute('d')!.match(/C/g) ?? []).length / 4)
  // 긴 타임라인은 옆으로 밀려 있을 수 있어 버튼으로 옮긴다
  const next = page.getByRole('button', { name: '한 틱 앞으로' })
  await page.getByRole('button', { name: '처음으로' }).click()
  for (let i = 0; i < 7; i++) await next.click()
  await expect(page.getByTestId('tick')).toHaveText('6')
  expect([await count('cheekseeds'), await count('seeds')]).toEqual([3, 0])
  await expect(scene(page)).toHaveAttribute('aria-label', '볼에 씨앗 3개를 물고 있어요')
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: '한 틱 뒤로' }).click()
  await expect(page.getByTestId('tick')).toHaveText('2')
  expect([await count('cheekseeds'), await count('seeds')]).toEqual([1, 0])
})

test('낮은 노트북 화면에서도 통과하면 다음 레벨 버튼이 보인다', async ({ page }) => {
  test.skip(test.info().project.name !== 'desktop', '넓은 화면')
  for (const [width, height] of [[1366, 650], [1024, 768]]) {
    await page.setViewportSize({ width, height })
    for (const id of ['2-2', '4-6', '5-4']) {
      await page.goto('about:blank')
      await page.goto(`/#/level/${id}/s/${encodeCircuit(findLevel(id)!.reference)}`)
      await verify(page)
      await expect(page.getByRole('button', { name: '다음 레벨' })).toBeInViewport({ ratio: 0.99 })
    }
  }
})
