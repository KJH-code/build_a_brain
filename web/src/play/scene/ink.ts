/** 도판의 선. 굵기가 변하는 획을 칠한 모양으로 만든다 */
export type Point = readonly [number, number]

const at = ([x, y]: Point): string => `${x.toFixed(1)} ${y.toFixed(1)}`

/** 점들을 지나는 부드러운 곡선을 잘게 나눈 점들 */
export function curve(points: readonly Point[], steps = 8): Point[] {
  const out: Point[] = []
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[Math.max(0, i - 1)]
    const b = points[i]
    const c = points[i + 1]
    const d = points[Math.min(points.length - 1, i + 2)]
    for (let k = 0; k < steps; k++) {
      const s = k / steps
      const on = (j: 0 | 1) => 0.5 * (
        2 * b[j] + (c[j] - a[j]) * s + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * s ** 2
        + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * s ** 3
      )
      out.push([on(0), on(1)])
    }
  }
  out.push(points[points.length - 1])
  return out
}

/** 3차 베지에를 나눈 점들 */
export function bezier(p: readonly [Point, Point, Point, Point], steps = 24): Point[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const s = i / steps
    const r = 1 - s
    const on = (j: 0 | 1) => r ** 3 * p[0][j] + 3 * r * r * s * p[1][j] + 3 * r * s * s * p[2][j] + s ** 3 * p[3][j]
    return [on(0), on(1)]
  })
}

/** 획의 굵기. 가운데가 굵은 것, 뒤로 갈수록 가는 것, 고른 것 */
const WIDTHS = {
  swell: (s: number) => 0.3 + 0.7 * Math.sin(Math.PI * s),
  fade: (s: number) => 1 - 0.85 * s,
  even: () => 1,
}

export function stroke(line: readonly Point[], width: number, kind: keyof typeof WIDTHS = 'swell'): string {
  const left: string[] = []
  const right: string[] = []
  line.forEach(([x, y], i) => {
    const [ax, ay] = line[Math.max(0, i - 1)]
    const [bx, by] = line[Math.min(line.length - 1, i + 1)]
    const long = Math.hypot(bx - ax, by - ay) || 1
    const half = (width * WIDTHS[kind](i / (line.length - 1))) / 2
    const nx = (-(by - ay) / long) * half
    const ny = ((bx - ax) / long) * half
    left.push(at([x + nx, y + ny]))
    right.push(at([x - nx, y - ny]))
  })
  return `M${left.join('L')}L${right.reverse().join('L')}Z`
}

/** 점들을 이어 닫은 면 */
export const area = (line: readonly Point[]): string => `M${line.map(at).join('L')}Z`

export const open = (line: readonly Point[]): string => `M${line.map(at).join('L')}`

/** 두 곡선 사이를 잇는 빗금. lo..hi 는 곡선에서 쓸 구간, from..to 는 두 곡선 사이에서 그을 구간이다 */
export function hatch(
  a: readonly Point[], b: readonly Point[], count: number,
  { lo = 0, hi = 1, from = 0, to = 1, lean = 0 } = {},
): string {
  const pick = (line: readonly Point[], s: number) => line[Math.round(Math.min(1, Math.max(0, s)) * (line.length - 1))]
  return Array.from({ length: count }, (_, i) => {
    const s = lo + ((hi - lo) * i) / Math.max(1, count - 1)
    const p = pick(a, s)
    const q = pick(b, s + lean)
    // 빗금 끝이 가지런하면 기계 같다. 셋 걸러 하나씩 짧게 한다
    const reach = to - (i % 3) * 0.09
    const mix = (k: number): Point => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]
    return `M${at(mix(from))}L${at(mix(reach))}`
  }).join('')
}
