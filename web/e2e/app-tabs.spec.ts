import { expect, test, type Page } from '@playwright/test'
import { openLevel, openSandbox, pickTool, tapCell } from './helpers.ts'

const KEY = 'reflex/v1'
const at = (page: Page, cell: string) => page.locator(`[data-node-id][data-cell="${cell}"]`)
const undo = (page: Page) => page.getByRole('button', { name: '실행 취소' })
/** 화면을 다시 열면 사라지는 표시 */
const mark = (page: Page) => page.getByTestId('board').evaluate((el) => { el.setAttribute('data-mark', '1') })
const marked = (page: Page) => page.locator('[data-testid="board"][data-mark]')
const saved = (page: Page) => page.evaluate((key) => localStorage.getItem(key), KEY)

async function place(page: Page, gx: number, gy: number) {
  await pickTool(page, 'neuron')
  await tapCell(page, gx, gy)
  await expect(at(page, `${gx},${gy}`)).toBeVisible()
}

for (const [name, open] of [
  ['레벨', (page: Page) => openLevel(page, '1-2')],
  ['자유 편집', openSandbox],
] as const) {
  test(`두 탭에서 같은 회로를 고쳐도 사라지지 않는다: ${name}`, async ({ page, context }) => {
    const other = await context.newPage()
    await open(page)
    await open(other)

    await place(other, 4, 1)
    await expect(at(page, '4,1')).toBeVisible()
    await place(page, 1, 2)
    await expect(at(other, '1,2')).toBeVisible()
    await expect(at(other, '4,1')).toBeVisible()

    await page.reload()
    await expect(at(page, '4,1')).toBeVisible()
    await expect(at(page, '1,2')).toBeVisible()
  })
}

test('내 저장이 내 화면을 다시 열지 않고, 두 탭이 서로 되풀이해 열지 않는다', async ({ page, context }) => {
  const other = await context.newPage()
  await openLevel(page, '1-2')
  await openLevel(other, '1-2')
  await mark(page)
  await place(page, 4, 1)
  await expect(at(other, '4,1')).toBeVisible()
  await mark(other)
  const before = await saved(page)
  await page.waitForTimeout(1000)
  await expect(marked(page)).toBeVisible()
  await expect(marked(other)).toBeVisible()
  expect(await saved(page)).toBe(before)

  // 다시 연 적이 없으니 실행 취소가 남아 있고, 되돌린 것도 다른 탭에 간다
  await undo(page).click()
  await expect(at(page, '4,1')).toHaveCount(0)
  await expect(at(other, '4,1')).toHaveCount(0)
  await expect(marked(page)).toBeVisible()
})

test('회로가 같으면 다른 탭의 저장에도 다시 열지 않는다', async ({ page, context }) => {
  const other = await context.newPage()
  await openLevel(page, '1-2')
  await openLevel(other, '1-2')
  await place(page, 4, 1)
  await expect(at(other, '4,1')).toBeVisible()
  await mark(other)
  // 기록만 바뀌거나, 같은 회로가 다른 번호로 적힌 저장이다
  await page.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key)!)
    const level = data.levels['1-2']
    level.best = { neurons: 5, synapses: 6 }
    level.circuit = level.circuit.replace('n-3-', 'n-7-').replace(/\.[0-9a-z]+$/, '.a')
    localStorage.setItem(key, JSON.stringify(data))
  }, KEY)
  await other.waitForTimeout(500)
  await expect(marked(other)).toBeVisible()
})

test('다른 탭에서 진행을 지우면 열려 있는 판도 비운다', async ({ page, context }) => {
  const other = await context.newPage()
  await openLevel(page, '1-2')
  await place(page, 4, 1)
  await expect.poll(async () => JSON.parse((await saved(page))!).levels['1-2'].circuit).toBeTruthy()
  await other.goto('/')
  await other.getByRole('button', { name: '진행 지우기' }).click()
  await other.getByRole('button', { name: '모두 지우기' }).click()
  await expect(at(page, '4,1')).toHaveCount(0)
  await place(page, 1, 2)
  await page.reload()
  await expect(at(page, '1,2')).toBeVisible()
  await expect(at(page, '4,1')).toHaveCount(0)
})

test('읽을 수 없는 저장이 들어와도 보고 있던 회로는 남는다', async ({ page, context }) => {
  const other = await context.newPage()
  await openLevel(page, '1-2')
  await place(page, 4, 1)
  await expect.poll(async () => JSON.parse((await saved(page))!).levels['1-2'].circuit).toBeTruthy()
  await other.goto('/')
  await other.evaluate((key) => localStorage.setItem(key, '{broken'), KEY)
  await page.waitForTimeout(500)
  await expect(at(page, '4,1')).toBeVisible()
})

for (const [name, open, key] of [
  ['레벨', (page: Page) => openLevel(page, '1-2'), '1-2'],
  ['자유 편집', openSandbox, null],
] as const) {
  test(`깨진 저장을 다른 탭이 새로 써도 보고 있던 회로와 실행 취소가 남는다: ${name}`, async ({ page, context }) => {
    const stored = async () => {
      const data = JSON.parse((await saved(page))!)
      return key === null ? data.sandbox : data.levels[key]?.circuit
    }
    const other = await context.newPage()
    await openLevel(other, '1-1')
    await open(page)
    await place(page, 4, 1)
    await expect.poll(stored).toBeTruthy()
    await mark(page)

    await other.evaluate((k) => localStorage.setItem(k, '{broken'), KEY)
    await place(other, 2, 0)
    await expect.poll(async () => (await saved(page))!.startsWith('{"v":1')).toBe(true)
    await page.waitForTimeout(500)
    await expect(at(page, '4,1')).toBeVisible()
    await expect(marked(page)).toBeVisible()
    await undo(page).click()
    await expect(at(page, '4,1')).toHaveCount(0)
    await page.getByRole('button', { name: '다시 실행' }).click()

    // 다음 편집에서 전에 놓은 것까지 저장된다
    await place(page, 1, 2)
    await page.reload()
    await expect(at(page, '4,1')).toBeVisible()
    await expect(at(page, '1,2')).toBeVisible()

    // 그 뒤에 다른 탭이 이 회로를 바꾸면 따라간다
    await open(other)
    await place(other, 6, 0)
    await expect(at(page, '6,0')).toBeVisible()
  })
}

test('공유받은 화면은 내 회로가 바뀌어도 그대로다', async ({ page, context }) => {
  const other = await context.newPage()
  await page.goto('/#/level/1-1/s/r1.I-1-0-1-0-657965_O-2-4-1-0-6c6964_n-3-2-1-0..4')
  await expect(at(page, '2,1')).toBeVisible()
  await mark(page)
  await openLevel(other, '1-1')
  await place(other, 1, 0)
  await expect.poll(async () => JSON.parse((await saved(other))!).levels['1-1'].circuit).toBeTruthy()
  await page.waitForTimeout(300)
  await expect(marked(page)).toBeVisible()
  await expect(at(page, '1,0')).toHaveCount(0)
})

test('번호가 끝까지 찬 공유 회로도 가져와 고친 뒤 다시 열린다', async ({ page }) => {
  await page.goto('/#/sandbox/s/r1.n-1-0-0-0_n-2-2-0-0..zzzzzzzzz')
  await page.getByRole('button', { name: '내 회로로 가져오기' }).click()
  await expect(page).toHaveURL(/#\/sandbox$/)
  await place(page, 4, 1)
  await page.reload()
  await expect(at(page, '4,1')).toBeVisible()
  await expect(at(page, '2,0')).toBeVisible()
})
