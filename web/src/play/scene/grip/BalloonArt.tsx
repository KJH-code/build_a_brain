import { type Point, area, curve, hatch, stroke } from '../ink.ts'
import s from '../scene.module.css'
import { BabyHead } from './BabyHead.tsx'
import { Limb } from './Limb.tsx'

// 풍선은 매듭이 원점이고 위로 부푼다
const SKIN: Point[] = curve([[0, 0], [-15, -12], [-25, -32], [-20, -52], [0, -61], [20, -52], [25, -32], [15, -12], [0, 0]])
const RIGHT: Point[] = curve([[1, -1], [15, -12], [25, -32], [20, -52], [6, -60]])
const RIGHT_IN: Point[] = curve([[0, -7], [8, -16], [15, -32], [12, -47], [3, -55]])
const BODY: Point[] = curve([[-17, 0], [-26, 20], [-29, 42], [-18, 53], [0, 55], [18, 53], [28, 42], [25, 20], [16, 0]])
const VANE: Point[] = curve([[0, 1], [6, -6], [20, -10], [36, -10], [50, -4], [38, 3], [30, 4], [26, 1], [22, 5], [10, 6], [0, 1]], 5)

export function BalloonArt() {
  return (
    <>
      <path className={s.hair} style={{ strokeWidth: 1.4 }} d="M-420 149H720" />
      <path className={s.fine} d="M-60 154h42M14 155h66M158 154h74M262 156h44M-240 155h90M380 154h80" />
      <path data-part="wind" className={s.hair} style={{ stroke: 'var(--ink-soft)', strokeWidth: 1.3 }} />
      <path data-part="string" className={s.hair} style={{ strokeWidth: 1.6 }} />
      <g data-part="balloon">
        <path className={s.face} d={area(SKIN)} />
        <path className={s.fine} d={hatch(RIGHT, RIGHT_IN, 26, { lo: 0.05, hi: 0.95 })} />
        <path className={s.line} d={stroke(SKIN, 2.6, 'even')} />
        <path className={s.hair} style={{ strokeWidth: 1.8 }} d="M-16 -36q0 -11 9 -16" />
        <path className={s.line} d="M0 -2L-5 5Q0 3 5 5Z" />
      </g>
      <path data-part="scraps" className={s.line} />

      <g data-part="baby">
        <Limb name="leg-far" width={15} />
        <path className={s.face} d={area(BODY)} transform="translate(92 92)" />
        <g transform="translate(92 92)">
          <path className={s.line} d={stroke(BODY, 2.4, 'even')} />
          <path className={s.fine} d={hatch(curve([[-26, 18], [-29, 42], [-18, 53], [0, 55]]), curve([[-16, 20], [-18, 38], [-10, 45], [2, 47]]), 22)} />
          <path className={s.hair} d="M-10 5q10 7 20 0" style={{ strokeWidth: 1.4 }} />
          <circle className={s.line} cx="0" cy="20" r="1.7" />
          <circle className={s.line} cx="0" cy="32" r="1.7" />
        </g>
        <Limb name="rest" width={13} />
        <Limb name="leg" width={16} />
        <path data-part="toes" className={s.hair} style={{ strokeWidth: 1.2 }} />
        <BabyHead />
      </g>
      <Limb name="arm" width={13} />
      <path data-part="cuff" className={s.hair} style={{ strokeWidth: 1.6 }} />
      <g data-part="hand">
        <path data-part="hand-line" className={s.hair} style={{ strokeWidth: 8.6 }} />
        <circle className={s.line} r="9.4" />
        <path data-part="hand-face" className={s.hair} style={{ stroke: 'var(--plate)', strokeWidth: 5.6 }} />
        <circle className={s.face} r="7.800" />
        <path data-part="string-in" className={s.hair} style={{ strokeWidth: 1.6 }} d="M3 -9L-1 9" />
        <g data-part="fist">
          <circle className={s.face} r="7.800" />
          <path className={s.hair} style={{ strokeWidth: 1.4 }} d="M-7 -3.500h9q4 0 4 3.500M-7.500 .5h9M-7 4h8M3 -7q5 2 5 7" />
        </g>
      </g>
      <path data-part="tickle" className={s.hair} style={{ strokeWidth: 1.6 }} />
      <g data-part="feather">
        <path className={s.face} d={area(VANE)} />
        <path className={s.line} d={stroke(VANE, 1.6, 'even')} />
        <path className={s.hair} d="M-14 6Q12 -3 46 -5M5 0l2 -4M10 -1l3 -5M15 -2l4 -6M20 -3l4 -6M25 -3l5 -6M30 -4l5 -5M35 -4l5 -4M8 0l5 4M14 -1l5 4M28 -3l5 5M34 -4l5 4" />
      </g>
    </>
  )
}
