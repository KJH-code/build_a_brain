import { type BrowserContext, type FrameLocator, type Page, expect, test } from '@playwright/test'

const SOLVED = 'r1.I-1-0-1-0-657965_O-2-4-1-0-6c6964_n-3-2-1-0.1-3-0_3-2-0.4'
const CODE = `reflex/level/1-1/s/${SOLVED}`

type Rows = Record<string, Record<string, unknown>>
/** 계정에 저장되는 자리. null 이면 연결할 수 없는 사람이다 */
type Cloud = { rows: Rows } | null

const errors: string[] = []
test.beforeEach(() => { errors.length = 0 })
test.afterEach(() => { expect(errors).toEqual([]) })

/** claude.ai 처럼 다른 주소의 화면 안에, 바깥 파일을 막는 규칙을 걸어 띄운다 */
async function open(context: BrowserContext, baseURL: string, cloud: Cloud): Promise<{ page: Page; game: FrameLocator }> {
  await context.route('http://host.test/**', (route) => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><meta name="viewport" content="width=device-width">
      <body style="margin:0"><iframe src="${baseURL}/" sandbox="allow-scripts allow-same-origin allow-forms"
      style="border:0;width:100vw;height:100vh;display:block"></iframe>`,
  }))
  await context.route('https://fonts.googleapis.com/**', (route) => route.fulfill({ contentType: 'text/css', body: '' }))
  await context.route(`${baseURL}/`, async (route) => {
    const response = await route.fetch()
    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:",
      },
    })
  })
  if (cloud) {
    await context.exposeFunction('cloudRows', () => cloud.rows)
    await context.exposeFunction('cloudSet', (id: string, row: Record<string, unknown>) => { cloud.rows[id] = row })
    await context.exposeFunction('cloudDelete', (id: string) => { delete cloud.rows[id] })
  }
  await context.addInitScript((connected) => {
    const w = window as unknown as Record<string, (...args: unknown[]) => Promise<unknown>> & { claude: unknown }
    const docs = {
      onSnapshot(next: (snap: unknown) => void) {
        void w.cloudRows().then((rows) => next({
          docs: Object.entries(rows as object).map(([id, row]) => ({ id, data: () => row })),
          metadata: { fromCache: false, hasPendingWrites: false },
        }))
        return () => {}
      },
      doc: (id: string) => ({ set: (row: unknown) => w.cloudSet(id, row), delete: () => w.cloudDelete(id) }),
    }
    w.claude = {
      use: async (name: string) => (!connected ? null
        : name === 'user' ? { id: async () => 'u_me' }
          : { collection: (path: string) => { if (path !== 'data/users/u_me') throw new Error(path); return docs } }),
    }
  }, cloud !== null)
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto('http://host.test/')
  return { page, game: page.frameLocator('iframe') }
}

/** 받은 코드로 1-1 을 열어 내 것으로 삼고 푼다 */
async function solveFirst(game: FrameLocator) {
  await game.getByRole('button', { name: '받은 회로 열기' }).click()
  await game.getByLabel('공유 코드').fill(`이거 봐 ${CODE}`)
  await game.getByRole('button', { name: '열기', exact: true }).click()
  await game.getByRole('button', { name: '내 회로로 가져오기' }).click()
  await expect(game.getByRole('button', { name: '내 회로로 가져오기' })).toHaveCount(0)
  await game.getByRole('button', { name: '해보기', exact: true }).click()
  // 곧바로 이어 누른 것은 두 번 누르기로 본다
  await new Promise((done) => { setTimeout(done, 550) })
  await game.getByRole('button', { name: '건너뛰기', exact: true }).click()
  await expect(game.getByText('통과', { exact: false }).first()).toBeVisible()
}

test('지도와 레벨을 오가고, 옆으로 넘치지 않는다', async ({ context, baseURL }, info) => {
  const { page, game } = await open(context, baseURL!, null)
  await expect(game.getByRole('heading', { name: 'reflex' })).toBeVisible()
  await page.screenshot({ path: info.outputPath('map.png') })
  await game.locator('#level-1-1').click()
  await expect(game.getByTestId('board')).toBeVisible()
  await page.screenshot({ path: info.outputPath('level.png') })
  const overflow = await game.locator('html').evaluate((el) => el.scrollWidth - el.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  expect(await game.locator('html').evaluate(() => window.location.hash)).toBe('#level-1-1')
  // page.goBack 은 바깥 화면이 새로 열리기를 기다려서 쓸 수 없다
  await page.evaluate(() => window.history.back())
  await expect(game.locator('#level-1-1')).toBeVisible()
})

test('회로를 코드로 복사해 주고받는다', async ({ context, baseURL }) => {
  const { game } = await open(context, baseURL!, null)
  await solveFirst(game)
  // 틀 안에서는 복사가 막힐 수 있다. 그때는 코드를 직접 고르는 창이 뜬다
  await game.locator('html').evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) } })
  })
  await game.getByRole('button', { name: /공유/ }).first().click()
  await expect(game.getByLabel('공유 코드')).toHaveValue(/^reflex\/level\/1-1\/s\/r1\./)
})

test('코드가 아니면 알려준다', async ({ context, baseURL }) => {
  const { game } = await open(context, baseURL!, null)
  await game.getByRole('button', { name: '받은 회로 열기' }).click()
  await game.getByLabel('공유 코드').fill('안녕')
  await game.getByRole('button', { name: '열기', exact: true }).click()
  await expect(game.getByRole('alert')).toContainText('공유 코드를 찾지 못했어요')
})

test('연결할 수 없어도 이 브라우저에는 남는다', async ({ context, baseURL }) => {
  const { page, game } = await open(context, baseURL!, null)
  await solveFirst(game)
  await page.reload()
  await expect(game.locator('#level-1-1')).toHaveClass(/level-cleared/)
})

test('다른 기기에서 이어 하고, 지우면 계정에서도 지워진다', async ({ browser, context, baseURL }) => {
  const cloud = { rows: {} as Rows }
  const first = await open(context, baseURL!, cloud)
  await solveFirst(first.game)
  await expect.poll(() => cloud.rows['level-1-1']?.cleared).toBe(true)

  const other = await browser.newContext()
  const second = await open(other, baseURL!, cloud)
  await expect(second.game.locator('#level-1-1')).toHaveClass(/level-cleared/)
  await second.game.getByRole('button', { name: '진행 지우기' }).click()
  await second.game.getByRole('button', { name: '모두 지우기' }).click()
  await expect(second.game.locator('#level-1-1')).toHaveClass(/level-next/)
  await expect.poll(() => Object.keys(cloud.rows)).toEqual([])
  await other.close()
})
