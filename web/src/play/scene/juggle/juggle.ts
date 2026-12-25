import type { Acts, Ending } from '../acts.ts'
import { type Move, clamp, lerp, quiver, smooth, swing } from '../motion.ts'
import { type Ball, LAP, type Plan, flying, planOf } from './plan.ts'

const THROW: Move = { wind: 0.4, reach: 0.3, hold: 0.55, back: 0.9, snap: 1.6 }
export const CENTER = 156
export const BALL = 9
/** 공이 구르는 선반의 높이 */
export const SHELF = 149
/** 손바닥에 놓인 공의 가운데 */
const PALM = 11
const HEIGHT = 86
/** 갈매기가 기다리는 자리(부리 끝)와 모자에 앉은 자리 */
const HOVER = [243, 46] as const
const PERCH = [131, 47] as const

type BallKey = `${'x' | 'y' | 'turn' | 'show'}${number}`
export interface JugglePose {
  leftX: number
  leftY: number
  rightX: number
  rightY: number
  /** 어깨가 들린 정도. 던질 때와 빈손을 보일 때 */
  shrug: number
  lookX: number
  lookY: number
  blink: number
  /** 웃음, 놀람 */
  joy: number
  shock: number
  /** 모자가 눌린 정도와 머리가 흔들린 각 */
  squash: number
  nod: number
  /** 머리에 맞아 보이는 별 */
  stars: number
  pie: number
  pieX: number
  pieY: number
  /** 얼굴을 덮은 크림과 흘러내린 정도 */
  cream: number
  drip: number
  gull: number
  gullX: number
  gullY: number
  gullTurn: number
  wing: number
  /** 날개를 접고 앉은 정도 */
  sit: number
  /** 세기 시작했는가, 지금 몇 번째 바퀴인가 */
  counting: number
  lap: number
  [ball: BallKey]: number
}

interface Spot { x: number; y: number }

function hand(plan: Plan, side: -1 | 1, time: number): Spot {
  const v = swing(side < 0 ? plan.beats.left : plan.beats.right, time, THROW)
  return { x: CENTER + side * (66 - 5 * v), y: 122 - 13 * v }
}

/** 손바닥 위 */
function palm(plan: Plan, ball: Ball, time: number): Spot {
  const at = hand(plan, ball.side, time)
  // 나란히 던진 공은 손 안에서 살짝 포개진다
  return { x: at.x + laneX(ball) * 0.55, y: at.y - PALM - (ball.lane % 2) * 3 }
}

const laneX = ({ lane, side }: Ball): number => side * Math.ceil(lane / 2) * (lane % 2 ? 17 : -17)
const SEATS = [[0, 0], [13, -5], [-11, -7], [2, -16]] as const

/** 던진 뒤 u 틱의 공. 손을 떠나 바깥으로 휘며 같은 손으로 돌아온다 */
function flight(plan: Plan, ball: Ball, t: number, time: number): Spot {
  if (time < t + THROW.reach) return palm(plan, ball, time)
  const s = clamp((time - t - THROW.reach) / (LAP - THROW.reach))
  const a = palm(plan, ball, t + THROW.reach)
  const b = palm(plan, ball, t + LAP)
  const arc = 4 * s * (1 - s)
  return { x: lerp(a.x, b.x, s) + arc * (ball.side * 9 + laneX(ball) * 0.45), y: lerp(a.y, b.y, s) - arc * (HEIGHT - ball.lane * 5) }
}

/** 갈매기가 채기 전까지의 공 */
function free(plan: Plan, ball: Ball, time: number): Spot {
  const first = ball.throws.at(0) ?? Infinity
  if (time < first) {
    const at = palm(plan, ball, time)
    if (ball.tap === null) return { x: at.x, y: at.y + 60 * (1 - smooth((time - first + 0.8) / 0.75)) }
    const [dx, dy] = SEATS[Math.min(ball.seat, SEATS.length - 1)]
    const wait = 1 - smooth((time - first + 0.5) / 0.5)
    const rest = { x: at.x + ball.side * dx * wait, y: at.y + dy * wait }
    if (time >= ball.tap) return rest
    // 무대 옆에서 던져 준 공이 두 틱 날아와 손에 닿는다
    const s = clamp((time - ball.tap + 2) / 2)
    return { x: lerp(CENTER + ball.side * 230, rest.x, s), y: lerp(100, rest.y, s) - 4 * s * (1 - s) * 62 }
  }
  return flight(plan, ball, ball.throws.findLast((t) => t <= time)!, time)
}

/** 받아 줄 손이 없어 손끝을 맞고 떨어져 선반 위를 굴러 나간다 */
function dropped(from: Spot, side: number, u: number): Spot {
  const floor = SHELF - BALL
  const hit = 0.75
  const x = from.x + side * (22 * Math.min(u, hit) / hit + Math.max(0, u - hit) * 34)
  if (u < hit) {
    const s = u / hit
    return { x, y: lerp(from.y, floor, s * s) - 4 * s * (1 - s) * 12 }
  }
  const hop = clamp((u - hit) / 0.7)
  return { x, y: floor - 4 * hop * (1 - hop) * 13 }
}

/** 머리 위로 잘못 던진 공 */
const BONK = 1.05
function bonked(from: Spot, side: number, u: number): Spot {
  if (u < BONK) {
    const s = u / BONK
    return { x: lerp(from.x, CENTER, s), y: lerp(from.y, 48, s) - 4 * s * (1 - s) * 52 }
  }
  const w = u - BONK
  return { x: CENTER - side * w * 40, y: 48 - 46 * w + 62 * w * w }
}

function ballAt(plan: Plan, ball: Ball, time: number, beak: Spot): Spot & { show: number } {
  const { fate } = ball
  const born = ball.tap === null ? ball.throws[0] - 0.8 : ball.tap - 2
  if (time < born) return { x: CENTER + ball.side * 66, y: 200, show: 0 }
  if (!fate || time < fate.t) return { ...free(plan, ball, time), show: 1 }
  const u = time - fate.t
  if (fate.kind === 'gull') return { ...beak, show: 1 }
  const show = 1 - smooth((u - 2.8) / 0.6)
  if (fate.kind === 'drop') return { ...dropped(palm(plan, ball, fate.t), ball.side, u), show }
  if (u < THROW.reach) return { ...palm(plan, ball, time), show }
  return { ...bonked(palm(plan, ball, fate.t + THROW.reach), ball.side, u - THROW.reach), show }
}

/** 갈매기의 부리 끝 */
function gullAt(plan: Plan, time: number, known: boolean): Spot & { sit: number } {
  const { come, snatch, attack } = plan.gull!
  // 때를 아는 갈매기는 멀리서부터 보이고, 모르는 갈매기는 갑자기 나타난다
  const near = known ? smooth((time - come + 8) / 8) : smooth((time - come + 1.3) / 1.3)
  const x = lerp(400, HOVER[0], near) + 5 * Math.sin(time * 1.3)
  const y = lerp(known ? 14 : -40, HOVER[1], near) + 4 * Math.sin(time * 2.6)
  if (snatch !== null) {
    const victim = plan.balls.find((b) => b.fate?.kind === 'gull')!
    const prey = free(plan, victim, snatch)
    if (time < snatch) {
      const k = smooth((time - Math.max(come, snatch - 1.2)) / Math.min(1.2, snatch - come))
      return { x: lerp(x, prey.x, k), y: lerp(y, prey.y, k), sit: 0 }
    }
    const u = Math.min(time - snatch, 5)
    return { x: prey.x - 8 * u - 26 * u * u, y: prey.y + 6 * Math.sin(Math.min(u, 1) * Math.PI) - 7 * u * u, sit: 0 }
  }
  if (attack !== null) {
    const k = smooth((time - attack + 0.8) / 1.1)
    return { x: lerp(x, PERCH[0], k), y: lerp(y, PERCH[1], k) - 14 * Math.sin(k * Math.PI), sit: smooth((k - 0.75) / 0.25) }
  }
  return { x, y, sit: 0 }
}

export const poseOf = (known: boolean) => (acts: Acts, time: number): JugglePose => {
  const plan = planOf(acts)
  const { finish, gull } = plan
  const left = hand(plan, -1, time)
  const right = hand(plan, 1, time)
  const bird = gull ? gullAt(plan, time, known) : { x: 400, y: 0, sit: 0 }

  const balls: Record<BallKey, number> = {}
  let [sumX, sumY, weight] = [0, 0, 0.25]
  const see = (at: Spot, w: number) => {
    sumX += (at.x - CENTER) * w
    sumY += (at.y - 92) * w
    weight += w
  }
  for (const ball of plan.balls) {
    if (ball.slot < 0) continue
    const at = ballAt(plan, ball, time, bird)
    // 자리를 이어받은 공이 앞 공을 지우지 않는다
    if (at.show === 0) {
      balls[`show${ball.slot}`] ??= 0
      balls[`x${ball.slot}`] ??= at.x
      balls[`y${ball.slot}`] ??= at.y
      balls[`turn${ball.slot}`] ??= 0
      continue
    }
    balls[`show${ball.slot}`] = at.show
    balls[`x${ball.slot}`] = at.x
    balls[`y${ball.slot}`] = at.y
    balls[`turn${ball.slot}`] = ball.side * (at.x * 2 - at.y * 1.5)
    if (at.x > 0 && at.x < 312) see(at, at.show * clamp((120 - at.y) / 90, 0.05))
  }
  if (gull) see(bird, 0.5 * smooth((330 - bird.x) / 60) * smooth((bird.x + 20) / 60))

  const fall = finish.ok ? Infinity : finish.fall!
  const few = !finish.ok && acts.outputs.out.reduce((sum, m) => sum + (m.t >= acts.settle ? m.n : 0), 0) < acts.want.out
  const hit = few ? fall + 0.15 : gull?.attack != null ? fall + 0.3 : fall + THROW.reach + BONK
  const since = time - hit
  const bonk = !few && since >= 0
  // 공이 하나도 오지 않으면 빈손을 들어 보인다
  const idle = acts.inputs.tap.length + acts.outputs.out.length === 0
  const shrug = idle ? smooth((time - 1.2) / 0.8) * (1 - smooth((time - 7) / 1)) : 0
  const fly = clamp((time - hit + 1.6) / 1.6)
  const peck = bird.sit > 0 ? bird.sit * Math.max(0, Math.sin((time - fall) * 8)) : 0
  const blinkAt = ((time + 1) % 7) - 5
  const win = finish.ok ? smooth((time - Math.min(finish.tick, acts.end - 1)) / 0.5) : 0

  return {
    leftX: left.x - shrug * 8, leftY: left.y - shrug * 12,
    rightX: right.x + shrug * 8, rightY: right.y - shrug * 12,
    shrug,
    lookX: clamp(sumX / weight / 60, -1, 1) * (1 - shrug) + shrug * Math.sin(time * 1.6) * 0.8,
    lookY: clamp(sumY / weight / 50, -1, 1) * (1 - shrug),
    blink: Math.max(0, 1 - Math.abs(blinkAt) / 0.18),
    joy: win,
    shock: finish.ok ? 0 : smooth((time - fall + (few ? 1.2 : 0)) / 0.4),
    squash: bonk ? Math.max(gull?.attack != null ? 0.55 + peck * 0.35 : 0.75, 1 - since * 0.4) * smooth(since / 0.12) : 0,
    nod: since >= 0 ? quiver(since, 1.3) * (few ? -9 : 7) : 0,
    stars: bonk && gull?.attack == null ? smooth(since / 0.2) : 0,
    pie: few && time > fall - 1.5 ? 1 - smooth((since - 1.6) / 0.6) : 0,
    pieX: lerp(-30, CENTER, fly),
    pieY: lerp(150, 100, fly) - 4 * fly * (1 - fly) * 44 + (since > 0.35 ? 34 * (since - 0.35) ** 2 + 12 * (since - 0.35) : 0),
    cream: few ? smooth(since / 0.12) : 0,
    drip: few ? smooth(since / 2.6) : 0,
    gull: gull ? smooth((time - gull.come + (known ? 8 : 1.3)) / 0.3) : 0,
    gullX: bird.x,
    gullY: bird.y,
    gullTurn: bird.sit > 0 ? -bird.sit * (4 + peck * 26) : 4 * Math.sin(time * 1.9),
    wing: Math.sin(time * 9),
    sit: bird.sit,
    counting: smooth((time - acts.settle) / 0.3),
    lap: clamp(Math.floor((Math.floor(time) - acts.settle) / LAP), 0, plan.laps.length - 1),
    ...balls,
  }
}

export const ending = (acts: Acts): Ending => planOf(acts).finish

export function say(acts: Acts, tick: number): string {
  const plan = planOf(acts)
  const { finish, gull, balls } = plan
  if (tick >= acts.end || tick === finish.tick || (!finish.ok && tick >= finish.fall!)) return finish.text
  if (gull?.snatch === tick) return '갈매기가 공 하나를 채 갔어요'
  if (gull?.come === tick) return '갈매기가 공 하나를 노리고 왔어요'
  if (balls.some((b) => b.fate?.kind === 'drop' && b.fate.t === tick)) return '다시 던지지 못한 공이 떨어졌어요'
  if (acts.inputs.tap.includes(tick)) return '새 공 하나가 손에 닿았어요'
  const now = flying(plan, tick)
  const turning = now > 0 ? `공 ${now}개가 돌고 있어요` : '도는 공이 없어요'
  if (tick === acts.settle) return `이제부터 던진 수를 세어요. ${turning}`
  const thrown = acts.outputs.out.find(({ t }) => t === tick)
  if (thrown) return `손이 공 ${thrown.n}개를 던져 올렸어요`
  if (now > 0) return turning
  if (balls.some((b) => b.tap !== null && b.tap < tick && !(b.fate && b.fate.t <= tick) && b.throws.length === 0)) return '손이 공을 들고만 있어요'
  if (acts.inputs.tap.some((t) => t > tick)) return '손이 공을 기다려요'
  return acts.inputs.tap.length === 0 ? '손이 비어 있어요' : turning
}
