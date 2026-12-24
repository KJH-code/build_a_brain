/*
 * 지도 도판의 기하. 화면 폭에 따른 세 구도와 장마다의 레벨 수만으로 모든 자리가 정해진다.
 * 좌표의 원점은 척수 중심선의 맨 위다. x 는 중심선에서 잰다.
 */

export type Mode = 'wide' | 'medium' | 'narrow'

interface Spec {
  /** 척수가 가장 굵은 곳의 반폭 */
  half: number
  /** 중심선에서 신경 끝까지 */
  reach: number
  /** 신경이 척수에서 나와 한 줄로 모이는 곳까지 */
  root: number
  /** 첫 분절 위로 드러난 척수 */
  head: number
  /** 분절 위 끝에서 첫 레벨까지, 레벨 사이, 마지막 레벨에서 분절 아래 끝까지 */
  first: number
  step: number
  last: number
  /** 마지막 분절 아래 말총 */
  tail: number
  /** 레벨을 양쪽에 번갈아 놓는가 */
  bothSides: boolean
}

export const SPECS: Record<Mode, Spec> = {
  wide: { half: 46, reach: 236, root: 34, head: 246, first: 46, step: 44, last: 52, tail: 270, bothSides: true },
  medium: { half: 34, reach: 126, root: 22, head: 262, first: 46, step: 50, last: 54, tail: 330, bothSides: true },
  narrow: { half: 17, reach: 58, root: 12, head: 44, first: 88, step: 74, last: 44, tail: 120, bothSides: false },
}

export interface PlacedLevel {
  y: number
  /** 1 = 오른쪽, -1 = 왼쪽 */
  side: 1 | -1
}

export interface Segment {
  top: number
  bottom: number
  /** 장 이름과 지시선의 높이 */
  titleY: number
  levels: PlacedLevel[]
}

export interface Plate {
  segments: Segment[]
  /** 마지막 분절의 아래 끝 */
  end: number
  height: number
}

export function placePlate(mode: Mode, counts: readonly number[]): Plate {
  const spec = SPECS[mode]
  const segments: Segment[] = []
  let top = spec.head
  for (const count of counts) {
    const levels = Array.from({ length: count }, (_, i): PlacedLevel => ({
      y: top + spec.first + i * spec.step,
      side: spec.bothSides && i % 2 === 1 ? -1 : 1,
    }))
    const bottom = top + spec.first + Math.max(0, count - 1) * spec.step + spec.last
    segments.push({ top, bottom, titleY: top + 32, levels })
    top = bottom
  }
  return { segments, end: top, height: top + spec.tail }
}

const n = (x: number) => Math.round(x * 10) / 10
const bump = (y: number, at: number, width: number) => Math.exp(-(((y - at) / width) ** 2))

/** 척수가 뾰족하게 끝나는 자리 */
const coneEnd = (mode: Mode, plate: Plate) => plate.end + SPECS[mode].tail * 0.3

/** 높이 y 에서 척수의 반폭. 목과 허리에서 굵고, 분절 사이가 잘록하고, 아래에서 뾰족해진다 */
export function cordHalf(mode: Mode, plate: Plate, y: number): number {
  const { half } = SPECS[mode]
  const swell = 0.84
    + 0.16 * bump(y, plate.height * 0.3, plate.height * 0.13)
    + 0.13 * bump(y, plate.height * 0.68, plate.height * 0.1)
  let w = half * swell
  for (const seg of plate.segments) w -= half * 0.09 * bump(y, seg.top, 9)
  const coneStart = plate.end - 40
  if (y > coneStart) {
    const t = Math.min(1, (y - coneStart) / (coneEnd(mode, plate) - coneStart))
    w *= 1 - t ** 1.7
  }
  return w
}

export interface CordArt {
  outline: string
  /** 가운데 틈새와 양옆 고랑 */
  grooves: string
  /** 한쪽 면의 음영선 */
  hatch: string
  /** 분절 경계 */
  bands: string
  /** 말총 */
  tail: string
  /** 잘린 윗면 */
  cut: { rx: number; ry: number; y: number; grey: string }
}

export function drawCord(mode: Mode, plate: Plate): CordArt {
  const { half } = SPECS[mode]
  const at = (y: number) => cordHalf(mode, plate, y)
  const cone = coneEnd(mode, plate)
  const rx = at(0)
  const ry = rx * 0.42
  const top = ry + 2

  const left: string[] = []
  const right: string[] = []
  for (let y = top; y < cone; y += 6) {
    left.push(`${n(-at(y))} ${n(y)}`)
    right.unshift(`${n(at(y))} ${n(y)}`)
  }
  const outline = `M${left.join('L')}L0 ${n(cone)}L${right.join('L')}`

  const line = (offset: number, from: number, to: number) => {
    const points: string[] = []
    for (let y = from; y < to; y += 8) points.push(`${n(offset * at(y))} ${n(y)}`)
    return `M${points.join('L')}`
  }
  const grooves = [
    line(0, top + ry, cone - 4), line(-0.52, top + ry * 0.8, plate.end), line(0.52, top + ry * 0.8, plate.end),
  ].join('')

  let hatch = ''
  const gap = half > 20 ? 5 : 4
  for (let y = top + ry, i = 0; y < cone - 8; y += gap, i++) {
    const w = at(y)
    // 두 주기를 겹쳐 손으로 그은 듯 길이가 고르지 않게 한다
    const length = w * (0.2 + 0.09 * Math.sin(i * 1.7) + 0.06 * Math.sin(i * 0.37))
    hatch += `M${n(w - 1)} ${n(y)}q${n(-length / 2)} 2.5 ${n(-length)} 2`
  }

  let bands = ''
  for (const { top: y } of plate.segments) {
    const w = at(y)
    const sag = half * 0.16
    bands += `M${n(-w)} ${n(y)}Q0 ${n(y + sag * 2)} ${n(w)} ${n(y)}`
      + `M${n(-w)} ${n(y + 4)}Q0 ${n(y + 4 + sag * 2)} ${n(w)} ${n(y + 4)}`
  }

  let tail = ''
  const strands = half > 20 ? 9 : 5
  for (let i = 0; i < strands; i++) {
    const u = (i / (strands - 1)) * 2 - 1
    const y0 = plate.end - 8 + (1 - Math.abs(u)) * (cone - plate.end)
    const x0 = Math.sign(u) * at(y0) * 0.96
    const y1 = plate.height - 14 - Math.abs(u) * 34 - (i % 2) * 16
    const dy = y1 - y0
    tail += `M${n(x0)} ${n(y0)}C${n(x0 + u * 3)} ${n(y0 + dy * 0.4)} ${n(u * half * 0.34)} ${n(y0 + dy * 0.55)}`
      + ` ${n(u * half * 0.82)} ${n(y1)}`
  }

  // 나비 모양 회백질
  const g = (x: number, y: number) => `${n(x * rx)} ${n(top + y * ry)}`
  const grey = `M${g(-0.1, -0.1)}Q${g(-0.3, -0.18)} ${g(-0.52, -0.62)}Q${g(-0.62, -0.62)} ${g(-0.5, -0.05)}`
    + `Q${g(-0.68, 0.5)} ${g(-0.42, 0.56)}Q${g(-0.24, 0.5)} ${g(-0.1, 0.12)}L${g(0.1, 0.12)}`
    + `Q${g(0.24, 0.5)} ${g(0.42, 0.56)}Q${g(0.68, 0.5)} ${g(0.5, -0.05)}`
    + `Q${g(0.62, -0.62)} ${g(0.52, -0.62)}Q${g(0.3, -0.18)} ${g(0.1, -0.1)}Z`

  return { outline, grooves, hatch, bands, tail, cut: { rx: n(rx), ry: n(ry), y: n(top), grey } }
}

export interface NerveArt {
  /** 척수 고랑에서 나오는 잔뿌리 */
  rootlets: string
  /** 잔뿌리가 모인 곳에서 레벨까지. 척수 쪽에서 시작한다 */
  trunk: string
  /** 신경절 */
  knot: { x: number; y: number }
  end: { x: number; y: number }
}

export function drawNerve(mode: Mode, plate: Plate, { y, side }: PlacedLevel): NerveArt {
  const spec = SPECS[mode]
  const small = spec.half <= 20
  const rootY = y - (small ? 12 : 20)
  const w = cordHalf(mode, plate, rootY)
  const joinX = w + spec.root
  const joinY = rootY + (small ? 3 : 6)
  let rootlets = ''
  const count = small ? 3 : 5
  const spread = small ? 5 : 6
  for (let i = 0; i < count; i++) {
    const y0 = rootY + (i - (count - 1) / 2) * spread - 4
    rootlets += `M${n(side * w * 0.52)} ${n(y0)}Q${n(side * w)} ${n(y0 + 1)} ${n(side * joinX)} ${n(joinY)}`
  }
  const length = spec.reach - joinX
  const trunk = `M${n(side * joinX)} ${n(joinY)}C${n(side * (joinX + length * 0.4))} ${n(joinY + 2)}`
    + ` ${n(side * (spec.reach - length * 0.45))} ${n(y)} ${n(side * spec.reach)} ${n(y)}`
  return {
    rootlets,
    trunk,
    knot: { x: n(side * joinX), y: n(joinY) },
    end: { x: n(side * spec.reach), y: n(y) },
  }
}
