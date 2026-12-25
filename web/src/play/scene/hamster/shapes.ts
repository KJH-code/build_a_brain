import { type Point, curve } from '../ink.ts'
import { HEAP } from './pose.ts'

type Bend = [Point, Point, Point]
/** 해바라기 씨 하나. 뾰족한 끝이 위다 */
const RIGHT: Bend[] = [[[3.6, -6], [5.4, -1], [5.2, 3.4]], [[5, 7.4], [2.4, 9], [0, 9]]]
const LEFT: Bend[] = [[[-2.4, 9], [-5, 7.4], [-5.2, 3.4]], [[-5.4, -1], [-3.6, -6], [0, -9.6]]]
/** 껍질의 흰 줄. 바깥선과 반대로 돌아야 구멍이 된다 */
const STRIPES: Point[][] = [
  [[1.6, -4], [1.2, 6.4], [2.4, 6.4], [2.6, -2]],
  [[-1.6, -4], [-2.6, -2], [-2.4, 6.4], [-1.2, 6.4]],
]

/** 씨앗 하나의 길. half 는 왼쪽(-1)이나 오른쪽(1) 반쪽, 0 이면 온쪽 */
export function seed(x: number, y: number, size = 1, turn = 0, half = 0, plain = false): string {
  const a = (turn * Math.PI) / 180
  const [c, s] = [Math.cos(a) * size, Math.sin(a) * size]
  const at = ([px, py]: Point) => `${(x + px * c - py * s).toFixed(1)} ${(y + px * s + py * c).toFixed(1)}`
  const bend = (b: Bend) => `C${b.map(at).join(' ')}`
  const body = `M${at([0, -9.6])}${half < 0 ? `L${at([0, 9])}` : RIGHT.map(bend).join('')}${half > 0 ? '' : LEFT.map(bend).join('')}Z`
  if (plain) return body
  return body + STRIPES.filter((_, i) => half === 0 || (half > 0) === (i === 0)).map((p) => `M${p.map(at).join('L')}Z`).join('')
}

const FOOT = { x: 104, y: 147 }
/** 몇 개만 넘쳤을 때는 셀 수 있게 상 앞쪽에 하나씩 떨어진다 */
const LOOSE = [150, 170, 134, 190, 210, 230].map((x, i) => ({ x, y: 156 - (i % 2), turn: 70 + ((i * 53) % 60) }))
/** 더미의 자리. 어느 수에서 끊어도 산 모양이다. 난수 대신 번호로 흩는다 */
export const HEAP_SPOTS = [...LOOSE, ...Array.from({ length: 12 }, (_, row) => (
  Array.from({ length: 17 }, (__, i) => {
    const dx = (i - 8 + (row % 2) / 2) * 14.5
    return { x: FOOT.x + dx + ((i * 7 + row * 5) % 5) - 2, y: FOOT.y - row * 9.4 + ((i * 3 + row) % 3), turn: 62 + ((i * 53 + row * 31) % 60), far: Math.hypot(row / 8.6, dx / 118) }
  })
)).flat().sort((p, q) => p.far - q.far)].slice(0, HEAP)

const heaps = new Map<number, string>()
/** 씨앗 n 개의 더미. 같은 수는 한 번만 만든다 */
export function heapPath(n: number): string {
  let d = heaps.get(n)
  if (d === undefined) heaps.set(n, d = HEAP_SPOTS.slice(0, n).map((p) => seed(p.x, p.y, 1, p.turn)).join('') || 'M0 0')
  return d
}

/** 끝과 처음이 이어진 곡선 */
export function loop(points: readonly Point[], steps = 6): Point[] {
  const line = curve([...points.slice(-1), ...points, ...points.slice(0, 2)], steps)
  return line.slice(steps, steps * (points.length + 1) + 1)
}

/** 볼이 부푼 얼굴. full 은 0..1 쯤이다 */
export function face(full: number, breath: number): Point[] {
  const out = full * 27
  const low = full * 11
  const half: Point[] = [[24, 15], [40, 32], [46 + out * 0.45, 56], [48 + out, 80 + low * 0.5], [37 + out * 0.75, 103 + low], [18, 113 + low * 0.5]]
  const right = half.map(([x, y]): Point => [90 + x, y + breath])
  const left = half.toReversed().map(([x, y]): Point => [90 - x, y + breath])
  return loop([[90, 11 + breath], ...right, ...left])
}

/** 볼 속에 씨앗이 놓이는 자리. 두 볼에 번갈아 담는다 */
export const inCheek = (i: number, full: number) => {
  const side = i % 2 === 0 ? 1 : -1
  const k = i >> 1
  const [dx, dy, turn] = [[3, 1, 10], [-9, 5, -12], [7, -17, 24], [-8, -14, -4]][k % 4]
  return { x: 90 + side * (35 + full * 16 + dx), y: 86 + dy, turn: side * turn }
}
