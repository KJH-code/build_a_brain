import type { Acts } from '../acts.ts'
import { lerp, smooth } from '../motion.ts'

const OUT = 'out'

/** 그 틱에 손이 받은 개수 */
export const force = (acts: Acts, tick: number): number => acts.outputs[OUT].find(({ t }) => t === tick)?.n ?? 0

/** 손을 오므린 정도. 신호가 이어지는 동안 1 이고, 겹쳐 받으면 더 세다 */
export function clench(acts: Acts, time: number): number {
  const tick = Math.floor(time)
  const at = (t: number) => {
    const n = force(acts, t)
    return n === 0 ? 0 : 1 + Math.min(n - 1, 2) * 0.12
  }
  return lerp(at(tick - 1), at(tick), smooth((time - tick) / 0.35))
}

/** 세기 시작한 뒤 처음 비는 틱. 없으면 end + 1 */
export function firstGap(acts: Acts): number {
  let t = acts.settle
  while (t <= acts.end && force(acts, t) > 0) t += 1
  return t
}
