import { type Acts, type Ending, counted, total } from './acts.ts'
import { type Move, clamp, lerp, smooth, swing } from './motion.ts'

const BEAT: Move = { wind: 0.22, reach: 0.22, hold: 0.55, back: 0.45, snap: 0.7 }

export interface HeartPose {
  /** 1 이면 다 움츠렸다. 음수면 부풀었다 */
  squeeze: number
  /** 심실이 움츠릴 때 늦게 부푸는 혈관 */
  vessel: number
  /** 한 틱에 여러 번 받아 무리한 정도 */
  strain: number
  /** 박동이 끊겨 처진 정도 */
  sag: number
  /** 심전도를 그린 데까지 (틱) */
  pen: number
}

export function pose(acts: Acts, time: number): HeartPose {
  const hits = acts.outputs.beat
  const finish = ending(acts)
  const now = hits.findLast(({ t }) => t <= time)
  const hard = now ? 1 + Math.min(now.n - 1, 2) * 0.4 : 1
  const squeeze = swing(hits, time, BEAT)
  const gap = now ? time - now.t : Infinity
  const quiet = finish.ok || time < finish.tick ? 0 : smooth((time - finish.tick) / 0.45) * smooth((gap - 1) / 0.3)
  return {
    squeeze: squeeze > 0 ? squeeze * hard : squeeze,
    vessel: clamp(swing(hits, time - 0.14, BEAT)),
    strain: now && now.n > 1 ? clamp(squeeze) : 0,
    sag: Number.isFinite(gap) ? quiet : finish.ok ? 0 : smooth((time - finish.tick) / 0.45),
    pen: time,
  }
}

/** 심전도 한 틱의 모양. s 는 틱 안의 자리 0..1, 돌려주는 값은 위로 솟은 높이다 */
export function wave(n: number, s: number): number {
  if (n === 0) return 0
  const shape = [[0, 0], [0.1, 0], [0.18, -0.16], [0.32, 1], [0.46, -0.34], [0.56, 0], [0.7, 0.16], [0.86, 0], [1, 0]]
  const i = Math.max(1, shape.findIndex(([x]) => x >= s))
  const [[x0, y0], [x1, y1]] = [shape[i - 1], shape[i]]
  return lerp(y0, y1, (s - x0) / (x1 - x0)) * Math.min(1.35, 0.65 + 0.35 * n)
}

/** 처음 거른 틱 */
function firstGap(acts: Acts): number {
  const beaten = new Set(counted(acts, 'beat').map(({ t }) => t))
  let t = acts.settle
  while (beaten.has(t)) t += 1
  return t
}

export function ending(acts: Acts): Ending {
  const hits = counted(acts, 'beat')
  const sum = total(hits)
  const want = acts.end - acts.settle + 1
  const gap = firstGap(acts)
  if (sum === want) {
    return {
      ok: true, tick: acts.end,
      text: gap > acts.end ? '심장이 거르지 않고 뛰었어요' : `거른 틱이 있지만 모두 ${want}번 뛰었어요`,
    }
  }
  if (sum > want) {
    // 넘쳤다면 한 틱에 여러 번 받은 틱이 반드시 있다
    const tick = hits.find(({ n }) => n > 1)!.t
    return { ok: false, tick, text: `${tick}틱에 신호가 겹쳐 심장이 너무 세게 움츠렸어요` }
  }
  if (acts.outputs.beat.length === 0) return { ok: false, tick: gap, text: '심장이 한 번도 뛰지 않았어요' }
  const last = acts.outputs.beat.at(-1)!.t
  return {
    ok: false, tick: gap,
    text: last < gap ? `심장이 ${last}틱에 마지막으로 뛰고 멈췄어요` : `${gap}틱에 심장이 박동을 걸렀어요`,
  }
}

export function say(acts: Acts, tick: number): string {
  if (acts.outputs.beat.some(({ t }) => t === tick)) return '심장이 움츠렸어요'
  return tick >= 0 && acts.outputs.beat.some(({ t }) => t < tick) ? '심장이 박동을 걸렀어요' : '심장이 가만히 있어요'
}

