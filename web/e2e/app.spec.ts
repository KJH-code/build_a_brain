import { expect, test, type Page } from '@playwright/test'

const KEY = 'reflex/v1'
const cleared = (neurons: number, synapses: number) => ({ circuit: null, best: { neurons, synapses }, cleared: true })
/** 1-1 을 푼 회로: 눈 - 뉴런 - 눈꺼풀 */
const SOLVED = 'r1.I-1-0-1-0-657965_O-2-4-1-0-6c6964_n-3-2-1-0.1-3-0_3-2-0.4'

/** 처음 한 번만 채운다. 새로고침 때 다시 덮지 않는다 */
async function seed(page: Page, value: unknown) {
  await page.addInitScript(([key, text]) => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    localStorage.setItem(key, text)
  }, [KEY, typeof value === 'string' ? value : JSON.stringify(value)])
}

const level = (page: Page, id: string) => page.locator(`[id="level-${id}"]`)

async function expectNoOverflow(page: Page) {
  const [content, view] = await page.evaluate(() => [
    document.documentElement.scrollWidth, document.documentElement.clientWidth,
  ])
  expect(content).toBeLessThanOrEqual(view)
}

let problems: string[]
test.beforeEach(({ page }) => {
  problems = []
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text()) })
  page.on('pageerror', (e) => problems.push(String(e)))
  page.on('request', (r) => {
    if (!/^(http:\/\/localhost:|data:|blob:)/.test(r.url())) problems.push(`바깥 요청: ${r.url()}`)
  })
})
test.afterEach(() => { expect(problems).toEqual([]) })

test('처음 열면 첫 레벨로 이끈다', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle('reflex')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('reflex')
  await expect(page.getByText(/^푼 레벨 0\/\d+$/)).toBeVisible()
  await expect(level(page, '1-1')).toContainText('지금 할 차례')
  await expect(level(page, '1-2')).toContainText('열려 있어요')
  await expect(level(page, '1-3')).toContainText('잠겨 있어요')
  await expectNoOverflow(page)
  for (const link of await page.locator('main a, main button').all()) {
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  }
  await page.getByRole('link', { name: /시작하기/ }).click()
  await expect(page).toHaveURL(/#\/level\/1-1$/)
})

test('레벨로 갔다가 뒤로 온다', async ({ page }) => {
  await page.goto('/')
  await level(page, '1-2').click()
  await expect(page).toHaveURL(/#\/level\/1-2$/)
  await expect(page).toHaveTitle('1-2 전도 지연 · reflex')
  await page.goBack()
  await expect(level(page, '1-2')).toBeInViewport()
  await expect(page).toHaveTitle('reflex')

  // 화면의 "지도로 가기"는 새 칸을 쌓지 않는다: 지도에서 앞으로 가면 그 화면이 다시 나온다
  await level(page, '1-3').click()
  await page.getByRole('link', { name: '지도로 가기' }).click()
  await expect(level(page, '1-3')).toBeVisible()
  await page.goForward()
  await expect(page).toHaveURL(/#\/level\/1-3$/)
})

test('키보드로 레벨에 닿고 초점이 보인다', async ({ page }) => {
  await page.goto('/')
  // 첫 화면이 그려지기 전의 Tab 은 브라우저가 초점을 옮기지 않는다
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(level(page, '1-1')).toBeFocused()
  expect(await level(page, '1-1').evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#\/level\/1-1$/)
})

test('잠긴 레벨은 알리고, 그래도 열 수 있다', async ({ page }) => {
  await page.goto('/#/level/3-1')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('아직 잠겨 있어요')
  await expectNoOverflow(page)
  await page.getByRole('button', { name: '그래도 열기' }).click()
  await expect(page.getByText('잠겨 있어요')).toHaveCount(0)
  await expect(page).toHaveTitle('3-1 경로 맞추기 · reflex')
})

test('저장된 진행이 새로고침 뒤에도 보인다', async ({ page }) => {
  await seed(page, { v: 1, levels: { '1-1': cleared(1, 2), '1-2': cleared(7, 8), '9-9': cleared(1, 1) }, sandbox: null })
  await page.goto('/')
  for (let i = 0; i < 2; i++) {
    await expect(page.getByText(/^푼 레벨 2\/\d+$/)).toBeVisible()
    await expect(level(page, '1-1')).toContainText('기준 달성')
    await expect(level(page, '1-2')).toContainText('뉴런 7 · 시냅스 8')
    await expect(level(page, '1-2')).not.toContainText('기준 달성')
    await expect(page.getByRole('link', { name: /이어서 하기/ })).toHaveAttribute('href', '#/level/1-3')
    await page.reload()
  }
})

test('진행 지우기는 확인한 뒤에 지운다', async ({ page }) => {
  await seed(page, { v: 1, levels: { '1-1': cleared(1, 2) }, sandbox: null })
  await page.goto('/')
  await page.getByRole('button', { name: '진행 지우기' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText(/^푼 레벨 1\//)).toBeVisible()
  await page.getByRole('button', { name: '진행 지우기' }).click()
  await page.getByRole('button', { name: '모두 지우기' }).click()
  await expect(page.getByText(/^푼 레벨 0\//)).toBeVisible()
  await page.reload()
  await expect(page.getByText(/^푼 레벨 0\//)).toBeVisible()
})

test('저장값이 깨져도 뜬다', async ({ page }) => {
  await seed(page, '{"v":1,"levels":{"1-1":')
  await page.goto('/')
  await expect(page.getByText('읽을 수 없는 부분이 있어요')).toBeVisible()
  await expect(level(page, '1-1')).toBeVisible()
  await expectNoOverflow(page)
})

test('저장소를 쓸 수 없어도 뜨고, 그 사실을 알린다', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError') } })
  })
  await page.goto('/')
  await expect(page.getByText('진행을 저장할 수 없어요')).toBeVisible()
  await expect(level(page, '1-1')).toBeVisible()
})

test('다른 탭에서 깬 기록이 바로 보인다', async ({ page, context }) => {
  await page.goto('/')
  const other = await context.newPage()
  await other.goto('/')
  await other.evaluate(([key, text]) => localStorage.setItem(key, text), [
    KEY, JSON.stringify({ v: 1, levels: { '1-1': cleared(1, 2) }, sandbox: null }),
  ])
  await expect(page.getByText(/^푼 레벨 1\//)).toBeVisible()
})

test('깨진 공유 링크와 없는 주소를 알린다', async ({ page }) => {
  for (const [hash, heading] of [
    ['/level/1-1/s/r1.broken', '공유 링크가 깨졌어요'],
    ['/level/1-1/s/', '공유 링크가 깨졌어요'],
    ['/sandbox/s/x', '공유 링크가 깨졌어요'],
    ['/level/9-9', '9-9 레벨은 없어요'],
    ['/nowhere', '없는 주소예요'],
  ]) {
    await page.goto(`/#${hash}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading)
    await expect(page.getByRole('link', { name: '지도로 가기' })).toBeVisible()
    await expectNoOverflow(page)
  }
  await page.getByRole('link', { name: '지도로 가기' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('reflex')
})

test('공유받은 회로는 내 것으로 가져올 때만 저장된다', async ({ page }) => {
  const mine = 'r1.I-1-0-1-0-657965_O-2-4-1-0-6c6964_n-3-1-1-0..4'
  await seed(page, { v: 1, levels: { '1-1': { circuit: mine, best: null, cleared: false } }, sandbox: null })
  await page.goto(`/#/level/1-1/s/${SOLVED}`)
  await expect(page.getByText('공유받은 회로예요. 고쳐도 저장되지 않아요.')).toBeVisible()
  expect(await page.evaluate(() => {
    const root = document.querySelector('.shared')!
    return root.getBoundingClientRect().bottom <= window.innerHeight
  })).toBe(true)
  await expectNoOverflow(page)

  const stored = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).levels['1-1'].circuit, KEY)
  await page.getByRole('button', { name: '내 회로로 가져오기' }).click()
  await page.getByRole('button', { name: '그대로 두기' }).click()
  expect(await stored()).toBe(mine)
  await page.getByRole('button', { name: '내 회로로 가져오기' }).click()
  await page.getByRole('button', { name: '바꾸기', exact: true }).click()
  await expect(page).toHaveURL(/#\/level\/1-1$/)
  expect(await stored()).toBe(SOLVED)
})
