import { type Page, expect, test } from '@playwright/test'
import { findLevel } from '../src/levels/index.ts'
import { encodeCircuit } from '../src/core/codec.ts'
import { collectErrors, expectNoSideways, openLevel, wireNodes } from './helpers.ts'

/* 긴 공연의 빠르기와 억제의 손맛. 장면이 아직 없는 레벨은 건너뛴다 */

let errors: string[] = []
test.beforeEach(({ page }) => { errors = collectErrors(page) })
test.afterEach(async ({ page }) => {
  await expectNoSideways(page)
  expect(errors).toEqual([])
})

const button = (page: Page) => page.getByTestId('verify')
const speed = (page: Page) => page.getByRole('combobox', { name: '속도' })

/** 참조 해답을 저장본으로 심고 연다 */
async function openReference(page: Page, id: string): Promise<void> {
  const code = encodeCircuit(findLevel(id)!.reference)
  await page.addInitScript(([level, circuit]) => {
    if (localStorage.getItem('reflex/v1')) return
    const ids = [1, 2, 3, 4, 5].flatMap((chapter) => [1, 2, 3, 4, 5, 6].map((n) => `${chapter}-${n}`))
    const levels = Object.fromEntries(ids.map((x) => [x, { circuit: x === level ? circuit : null, best: null, cleared: true }]))
    localStorage.setItem('reflex/v1', JSON.stringify({ v: 1, levels, sandbox: null }))
  }, [id, code])
  await openLevel(page, id)
}

/** 공연이 끝날 때까지 속도 칸에 보인 값들 */
const watchSpeeds = (page: Page) => page.evaluate(() => new Promise<string[]>((done) => {
  const seen: string[] = []
  const select = document.querySelector<HTMLSelectElement>('select[aria-label="속도"]')!
  const look = () => {
    if (document.querySelector('[data-testid="verify"]')!.textContent !== '건너뛰기') return done(seen)
    if (seen.at(-1) !== select.value) seen.push(select.value)
    requestAnimationFrame(look)
  }
  look()
}))

for (const id of ['4-5', '5-5']) {
  test(`${id}: 긴 공연도 금방 끝나고, 속도 칸은 비지 않으며, 끝나면 고른 속도로 돌아온다`, async ({ page }) => {
    await openReference(page, id)
    test.skip((await button(page).textContent()) !== '해보기', '아직 장면이 없다')
    const from = Date.now()
    await button(page).click()
    const seen = await watchSpeeds(page)
    // 계획은 11초다. 느린 기계를 헤아려 넉넉히 본다
    expect(Date.now() - from).toBeLessThan(18_000)
    expect(seen).not.toContain('')
    expect(new Set(seen).size).toBeGreaterThan(2)
    // 마지막 결말은 다시 읽히는 속도다
    expect(seen.at(-1)).toBe('2')
    await expect(page.getByTestId('cleared')).toBeVisible()
    await expect(speed(page)).toHaveValue('1')
  })
}

test('긴 공연 중에 속도를 고르면 다음 케이스에서도 그 속도다', async ({ page }) => {
  await openReference(page, '4-5')
  test.skip((await button(page).textContent()) !== '해보기', '아직 장면이 없다')
  await button(page).click()
  await speed(page).selectOption('16')
  expect(await watchSpeeds(page)).toEqual(['16'])
  await expect(speed(page)).toHaveValue('16')
})

test('고른 속도가 공연보다 빠르면 공연도 그 속도로 간다', async ({ page }) => {
  await openLevel(page, '1-1')
  await wireNodes(page, 'eye', 'lid')
  await speed(page).selectOption('8')
  await button(page).click()
  expect(await watchSpeeds(page)).toEqual(['8'])
  await expect(page.getByTestId('cleared')).toBeVisible()
})
