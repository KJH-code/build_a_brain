import { type Acts, type Ending, counted, tickOf, total } from './acts.ts'
import { type Move, clamp, lerp, quiver, smooth, swing } from './motion.ts'

const SLAP: Move = { wind: 0.22, reach: 0.3, hold: 0.8, back: 1.2, snap: 2.2 }
/** 모기가 앉는 자리 */
export const PERCH = 150
/** 모기가 앉은 살갗의 높이 */
const SKIN = 113

/** 다 눌렸을 때 줄어드는 키 */
export const FLATTEN = 0.72

export interface ArmPose {
  /** 0 들고 있음, 1 팔에 닿음 */
  hand: number
  /** 손목보다 늦게 따라가는 손가락 */
  fingers: number
  /** 맞은 살이 눌린 정도 */
  dent: number
  /** 제 팔을 쳐서 아픈 선 */
  hurt: number
  /** 닿을 때의 짧은 선 */
  clap: number
  /** 모기가 보이는가 0..1 */
  bug: number
  bugX: number
  bugY: number
  bugTurn: number
  /** 납작해진 정도 */
  flat: number
  /** 날개를 편 정도와 지금 날갯짓 */
  wings: number
  beat: number
  /** 침을 꽂은 정도 */
  sting: number
  belly: number
  /** 다 빨고 간 자리의 부은 자국 */
  bump: number
}

const perchTick = (acts: Acts): number => acts.inputs.skin[0] ?? 0
/** 너무 이르게 쳤는가 */
const jumpy = (acts: Acts): boolean => (counted(acts, 'hand')[0]?.t ?? Infinity) < (acts.earliest.hand ?? 0)

/** 팔로 날아와 앉는 길 */
function arrive(time: number, land: number): [number, number] {
  const k = clamp((time + 1) / (land + 1.3))
  const sway = Math.sin(k * Math.PI)
  return [
    lerp(-18, PERCH, k) + sway * 22 * Math.sin(k * 9),
    lerp(50, SKIN, smooth(k) ** 1.6) - sway * 20 * Math.cos(k * 8),
  ]
}

export function pose(acts: Acts, time: number): ArmPose {
  const hits = counted(acts, 'hand')
  const finish = ending(acts)
  const land = perchTick(acts)
  const drink = acts.earliest.hand ?? land
  const first = hits.length > 0 ? hits[0].t : null
  const early = jumpy(acts)
  const caught = first !== null && !early
  const leave = early ? first! : first === null ? acts.end : Infinity

  const hand = swing(hits, time, SLAP)
  const now = hits.findLast(({ t }) => t <= time)
  const since = now ? time - now.t - SLAP.reach : -1
  const hard = now && now.n > 1 ? 1.5 : 1
  const dent = since < 0 ? 0 : hard * Math.max(clamp(hand) * 0.8, quiver(since, 1.6))
  const sore = !finish.ok && first !== null && now && now.t >= finish.tick
  const sitting = smooth((time - land) / 0.35)

  let [bugX, bugY] = arrive(Math.min(time, leave), land)
  let bugTurn = (1 - sitting) * -14
  let wings = 1 - sitting
  let bug = 1
  let flat = 0
  const sting = early ? 0 : smooth((time - drink) / 0.35)
  if (time > leave) {
    // 놀라면 휙, 배가 부르면 무겁게 떠난다
    const u = time - leave
    const quick = early ? 1 : 0.55
    bugX += (-128 * u - 14 * Math.sin(u * 7)) * quick
    bugY += (-150 * smooth(u / 1.4) + 10 * Math.sin(u * 9)) * quick
    bugTurn = (early ? 26 : 12) * smooth(u / 0.3)
    wings = 1
    bug = 1 - smooth((u - 1.2) / 0.4)
  }
  if (caught && time > first) {
    const u = time - first
    flat = smooth((u - 0.2) / 0.12)
    // 손이 떨어지면 튀어 올랐다가 등을 대고 눕는다
    const roll = clamp((u - 1) / 0.7)
    bugTurn = 180 * smooth(roll)
    flat *= 1 - 0.75 * roll
    // 또 맞으면 다시 납작해진다
    if (hits.length > 1) flat = Math.max(flat, smooth((time - hits[1].t - 0.2) / 0.12))
    // 발이 아니라 몸통을 가운데 두고 돈다. 납작하면 몸통도 낮다
    const turned = (bugTurn * Math.PI) / 180
    const tall = 1 - FLATTEN * flat
    bugX -= 17 * tall * Math.sin(turned)
    bugY -= Math.sin(Math.PI * roll) * 20 + 14 * tall * (1 - Math.cos(turned))
  }
  return {
    hand,
    fingers: swing(hits, time - 0.1, SLAP),
    dent,
    hurt: sore && since >= 0 ? 1 - smooth((since - 0.9) / 0.8) : 0,
    clap: since < 0 ? 0 : 1 - smooth((since - 0.25) / 0.35),
    bug,
    bugX,
    bugY,
    bugTurn,
    flat,
    wings,
    beat: wings > 0.02 ? Math.sin(time * 31) * wings : 0,
    sting: time > leave || flat > 0 ? 0 : sting,
    belly: early ? 0 : smooth((Math.min(time, caught ? first : leave) - drink) / (acts.end - drink)),
    bump: first === null ? smooth((time - leave) / 0.4) : 0,
  }
}

export function ending(acts: Acts): Ending {
  const hits = counted(acts, 'hand')
  const sum = total(hits)
  if (sum === 0) return { ok: false, tick: acts.end, text: '모기가 배를 불리고 떠났어요' }
  const first = hits[0].t
  if (jumpy(acts)) {
    return {
      ok: false, tick: first,
      text: first < perchTick(acts) ? '모기가 앉기도 전에 손이 움직여 모기가 달아났어요' : '손이 너무 일찍 움직여 모기가 눈치채고 달아났어요',
    }
  }
  if (sum === 1) return { ok: true, tick: first, text: '손이 한 번에 모기를 잡았어요' }
  const tick = tickOf(hits, 2)
  return {
    ok: false, tick,
    text: tick === first ? '한꺼번에 여러 신호를 받아 제 팔이 아플 만큼 세게 쳤어요' : '모기를 잡고도 제 팔을 또 쳤어요',
  }
}

export function say(acts: Acts, tick: number): string {
  const hits = counted(acts, 'hand')
  const finish = ending(acts)
  if (hits.some(({ t }) => t === tick)) return tick === finish.tick ? finish.text : '손이 팔을 내려쳤어요'
  if (hits.length > 0 && tick > hits[0].t) return jumpy(acts) ? '모기가 달아나고 없어요' : '모기가 팔 위에 뒤집혀 있어요'
  if (tick >= acts.end) return finish.text
  if (tick < perchTick(acts)) return '모기가 팔 쪽으로 날아와요'
  return tick < (acts.earliest.hand ?? 0) ? '모기가 팔에 앉아 눈치를 봐요' : '모기가 피를 빨고 있어요'
}
