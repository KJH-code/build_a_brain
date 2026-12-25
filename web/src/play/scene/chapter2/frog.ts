import { type Acts, type Ending, counted, tickOf, total } from '../acts.ts'
import { type Beat, type Move, clamp, lerp, smooth, swing } from '../motion.ts'

const LASH: Move = { wind: 0.05, reach: 0.28, hold: 0.62, back: 0.9, snap: 1.4 }
/** 혀끝이 먹이에 닿는 때 */
const TOUCH = 0.26

/** 파리가 맴도는 자리, 소리가 나는 풀숲, 콧등, 입 */
const HOVER = [232, 50] as const
export const REEDS = [282, 42] as const
const SNOUT = [147, 71] as const
export const MOUTH = [140, 92] as const

interface Call { eye: number | null; ear: number | null; real: boolean }

/** 보인 틱과 들린 틱. 같을 때만 파리다 */
const callOf = (acts: Acts): Call => {
  const eye = acts.inputs.eye[0] ?? null
  const ear = acts.inputs.ear[0] ?? null
  return { eye, ear, real: eye !== null && eye === ear }
}
/** 끝까지 혀를 뻗지 않으면 파리가 콧등에 앉는 틱 */
const landing = (acts: Acts): number => acts.end - 3

type Lick = 'fly' | 'leaf' | 'air'
/** 그 틱에 뻗은 혀가 닿는 것 */
function lickAt(call: Call, t: number): Lick {
  if (call.eye === null || t < call.eye) return 'air'
  if (call.real) return 'fly'
  return call.ear !== null && t >= call.ear ? 'air' : 'leaf'
}

export interface FrogPose {
  /** 입을 벌린 정도 */
  gape: number
  /** 혀가 나온 정도 */
  tongue: number
  tipX: number
  tipY: number
  /** 허공을 핥고 축 늘어진 정도 */
  limp: number
  /** 한꺼번에 여러 번 받아 꼬인 정도 */
  knot: number
  lookX: number
  lookY: number
  /** 신호를 받은 눈이 커진 정도 */
  wide: number
  /** 눈꺼풀. 1 이면 감았다 */
  lid: number
  /** 파리를 삼키고 웃는 눈 */
  content: number
  /** 신호를 받은 고막의 떨림 */
  drum: number
  /** 삼킬 때 부푸는 목 */
  gulp: number
  throat: number
  sweat: number
  yuck: number
  fly: number
  flyX: number
  flyY: number
  flyTurn: number
  wing: number
  /** 콧등에 앉은 정도 */
  perch: number
  leaf: number
  leafX: number
  leafY: number
  leafTurn: number
  /** 윙 소리의 물결 */
  buzz: number
  buzzX: number
  buzzY: number
}

/** 잎이 바람에 흔들리며 물 위로 내려앉는 길 */
function fallOf(time: number, seen: number): [number, number, number] {
  const k = (time + 1) / (seen + 1)
  if (k < 1) return [lerp(352, 226, k), lerp(-14, 50, k) + Math.sin(k * Math.PI) * 14, lerp(-150, -18, k)]
  const u = clamp((time - seen) / 6)
  return [226 - Math.sin(u * 9) * 16 * (1 - u), lerp(50, 143, u ** 1.3), -18 + Math.sin(u * 11) * 34 * (1 - u) + u * 14]
}

/** 파리가 지그재그로 날아와 맴도는 길 */
function flyOf(time: number, seen: number): [number, number] {
  const k = clamp((time + 1) / (seen + 1))
  return [
    lerp(356, HOVER[0], k) + Math.sin(time * 3.1) * 7, lerp(22, HOVER[1], k) + Math.sin(time * 4.3) * 5 - Math.sin(k * Math.PI * 3) * 14 * (1 - k),
  ]
}

export function pose(acts: Acts, time: number): FrogPose {
  const hits = counted(acts, 'react')
  const call = callOf(acts)
  const { eye, ear, real } = call
  const finish = ending(acts)
  const fall = finish.ok ? Infinity : finish.fall!
  // 파리보다 먼저 뻗은 혀 하나는 파리가 올 때까지 기다린다
  const waits = real && hits.length === 1 && hits[0].n === 1 && hits[0].t < eye!
  const beats = hits.map(({ t }): Beat => {
    if (waits) return { t, hold: eye! + 0.7 - t }
    // 허공을 핥은 혀는 거두지 못하고 늘어진다
    return t === fall && (lickAt(call, t) === 'air' || real) ? { t, hold: 99 } : { t }
  })
  const bite = waits ? eye! : hits.find(({ t, n }) => real && t >= eye! && n === 1)?.t ?? null
  const scare = real ? hits.find(({ t, n }) => t >= eye! && n > 1 && (bite === null || t < bite))?.t ?? null : null
  const caught = bite !== null && (scare === null || bite < scare) ? bite : null
  const now = hits.findLast(({ t }) => t <= time)
  const tongue = swing(beats, time, LASH)
  const since = now ? time - now.t : -1

  // 먹이의 자리
  let [flyX, flyY] = real ? flyOf(time, eye!) : [0, 0]
  let fly = real ? 1 : 0
  let wing = 1
  let perch = 0
  if (real && hits.length === 0) {
    const near = smooth((time - landing(acts) + 1.6) / 1.6)
    flyX = lerp(flyX, SNOUT[0], near)
    flyY = lerp(flyY, SNOUT[1], near) - Math.sin(near * Math.PI) * 16
    perch = smooth((time - landing(acts)) / 0.25)
    wing = 1 - perch
  }
  if (scare !== null && time > scare + 0.15) {
    const u = time - scare - 0.15
    flyX += u * 70
    flyY -= u * 46
  }
  let [leafX, leafY, leafTurn] = eye !== null && !real ? fallOf(time, eye) : [0, 0, 0]
  const leafLick = hits.find(({ t }) => lickAt(call, t) === 'leaf')?.t ?? null

  // 혀끝이 가는 자리. 뻗은 틱에 정해진다
  const goal = ((): [number, number] => {
    if (!now) return [HOVER[0], HOVER[1]]
    const kind = lickAt(call, now.t)
    if (kind === 'leaf') {
      const [x, y] = fallOf(now.t + TOUCH, eye!)
      return now.t === leafLick ? [x, y] : [x - 24, y]
    }
    if (kind === 'fly' && (caught === null || now.t <= caught)) return flyOf(now.t + TOUCH, eye!)
    if (waits) return flyOf(Math.max(time, eye! + TOUCH) > eye! + TOUCH ? eye! + TOUCH : time, eye!)
    return [HOVER[0] + 6, HOVER[1] + 8]
  })()
  const out = clamp(tongue)
  const knot = now && now.n > 1 ? smooth((since - 0.1) / 0.3) * out : 0
  const limp = now && now.t >= fall && (lickAt(call, now.t) === 'air' || real) && now.n === 1 ? smooth((since - 0.7) / 0.7) * out : 0
  const tipX = lerp(lerp(MOUTH[0], goal[0], out), MOUTH[0] + 26, limp)
  const tipY = lerp(lerp(MOUTH[1], goal[1], out), 141, limp)

  const eaten = caught === null ? -1 : time - caught - TOUCH
  if (eaten > 0) {
    flyX = tipX
    flyY = tipY
    wing = 0
    fly = out > 0.12 && time < caught! + LASH.hold + LASH.back ? 1 : 0
  }
  const stuck = leafLick !== null && time > leafLick + TOUCH
  if (stuck) {
    const home = smooth((time - leafLick - LASH.hold) / 0.8)
    leafX = lerp(tipX, 148, home)
    leafY = lerp(tipY, 95, home)
    leafTurn = lerp(fallOf(leafLick + TOUCH, eye!)[2], 62, home)
  }

  const heard = ear === null ? -1 : time - ear
  const seen = eye === null ? -1 : time - eye
  // 파리는 앉거나 잡힐 때까지 윙윙거리고, 풀숲의 소리는 두 틱쯤 들린다
  const buzz = ear === null ? 0 : smooth((heard + 0.15) / 0.2) * (real
    ? (eaten > 0 ? 0 : 1 - perch)
    : 1 - smooth((heard - 2.2) / 0.8))
  const yuck = stuck ? smooth((time - leafLick! - 1.1) / 0.5) : 0
  const content = eaten > 0 && finish.ok ? smooth((eaten - 1.1) / 0.3) : 0
  const blink = smooth(1 - Math.abs(((time + 91) % 5.3) - 4.4) / 0.16)
  const watching: readonly [number, number] | null = perch > 0 || real && time > eye! - 1.5 ? [flyX, flyY]
    : eye !== null && !stuck && seen > -0.6 ? [leafX, leafY]
      : heard > 0 ? REEDS : null
  const heed = watching === null ? 0 : real ? smooth(time - eye! + 1.5) : Math.max(smooth((seen + 0.6) / 0.6), smooth(heard / 0.4))
  return {
    gape: clamp(Math.max(out * 1.15, limp, knot)),
    tongue: out,
    tipX,
    tipY,
    limp,
    knot,
    lookX: watching && limp < 1 ? clamp((watching[0] - 118) / 60, -1, 1) * heed * (1 - limp) : 0,
    lookY: watching ? clamp((watching[1] - 58) / 40, -1, 1) * heed * (1 - limp) : 0,
    wide: Math.max(seen < 0 ? 0 : smooth(seen / 0.25) * (1 - smooth((seen - 1) / 1.2)), perch, limp * 0.7, knot),
    lid: Math.max(content, blink * (1 - heed) * (1 - limp), yuck * 0.55),
    content,
    drum: heard < 0 ? 0 : smooth(heard / 0.15) * (1 - smooth((heard - 0.8) / 0.8)),
    gulp: eaten > 0 ? smooth((eaten - 0.9) / 0.35) * (1 - smooth((eaten - 1.9) / 0.6)) : 0,
    throat: Math.sin(time * 2.6),
    sweat: Math.max(limp, knot, yuck),
    yuck,
    fly,
    flyX,
    flyY,
    flyTurn: eaten > 0 ? 30 * smooth(eaten / 0.5) : lerp(Math.sin(time * 3.1) * 14, -12, perch),
    wing,
    perch,
    leaf: eye !== null && !real ? 1 : 0,
    leafX,
    leafY,
    leafTurn,
    buzz,
    buzzX: real ? flyX : REEDS[0],
    buzzY: real ? flyY : REEDS[1],
  }
}

export function ending(acts: Acts): Ending {
  const hits = counted(acts, 'react')
  const sum = total(hits)
  const call = callOf(acts)
  const { eye, ear, real } = call
  if (!real) {
    if (sum === 0) {
      const text = eye === null ? '보이지 않는 소리라 가만히 있었어요'
        : ear === null ? '소리 없는 나뭇잎이라 그냥 보냈어요' : '나뭇잎과 풀숲의 소리는 따로 온 것이라 가만히 있었어요'
      return { ok: true, tick: acts.end, text }
    }
    const fall = hits[0].t
    const text = lickAt(call, fall) === 'leaf' ? '보이는 것만 믿고 혀를 뻗어 나뭇잎을 핥았어요'
      : ear !== null && fall >= ear ? '소리가 났을 뿐인데 혀를 뻗어 허공을 핥았어요' : '아무것도 오기 전에 혀를 뻗어 허공을 핥았어요'
    return { ok: false, tick: Math.min(acts.end, fall + 2), fall, text }
  }
  if (sum === 0) return { ok: false, tick: acts.end, fall: landing(acts), text: '혀를 뻗지 않아 파리가 콧등에 앉았어요' }
  const first = hits[0]
  if (sum === 1) {
    return {
      ok: true, tick: Math.max(eye!, first.t),
      text: first.t < eye! ? '미리 혀를 뻗고 있다가 날아온 파리를 잡았어요' : '보이고 들린 파리를 한 번에 잡았어요',
    }
  }
  const fall = tickOf(hits, 2)
  let text = '한 번이면 되는데 혀를 또 뻗었어요'
  if (fall === first.t) text = '한꺼번에 여러 신호를 받아 혀가 꼬이고 파리는 달아났어요'
  else if (first.t >= eye!) text = '파리를 잡고도 혀를 또 뻗어 허공을 핥았어요'
  return { ok: false, tick: Math.min(acts.end, fall + 2), fall, text }
}

export function say(acts: Acts, tick: number): string {
  const hits = counted(acts, 'react')
  const { eye, ear, real } = callOf(acts)
  const finish = ending(acts)
  if (!finish.ok && tick >= finish.fall!) return finish.text
  if (hits.some(({ t }) => t === tick)) return '개구리가 혀를 뻗었어요'
  if (real && hits.some(({ t }) => t < tick) && tick > eye!) return '개구리가 파리를 삼켰어요'
  if (real && tick === eye) return '파리가 보이고 윙 소리도 들려요'
  if (tick === eye) return '나뭇잎이 눈앞을 지나가요. 소리는 나지 않아요'
  if (tick === ear) return '풀숲에서 윙 소리가 나요. 파리는 보이지 않아요'
  if (real && tick > eye!) return '파리가 눈앞에서 윙윙거려요'
  return '개구리가 가만히 앉아 있어요'
}
