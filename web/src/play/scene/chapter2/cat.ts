import { type Acts, type Ending, counted, tickOf, total } from '../acts.ts'
import { type Beat, type Move, clamp, lerp, over, smooth, swing } from '../motion.ts'

/** 고개가 다 돌아가는 데 걸리는 틱 */
const WHIP = 0.4
const WIND = 0.16
const FLICK: Move = { wind: 0, reach: 0.15, hold: 0.3, back: 0.5, snap: 1 }

/** 왼쪽은 나비, 오른쪽은 방울 */
type Side = -1 | 1
interface Call { t: number; side: Side }

const callOf = (acts: Acts): Call | null => {
  if (acts.inputs.eye.length > 0) return { t: acts.inputs.eye[0], side: -1 }
  return acts.inputs.ear.length > 0 ? { t: acts.inputs.ear[0], side: 1 } : null
}
/** 끝까지 돌아보지 않으면 나비가 코에 앉고 방울이 굴러가는 틱 */
const missing = (acts: Acts): number => acts.end - 3

/** 나비가 맴도는 자리, 방울이 멈추는 자리 */
export const HOVER = [56, 54] as const
export const BELL_X = 266

export interface CatPose {
  /** 고개. -1 왼쪽, 1 오른쪽 */
  turn: number
  /** 고개보다 늦게 따라가는 귀와 수염 */
  trail: number
  /** 0 졸음, 1 정신이 번쩍 */
  awake: number
  /** 눈꺼풀. 0 뜸, 1 감음 */
  lid: number
  lookX: number
  lookY: number
  /** 두 눈이 코로 모인 정도 */
  cross: number
  /** 신호를 받은 귀가 쫑긋한 정도 */
  prick: number
  /** 머쓱하거나 어지러워 귀가 눕는 정도 */
  droop: number
  dizzy: number
  spin: number
  sweat: number
  breath: number
  tail: number
  bug: number
  bugX: number
  bugY: number
  bugTurn: number
  /** 날개를 편 정도 */
  flap: number
  /** 코에 앉은 정도 */
  perch: number
  bell: number
  bellX: number
  bellTurn: number
  /** 딸랑거리는 선 */
  ring: number
}

/** 신호를 받을 때마다 고개를 홱 돌린다. 또 받으면 반대쪽으로 간다 */
function headAt(beats: readonly Beat[], side: Side, time: number): number {
  const i = beats.findLastIndex(({ t }) => t <= time)
  const goal = (k: number) => (k < 0 ? 0 : k % 2 === 0 ? side : -side)
  const wind = (k: number) => (goal(k - 1) - Math.sign(goal(k) - goal(k - 1)) * WIND)
  const next = beats.at(i + 1)
  const v = i < 0 ? 0 : lerp(wind(i), goal(i), over((time - beats[i].t) / WHIP))
  return next ? lerp(v, wind(i + 1), smooth((time - next.t) / 0.4 + 1)) : v
}

export function pose(acts: Acts, time: number): CatPose {
  const hits = counted(acts, 'turn')
  const call = callOf(acts)
  const finish = ending(acts)
  const side = call?.side ?? 1
  const first = hits.length > 0 ? hits[0].t : null
  const missed = call !== null && first === null
  const gone = missing(acts)
  // 한꺼번에 여러 번 받으면 돌아간 고개가 한참 흔들린다
  const shake = (at: number) => {
    const i = hits.findLastIndex(({ t }) => t <= at)
    const u = i < 0 ? 0 : at - hits[i].t - WHIP
    if (u <= 0 || hits[i].n === 1) return 0
    const next = hits.at(i + 1)
    return -0.9 * side * Math.sin(u * 7) * Math.exp(-u * 1.1) * (next ? 1 - smooth((at - next.t) / 0.3 + 1) : 1)
  }
  const head = (at: number) => headAt(hits, side, at) + shake(at)
  const turn = head(time)

  const spun = !finish.ok && total(hits) > 1 ? smooth((time - finish.fall! - 0.25) / 0.5) : 0
  const shy = !finish.ok && call === null && total(hits) === 1 ? smooth((time - finish.fall! - 0.7) / 0.7) : 0
  const landed = missed && side < 0 ? smooth((time - gone) / 0.3) : 0
  const sensed = call === null ? 0 : smooth((time - call.t) / 0.3)
  const awake = Math.max(
    first === null ? 0 : smooth((time - first + 0.4) / 0.4),
    // 신호는 들어왔는데 고개는 그대로다. 실눈만 뜬다
    sensed * (1 - smooth((time - (call?.t ?? 0) - 1.6) / 1.5)) * 0.45,
    landed, missed && side > 0 ? smooth((time - gone) / 0.6) * 0.8 : 0,
  )
  const nap = 0.62 + 0.3 * smooth(Math.sin(time * 0.9) * 1.6)
  const blink = awake > 0.8 && spun === 0 ? smooth(1 - Math.abs(((time + 90) % 4.4) - 3.6) / 0.14) : 0

  let bug = 0
  let spot: [number, number] = [HOVER[0], HOVER[1]]
  let bell = 0
  let bellX = BELL_X
  let ring = 0
  let bellTurn = 0
  if (call && side < 0) {
    bug = 1
    const k = clamp((time + 1) / (call.t + 1))
    const rest = Math.max(0, time - call.t)
    spot = [
      lerp(-70, HOVER[0], smooth(k)) + Math.sin(rest * 1.1) * 9,
      lerp(16, HOVER[1], k) - Math.sin(k * Math.PI * 2) * 13 + Math.sin(rest * 1.9) * 7,
    ]
    if (missed) {
      const near = smooth((time - gone + 2.2) / 2.2)
      spot = [lerp(spot[0], 150, near), lerp(spot[1], 98, near) - Math.sin(near * Math.PI) * 38]
    }
  }
  if (call && side > 0) {
    bell = 1
    const k = clamp((time + 1) / (call.t + 1))
    const leave = missed ? Math.max(0, time - gone + 0.4) : 0
    bellX = lerp(400, BELL_X, 1 - (1 - k) ** 1.7) + leave * 34 + leave ** 2 * 15
    // 한 번 크게 울리고, 그 뒤로는 잦아든다
    const u = time - call.t
    const jingle = u < 0 ? 0 : Math.exp(-u * 0.55)
    ring = u < 0 ? 0 : Math.max(1 - smooth((u - 0.8) / 0.6), leave > 0 ? 0.6 : 0)
    bellTurn = (bellX - BELL_X) * 4.4 + Math.sin(u * 13) * 17 * jingle * (u > 0 ? 1 : 0)
  }
  const heed = call ? smooth((time - call.t + 0.2) / 0.5) : 0
  return {
    turn,
    trail: head(time - 0.13),
    awake,
    lid: clamp(Math.max(lerp(nap, 0, awake), blink, shy * 0.4)),
    lookX: clamp(lerp(heed * side * 0.6 * awake, turn, clamp(Math.abs(turn))) * (1 - landed) - shy * 1.7 * side, -1, 1),
    lookY: landed * 0.9 + (side < 0 ? -0.35 : 0.45) * heed * (1 - landed),
    cross: landed,
    prick: call && side > 0 ? swing([{ t: call.t }], time, FLICK) : 0,
    droop: Math.max(shy, spun * 0.8, missed && side > 0 ? smooth((time - gone - 0.8) / 0.8) * 0.7 : 0),
    dizzy: spun,
    spin: time * 210,
    sweat: shy,
    breath: Math.sin(time * 1.2),
    tail: Math.sin(time * 1.5) * 0.5 + turn * 0.5,
    bug,
    bugX: spot[0],
    bugY: spot[1],
    bugTurn: lerp(Math.sin(time * 1.9) * 12 + 10, 0, landed),
    flap: lerp(0.62 + 0.38 * Math.sin(time * 15), 0.72 + 0.18 * Math.sin(time * 2.6), landed),
    perch: landed,
    bell,
    bellX,
    bellTurn,
    ring: ring * bell,
  }
}

export function ending(acts: Acts): Ending {
  const hits = counted(acts, 'turn')
  const sum = total(hits)
  const call = callOf(acts)
  if (call === null) {
    if (sum === 0) return { ok: true, tick: acts.end, text: '아무 일도 없어 고양이가 편하게 졸았어요' }
    const fall = hits[0].t
    return { ok: false, tick: Math.min(acts.end, fall + 2), fall, text: '아무 일도 없는데 고개를 돌려 머쓱해졌어요' }
  }
  const bug = call.side < 0
  if (sum === 0) {
    return {
      ok: false, tick: acts.end, fall: missing(acts),
      text: bug ? '돌아보지 않아 나비가 코에 앉았어요' : '돌아보지 않아 방울이 굴러가 버렸어요',
    }
  }
  if (sum === 1) {
    const { t } = hits[0]
    const early = bug ? '나비가 오기 전부터 그쪽을 보고 있었어요' : '방울이 울리기 전부터 그쪽을 보고 있었어요'
    return {
      ok: true, tick: Math.max(call.t, t),
      text: t < call.t ? early : bug ? '나비 쪽으로 고개를 휙 돌렸어요' : '방울 쪽으로 고개를 휙 돌렸어요',
    }
  }
  const fall = tickOf(hits, 2)
  return {
    ok: false, tick: Math.min(acts.end, fall + 2), fall,
    text: fall === hits[0].t ? '한꺼번에 여러 신호를 받아 고개가 너무 세게 돌아 어지러워요' : '한 번이면 되는데 고개를 또 돌려 어지러워요',
  }
}

export function say(acts: Acts, tick: number): string {
  const hits = counted(acts, 'turn')
  const call = callOf(acts)
  const finish = ending(acts)
  if (!finish.ok && tick >= finish.fall!) return finish.text
  if (hits.some(({ t }) => t === tick)) return '고양이가 고개를 휙 돌렸어요'
  if (call === null) return '고양이가 엎드려 졸고 있어요'
  const bug = call.side < 0
  if (tick < call.t) return bug ? '나비가 날아와요' : '방울이 굴러와요'
  if (tick === call.t) return bug ? '나비가 고양이 눈에 띄었어요' : '방울이 딸랑거려요'
  if (hits.some(({ t }) => t < tick)) return bug ? '고양이가 나비를 바라봐요' : '고양이가 방울을 바라봐요'
  return bug ? '나비가 맴도는데 고양이는 그대로예요' : '방울이 앞에 있는데 고양이는 그대로예요'
}
