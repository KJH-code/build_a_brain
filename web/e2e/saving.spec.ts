import { type Page, expect, test } from '@playwright/test'
import { collectErrors, expectNoSideways, isTouch, openLevel, openSandbox, pickTool, tapCell, verify } from './helpers.ts'

const KEY = 'reflex/v1'
const SOLVED = 'r1.I-1-0-1-0-657965_O-2-4-1-0-6c6964_n-3-2-1-0.1-3-0_3-2-0.4'
const WARNING = '지금은 저장할 수 없어요'

let errors: string[] = []
test.beforeEach(({ page }) => { errors = collectErrors(page) })
test.afterEach(async ({ page }) => {
  await expectNoSideways(page)
  expect(errors).toEqual([])
})

/** 저장소를 채운 것처럼 쓰기를 막거나 다시 푼다 */
async function blockWrites(page: Page, blocked: boolean): Promise<void> {
  await page.evaluate((on) => {
    const w = window as unknown as { write?: Storage['setItem'] }
    w.write ??= Storage.prototype.setItem
    Storage.prototype.setItem = on
      ? () => { throw new DOMException('full', 'QuotaExceededError') }
      : w.write
  }, blocked)
}

const at = (page: Page, cell: string) => page.locator(`[data-node-id][data-cell="${cell}"]`)

const screens: [string, (page: Page) => Promise<void>, [number, number][]][] = [
  ['레벨', (page: Page) => openLevel(page, '1-2'), [[1, 1], [2, 1], [3, 1]]],
  ['자유 편집', openSandbox, [[8, 6], [10, 6], [12, 6]]],
]
for (const [name, open, cells] of screens) {
  test(`저장되지 않으면 편집 화면에서 알리고, 하던 일은 그대로다: ${name}`, async ({ page }) => {
    await open(page)
    const warning = page.getByText(WARNING)
    await expect(warning).toHaveCount(0)
    await pickTool(page, 'neuron')
    await tapCell(page, ...cells[0])
    await page.getByRole('button', { name: '한 틱 앞으로' }).click()
    await page.getByTestId('board').evaluate((el) => { el.setAttribute('data-mark', '1') })
    const marked = page.locator('[data-testid="board"][data-mark]')

    await blockWrites(page, true)
    await tapCell(page, ...cells[1])
    await expect(warning).toBeVisible()
    await expect(marked).toBeVisible()
    const { tall, room } = await page.evaluate(() => ({
      tall: document.documentElement.scrollHeight, room: document.documentElement.clientHeight,
    }))
    if (!isTouch()) {
      expect(tall).toBeLessThanOrEqual(room)
      await expect(page.locator('main')).toBeInViewport({ ratio: 0.99 })
    }
    expect((await page.getByTestId('board').boundingBox())!.height).toBeGreaterThanOrEqual(room * 0.4)

    await page.getByRole('button', { name: '한 틱 앞으로' }).click()
    const tick = await page.getByTestId('tick').textContent()
    await blockWrites(page, false)
    // 고르기는 회로를 바꾸지 않는다. 저장은 다음 편집에서 다시 한다
    await expect(page.getByTestId('tick')).toHaveText(tick!)
    await tapCell(page, ...cells[2])
    await expect(warning).toHaveCount(0)
    await expect(marked).toBeVisible()

    // 띠가 나타나기 전에 한 일까지 되돌릴 수 있다
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '실행 취소' }).click()
    await expect(at(page, cells[0].join(','))).toHaveCount(0)
  })
}

test('공유받은 화면에는 저장 알림이 겹치지 않는다', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError') }
  })
  await page.goto(`/#/level/1-1/s/${SOLVED}`)
  await expect(page.getByText('공유받은 회로예요')).toBeVisible()
  await expect(page.getByText(WARNING)).toHaveCount(0)
})

test('공유받은 회로로 깬 점수를 최고 기록이라고 하지 않는다', async ({ page }) => {
  await page.goto(`/#/level/1-1/s/${SOLVED}`)
  await verify(page)
  const cleared = page.getByTestId('cleared')
  await expect(cleared.getByRole('row', { name: /이번/ })).toHaveText('이번12')
  await expect(cleared.getByRole('row', { name: /최고 기록/ })).toHaveCount(0)
})

test('내 기록이 있으면 공유받은 화면에서도 그것이 최고 기록이다', async ({ page }) => {
  await page.addInitScript((key) => {
    localStorage.setItem(key, JSON.stringify({
      v: 1, levels: { '1-1': { circuit: null, best: { neurons: 3, synapses: 4 }, cleared: true } }, sandbox: null,
    }))
  }, KEY)
  await page.goto(`/#/level/1-1/s/${SOLVED}`)
  await verify(page)
  await expect(page.getByTestId('cleared').getByRole('row', { name: /최고 기록/ })).toHaveText('최고 기록34')
})

test('판 밖에 부품이 있는 자유 편집 링크는 열지 않고, 판 끝까지는 연다', async ({ page }) => {
  // 24x14 판의 마지막 칸은 23(n), 13(d) 이다
  await page.goto('/#/sandbox/s/r1.n-1-0-0-0_n-2-n-d-0..3')
  await expect(page.locator('[data-kind="neuron"]')).toHaveCount(2)
  for (const code of ['r1.n-1-0-0-0_n-2-o-0-0..3', 'r1.n-1-0-0-0_n-2-0-e-0..3', 'r1.m-1-n-0-0..2']) {
    await page.goto(`/#/sandbox/s/${code}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('공유 링크가 깨졌어요')
  }
})

/** 판 안의 뉴런 둘과 선 하나, 판 밖의 뉴런 하나와 거기로 가는 선 */
const OFF_BOARD = 'r1.n-1-8-6-0_n-2-a-6-0_n-3-o-0-0.1-2-0_2-3-0.4'
const DAMAGED = '저장된 기록 일부를 읽지 못했어요'

/** 처음 한 번만 저장본을 심는다 */
async function plant(page: Page, text: string): Promise<void> {
  await page.addInitScript(([key, value]) => {
    if (sessionStorage.getItem('planted')) return
    sessionStorage.setItem('planted', '1')
    localStorage.setItem(key, value)
  }, [KEY, text])
}

const offBoardSave = JSON.stringify({
  v: 1, levels: { '1-1': { circuit: null, best: null, cleared: true } }, sandbox: OFF_BOARD,
})

test('판 밖에 부품이 있는 내 저장은 판 안의 것만 살려 열고, 알리고, 원본을 남긴다', async ({ page }) => {
  await plant(page, offBoardSave)
  await openSandbox(page)
  await expect(page.locator('[data-kind="neuron"]')).toHaveCount(2)
  await expect(page.locator('[data-wire-index]')).toHaveCount(1)
  await expect(page.getByText(DAMAGED)).toBeVisible()
  await page.getByTestId('board').evaluate((el) => { el.setAttribute('data-mark', '1') })
  await pickTool(page, 'neuron')
  await tapCell(page, 12, 9)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('reflex/v1/broken'))).toBe(offBoardSave)
  await expect(page.getByText(DAMAGED)).toHaveCount(0)
  await expect(page.locator('[data-testid="board"][data-mark]')).toBeVisible()
  await page.reload()
  await expect(page.locator('[data-kind="neuron"]')).toHaveCount(3)
})

test('다른 레벨만 고쳐도 자유 편집의 판 안 부품이 남는다', async ({ page }) => {
  await plant(page, offBoardSave)
  await openLevel(page, '1-2')
  await expect(page.getByText(DAMAGED)).toBeVisible()
  await pickTool(page, 'neuron')
  await tapCell(page, 1, 1)
  await expect(page.getByText(DAMAGED)).toHaveCount(0)
  await openSandbox(page)
  await expect(page.locator('[data-kind="neuron"]')).toHaveCount(2)
  await expect(page.locator('[data-wire-index]')).toHaveCount(1)
})

test('저장도 안 되고 읽지 못한 부분도 있으면 저장 안 됨을 먼저 알린다', async ({ page }) => {
  await plant(page, '{broken')
  await openLevel(page, '1-1')
  await expect(page.getByText(DAMAGED)).toBeVisible()
  await blockWrites(page, true)
  await pickTool(page, 'neuron')
  await tapCell(page, 2, 1)
  await expect(page.getByText(WARNING)).toBeVisible()
  await expect(page.getByText(DAMAGED)).toHaveCount(0)
})
