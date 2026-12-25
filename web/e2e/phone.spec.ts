import { type Page, expect, test } from '@playwright/test'
import { encodeCircuit } from '../src/core/codec.ts'
import { findLevel } from '../src/levels/index.ts'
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

/** 가운데를 눌러도 다른 것이 눌리는 부품 */
const covered = (page: Page) => page.locator('[data-node-id]').evaluateAll((nodes) => nodes.filter((node) => {
  const { x, y, width, height } = node.getBoundingClientRect()
  return !document.elementFromPoint(x + width / 2, y + height / 2)?.closest('[data-testid="board"]')
}).map((node) => node.getAttribute('data-cell')))

test.beforeEach(() => { test.skip(test.info().project.name !== 'phone', '폰 화면') })

for (const [width, height] of SIZES) {
  test(`${width}x${height}: 내리지 않아도 판과 모든 도구와 실행 버튼에 손이 닿는다`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    for (const id of ['1-1', '1-2', '2-2', '3-2', '4-4', '4-6', '5-1', '5-4', '5-5']) {
      await openLevel(page, id)
      for (const part of parts(page)) await expect(part).toBeInViewport({ ratio: 0.99 })
      expect(await bottom(page, /^해보기$/)).toBeLessThanOrEqual(height)
      // 자리만 맞고 판이 위를 덮고 있을 수도 있다
      await page.getByTestId('verify').click({ trial: true, timeout: 3000 })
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

  test(`${width}x${height}: 공유받은 회로를 열어도 실행 버튼까지 보인다`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const level = findLevel('4-6')!
    await page.goto(`/#/level/4-6/s/${encodeCircuit(level.reference)}`)
    await expect(page.locator('[data-wire-index]')).toHaveCount(level.reference.wires.length)
    expect(await bottom(page, /^해보기$/)).toBeLessThanOrEqual(height)
    await verify(page)
    await expect(page.getByTestId('cleared')).toBeVisible()
    // 아래의 타임라인과 케이스까지 내려갈 수 있다
    await page.getByRole('button', { name: '닫기' }).click()
    await page.locator('[data-case-index]').last().scrollIntoViewIfNeeded()
    await expect(page.locator('[data-case-index]').last()).toBeInViewport({ ratio: 0.99 })
  })

  test(`${width}x${height}: 실패한 이유가 길어도 부품을 덮지 않고, 닫으면 확대 버튼이 돌아온다`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const level = findLevel('4-6')!
    // 이유가 가장 긴 레벨. 선이 하나 모자란 회로다
    const wires = level.reference.wires.slice(1)
    await page.goto(`/#/level/4-6/s/${encodeCircuit({ ...level.reference, wires })}`)
    await expect(page.locator('[data-wire-index]')).toHaveCount(wires.length)
    await verify(page)
    const reason = page.getByTestId('reason')
    await expect(reason).toBeVisible()
    expect(await covered(page)).toEqual([])
    const shut = (await reason.boundingBox())!.height
    await reason.click()
    expect((await reason.boundingBox())!.height).toBeGreaterThanOrEqual(shut)
    await page.getByRole('button', { name: '이유 닫기' }).click()
    await expect(reason).toHaveCount(0)
    await page.getByRole('button', { name: '판 전체 보기' }).click({ trial: true })
  })

  test(`${width}x${height}: 공유받은 판도, 저장이 막혔을 때의 판도 쓸 만한 크기다`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const size = async () => (await page.getByTestId('board').boundingBox())!.height
    for (const id of ['4-6', '5-5']) {
      await page.goto(`/#/level/${id}/s/${encodeCircuit(findLevel(id)!.reference)}`)
      await expect(page.getByTestId('verify')).toBeVisible()
      expect(await size(), id).toBeGreaterThanOrEqual(90)
    }
    const level = findLevel('1-1')!
    await page.goto(`/#/sandbox/s/${encodeCircuit(level.reference)}`)
    await expect(page.getByRole('heading', { name: '자유 편집' })).toBeVisible()
    expect(await size()).toBeGreaterThanOrEqual(height > 700 ? 300 : 90)

    await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error('막힘') } })
    await page.goto('about:blank')
    await page.goto('/#/level/1-1')
    await expect(page.getByText('지금은 저장할 수 없어요')).toBeVisible()
    expect(await bottom(page, /^해보기$/)).toBeLessThanOrEqual(height)
    await page.getByTestId('verify').click({ trial: true, timeout: 3000 })
  })
}

test('첫 레벨에서 실패해도 다음에 할 일이 보인다', async ({ page }) => {
  await openLevel(page, '1-1')
  await verify(page)
  await expect(page.getByTestId('reason')).toContainText('빈 칸을 눌러 뉴런을 놓으세요')
  await page.getByRole('button', { name: '이유 닫기' }).click()
  await expect(page.getByTestId('guide')).toBeVisible()
})
