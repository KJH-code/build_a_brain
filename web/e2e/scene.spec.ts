import { type Page, expect, test } from '@playwright/test'
import {
  collectErrors, expectNoSideways, isTouch, openLevel, openSandbox, pickTool, scrub, tapCell, tapWire, verify, wireNodes,
} from './helpers.ts'

let errors: string[] = []
test.beforeEach(({ page }) => { errors = collectErrors(page) })
test.afterEach(async ({ page }) => {
  await expectNoSideways(page)
  expect(errors).toEqual([])
})

const button = (page: Page) => page.getByTestId('verify')
const scene = (page: Page) => page.getByTestId('scene')
const cleared = (page: Page) => page.getByTestId('cleared')
const reason = (page: Page) => page.getByTestId('reason')
const tick = (page: Page) => page.getByTestId('tick')
/** 두 번 누르기로 묶이지 않을 만큼 기다린다 */
const apart = (page: Page) => page.waitForTimeout(550)
const stopped = (page: Page) => expect(page.getByRole('button', { name: '재생' })).toBeVisible()

/** 뉴런 없이 바로 이은 1-1. 통과하는 회로다 */
async function openSolved(page: Page) {
  await openLevel(page, '1-1')
  await wireNodes(page, 'eye', 'lid')
}

test('해보기를 누르면 케이스를 차례로 보여준 뒤에 결과가 뜬다', async ({ page }) => {
  await openSolved(page)
  await expect(button(page)).toHaveText('해보기')
  await button(page).click()
  await expect(button(page)).toHaveText('건너뛰기')
  // 결과는 아직 말하지 않지만, 기록은 벌써 남았다
  await expect(cleared(page)).toHaveCount(0)
  await expect(page.locator('[data-verdict]')).toHaveCount(0)
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('reflex/v1')!).levels['1-1'].best)
  await expect.poll(saved).not.toBeNull()
  await expect(page.locator('[data-case-index="1"]')).toHaveAttribute('aria-pressed', 'true')
  await expect(cleared(page)).toBeVisible()
  await expect(page.getByRole('heading', { name: '눈을 지켰어요' })).toBeVisible()
  await expect(page.locator('[data-verdict="pass"]')).toHaveCount(2)
  await expect(button(page)).toHaveText('해보기')
  await stopped(page)
  await expect(page.getByRole('combobox', { name: '속도' })).toHaveValue('1')
})

test('건너뛰면 바로 결과다. 다시 눌러 다시 볼 수 있다', async ({ page }) => {
  await openSolved(page)
  await button(page).click()
  await apart(page)
  await button(page).click()
  await expect(cleared(page)).toBeVisible()
  await stopped(page)
  await apart(page)
  await cleared(page).getByRole('button', { name: '닫기' }).click()
  await button(page).click()
  await expect(cleared(page)).toHaveCount(0)
  await expect(button(page)).toHaveText('건너뛰기')
  await expect(cleared(page)).toBeVisible()
})

test('버튼을 이어서 여러 번 눌러도 끝난 뒤에는 결과 하나만 있다', async ({ page }) => {
  await openSolved(page)
  for (let i = 0; i < 7; i++) await button(page).evaluate((el: HTMLElement) => el.click())
  await expect(cleared(page)).toBeVisible()
  await expect(cleared(page)).toHaveCount(1)
  await stopped(page)
})

test('두 번 누르기로는 건너뛰지 않는다', async ({ page }) => {
  test.skip(isTouch(), '마우스로 누를 때만 본다')
  await openSolved(page)
  await button(page).dblclick()
  await expect(button(page)).toHaveText('건너뛰기')
})

test('건너뛰기를 두 번 눌러도 결과가 남는다. 다시 시작하지 않는다', async ({ page }) => {
  await openSolved(page)
  await button(page).click()
  await apart(page)
  await button(page).dblclick()
  await expect(cleared(page)).toBeVisible()
  await expect(button(page)).toHaveText('해보기')
  await stopped(page)
})

test('실패한 공연을 두 번 눌러 건너뛰어도, 밀려온 다른 버튼이 눌리지 않는다', async ({ page }) => {
  await openLevel(page, '1-1')
  await button(page).click()
  await apart(page)
  const { x, y, width, height } = (await button(page).boundingBox())!
  // 늘 첫 번째 누름이라고 알리는 화면처럼 같은 자리를 따로따로 누른다
  for (let i = 0; i < 4; i++) {
    if (isTouch()) await page.touchscreen.tap(x + width / 2, y + height / 2)
    else await page.mouse.click(x + width / 2, y + height / 2)
    await page.waitForTimeout(80)
  }
  await expect(reason(page)).toBeVisible()
  await expect(tick(page)).toHaveText('16')
  await stopped(page)
  await expect(page.locator('[data-tool="neuron"]')).toHaveAttribute('aria-pressed', 'true')
  // 잠시 뒤에는 다시 볼 수 있다
  await apart(page)
  await button(page).click()
  await expect(button(page)).toHaveText('건너뛰기')
})

test('쉬지 않고 이어 눌러도 건너뛰어지고 결과가 남는다', async ({ page }) => {
  test.skip(isTouch(), '마우스로 누를 때만 본다')
  await openSolved(page)
  const { x, y, width, height } = (await button(page).boundingBox())!
  await page.mouse.move(x + width / 2, y + height / 2)
  for (let i = 1; i <= 6; i++) {
    await page.mouse.down({ clickCount: i })
    await page.mouse.up({ clickCount: i })
    await page.waitForTimeout(200)
  }
  await expect(cleared(page)).toBeVisible()
  await stopped(page)
})

test('엔터를 누르고 있어도 한 번만 시작한다', async ({ page }) => {
  await openSolved(page)
  await button(page).focus()
  for (let i = 0; i < 4; i++) await page.keyboard.down('Enter')
  await expect(button(page)).toHaveText('건너뛰기')
  await page.keyboard.up('Enter')
  await apart(page)
  await page.keyboard.press('Enter')
  await expect(cleared(page)).toBeVisible()
})

test('공연 중에는 속도 칸이 지금 속도를 보이고, 바꾸면 그대로 따른다', async ({ page }) => {
  await openLevel(page, '1-3')
  const speed = page.getByRole('combobox', { name: '속도' })
  await expect(speed).toHaveValue('1')
  await button(page).click()
  await expect(speed).toHaveValue('2')
  await speed.selectOption('1')
  await expect(speed).toHaveValue('1')
  await expect(button(page)).toHaveText('건너뛰기')
  await apart(page)
  await button(page).click()
  await expect(speed).toHaveValue('1')
})

test('공연 중에 회로를 고치면 멈추고 결과가 없다', async ({ page }) => {
  await openLevel(page, '1-3')
  await pickTool(page, 'seed')
  await tapCell(page, 1, 1)
  await tapCell(page, 1, 1)
  await page.getByRole('button', { name: '자기 고리' }).click()
  await wireNodes(page, 2, 'beat')
  await button(page).click()
  await expect(tick(page)).toHaveText(/^\d/)
  await tapWire(page, 1)
  await expect(button(page)).toHaveText('해보기')
  await stopped(page)
  const at = await tick(page).textContent()
  // 공연이 남아 있었다면 이 사이에 커서가 움직이거나 결과가 뜬다
  await page.waitForTimeout(800)
  await expect(tick(page)).toHaveText(at!)
  await expect(cleared(page)).toHaveCount(0)
  await expect(reason(page)).toHaveCount(0)
  await expect(page.locator('[data-verdict]')).toHaveCount(0)
  // 되돌려도 공연이 저절로 다시 시작되지 않는다
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(button(page)).toHaveText('해보기')
  await stopped(page)
})

for (const [name, touch] of [
  ['타임라인을 만지면', (page: Page) => scrub(page, 12)],
  ['재생 버튼을 누르면', (page: Page) => page.getByRole('button', { name: '정지' }).click()],
  ['케이스를 누르면', (page: Page) => page.locator('[data-case-index="0"]').click()],
] as const) {
  test(`공연 중에 ${name} 공연이 끝나고 결과가 보인다`, async ({ page }) => {
    await openLevel(page, '1-1')
    await button(page).click()
    await expect(tick(page)).toHaveText(/^\d/)
    await touch(page)
    await expect(button(page)).toHaveText('해보기')
    await expect(reason(page)).toBeVisible()
    await stopped(page)
    // 끝까지 가서 끝난 것이 아니다
    await expect(tick(page)).not.toHaveText('16')
  })
}

test('공연 중에 레벨을 떠나도 탈이 없다', async ({ page }) => {
  await openSolved(page)
  await button(page).click()
  await page.getByRole('button', { name: '목록' }).click()
  await expect(scene(page)).toHaveCount(0)
  await page.waitForTimeout(500)
  await openLevel(page, '1-2')
  await expect(button(page)).toHaveText('해보기')
  await expect(tick(page)).toHaveText('시작')
})

test('실패하면 나쁜 결말에서 멈추고, 버튼은 예시와 달라지는 틱으로 간다', async ({ page }) => {
  await openLevel(page, '1-1')
  await button(page).click()
  await expect(reason(page)).toHaveCount(0)
  await expect(reason(page)).toHaveText('눈을 감지 못해 먼지가 눈에 들어갔어요. 빈 칸을 눌러 뉴런을 놓으세요. 눈꺼풀에 1번 와야 하는데 한 번도 오지 않았어요')
  await expect(tick(page)).toHaveText('16')
  await stopped(page)
  await expect(scene(page)).toHaveAttribute('aria-label', /눈물이 맺혔어요/)
  await expect(page.locator('[data-case-index="0"]')).toHaveAttribute('data-verdict', 'fail')
  await apart(page)
  await page.getByRole('button', { name: '4틱으로 가기' }).click()
  await expect(tick(page)).toHaveText('4')
})

test('실패한 공연을 건너뛰어도 나쁜 결말에 선다', async ({ page }) => {
  await openLevel(page, '1-2')
  await wireNodes(page, 'skin', 'hand')
  await verify(page)
  await expect(reason(page)).toContainText('모기가 눈치채고 달아났어요')
  await expect(tick(page)).toHaveText('3')
  await stopped(page)
})

test('움직임 줄이기에서도 끝까지 가고, 자세는 틱마다 한 번만 바뀐다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openSolved(page)
  await page.evaluate(() => {
    const w = window as unknown as { poses: Record<string, Set<string>> }
    w.poses = {}
    const look = () => {
      const at = document.querySelector('[data-testid="tick"]')!.textContent!
      const lid = document.querySelector('[data-part="upper"]')!.getAttribute('d')!
      const dust = document.querySelector('[data-part="dust"]')!.getAttribute('transform')!
      const last = document.querySelector('[data-case-index="1"]')!.getAttribute('aria-pressed') === 'true'
      if (!last) (w.poses[at] ??= new Set()).add(lid + dust)
      requestAnimationFrame(look)
    }
    look()
  })
  await button(page).click()
  await expect(cleared(page)).toBeVisible()
  const poses = await page.evaluate(() => (
    Object.entries((window as unknown as { poses: Record<string, Set<string>> }).poses).map(([t, set]) => [t, set.size])
  ))
  expect(poses.length).toBeGreaterThan(4)
  expect(poses.filter(([, size]) => size !== 1)).toEqual([])
})

test('공연하지 않고 재생만 해도 몸이 따라 움직인다', async ({ page }) => {
  await openSolved(page)
  const lid = () => page.locator('[data-part="upper"]').getAttribute('d')
  const open = await lid()
  await scrub(page, 3)
  expect(await lid()).not.toBe(open)
  await expect(scene(page)).toHaveAttribute('aria-label', '눈꺼풀이 감겼어요')
  await scrub(page, 6)
  expect(await lid()).toBe(open)
  await scrub(page, 3)
  expect(await lid()).not.toBe(open)
})

for (const id of ['1-1', '1-2', '1-3']) {
  test(`${id}: 장면과 판과 버튼이 한 화면에 있다`, async ({ page }) => {
    await openLevel(page, id)
    const room = page.viewportSize()!.height
    const inView = async () => {
      await expect(scene(page)).toBeInViewport({ ratio: 0.99 })
      await expect(button(page)).toBeInViewport({ ratio: 0.99 })
      expect((await page.getByTestId('board').boundingBox())!.height).toBeGreaterThanOrEqual(room * 0.4)
    }
    await inView()
    // 이유가 떠도 그대로다
    await verify(page)
    await expect(reason(page)).toBeVisible()
    await inView()
  })
}

test('자유 편집에는 장면도, 공연을 위한 속도도 없다', async ({ page }) => {
  await openSandbox(page)
  await expect(page.getByTestId('board')).toBeVisible()
  await expect(scene(page)).toHaveCount(0)
  await expect(page.getByRole('combobox', { name: '속도' }).locator('option')).toHaveText(['1배', '2배', '4배', '16배'])
})
