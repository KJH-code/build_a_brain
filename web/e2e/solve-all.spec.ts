import { type Page, expect, test } from '@playwright/test'
import type { CircuitNode, InPort, OutPort } from '../src/core/types.ts'
import { LEVELS } from '../src/levels/index.ts'
import {
  type Point, cellPoint, collectErrors, dragThrough, expectNoSideways, openLevel, pickTool, tapCell, tapWire, verify,
} from './helpers.ts'

/*
 * 모든 레벨을 화면 조작만으로 푼다: 빈 판에서 참조 해답을 하나씩 놓고, 끌어 잇고, 눌러 억제로 바꾼다.
 * 저장본이나 주소로 회로를 넣지 않는다. 어느 화면 크기에서 손이 닿지 않는 칸이나 단자가 있으면 여기서 걸린다.
 */

/** 단자가 있는 칸. 기억은 2x2 의 네 귀퉁이가 단자다 */
function portCell(node: CircuitNode, port: InPort | OutPort): [number, number] {
  if (node.kind !== 'memory') return [node.gx, node.gy]
  return [node.gx + (port === 'some' || port === 'none' ? 1 : 0), node.gy + (port === 'take' || port === 'none' ? 1 : 0)]
}

async function deselect(page: Page): Promise<void> {
  const close = page.getByRole('button', { name: '고르기 풀기' })
  if (await close.isVisible()) await close.click()
}

async function place(page: Page, node: CircuitNode): Promise<void> {
  await deselect(page)
  await pickTool(page, node.kind === 'neuron' && node.seed > 0 ? 'seed' : node.kind)
  await tapCell(page, node.gx, node.gy)
  const placed = page.locator(`[data-node-id][data-cell="${node.gx},${node.gy}"]`)
  await expect(placed).toHaveCount(1)
  if (node.kind !== 'delay') return
  await tapCell(page, node.gx, node.gy)
  const bar = page.getByTestId('node-bar')
  const length = async () => Number(/\d+/.exec(await bar.getByRole('group', { name: '길이' }).innerText())![0])
  for (let now = await length(); now !== node.length; now = await length()) {
    await bar.getByRole('button', { name: now < node.length! ? '길이 늘리기' : '길이 줄이기' }).click()
  }
}

test.beforeEach(() => test.setTimeout(90_000))

for (const level of LEVELS) {
  test(`${level.id} ${level.name}`, async ({ page }) => {
    const errors = collectErrors(page)
    await openLevel(page, level.id)
    const { nodes, wires } = level.reference
    const byId = new Map(nodes.map((n) => [n.id, n]))

    for (const node of nodes) if (!node.locked) await place(page, node)
    await deselect(page)
    await pickTool(page, 'neuron')

    for (const [i, wire] of wires.entries()) {
      const src = byId.get(wire.src)!
      const dst = byId.get(wire.dst)!
      const from = portCell(src, wire.srcPort)
      const to = portCell(dst, wire.dstPort)
      const path: Point[] = [await cellPoint(page, ...from)]
      // 자기 자신으로 잇는 선은 몸통 밖으로 나갔다가 돌아온다
      if (src === dst) path.push(await cellPoint(page, from[0], from[1] + (src.gy > 0 ? -0.9 : 0.9)))
      path.push(await cellPoint(page, ...to))
      await dragThrough(page, path)
      const drawn = page.locator(`[data-wire-index="${i}"]`)
      await expect(drawn).toHaveCount(1)
      if (wire.w === -1) {
        await tapWire(page, i)
        await expect(drawn).toHaveAttribute('data-weight', '-1')
      }
    }
    await expect(page.locator('[data-wire-index]')).toHaveCount(wires.length)

    await verify(page)
    await expect(page.getByTestId('cleared')).toBeVisible()
    await expect(page.locator('[data-verdict="pass"]')).toHaveCount(level.cases.length)

    // 푼 기록과 회로는 새로고침해도 남는다
    await page.reload()
    await expect(page.locator('[data-wire-index]')).toHaveCount(wires.length)
    await expectNoSideways(page)
    expect(errors).toEqual([])
  })
}
