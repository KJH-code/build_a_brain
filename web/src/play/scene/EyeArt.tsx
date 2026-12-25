import { type Point, curve, hatch, open, stroke } from './ink.ts'
import s from './scene.module.css'

const ring = (r: number, from: number, to: number, count: number) => Array.from({ length: count }, (_, i) => {
  const a = (i / count) * Math.PI * 2
  const far = to - ((i * 7) % 5) * 1.6
  return `M${(Math.cos(a) * from).toFixed(1)} ${(Math.sin(a) * from).toFixed(1)}L${(Math.cos(a) * Math.min(far, r)).toFixed(1)} ${(Math.sin(a) * Math.min(far, r)).toFixed(1)}`
}).join('')

const NOSE: Point[] = curve([[30, 26], [36, 48], [30, 78], [20, 108], [14, 150]])
const NOSE_IN: Point[] = curve([[44, 32], [50, 52], [42, 80], [34, 106], [28, 138]])
const BROW_LOW: Point[] = curve([[52, 32], [100, 17], [160, 10], [222, 16], [268, 38]])
const BROW_TOP: Point[] = curve([[60, 18], [112, 5], [170, 0], [232, 8], [274, 36]])
const BAG: Point[] = curve([[84, 128], [120, 141], [170, 145], [222, 130]])
const BAG_LOW: Point[] = curve([[92, 138], [126, 150], [172, 153], [220, 141]])
/** 보풀 뭉치: 여러 번 감긴 실 한 가닥 */
const FLUFF: Point[] = curve([
  [-9, 3], [-6, -4], [1, -7], [7, -3], [6, 4], [-1, 7], [-6, 3], [-4, -3], [3, -4], [5, 1], [0, 4], [-3, 0], [2, -2], [9, 2], [10, 7],
], 5)

/** 눈을 앞에서 크게 본 도판. 움직이는 조각에는 data-part 를 붙인다 */
export function EyeArt() {
  return (
    <>
      <clipPath id="scene-eye"><path data-part="gap" /></clipPath>
      <path className={s.line} d={stroke(NOSE, 1.6, 'fade')} />
      <path className={s.fine} d={hatch(NOSE, NOSE_IN, 17, { lo: 0.05, hi: 0.95, from: 0.12, lean: 0.03 })} />
      <g data-part="brow">
        <path className={s.hair} strokeWidth="1.3" d={hatch(BROW_LOW, BROW_TOP, 46, { lean: 0.07, to: 1.1 })} />
        <path className={s.hair} d={hatch(BROW_LOW, BROW_TOP, 37, { lo: 0.03, hi: 0.97, lean: 0.11, from: 0.1 })} />
      </g>
      <path className={s.fine} d={hatch(BAG, BAG_LOW, 24, { lean: -0.03 })} />
      <path className={s.soft} d={stroke(BAG, 1)} />

      <path data-part="white" className={s.face} />
      <g data-part="ball" clipPath="url(#scene-eye)">
        <path
          className={s.fine}
          d="M70 97q12 -5 18 -2t14 -3M74 101q12 2 20 -1M238 87q-12 -3 -19 1t-12 0M234 91q-10 4 -17 3"
        />
        <g data-part="iris">
          <circle className={s.shade} r="34" />
          <circle className={s.hair} r="34" style={{ strokeWidth: 3 }} />
          <path className={s.hair} d={ring(33, 32, 22, 60)} />
          <path className={s.fine} d={ring(33, 14, 25, 44)} />
          <circle data-part="pupil" className={s.line} r="14" />
          <path className={s.face} d="M-19 -12a7 8 0 1 1 9 5a10 10 0 0 0 -9 -5Z" />
          <circle className={s.face} cx="12" cy="11" r="2.4" />
        </g>
        <path data-part="shade" className={s.fine} />
      </g>
      <path data-part="corner" className={s.line} d={stroke(curve([[60, 97], [66, 92], [73, 95], [67, 100], [60, 98]], 4), 1.2, 'even')} />
      <path data-part="skin" className={s.face} />
      <path data-part="fold" className={s.fine} />
      <path data-part="crease" className={s.line} />
      <path data-part="lower" className={s.line} />
      <path data-part="lowlash" className={s.line} />
      <path data-part="upper" className={s.line} />
      <path data-part="lashes" className={s.line} />
      <path data-part="wrinkle" className={s.hair} />
      <g data-part="tear">
        <path className={s.face} d="M0 -9C2 -3 6 1 6 6A6 6 0 0 1 -6 6C-6 1 -2 -3 0 -9Z" />
        <path className={s.hair} style={{ strokeWidth: 1.4 }} d="M0 -9C2 -3 6 1 6 6A6 6 0 0 1 -6 6C-6 1 -2 -3 0 -9Z" />
        <path className={s.fine} d="M-3 6a3 3 0 0 0 3 3" />
      </g>
      <path data-part="trail" className={s.soft} />
      <g data-part="dust">
        <circle className={s.face} r="9" />
        <path className={s.hair} style={{ stroke: 'var(--plate)', strokeWidth: 4 }} d={open(FLUFF)} />
        <path className={s.hair} style={{ strokeWidth: 1.2 }} d={open(FLUFF)} />
        <path className={s.hair} d="M-7 -5l-2 -1M-3 -9l0 -2M5 -8l1 -2M9 -1l2 -1M4 8l1 2M-4 8l-1 2M-9 7q3 1 5 -2M-8 -1q-3 -2 -2 -5q2 -3 5 -1" />
      </g>
      <path data-part="flick" className={s.hair} style={{ strokeWidth: 1.6 }} />
    </>
  )
}
