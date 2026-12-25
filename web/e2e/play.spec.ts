import { type Page, expect, test } from '@playwright/test'
import { encodeCircuit } from '../src/core/codec.ts'
import { findLevel } from '../src/levels/index.ts'
import {
  cellPoint, collectErrors, dragCells, dragThrough, expectNoSideways, isTouch, openLevel, openSandbox, pickTool, pinch,
  press, scrub, tapCell, tapWire, verify, wireNodes,
} from './helpers.ts'

let errors: string[] = []
test.beforeEach(({ page }) => { errors = collectErrors(page) })
test.afterEach(async ({ page }) => {
  await expectNoSideways(page)
  expect(errors).toEqual([])
})

test('1-1: 안내를 따라 놓고 잇고 검증해 통과한다', async ({ page }) => {
  await openLevel(page, '1-1')
  const guide = page.getByTestId('guide')
  await expect(guide).toContainText('빈 칸을 눌러')
  await tapCell(page, 2, 1)
  await expect(guide).toContainText('눈을 누른 채')
  await dragCells(page, [0, 1], [2, 1])
  await expect(guide).toContainText('뉴런을 누른 채')
  await dragCells(page, [2, 1], [4, 1])
  await expect(guide).toContainText('해보기')
  await verify(page)
  await expect(page.getByTestId('cleared')).toBeVisible()
  await expect(page.locator('[data-verdict="pass"]')).toHaveCount(2)
  await page.getByRole('button', { name: '다음 레벨' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('전도 지연')
})

test('2-3: 자기 고리와 억제선까지 만들어 통과한다', async ({ page }) => {
  await openLevel(page, '2-3')
  await tapCell(page, 4, 2)
  await pickTool(page, 'seed')
  await tapCell(page, 2, 4)
  await tapCell(page, 2, 4)
  await page.getByRole('button', { name: '자기 고리' }).click()
  await dragCells(page, [0, 1], [4, 2])
  await dragCells(page, [0, 3], [4, 2])
  await dragCells(page, [2, 4], [4, 2])
  await dragCells(page, [4, 2], [6, 2])
  await expect(page.locator('[data-wire-index]')).toHaveCount(5)
  await tapWire(page, 3)
  await expect(page.locator('[data-wire-index="3"]')).toHaveAttribute('data-weight', '-1')
  await verify(page)
  await expect(page.getByTestId('cleared')).toBeVisible()
})

test('틀린 회로는 이유를 보여주고, 고치면 판정이 사라진다', async ({ page }) => {
  await openLevel(page, '1-2')
  await wireNodes(page, 'skin', 'hand')
  await verify(page)
  await expect(page.getByTestId('reason')).toContainText('손에 8틱보다 빠른 3틱에 도착했어요')
  await expect(page.locator('[data-verdict="fail"]')).toHaveCount(1)
  await tapWire(page, 0)
  await expect(page.getByTestId('reason')).toHaveCount(0)
  await expect(page.locator('[data-verdict]')).toHaveCount(0)
})

test('실행 취소와 다시 실행, 처음부터', async ({ page }) => {
  await openLevel(page, '1-1')
  const nodes = page.locator('[data-node-id]')
  const wires = page.locator('[data-wire-index]')
  await tapCell(page, 2, 1)
  await dragCells(page, [0, 1], [2, 1])
  await expect(wires).toHaveCount(1)
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(wires).toHaveCount(0)
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(nodes).toHaveCount(2)
  await page.getByRole('button', { name: '다시 실행' }).click()
  await page.getByRole('button', { name: '다시 실행' }).click()
  await expect(wires).toHaveCount(1)
  await page.getByRole('button', { name: '처음부터' }).click()
  await expect(nodes).toHaveCount(2)
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(nodes).toHaveCount(3)
  await expect(wires).toHaveCount(1)
})

test('타임라인을 끌면 그 틱으로 간다', async ({ page }) => {
  await openLevel(page, '1-1')
  await wireNodes(page, 'eye', 'lid')
  const tick = page.getByTestId('tick')
  await expect(tick).toHaveText('시작')
  await scrub(page, 0, 3)
  await expect(tick).toHaveText('3')
  await expect(page.locator('[data-live-id="2"]')).toHaveAttribute('data-fired', 'true')
  await scrub(page, 3, 12)
  await expect(tick).toHaveText('12')
  await page.getByRole('button', { name: '한 틱 뒤로' }).click()
  await expect(tick).toHaveText('11')
  await page.getByRole('button', { name: '재생' }).click()
  await expect(tick).toHaveText('16')
  await expect(page.getByRole('button', { name: '재생' })).toBeVisible()
})

test('자유 편집기: 입력을 쏘면 출력이 센다', async ({ page }) => {
  await openSandbox(page)
  await pickTool(page, 'input')
  await tapCell(page, 9, 6)
  await pickTool(page, 'output')
  await tapCell(page, 14, 6)
  await dragCells(page, [9, 6], [14, 6])
  await expect(page.locator('[data-wire-index]')).toHaveCount(1)
  const count = page.locator('[data-count]')
  await expect(count).toHaveText('0')

  // 멈춰 있으면 고르고, 조작줄의 발사로 넣는다
  await tapCell(page, 9, 6)
  await page.getByRole('button', { name: '다음 틱에 발사' }).click()
  await page.getByRole('button', { name: '한 틱 앞으로' }).click()
  await page.getByRole('button', { name: '한 틱 앞으로' }).click()
  await expect(count).toHaveText('1')

  // 재생 중에는 누르면 바로 쏜다
  await page.getByRole('button', { name: '재생' }).click()
  await tapCell(page, 9, 6)
  await expect(count).toHaveText('2')
  await page.getByRole('button', { name: '정지' }).click()
})

test('이을 수 없으면 이유를 말한다', async ({ page }) => {
  await openLevel(page, '2-1')
  const notice = page.getByTestId('notice')
  await wireNodes(page, 'eye', 'ear')
  await expect(notice).toHaveText('귀에는 선이 들어갈 수 없어요')
  await wireNodes(page, 'turn', 'eye')
  await expect(notice).toHaveText('고개에서는 선이 나갈 수 없어요')
  await wireNodes(page, 'eye', 'turn')
  await wireNodes(page, 'eye', 'turn')
  await expect(notice).toHaveText('이미 이어져 있어요')
})

test('확대하고 옮긴 뒤에도 놓기와 잇기가 정확하다', async ({ page }) => {
  await openLevel(page, '2-3')
  const board = (await page.getByTestId('board').boundingBox())!
  const middle = { x: board.x + board.width / 2, y: board.y + board.height / 2 }
  const before = (await page.getByTestId('plate').boundingBox())!.width
  if (isTouch()) {
    await pinch(page, middle, 80, 150)
  } else {
    await page.mouse.move(middle.x, middle.y)
    for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -120)
  }
  await expect.poll(async () => (await page.getByTestId('plate').boundingBox())!.width).toBeGreaterThan(before * 1.4)
  const placed = page.locator('[data-kind="neuron"]')
  // 부품 도구로 빈 곳을 끌면 판이 움직인다
  const from = await cellPoint(page, 3, 1.5)
  await dragThrough(page, [from, { x: from.x + 40, y: from.y + 25 }])
  await expect(placed).toHaveCount(0)
  await tapCell(page, 2, 2)
  await tapCell(page, 4, 2)
  await dragCells(page, [2, 2], [4, 2])
  await expect(placed).toHaveCount(2)
  await expect(page.locator('[data-cell="2,2"]')).toHaveCount(1)
  await expect(page.locator('[data-cell="4,2"]')).toHaveCount(1)
  await expect(page.locator('[data-wire-index]')).toHaveAttribute('data-from', '4.out')
  await expect(page.locator('[data-wire-index]')).toHaveAttribute('data-to', '5.in')
})

test('기억은 가까운 단자로 이어지고, 복사한 것을 붙인다', async ({ page }) => {
  await openSandbox(page)
  for (const _ of [1, 2, 3]) await page.getByRole('button', { name: '확대', exact: true }).click()
  await pickTool(page, 'memory')
  await tapCell(page, 11, 6)
  // 뺐다(오른쪽 위)에서 나갔다가 빼기(왼쪽 아래)로 돌아온다
  await dragThrough(page, [
    await cellPoint(page, 12.2, 6), await cellPoint(page, 11.5, 4.9), await cellPoint(page, 10, 5.4),
    await cellPoint(page, 10.8, 7),
  ])
  await expect(page.locator('[data-wire-index="0"]')).toHaveAttribute('data-from', '1.some')
  await expect(page.locator('[data-wire-index="0"]')).toHaveAttribute('data-to', '1.take')
  await pickTool(page, 'select')
  await press(page, await cellPoint(page, 11.5, 6.5))
  await page.getByRole('button', { name: '복사' }).click()
  await page.getByRole('button', { name: '붙여넣기' }).click()
  await expect(page.locator('[data-kind="memory"]')).toHaveCount(2)
  await expect(page.locator('[data-wire-index]')).toHaveCount(2)
})

test('문질러 지우고, 옮기기 버튼으로 옮긴다', async ({ page }) => {
  await openLevel(page, '2-3')
  const neurons = page.locator('[data-kind="neuron"]')
  for (const x of [2, 3, 4]) await tapCell(page, x, 2)
  await tapCell(page, 3, 2)
  await page.getByRole('button', { name: '옮기기' }).click()
  await tapCell(page, 3, 3)
  await expect(page.locator('[data-cell="3,3"]')).toHaveCount(1)
  await page.getByRole('button', { name: '고르기 풀기' }).click()
  await pickTool(page, 'erase')
  await dragCells(page, [1, 2], [5, 2])
  await expect(neurons).toHaveCount(1)
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(neurons).toHaveCount(3)
})

test('복사한 것을 다른 레벨에 붙인다. 쓸 수 없는 부품은 이유를 말한다', async ({ page }) => {
  await openLevel(page, '3-2')
  await pickTool(page, 'delay')
  await tapCell(page, 2, 1)
  await tapCell(page, 2, 1)
  await page.getByRole('button', { name: '복사' }).click()
  await page.evaluate(() => { window.location.hash = '#/level/1-1' })
  await expect(page.getByRole('heading', { level: 1 })).toContainText('첫 신호')
  await page.getByRole('button', { name: '붙여넣기' }).click()
  await expect(page.getByTestId('notice')).toHaveText('여기서는 지연선을 쓸 수 없어요')
  await page.evaluate(() => { window.location.hash = '#/level/3-2' })
  await expect(page.getByRole('heading', { level: 1 })).toContainText('한 번만')
  // 저장된 회로가 그대로 있고, 거기에 하나가 더 붙는다
  await expect(page.locator('[data-kind="delay"]')).toHaveCount(1)
  await page.getByRole('button', { name: '붙여넣기' }).click()
  await expect(page.locator('[data-kind="delay"]')).toHaveCount(2)
})

test('키보드: 재생, 한 틱, 복사와 붙이기, 지우기, 되돌리기', async ({ page }) => {
  test.skip(isTouch(), '키보드가 있는 화면에서만 본다')
  await openLevel(page, '1-1')
  const neurons = page.locator('[data-kind="neuron"]')
  await tapCell(page, 2, 1)
  await tapCell(page, 2, 1)
  await page.keyboard.press('Control+c')
  await page.keyboard.press('Control+v')
  await expect(neurons).toHaveCount(2)
  await page.keyboard.press('Delete')
  await expect(neurons).toHaveCount(1)
  await page.keyboard.press('Control+z')
  await expect(neurons).toHaveCount(2)
  await page.keyboard.press('Control+Shift+z')
  await expect(neurons).toHaveCount(1)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByTestId('tick')).toHaveText('0')
  // 마우스로 누른 버튼에 초점이 남아 있어도 스페이스는 재생이다
  await pickTool(page, 'select')
  await page.keyboard.press(' ')
  await expect(page.getByRole('button', { name: '정지' })).toBeVisible()
  await page.keyboard.press(' ')
  await expect(page.getByRole('button', { name: '재생' })).toBeVisible()
})

test('데스크톱은 스크롤 없이, 좁은 화면은 판이 40% 이상 보인다', async ({ page }) => {
  await openLevel(page, '2-3')
  const { tall, room } = await page.evaluate(() => ({
    tall: document.documentElement.scrollHeight, room: document.documentElement.clientHeight,
  }))
  if (!isTouch()) expect(tall).toBeLessThanOrEqual(room)
  const board = (await page.getByTestId('board').boundingBox())!
  expect(board.height).toBeGreaterThanOrEqual(room * 0.4)
})

test('공유하지 못하면 그렇다고 말한다', async ({ page }) => {
  await openLevel(page, '1-1')
  await page.getByRole('button', { name: '공유' }).click()
  await expect(page.getByTestId('notice')).toHaveText('복사하지 못했어요')
})

test('움직임 줄이기면 신호가 선 위에서 이동하지 않는다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openLevel(page, '1-1')
  await wireNodes(page, 'eye', 'lid')
  // 눈이 발화한 2틱 동안 점이 놓인 자리를 프레임마다 모은다
  await page.getByRole('button', { name: '재생' }).click()
  const spots = await page.evaluate(() => new Promise<string[]>((done) => {
    const seen = new Set<string>()
    const look = () => {
      const tick = Number(document.querySelector('[data-testid="tick"]')!.textContent)
      const dot = document.querySelector('[data-testid="spikes"] circle')
      if (tick === 2 && dot) seen.add(dot.getAttribute('transform')!)
      if (tick > 2) done([...seen])
      else requestAnimationFrame(look)
    }
    look()
  }))
  expect(spots).toHaveLength(1)
})

test('통과하면 기록이 남고, 다시 열어도 회로가 그대로다', async ({ page }) => {
  await openLevel(page, '1-1')
  await wireNodes(page, 'eye', 'lid')
  await verify(page)
  await expect(page.getByTestId('cleared').getByRole('row', { name: /최고 기록/ })).toHaveText('최고 기록01')
  await page.reload()
  await expect(page.locator('[data-wire-index]')).toHaveCount(1)
})

test('공유받은 회로를 열어도 넘치지 않고, 바로 검증할 수 있다', async ({ page }) => {
  const code = 'r1.I-1-0-1-0-657965_O-2-4-1-0-6c6964_n-3-2-1-0.1-3-0_3-2-0.4'
  await page.goto(`/#/level/1-1/s/${code}`)
  await expect(page.locator('[data-wire-index]')).toHaveCount(2)
  if (!isTouch()) await expect(page.getByTestId('timeline')).toBeInViewport({ ratio: 0.99 })
  await verify(page)
  await expect(page.getByTestId('cleared')).toBeVisible()
})

const SOLVED_1_1 = 'r1.I-1-0-1-0-657965_O-2-4-1-0-6c6964_n-3-2-1-0.1-3-0_3-2-0.4'
/** 공유받은 1-1 에서 뉴런을 고르고, 내 회로가 있어 되묻는 창까지 연다 */
async function openAskDialog(page: Page) {
  await openLevel(page, '1-1')
  await wireNodes(page, 'eye', 'lid')
  await page.evaluate((code) => { window.location.hash = `#/level/1-1/s/${code}` }, SOLVED_1_1)
  await expect(page.locator('[data-kind="neuron"]')).toHaveCount(1)
  await tapCell(page, 2, 1)
  await expect(page.getByTestId('node-bar')).toBeVisible()
  await page.getByRole('button', { name: '내 회로로 가져오기' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
}

test('창이 떠 있으면 단축키가 뒤의 판에 닿지 않고, Esc 는 창만 닫는다', async ({ page }) => {
  await openAskDialog(page)
  const dialog = page.getByRole('dialog')
  const inDialog = () => page.evaluate(() => document.activeElement?.closest('dialog') !== null)
  expect(await inDialog()).toBe(true)
  for (const key of ['Delete', 'Backspace', 'ArrowRight', 'Control+c', 'Control+v', 'Control+z']) await page.keyboard.press(key)
  await expect(page.locator('[data-kind="neuron"]')).toHaveCount(1)
  await expect(page.locator('[data-wire-index]')).toHaveCount(2)
  await expect(page.getByTestId('tick')).toHaveText('시작')
  await dialog.getByRole('heading').click()
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(page.getByTestId('node-bar')).toBeVisible()
  await expect(page.locator('[data-kind="neuron"]')).toHaveCount(1)
})

test('링크를 직접 복사하는 창에서도 주소에 초점이 있고 판은 그대로다', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('막힘')) } })
  })
  await openLevel(page, '1-1')
  await tapCell(page, 2, 1)
  await tapCell(page, 2, 1)
  await page.getByRole('button', { name: '공유' }).click()
  const field = page.getByRole('textbox', { name: '공유 링크' })
  await expect(field).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('dialog').getByRole('button', { name: '닫기' })).toBeFocused()
  await page.keyboard.press('Delete')
  await page.keyboard.press('Control+z')
  await expect(page.locator('[data-kind="neuron"]')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByTestId('node-bar')).toBeVisible()
})

test('선을 누른 채 되돌려도 오류가 없고, 뗀 뒤에 바로 다시 편집된다', async ({ page }) => {
  test.skip(isTouch(), '키보드가 있는 화면에서만 본다')
  await openLevel(page, '2-1')
  await wireNodes(page, 'eye', 'turn')
  const middle = await page.locator('[data-wire-index="0"] path').first().evaluate((el) => {
    const path = el as SVGPathElement
    const p = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM()!)
    return { x: p.x, y: p.y }
  })
  await page.mouse.move(middle.x, middle.y)
  await page.mouse.down()
  await page.keyboard.press('Control+z')
  await page.mouse.up()
  await expect(page.locator('[data-wire-index]')).toHaveCount(0)
  await tapCell(page, 3, 0)
  await expect(page.locator('[data-kind="neuron"]')).toHaveCount(1)
})

test('실패하면 예시와 처음 달라지는 틱에 세우고 표시한다', async ({ page }) => {
  // 5-3 참조 해답에서 copy 의 자기 되먹임만 뺀 회로. 두 번째로 꺼낼 때 틀린다
  const { reference } = findLevel('5-3')!
  const copy = reference.nodes.filter((n) => n.kind === 'memory')[1]
  const wires = reference.wires.filter((w) => w.src !== copy.id || w.dst !== copy.id)
  await page.addInitScript((circuit) => {
    const levels = { '5-2': { circuit: null, best: null, cleared: true }, '5-3': { circuit, best: null, cleared: true } }
    localStorage.setItem('reflex/v1', JSON.stringify({ v: 1, levels, sandbox: null }))
  }, encodeCircuit({ ...reference, wires }))
  await openLevel(page, '5-3')
  await verify(page)

  const tick = page.getByTestId('tick')
  const mark = page.getByTestId('mismatch')
  await expect(page.locator('[data-case-index="1"]')).toHaveAttribute('data-verdict', 'fail')
  await expect(page.locator('[data-case-index="1"]')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('reason')).toContainText('두 번째 접시를 다 채우지 못하고 멈췄어요')
  // 장면은 더 기다려 본 나쁜 결말에서 멈추고, 표시는 예시와 처음 달라지는 틱에 있다
  await expect(tick).toHaveText('165')
  await expect(page.getByRole('button', { name: '재생' })).toBeVisible()
  await expect(mark).toHaveAttribute('data-tick', '160')
  await mark.scrollIntoViewIfNeeded()
  await expect(mark).toBeInViewport()

  // 이유가 길어도 판은 화면의 40% 이상이다
  const room = page.viewportSize()!.height
  expect((await page.getByTestId('board').boundingBox())!.height).toBeGreaterThanOrEqual(room * 0.4)
  const go = page.getByRole('button', { name: '160틱으로 가기' })
  expect((await go.boundingBox())!.height).toBeGreaterThanOrEqual(44)

  await page.getByRole('button', { name: '처음으로' }).click()
  await expect(tick).toHaveText('시작')
  await go.click()
  await expect(tick).toHaveText('160')
  await page.getByRole('button', { name: '재생' }).click()
  await expect(tick).toHaveText('162')

  // 통과한 케이스에는 없고, 실패한 케이스로 돌아오면 다시 그 틱이다
  await page.locator('[data-verdict="pass"]').first().click()
  await expect(mark).toHaveCount(0)
  await expect(page.getByTestId('reason')).toHaveCount(0)
  await page.locator('[data-case-index="1"]').click()
  await expect(tick).toHaveText('160')

  // 회로를 고치면 판정과 함께 사라진다
  await page.getByTestId('board').scrollIntoViewIfNeeded()
  await tapCell(page, 0, 0)
  await expect(page.getByTestId('reason')).toHaveCount(0)
  await expect(mark).toHaveCount(0)
  await expect(go).toHaveCount(0)
})

test('타임라인을 끄는 동안에는 가운데로 건너뛰지 않는다', async ({ page }) => {
  test.skip(isTouch(), '마우스로 끄는 넓은 화면에서 본다')
  await openLevel(page, '5-5')
  const track = page.getByTestId('timeline')
  const view = (await track.locator('xpath=..').boundingBox())!
  const y = view.y + view.height / 2
  const tick = async () => Number(await page.getByTestId('tick').textContent())
  const right = view.x + view.width
  await page.mouse.move(right - 200, y)
  await page.mouse.down()
  await page.mouse.move(right - 60, y)
  let before = await tick()
  // 보이는 범위를 조금 넘겨 끌면 넘긴 만큼씩만 따라간다
  for (const over of [15, 16, 17]) {
    await page.mouse.move(right + over, y)
    const now = await tick()
    expect(now).toBeGreaterThan(before)
    expect(now - before).toBeLessThanOrEqual(15)
    before = now
  }
  await page.mouse.up()

  // 버튼으로 보이지 않는 틱에 건너뛰면 그 틱이 보인다
  await page.getByRole('button', { name: '처음으로' }).click()
  await expect.poll(() => track.locator('xpath=..').evaluate((el) => el.scrollLeft)).toBe(0)
})

test('창을 포인터로 닫으면 스페이스가 재생이고, 키보드로 닫으면 연 버튼으로 돌아간다', async ({ page }) => {
  await openAskDialog(page)
  const dialog = page.getByRole('dialog')
  const opener = page.getByRole('button', { name: '내 회로로 가져오기' })
  await dialog.getByRole('button', { name: '그대로 두기' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(opener).not.toBeFocused()
  await page.keyboard.press(' ')
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: '정지' })).toBeVisible()

  for (const close of [
    () => page.keyboard.press('Escape'),
    async () => {
      // 창 안을 눌러 본 뒤에 키보드로 닫아도 같다
      await dialog.getByRole('heading').click()
      await dialog.getByRole('button', { name: '그대로 두기' }).focus()
      await page.keyboard.press('Enter')
    },
  ]) {
    await opener.focus()
    await page.keyboard.press('Enter')
    await expect(dialog).toBeVisible()
    expect(await page.evaluate(() => document.activeElement?.closest('dialog') !== null)).toBe(true)
    await close()
    await expect(dialog).toHaveCount(0)
    await expect(opener).toBeFocused()
  }
})
