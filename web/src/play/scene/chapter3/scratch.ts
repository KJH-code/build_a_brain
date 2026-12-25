import { type Acts, type Ending, counted, tickOf, total } from '../acts.ts'
import { type Move, clamp, lerp, over, smooth, swing } from '../motion.ts'
import type { DogFace } from './dogRig.ts'

const KICK: Move = { wind: 0.3, reach: 0.24, hold: 0.58, back: 0.42, snap: 1.6 }
/** 마지막으로 긁거나 찬 뒤 이만큼 지나면 시원하지 않은 얼굴이 된다 (틱) */
const LACK = 2

export interface ScratchPose extends DogFace {
  /** 손이 배에 닿아 있는 정도 */
  hand: number
  /** 긁는 손가락의 자리 0..1 */
  rub: number
  /** 1 이면 다 뻗은 뒷발 */
  kick: number
  /** 늦게 따라오는 발끝 */
  toe: number
  power: number
  /** 두 뒷발이 엉킨 정도 */
  tangle: number
  /** 지금까지 찬 횟수 */
  prints: number
  /** 방금 찍힌 발자국이 눌리는 정도 */
  stamp: number
  joy: number
  wag: number
  breath: number
}

const finishes = new WeakMap<Acts, Ending>()

export function pose(acts: Acts, time: number): ScratchPose {
  const touches = acts.inputs.touch
  const hits = counted(acts, 'out')
  const finish = ending(acts)
  const from = touches[0]
  const until = touches.at(-1)!
  const now = hits.findLast(({ t }) => t <= time)
  const touching = touches.some((t) => time >= t && time < t + 1)
  const u = time - (finish.fall ?? finish.tick)
  const wanted = acts.want.out
  const many = !finish.ok && total(hits) > wanted
  const tangle = many ? over((u - 0.15) / 0.7) * (u < 0.15 ? 0 : 1) : 0
  const lack = !finish.ok && !many ? smooth(u / 0.8) : 0
  const prints = total(hits.filter(({ t }) => time >= t + KICK.reach))
  const eased = hits.reduce((sum, { t, n }) => sum + n * smooth((time - t - 0.1) / 0.3), 0)
  const progress = clamp(eased / wanted)
  const joy = Math.max(0.25 * smooth((time - from) / 0.6), progress) * (1 - lack) * (1 - clamp(tangle))
  const grin = smooth((joy - 0.22) / 0.12)
  const done = finish.ok ? smooth((time - Math.max(until, hits.at(-1)?.t ?? 0) - 0.6) / 0.6) : 0
  const itchy = smooth((time - from - 0.2) / 0.5) * (1 - progress) * (1 - lack)
  const kick = swing(hits, time, KICK) * (1 - clamp(tangle) * 0.75)
  const since = now ? time - now.t - KICK.reach : -1
  return {
    hand: smooth((time - from + 1.4) / 1.4) * (1 - smooth((time - until - 1.2) / 1)),
    rub: touching ? (1 - Math.cos(time * 2 * Math.PI)) / 2 : 0,
    kick,
    toe: swing(hits, time - 0.09, KICK) * (1 - clamp(tangle) * 0.75),
    power: now ? 1 + Math.min(now.n - 1, 2) * 0.12 : 1,
    tangle,
    prints,
    stamp: since < 0 ? 0 : 1 - smooth(since / 0.4),
    joy,
    wag: Math.sin(time * 7) * joy,
    breath: Math.sin(time * 1.3),
    eyes: (1 - grin) * (1 - clamp(1 - Math.abs(((time + 3) % 6) - 1.6) / 0.2)),
    wide: 0,
    lookX: 2.5 * (1 - lack) + 1.5 * lack,
    lookY: lerp(-1, 2, lack),
    glad: 1,
    worry: Math.max(lack, itchy * 0.5),
    smile: lerp(0.3 + joy * 0.7, -0.8, Math.max(lack, clamp(tangle))),
    gape: joy * 0.75 + clamp(tangle) * 0.4,
    tongue: Math.max(grin * (0.4 + 0.7 * joy + done * 0.2), clamp(tangle) * 0.9),
    dizzy: clamp(tangle),
    ears: clamp(kick) * 0.35 * (1 - clamp(tangle)) - lack * 0.12,
    bristle: 0,
  }
}

/** 찬 틱이 모두 한 틱 넘게 떨어져 있는가 */
const spaced = (ticks: readonly number[]): boolean => ticks.every((t, i) => i === 0 || t - ticks[i - 1] > 1)

const COUNT = ['영', '한', '두', '세', '네', '다섯']
const times = (n: number): string => `${COUNT[n] ?? n} 번`

function judge(acts: Acts): Ending {
  const touches = acts.inputs.touch
  const hits = counted(acts, 'out')
  const sum = total(hits)
  const want = acts.want.out
  const last = Math.max(touches.at(-1)!, hits.at(-1)?.t ?? 0)
  if (sum === want) {
    const early = hits[0].t < touches[0]
    return {
      ok: true, tick: last,
      text: early ? `긁기도 전에 발이 나갔지만 모두 ${times(want)} 찼어요`
        : !spaced(hits.map(({ t }) => t)) || hits.some(({ n }) => n > 1) ? `쉬는 틱은 고르지 않았지만 모두 ${times(want)} 찼어요`
          : want === 1 ? '한 번 긁자 뒷발이 한 번 까딱했어요' : `한 틱씩 쉬어 가며 ${times(want)} 차고 흐뭇해졌어요`,
    }
  }
  if (sum < want) {
    const fall = Math.min(acts.end, last + LACK)
    return {
      ok: false, fall, tick: Math.min(acts.end, fall + 1),
      text: sum === 0 ? '배를 긁어도 뒷발이 꼼짝하지 않았어요' : '뒷발이 덜 차서 아직 시원하지 않아요',
    }
  }
  const fall = tickOf(hits, want + 1)
  const before = hits.filter(({ t }) => t <= fall)
  return {
    ok: false, fall, tick: Math.min(acts.end, fall + 1),
    text: before.some(({ n }) => n > 1) ? '한꺼번에 여러 신호를 받아 두 발이 엉켰어요'
      : !spaced(before.map(({ t }) => t)) ? '쉬지 않고 차다가 발이 엉켜 나자빠졌어요'
        : want === 1 ? '한 번 긁었는데 발이 자꾸 나가 엉켰어요' : '찰 만큼 찬 뒤에 또 차서 발이 엉켰어요',
  }
}

export function ending(acts: Acts): Ending {
  let finish = finishes.get(acts)
  if (!finish) finishes.set(acts, finish = judge(acts))
  return finish
}

export function say(acts: Acts, tick: number): string {
  const touches = acts.inputs.touch
  const hits = counted(acts, 'out')
  const finish = ending(acts)
  if (!finish.ok && tick >= (finish.fall ?? finish.tick)) return finish.text
  if (hits.some(({ t }) => t === tick)) return '뒷발이 까딱 찼어요'
  if (touches.includes(tick)) return '손이 강아지 배를 긁어요'
  if (tick < touches[0]) return '강아지가 배를 내밀고 누워 있어요'
  if (tick < touches.at(-1)!) return '강아지가 다음 손길을 기다려요'
  return finish.ok && tick >= finish.tick ? '강아지가 흐뭇하게 누워 있어요' : '강아지가 배를 내밀고 있어요'
}
