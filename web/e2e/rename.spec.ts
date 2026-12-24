import { type Page, expect, test } from '@playwright/test'
import { collectErrors, nodeOf, openSandbox, pickTool, tapCell } from './helpers.ts'

let errors: string[] = []
test.beforeEach(({ page }) => { errors = collectErrors(page) })
test.afterEach(() => { expect(errors).toEqual([]) })

const field = (page: Page) => page.getByRole('textbox', { name: '장치 이름' })
const undo = (page: Page) => page.getByRole('button', { name: '실행 취소' })

/** 지도에서 자유 편집으로 들어가 입력과 뉴런을 놓고, 입력의 이름 칸을 연다 */
async function openField(page: Page): Promise<void> {
  await page.goto('/')
  await openSandbox(page)
  await pickTool(page, 'neuron')
  await tapCell(page, 16, 7)
  await pickTool(page, 'input')
  await tapCell(page, 9, 7)
  await tapCell(page, 9, 7)
  await expect(field(page)).toHaveValue('입력 1')
}

/** 초점을 옮기지 않고 누른다. 사파리의 버튼은 눌러도 초점을 가져가지 않는다 */
const clickWithoutFocus = (page: Page, name: string) => (
  page.getByRole('button', { name, exact: true }).evaluate((el) => (el as HTMLElement).click())
)

/** 뒤로 가기가 끝나기 전에 다른 주소를 열면 순서가 뒤바뀐다 */
const shown = (page: Page, title: string) => expect(page.getByRole('heading', { level: 1 })).toContainText(title)

const leaving: [string, (page: Page) => Promise<unknown>][] = [
  ['판의 빈 곳 누르기', (page) => tapCell(page, 12, 10)],
  ['다른 부품 누르기', (page) => tapCell(page, 16, 7)],
  ['도구 버튼', (page) => pickTool(page, 'neuron')],
  ['고르기 풀기', (page) => page.getByRole('button', { name: '고르기 풀기' }).click()],
  ['공유 버튼', (page) => page.getByRole('button', { name: '공유' }).click()],
  ['Esc 뒤에 새로고침', (page) => page.keyboard.press('Escape')],
  ['Tab', (page) => page.keyboard.press('Tab')],
  ['초점을 옮기지 않는 도구 버튼', (page) => clickWithoutFocus(page, '지연선')],
  ['초점을 옮기지 않는 고르기 풀기', (page) => clickWithoutFocus(page, '고르기 풀기')],
  ['목록으로 가기', async (page) => {
    await page.getByRole('button', { name: '목록' }).click()
    await shown(page, 'reflex')
  }],
  ['초점을 옮기지 않는 목록', async (page) => {
    await clickWithoutFocus(page, '목록')
    await shown(page, 'reflex')
  }],
  ['뒤로 가기', async (page) => {
    await page.goBack()
    await shown(page, 'reflex')
  }],
  ['주소로 다른 화면에 가기', async (page) => {
    await page.evaluate(() => { window.location.hash = '#/level/1-1' })
    await shown(page, '첫 신호')
  }],
  ['바로 새로고침', async () => {}],
]
for (const [name, leave] of leaving) {
  test(`Enter 없이도 적은 이름이 남는다: ${name}`, async ({ page }) => {
    await openField(page)
    await field(page).fill('초인종')
    await leave(page)
    await page.goto('/#/sandbox')
    await page.reload()
    await expect(nodeOf(page, '초인종')).toBeVisible()
  })
}

test('Enter 없이도 적은 이름이 남는다: 탭 닫기', async ({ page, context }) => {
  await openField(page)
  await field(page).fill('초인종')
  await page.close({ runBeforeUnload: true })
  const next = await context.newPage()
  await openSandbox(next)
  await expect(nodeOf(next, '초인종')).toBeVisible()
})

test('적던 이름이 공유 링크에 들어간다', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('막힘')) } })
  })
  await openField(page)
  await field(page).fill('bell')
  await clickWithoutFocus(page, '공유')
  await expect(page.getByRole('textbox', { name: '공유 링크' })).toHaveValue(/62656c6c/)
})

test('이름을 비우면 원래 이름이 바로 보인다', async ({ page }) => {
  await openField(page)
  await field(page).fill('')
  await expect(field(page)).toHaveAttribute('placeholder', '입력 1')
  await page.keyboard.press('Enter')
  await expect(field(page)).toHaveValue('입력 1')
  await field(page).fill('   ')
  await page.keyboard.press('Tab')
  await expect(field(page)).toHaveValue('입력 1')
  await expect(nodeOf(page, '입력 1')).toBeVisible()
})

test('이름 바꾸기 한 번은 실행 취소 한 번이고, 칸도 함께 돌아온다', async ({ page }) => {
  await openField(page)
  await field(page).fill('')
  await field(page).pressSequentially(' bell ')
  await undo(page).click()
  await expect(field(page)).toHaveValue('입력 1')
  await expect(nodeOf(page, '입력 1')).toBeVisible()
  await page.getByRole('button', { name: '다시 실행' }).click()
  await expect(field(page)).toHaveValue('bell')
  await undo(page).click()
  // 다음 취소는 이름보다 앞서 한 일, 입력을 놓은 것을 되돌린다
  await undo(page).click()
  await expect(page.locator('[data-kind="input"]')).toHaveCount(0)
})

test('한글을 조합하는 동안 글자가 깨지지 않는다', async ({ page }) => {
  await openField(page)
  await field(page).fill('')
  const ime = await page.context().newCDPSession(page)
  const compose = async (text: string) => {
    await ime.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length })
  }
  for (const text of ['ㅂ', '벼', '벨']) await compose(text)
  // 조합하다가 다른 창에 다녀온다
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })))
  await expect(field(page)).toHaveValue('벨')
  await ime.send('Input.insertText', { text: '벨' })
  await expect(field(page)).toHaveValue('벨')
  for (const text of ['ㅅ', '소']) await compose(text)
  await expect(field(page)).toHaveValue('벨소')
  // 조합 중에 판을 누른다
  await tapCell(page, 12, 10)
  await expect(nodeOf(page, '벨소')).toBeVisible()
})
