import { type Page, expect, test } from '@playwright/test'
import {
  collectErrors, dragCells, expectNoSideways, openLevel, openSandbox, pickTool, scrub, tapCell, tapWire, wireNodes,
} from './helpers.ts'

let errors: string[] = []
test.beforeEach(async ({ page }) => {
  errors = collectErrors(page)
  await page.addInitScript(() => {
    const seen = { animations: 0, contexts: 0, tones: 0 }
    Object.assign(window, { seen })
    const { animate } = Element.prototype
    Element.prototype.animate = function (...args) {
      seen.animations++
      return animate.apply(this, args)
    }
    window.AudioContext = class extends AudioContext { constructor() { super(); seen.contexts++ } }
    window.OscillatorNode = class extends OscillatorNode {
      constructor(...args: ConstructorParameters<typeof OscillatorNode>) { super(...args); seen.tones++ }
    }
  })
})
test.afterEach(async ({ page }) => {
  await expectNoSideways(page)
  expect(errors).toEqual([])
})

type Seen = Record<'animations' | 'contexts' | 'tones', number>
const seen = (page: Page) => page.evaluate(() => ({ ...(window as unknown as { seen: Seen }).seen }))
const soundKey = (page: Page) => page.getByRole('button', { name: '소리' })
const nodes = (page: Page) => page.locator('[data-node-id]')
const wires = (page: Page) => page.locator('[data-wire-index]')

/** 처음부터 끝까지 재생하며 부품이 한 번이라도 움직였는지, 선이 휘었는지 프레임마다 본다 */
async function watchPlay(page: Page): Promise<{ moved: boolean; bent: boolean; rings: boolean }> {
  await page.getByLabel('속도').selectOption('4')
  await page.getByRole('button', { name: '처음으로' }).click()
  await page.getByRole('button', { name: '재생' }).click()
  return page.evaluate(() => new Promise((done) => {
    const line = () => document.querySelector('[data-wire-index] path')!.getAttribute('d')
    const straight = line()
    const saw = { moved: false, bent: false, rings: false }
    const from = performance.now()
    const look = () => {
      saw.moved ||= document.querySelector('[data-node-id] > g[transform], [data-live-id] > g[transform]') !== null
      saw.bent ||= line() !== straight
      saw.rings ||= document.querySelector('[class*="burstRing"]') !== null
      if (performance.now() - from > 1300) done(saw)
      else requestAnimationFrame(look)
    }
    look()
  }))
}

test('소리 버튼은 1장에만 있고, 고른 값이 새로고침 뒤에도 남는다', async ({ page }) => {
  await openLevel(page, '1-1')
  await expect(soundKey(page)).toHaveAttribute('aria-pressed', 'true')
  const box = (await soundKey(page).boundingBox())!
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
  await soundKey(page).click()
  await expect(soundKey(page)).toHaveAttribute('aria-pressed', 'false')
  await page.reload()
  await expect(soundKey(page)).toHaveAttribute('aria-pressed', 'false')
  await tapCell(page, 2, 1)
  await expect(nodes(page)).toHaveCount(3)
  expect(await seen(page)).toMatchObject({ contexts: 0, tones: 0 })
  await soundKey(page).click()
  await page.reload()
  await expect(soundKey(page)).toHaveAttribute('aria-pressed', 'true')
  await openLevel(page, '2-1')
  await expect(page.getByTestId('tick')).toBeVisible()
  await expect(soundKey(page)).toHaveCount(0)
  await openSandbox(page)
  await expect(soundKey(page)).toHaveCount(0)
})

test('360px 폭에서도 재생 줄이 넘치지 않고 버튼마다 44px 다', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 720 })
  await openLevel(page, '1-1')
  await page.getByLabel('속도').selectOption('16')
  await scrub(page, 16)
  await expect(page.getByTestId('tick')).toHaveText('16')
  const row = soundKey(page).locator('xpath=..')
  const { spill, small, right } = await row.evaluate((el) => ({
    spill: el.scrollWidth - el.clientWidth,
    small: [...el.querySelectorAll('button')].filter((b) => b.offsetWidth < 44 || b.offsetHeight < 44).length,
    right: Math.max(...[...el.children].map((c) => c.getBoundingClientRect().right)),
  }))
  expect([spill, small]).toEqual([0, 0])
  expect(right).toBeLessThanOrEqual(360)
})

test('저장소를 쓸 수 없어도 그 창에서는 소리를 끄고 켠다', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError') } })
  })
  await page.goto('/#/level/1-1')
  await soundKey(page).click()
  await expect(soundKey(page)).toHaveAttribute('aria-pressed', 'false')
  await soundKey(page).click()
  await expect(soundKey(page)).toHaveAttribute('aria-pressed', 'true')
})

test('누르기 전에는 소리 장치를 만들지 않고, 한 틱 앞으로에서만 울리고 타임라인에서는 조용하다', async ({ page }) => {
  await openLevel(page, '1-1')
  expect((await seen(page)).contexts).toBe(0)
  await wireNodes(page, 'eye', 'lid')
  await expect.poll(async () => (await seen(page)).contexts).toBe(1)
  // 눈은 2틱에 발화한다
  await scrub(page, 0, 5)
  await scrub(page, 1)
  await expect(page.getByTestId('tick')).toHaveText('1')
  const quiet = (await seen(page)).tones
  await page.getByRole('button', { name: '한 틱 앞으로' }).click()
  await expect.poll(async () => (await seen(page)).tones).toBeGreaterThan(quiet)
  // 다음 틱에는 눈꺼풀이 감기는 소리가 난다
  const fired = (await seen(page)).tones
  await page.getByRole('button', { name: '한 틱 앞으로' }).click()
  await expect.poll(async () => (await seen(page)).tones).toBeGreaterThan(fired)
  const heard = (await seen(page)).tones
  await page.getByRole('button', { name: '한 틱 뒤로' }).click()
  await expect(page.getByTestId('tick')).toHaveText('2')
  expect((await seen(page)).tones).toBe(heard)
})

test('소리 장치가 없거나 만들 수 없어도 그대로 논다', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'AudioContext', { value: class { constructor() { throw new Error('막힘') } } })
  })
  await openLevel(page, '1-1')
  await tapCell(page, 2, 1)
  await dragCells(page, [0, 1], [2, 1])
  await page.getByRole('button', { name: '재생' }).click()
  await expect(wires(page)).toHaveCount(1)
})

test('쉬지 않고 놓고 잇고 지우고 되돌려도 수가 맞다', async ({ page }) => {
  await openLevel(page, '1-1')
  const undo = page.getByRole('button', { name: '실행 취소' })
  const redo = page.getByRole('button', { name: '다시 실행' })
  await page.getByRole('button', { name: '재생' }).click()
  for (let round = 0; round < 3; round++) {
    await pickTool(page, 'neuron')
    await tapCell(page, 2, 1)
    await dragCells(page, [0, 1], [2, 1])
    await dragCells(page, [2, 1], [4, 1])
    expect([await nodes(page).count(), await wires(page).count()]).toEqual([3, 2])
    await tapWire(page, 1)
    await expect(wires(page).nth(1)).toHaveAttribute('data-weight', '-1')
    await pickTool(page, 'erase')
    await tapCell(page, 2, 1)
    // 사라지는 그림은 진짜 부품으로 세지 않는다
    expect([await nodes(page).count(), await wires(page).count()]).toEqual([2, 0])
    await undo.click()
    expect([await nodes(page).count(), await wires(page).count()]).toEqual([3, 2])
    await redo.click()
    expect([await nodes(page).count(), await wires(page).count()]).toEqual([2, 0])
  }
  await undo.click()
  expect([await nodes(page).count(), await wires(page).count()]).toEqual([3, 2])
  // 다 멎으면 남은 그림도, 휘거나 덜 그어진 선도 없다
  await expect(page.getByTestId('leaving').locator('*')).toHaveCount(0)
  await page.getByRole('button', { name: '처음으로' }).click()
  await expect(page.locator('[data-wire-index] path[stroke-dasharray]')).toHaveCount(0)
  await expect(page.locator('[data-wire-index="0"] path').first()).toHaveAttribute('d', /^M[\d. -]+C[\d. -]+$/)
  await expect(page.locator('[data-node-id] > g[transform]')).toHaveCount(0)
})

test('1장에서는 부품이 튀고, 저장된 회로를 열 때는 튀지 않는다', async ({ page }) => {
  await openLevel(page, '1-1')
  await tapCell(page, 2, 1)
  await wireNodes(page, 'eye', 'lid')
  await expect(wires(page)).toHaveCount(1)
  expect((await seen(page)).animations).toBeGreaterThanOrEqual(2)
  expect(await watchPlay(page)).toEqual({ moved: true, bent: true, rings: true })
  await page.reload()
  await expect(nodes(page)).toHaveCount(3)
  await expect(wires(page)).toHaveCount(1)
  expect((await seen(page)).animations).toBe(0)
})

test('움직임 줄이기면 애니메이션이 없다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openLevel(page, '1-1')
  await tapCell(page, 2, 1)
  await wireNodes(page, 'eye', 'lid')
  await pickTool(page, 'erase')
  await tapCell(page, 2, 1)
  await expect(nodes(page)).toHaveCount(2)
  await expect(page.getByTestId('leaving')).toHaveCount(0)
  expect(await watchPlay(page)).toEqual({ moved: false, bent: false, rings: false })
  const { animations, tones } = await seen(page)
  expect(animations).toBe(0)
  // 소리는 그대로다
  expect(tones).toBeGreaterThan(0)
})

test('2장과 자유 편집에는 새 움직임과 소리가 없다', async ({ page }) => {
  await openLevel(page, '2-1')
  await wireNodes(page, 'eye', 'turn')
  await tapCell(page, 3, 0)
  await expect(wires(page)).toHaveCount(1)
  expect(await watchPlay(page)).toEqual({ moved: false, bent: false, rings: false })
  expect(await seen(page)).toEqual({ animations: 0, contexts: 0, tones: 0 })

  await openSandbox(page)
  await page.reload()
  await pickTool(page, 'tonic')
  await tapCell(page, 9, 6)
  await pickTool(page, 'output')
  await tapCell(page, 14, 6)
  await dragCells(page, [9, 6], [14, 6])
  await expect(wires(page)).toHaveCount(1)
  expect(await watchPlay(page)).toEqual({ moved: false, bent: false, rings: false })
  expect(await seen(page)).toEqual({ animations: 0, contexts: 0, tones: 0 })
})
