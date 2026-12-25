import { type Acts, type Ending, counted, tickOf, total } from './acts.ts'
import { type Beat, type Move, clamp, lerp, smooth, swing } from './motion.ts'

const BLINK: Move = { wind: 0.16, reach: 0.3, hold: 0.75, back: 1.1, snap: 1.5 }
/** 눈꺼풀이 먼지에 닿는 때 */
const TOUCH = 0.22
/** 끝까지 감지 않으면 먼지가 눈에 붙는 틱. 아파하는 모습이 보이게 끝보다 앞이다 */
const landing = (acts: Acts): number => acts.end - 3
/** 눈동자가 바라보는 가운데 */
export const GAZE = [154, 82] as const

/** 먼지가 날아온 틱. 없으면 null */
const dustTick = (acts: Acts): number | null => acts.inputs.eye[0] ?? null

export interface EyePose {
  /** 0 뜸, 1 감음. 1 을 넘거나 0 아래로 내려가기도 한다 */
  lid: number
  /** 눈꺼풀보다 조금 늦게 따라가는 속눈썹 */
  lash: number
  /** 먼지가 스쳐서 떨리는 속눈썹 */
  brush: number
  /** 꽉 감아 생기는 주름 */
  squeeze: number
  frown: number
  lookX: number
  lookY: number
  pupil: number
  /** 먼지가 보이는가 0..1 */
  dust: number
  dustX: number
  dustY: number
  dustTurn: number
  /** 튕겨 낼 때의 짧은 선 */
  flick: number
  flickX: number
  flickY: number
  tear: number
}

/** 튕겨 내지 않았을 때 먼지가 있는 자리 */
function drift(time: number, came: number, end: number, lands: boolean): [number, number] {
  if (time < came) {
    const k = clamp((time + 1) / (came + 1))
    return [lerp(322, 224, k), lerp(14, 38, k) + Math.sin(k * Math.PI * 2) * 9]
  }
  const near = clamp((time - came) / (end - 1 - came))
  const loose = smooth((time - came) / 2) * lerp(20, 8, near)
  const turn = (time - came) * 1.15
  // 튕겨 나갈 먼지는 눈동자까지 다가가지 않는다
  const [toX, toY] = lands ? [186, 72] : [226, 46]
  const x = lerp(224, toX, near) - loose * Math.sin(turn)
  const y = lerp(38, toY, near) + loose * 0.7 * (1 - Math.cos(turn))
  // 끝까지 감기지 않으면 눈으로 뛰어든다
  const dive = lands ? clamp(time - end + 1) ** 2 : 0
  return [lerp(x, 196, dive), lerp(y, 92, dive)]
}

export function pose(acts: Acts, time: number): EyePose {
  const hits = counted(acts, 'lid')
  const came = dustTick(acts)
  const finish = ending(acts)
  // 먼지보다 먼저 감았으면 먼지가 올 때까지 감고 있는다
  const before = came === null ? [] : hits.filter(({ t }) => t < came)
  const beats = hits.map(({ t }): Beat => (t === before.at(-1)?.t ? { t, hold: came! + 0.75 - t } : { t }))
  const flung = came === null || hits.length === 0 ? null : (before.length > 0 ? came : hits[0].t) + TOUCH

  const stuck = came !== null && hits.length === 0
  const lands = stuck ? landing(acts) : acts.end
  const hurt = stuck ? clamp((time - lands) / 0.35) : 0
  const bad = finish.ok || stuck ? 0 : smooth((time - finish.tick) / 0.4)
  const now = hits.findLast(({ t }) => t <= time)
  const tight = now && now.n > 1 ? smooth((time - now.t) / 0.35) * (1 - smooth((time - now.t - 0.8) / 1.2)) : 0

  let dust = 0
  let spot: [number, number] = [GAZE[0], GAZE[1]]
  let hit = spot
  let watch = 0
  let flick = 0
  if (came !== null) {
    dust = 1
    watch = smooth((time + 1) / 1.5)
    spot = drift(flung === null ? time : Math.min(time, flung), came, lands, stuck)
    if (flung !== null && time > flung) {
      const u = time - flung
      hit = spot
      spot = [spot[0] + 105 * u, spot[1] - 78 * u + 34 * u * u]
      dust = 1 - smooth((u - 1.2) / 0.5)
      watch *= 1 - smooth((u - 0.7) / 0.8)
      flick = 1 - smooth((u - 0.35) / 0.5)
    }
  }
  // 먼지가 뛰어들기 직전에는 눈이 커진다
  const alarm = stuck ? smooth(time - lands + 1.2) * (1 - hurt) : 0
  const lid = swing(beats, time, BLINK) - alarm * 0.12 + hurt * 0.5
  return {
    lid,
    lash: swing(beats, time - 0.08, BLINK) + hurt * 0.5,
    brush: came === null || flung !== null && time > flung ? 0
      : clamp(1 - Math.abs(time - came - 0.4) / 0.8),
    squeeze: clamp(Math.max(tight, hurt, bad * clamp(lid) * 0.6)),
    frown: Math.max(hurt, bad * 0.8, tight),
    lookX: clamp((spot[0] - GAZE[0]) * 0.2, -16, 16) * watch,
    lookY: clamp((spot[1] - GAZE[1]) * 0.18, -8, 8) * watch,
    pupil: 1 - 0.3 * alarm - 0.25 * hurt,
    dust,
    dustX: spot[0],
    dustY: spot[1],
    dustTurn: Math.min(time, lands) * 50,
    flick,
    flickX: hit[0],
    flickY: hit[1],
    tear: stuck ? smooth((time - lands - 0.2) / 2) : 0,
  }
}

export function ending(acts: Acts): Ending {
  const hits = counted(acts, 'lid')
  const sum = total(hits)
  const came = dustTick(acts)
  if (came === null) {
    return sum === 0
      ? { ok: true, tick: acts.end, text: '날아온 것이 없어 눈을 편하게 뜨고 있었어요' }
      : { ok: false, tick: hits[0].t, text: '날아온 것이 없는데 눈을 깜빡였어요' }
  }
  if (sum === 0) return { ok: false, tick: acts.end, fall: landing(acts), text: '눈을 감지 못해 먼지가 눈에 들어갔어요' }
  if (sum === 1) return { ok: true, tick: Math.max(came, hits[0].t), text: '눈을 감아 먼지를 튕겨 냈어요' }
  const tick = tickOf(hits, 2)
  return {
    ok: false, tick,
    text: tick === hits[0].t ? '한꺼번에 여러 신호를 받아 눈을 너무 꽉 감았어요' : '한 번이면 되는데 눈을 또 깜빡였어요',
  }
}

export function say(acts: Acts, tick: number): string {
  const hits = counted(acts, 'lid')
  const came = dustTick(acts)
  const finish = ending(acts)
  if (hits.some(({ t }) => t === tick)) return '눈꺼풀이 감겼어요'
  if (came === null) return '눈을 뜨고 있어요'
  if (hits.length === 0 && tick >= landing(acts)) return `${finish.text}. 눈물이 맺혔어요`
  if (hits.length > 0 && tick >= Math.max(came, hits[0].t)) return '먼지가 튕겨 나갔어요'
  if (tick < came) return '먼지가 눈 쪽으로 날아와요'
  return tick === came ? '먼지가 속눈썹을 스쳤어요' : '먼지가 눈앞에서 맴돌아요'
}
