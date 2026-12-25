export const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v))
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k
/** 0에서 1까지 부드럽게. 범위 밖은 끝값이다 */
export const smooth = (v: number): number => {
  const x = clamp(v)
  return x * x * (3 - 2 * x)
}
/** 0에서 1로 가며 조금 넘어갔다 돌아온다 */
export const over = (v: number): number => {
  const x = clamp(v) - 1
  return 1 + 2.2 * x ** 3 + 1.2 * x ** 2
}
/** 맞은 살이 떨리다 가라앉는다. u 는 맞은 뒤 지난 틱 */
export const quiver = (u: number, turns: number): number => (
  u < 0 ? 0 : Math.cos(u * turns * 2 * Math.PI) * Math.exp(-u * 2.6)
)

export interface Beat {
  t: number
  /** 가장 강한 자세로 머무는 끝 (t 부터 센 틱). 없으면 Move 의 것 */
  hold?: number
}

/** 신호 한 번에 몸이 움직이는 모양. 길이는 모두 틱이다 */
export interface Move {
  /** 움직이기 바로 앞에 반대로 물러나는 크기 */
  wind: number
  /** 닿을 때까지. 멈춘 위상(0.5)보다 앞이어야 멈춘 그림이 가장 강하다 */
  reach: number
  hold: number
  /** 돌아오는 데 걸리는 틱 */
  back: number
  /** 1 보다 크면 갈수록 빨라지고, 작으면 처음이 빠르다 */
  snap: number
}

const WIND_TIME = 0.45

/** 지금 몸이 얼마나 움직였는가. 0 은 쉬는 자세, 1 은 가장 강한 자세다. 다음 신호가 가까우면 그 앞에서 돌아온다 */
export function swing(beats: readonly Beat[], time: number, move: Move): number {
  const i = beats.findLastIndex((b) => b.t <= time)
  const now = i < 0 ? null : beats[i]
  const next = beats.at(i + 1)
  let v = 0
  if (now) {
    const u = time - now.t
    const room = next ? next.t - now.t : Infinity
    const go = Math.min(now.hold ?? move.hold, room - 0.45)
    const rest = Math.min(go + move.back, room - 0.1)
    if (u < move.reach) v = lerp(-move.wind, 1, (u / move.reach) ** move.snap)
    else v = u < go ? 1 : 1 - over((u - go) / (rest - go))
  }
  return next ? v - move.wind * smooth((time - next.t) / WIND_TIME + 1) : v
}
