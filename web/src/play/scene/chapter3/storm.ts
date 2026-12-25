import { type Acts, type Ending, counted, tickOf, total } from '../acts.ts'
import { type Move, clamp, lerp, quiver, smooth, swing } from '../motion.ts'
import type { DogFace } from './dogRig.ts'

const DUCK: Move = { wind: 0.14, reach: 0.38, hold: 1, back: 0.9, snap: 1.5 }
/** 천둥이 울리고 이만큼 지나도 숨지 못하면 털이 곤두선다 (틱) */
const LATE = 3

export interface StormPose extends DogFace {
  /** 0 앉아 있음, 1 담요 밑 */
  hide: number
  /** 다시 내다보며 앞발로 담요를 잡은 정도 */
  peek: number
  /** 담요 밑에서 떠는 정도 */
  tremble: number
  /** 한꺼번에 여러 번 받아 담요를 세게 뒤집어쓴 정도 */
  slam: number
  flash: number
  /** 번개 뒤에 다가오는 천둥. 0 창밖, 1 귀. 없으면 -1 */
  thunder: number
  /** 천둥에 창이 울리는 정도 */
  boom: number
  /** 지나가는 차. 0 왼쪽 끝, 1 오른쪽 끝. 없으면 -1 */
  car: number
  /** 떨어지는 냄비. 0 창턱, 1 바닥 */
  pot: number
  /** 바닥에 부딪힌 뒤 지난 틱. 아직이면 -1 */
  clang: number
  breath: number
}

interface Facts {
  light: number | null
  noise: number | null
  /** 빛과 소리가 한 사건인가: 반응해야 하는 케이스 */
  storm: boolean
}

const facts = (acts: Acts): Facts => ({
  light: acts.inputs.eye[0] ?? null, noise: acts.inputs.ear[0] ?? null, storm: acts.want.react > 0,
})

export function pose(acts: Acts, time: number): StormPose {
  const { light, noise, storm } = facts(acts)
  const hits = counted(acts, 'react')
  const finish = ending(acts)
  const first = hits[0]?.t ?? null
  const last = finish.ok || finish.fall === undefined ? first : finish.fall
  // 진짜 천둥이면 계속 숨어 있고, 아니면 곧 내다본다
  const stay = finish.ok ? Infinity : DUCK.hold
  const down = swing(hits.map(({ t }) => ({ t, hold: stay })), time, DUCK)
  const since = last === null ? -1 : time - last
  const wrong = !finish.ok && first !== null
  const peek = wrong ? smooth((since - DUCK.hold) / 0.5) : 0
  const hide = Math.max(down, wrong && since > 0.4 ? 0.36 : 0)
  const out = 1 - clamp(hide)

  const heard = noise === null ? -1 : time - noise
  const seen = light === null ? -1 : time - light
  const missed = !finish.ok && first === null
  const shock = missed ? smooth((time - finish.fall!) / 0.35) : 0
  const lateHide = storm && finish.ok && first! >= noise! + LATE
  const bristle = Math.max(shock, lateHide ? smooth((heard - LATE) / 0.35) * out : 0)
  const start = Math.max(
    heard < 0 ? 0 : smooth(heard / 0.25) * (1 - smooth((heard - (storm ? 9 : 1.6)) / 1)),
    seen < 0 ? 0 : 0.6 * smooth(seen / 0.25) * (1 - smooth((seen - 1.4) / 1)),
  )
  const slam = !finish.ok && wrong && storm && finish.fall === first ? smooth((since - 0.2) / 0.2) : 0
  const dizzy = wrong && storm ? peek : 0
  const shy = wrong && !storm ? peek : 0
  const blink = clamp(1 - Math.abs(((time + 3) % 6) - 2.6) / 0.2) * (1 - start)
  const flicker = seen < 0 || seen > 1.3 ? 0 : 1 - smooth((seen - 0.8) / 0.5) - 0.7 * clamp(1 - Math.abs(seen - 0.28) / 0.1)
  const calm = finish.ok && !storm ? 1 : 0.4
  return {
    hide,
    peek,
    tremble: clamp(hide) * (storm ? 1 : 0.6) * (1 - peek),
    slam,
    flash: storm ? Math.max(0, flicker) : 0,
    thunder: storm && time >= light! + 0.4 ? clamp((seen - 0.4) / (noise! - light! - 0.4)) : -1,
    boom: storm ? quiver(heard / 1.6, 5) * smooth(heard / 0.08) : 0,
    car: storm || light === null ? -1 : clamp((seen + 2) / 5),
    pot: storm || noise === null ? 0 : clamp((heard + 0.75) / 0.75) ** 2,
    clang: storm ? -1 : heard,
    breath: Math.sin(time * 1.3),
    eyes: 1 - blink * (1 - peek),
    wide: Math.max(shock, start * 0.7) * (1 - shy),
    // 창밖의 빛은 왼쪽 위에서, 냄비 소리는 왼쪽 아래에서 온다
    lookX: -3 * start + 3.4 * shy - 1.2 * (1 - start) * (1 - shy),
    lookY: (heard >= 0 && !storm ? 2 : -1.5) * start * (1 - shy) + 1.5 * shy,
    glad: 0,
    worry: Math.max(shock, shy * 0.9, start * 0.5),
    smile: lerp(0.5 * calm, -0.7, Math.max(shock, start * 0.6, shy * 0.3)),
    gape: shock * 0.7,
    tongue: 0,
    dizzy,
    ears: Math.max(start * 0.75 * out, shock * 1.5) * (1 - shy) + 0.5 * dizzy - shy * 0.1 - 0.3 * clamp(hide) * (1 - peek),
    bristle,
  }
}

export function ending(acts: Acts): Ending {
  const { light, noise, storm } = facts(acts)
  const hits = counted(acts, 'react')
  const sum = total(hits)
  const { end } = acts
  if (!storm) {
    if (sum === 0) {
      return {
        ok: true, tick: end,
        text: light !== null && noise !== null ? '차의 불빛과 냄비 소리가 따로 와서 놀라지 않고 앉아 있었어요'
          : light !== null ? '지나가는 차의 불빛이라 그대로 앉아 있었어요' : '냄비가 떨어진 소리라 그대로 앉아 있었어요',
      }
    }
    const fall = hits[0].t
    const from = Math.max(...[light, noise].filter((t) => t !== null && t <= fall).map(Number), -1)
    return {
      ok: false, fall, tick: Math.min(end, fall + 2),
      text: from < 0 ? '아무 일도 없는데 숨었다가 머쓱하게 내다봐요'
        : from === light ? '차의 불빛만 보고 숨었다가 머쓱하게 내다봐요' : '냄비 소리에 숨었다가 머쓱하게 내다봐요',
    }
  }
  if (sum === 0) {
    const fall = Math.min(end, noise! + LATE)
    return { ok: false, fall, tick: Math.min(end, fall + 2), text: '천둥이 치는데 숨지 못해 털이 곤두섰어요' }
  }
  const first = hits[0].t
  if (sum === acts.want.react) {
    return {
      ok: true, tick: Math.max(first, noise!),
      text: first < noise! ? '천둥이 울리기 전에 미리 담요 밑에 숨었어요'
        : first < noise! + LATE ? '천둥소리에 담요 밑으로 쏙 숨었어요' : '털이 곤두섰다가 뒤늦게 담요 밑으로 숨었어요',
    }
  }
  const fall = tickOf(hits, acts.want.react + 1)
  return {
    ok: false, fall, tick: Math.min(end, fall + 2),
    text: fall === first ? '신호가 겹쳐 너무 세게 숨다가 어지러워졌어요' : '한 번이면 되는데 자꾸 숨다가 어지러워졌어요',
  }
}

export function say(acts: Acts, tick: number): string {
  const { light, noise, storm } = facts(acts)
  const hits = counted(acts, 'react')
  const finish = ending(acts)
  if (!finish.ok && tick >= finish.tick) return finish.text
  if (hits.some(({ t }) => t === tick)) return '강아지가 담요 밑으로 쏙 숨었어요'
  if (tick === light) return storm ? '창밖에 번개가 쳤어요' : '지나가는 차의 불빛이 창을 비췄어요'
  if (tick === noise) return storm ? '천둥이 크게 울렸어요' : '냄비가 바닥에 떨어졌어요'
  if (!finish.ok && hits.length === 0 && tick >= finish.fall!) return '강아지의 털이 곤두서요'
  if (hits.some(({ t }) => t < tick)) return finish.ok || tick < hits[0].t + 2 ? '강아지가 담요 밑에 숨어 있어요' : '강아지가 담요 밖을 내다봐요'
  if (storm && tick > light! && tick < noise!) return '천둥소리가 다가오고 있어요'
  return '강아지가 창가에 앉아 있어요'
}
