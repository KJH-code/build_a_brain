import { type CDPSession, type Locator, type Page, expect, test } from '@playwright/test'

export interface Point { x: number; y: number }

const sessions = new WeakMap<Page, Promise<CDPSession>>()

/** 지금 프로젝트가 터치 화면인가 (touch, phone) */
export const isTouch = (): boolean => test.info().project.use.hasTouch === true

/** 진짜 터치 이벤트를 보낸다. points 는 지금 닿아 있는 손가락 전부다 */
async function touch(page: Page, type: 'touchStart' | 'touchMove' | 'touchEnd', points: Point[]): Promise<void> {
  if (!sessions.has(page)) sessions.set(page, page.context().newCDPSession(page))
  const session = await sessions.get(page)!
  await session.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, id) => ({ ...p, id })) })
}

/** 화면의 한 점을 누른다. 터치 프로젝트에서는 손가락, 아니면 마우스 */
export async function press(page: Page, p: Point): Promise<void> {
  if (!isTouch()) return page.mouse.click(p.x, p.y)
  await touch(page, 'touchStart', [p])
  await touch(page, 'touchEnd', [])
}

/** 점들을 차례로 지나며 끈다 */
export async function dragThrough(page: Page, points: Point[]): Promise<void> {
  const path = points.slice(1).flatMap((to, i) => {
    const from = points[i]
    return Array.from({ length: 8 }, (_, k) => ({
      x: from.x + ((to.x - from.x) * (k + 1)) / 8, y: from.y + ((to.y - from.y) * (k + 1)) / 8,
    }))
  })
  if (isTouch()) {
    await touch(page, 'touchStart', [points[0]])
    for (const p of path) await touch(page, 'touchMove', [p])
    await touch(page, 'touchEnd', [])
    return
  }
  await page.mouse.move(points[0].x, points[0].y)
  await page.mouse.down()
  for (const p of path) await page.mouse.move(p.x, p.y)
  await page.mouse.up()
}

/** 두 손가락을 벌리거나 오므린다. 간격이 from 픽셀에서 to 픽셀로 바뀐다 (터치 전용) */
export async function pinch(page: Page, middle: Point, from: number, to: number): Promise<void> {
  const at = (gap: number) => [{ x: middle.x - gap / 2, y: middle.y }, { x: middle.x + gap / 2, y: middle.y }]
  await touch(page, 'touchStart', at(from))
  for (let i = 1; i <= 8; i++) await touch(page, 'touchMove', at(from + ((to - from) * i) / 8))
  await touch(page, 'touchEnd', [])
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('화면에 없는 요소다')
  return box
}

/** 모든 레벨을 깬 저장본을 심어 잠금을 푼다. 이미 저장본이 있으면 그대로 둔다 */
export async function unlockLevels(page: Page): Promise<void> {
  await page.addInitScript(() => {
    if (localStorage.getItem('reflex/v1')) return
    const ids = [1, 2, 3, 4, 5].flatMap((chapter) => [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `${chapter}-${n}`))
    const levels = Object.fromEntries(ids.map((id) => [id, { circuit: null, best: null, cleared: true }]))
    localStorage.setItem('reflex/v1', JSON.stringify({ v: 1, levels, sandbox: null }))
  })
}

/** 레벨 화면을 연다. 잠긴 레벨도 열린다 */
export async function openLevel(page: Page, id: string): Promise<void> {
  await unlockLevels(page)
  await page.goto(`/#/level/${id}`)
  await expect(page.getByTestId('board')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

/** 자유 편집기를 연다 */
export async function openSandbox(page: Page): Promise<void> {
  await page.goto('/#/sandbox')
  await expect(page.getByTestId('board')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

/** 격자칸의 화면 좌표. 확대하거나 옮긴 상태에서도 맞다. 소수를 주면 칸 사이의 점이다 */
export async function cellPoint(page: Page, gx: number, gy: number): Promise<Point> {
  const plate = page.getByTestId('plate')
  const box = await boxOf(plate)
  const cols = Number(await plate.getAttribute('data-cols'))
  const rows = Number(await plate.getAttribute('data-rows'))
  return { x: box.x + ((gx + 0.5) / cols) * box.width, y: box.y + ((gy + 0.5) / rows) * box.height }
}

/** 도구를 고른다 */
export async function pickTool(
  page: Page, tool: 'select' | 'neuron' | 'seed' | 'delay' | 'memory' | 'input' | 'output' | 'tonic' | 'erase',
): Promise<void> {
  await page.locator(`[data-tool="${tool}"]`).click()
}

/** 격자칸을 누른다 (빈 칸이면 놓기, 노드면 고르기) */
export async function tapCell(page: Page, gx: number, gy: number): Promise<void> {
  await press(page, await cellPoint(page, gx, gy))
}

/** 칸에서 칸으로 끈다 (노드에서 노드로 끌면 잇기) */
export async function dragCells(page: Page, from: [number, number], to: [number, number]): Promise<void> {
  await dragThrough(page, [await cellPoint(page, ...from), await cellPoint(page, ...to)])
}

/** 노드의 요소. label 은 장치 이름(영문 키), 숫자는 노드 번호 */
export function nodeOf(page: Page, key: string | number): Locator {
  return page.locator(typeof key === 'number' ? `[data-node-id="${key}"]` : `[data-node-id][data-label="${key}"]`)
}

/** 노드가 놓인 칸 */
export async function cellOfNode(page: Page, key: string | number): Promise<[number, number]> {
  const [gx, gy] = (await nodeOf(page, key).getAttribute('data-cell'))!.split(',').map(Number)
  return [gx, gy]
}

/** 노드에서 노드로 끌어 잇는다 */
export async function wireNodes(page: Page, from: string | number, to: string | number): Promise<void> {
  await dragCells(page, await cellOfNode(page, from), await cellOfNode(page, to))
}

/** 선의 가운데를 누른다 (흥분과 억제 바꾸기, 지우개면 지우기) */
export async function tapWire(page: Page, index: number): Promise<void> {
  const point = await page.locator(`[data-wire-index="${index}"] path`).first().evaluate((el) => {
    const path = el as SVGPathElement
    const p = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM()!)
    return { x: p.x, y: p.y }
  })
  await press(page, point)
}

/** 검증을 누른다. 1장이면 몸이 움직이는 장면을 건너뛰어 결과까지 간다 */
export async function verify(page: Page): Promise<void> {
  const button = page.getByTestId('verify')
  const show = (await button.textContent()) === '해보기'
  await button.click()
  if (!show) return
  // 곧바로 이어 누른 것은 두 번 누르기로 보고 받지 않는다
  await page.waitForTimeout(550)
  await page.getByRole('button', { name: '건너뛰기' }).click()
  await expect(button).toHaveText('해보기')
  await page.waitForTimeout(550)
}

/** 타임라인의 한 틱을 누르거나, 두 번째 틱까지 끈다 */
export async function scrub(page: Page, from: number, to = from): Promise<void> {
  const track = page.getByTestId('timeline')
  await track.scrollIntoViewIfNeeded()
  const point = async (tick: number): Promise<Point> => {
    // 눈금 숫자 두 개의 간격에서 한 틱의 폭을 얻는다
    const marks = track.locator('text').filter({ hasText: /^(0|5)$/ })
    const zero = await boxOf(marks.filter({ hasText: /^0$/ }).first())
    const five = await boxOf(marks.filter({ hasText: /^5$/ }).first())
    const start = zero.x + zero.width / 2
    return { x: start + (tick * (five.x + five.width / 2 - start)) / 5, y: zero.y + zero.height / 2 }
  }
  if (from === to) await press(page, await point(from))
  else await dragThrough(page, [await point(from), await point(to)])
}

/** 콘솔 오류와 잡히지 않은 예외를 모은다. 시험 끝에 비어 있는지 본다 */
export function collectErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  return errors
}

/** 가로로 넘치는 것이 없는지 확인한다 */
export async function expectNoSideways(page: Page): Promise<void> {
  const { wide, room } = await page.evaluate(() => ({
    wide: document.documentElement.scrollWidth, room: document.documentElement.clientWidth,
  }))
  expect(wide).toBeLessThanOrEqual(room)
}
