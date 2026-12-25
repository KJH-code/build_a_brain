import { type Point, area, curve, hatch, stroke } from '../ink.ts'
import s from '../scene.module.css'
import { BALL, SHELF } from './juggle.ts'
import { BALLS } from './plan.ts'

/** 넓은 띠에서도 선반과 막이 끊기지 않게 화면 밖까지 그린다 */
const FAR = 760
const INK = { stroke: 'var(--ink)', strokeWidth: 1.8, strokeLinejoin: 'round' } as const

const FACE: Point[] = curve([[-22, -16], [-22, 2], [-16, 18], [0, 27], [16, 18], [22, 2], [22, -16]])
const CHEEK: Point[] = curve([[22, -8], [21, 4], [15, 18], [6, 25]])
const CHEEK_IN: Point[] = curve([[15, -4], [15, 6], [10, 15], [3, 21]])
// 손바닥을 위로 한 손. 손바닥 가운데가 원점이고 손가락이 오른쪽 바깥에 있다
const HAND: Point[] = curve([
  [-8, 21], [-10, 12], [-19, 4], [-23, -5], [-19, -8], [-14, -2], [-8, 1], [2, 2], [10, 0], [16, -7], [21, -14], [25, -12],
  [23, -3], [17, 8], [9, 14], [8, 21],
], 5)
const FOLDS = [-80, -58, -36, 336, 358, 382, 408, 436, 466, 500, -106, -134, -164, -196]

function Hand({ name }: { name: string }) {
  return (
    <>
      <path data-part={`${name}-arm`} className={s.face} style={INK} />
      <path data-part={`${name}-bands`} className={s.trace} style={{ strokeWidth: 3 }} />
      <g data-part={name}>
        <path className={s.face} style={INK} d={area(HAND)} />
        <path className={s.hair} d="M12 4q6 -4 9 -12M9 8q7 -3 12 -11M-15 0q4 5 9 6" />
        <path className={s.fine} d="M-5 17l3 -8M-1 18l3 -8M3 18l3 -8" />
        <path className={s.face} style={INK} d="M-10 16L10 16L11 23L-11 23Z" />
      </g>
    </>
  )
}

const Wing = ({ part }: { part: string }) => (
  <g data-part={part}>
    <path className={s.face} style={{ ...INK, strokeWidth: 1.5 }} d="M-8 0C-8 -14 0 -26 16 -34C26 -38 34 -37 40 -33C32 -28 24 -14 10 0Z" />
    <path className={s.line} d="M22 -36C30 -38 36 -36 40 -33C35 -30 31 -26 28 -22C27 -28 25 -32 22 -36Z" />
    <path className={s.fine} d="M0 -4q6 -12 16 -20M5 -3q7 -10 15 -16" />
  </g>
)

/** 선반 뒤에서 공을 돌리는 저글러와 던진 수를 적는 팻말 */
export function JuggleArt() {
  return (
    <>
      <path className={s.fine} d={FOLDS.map((x, i) => `M${x} -40q${i % 2 ? 5 : -5} 95 0 ${SHELF + 40}`).join('')} />

      <g>
        <path className={s.trace} d={`M22 34L12 ${SHELF}M52 34L62 ${SHELF}M37 36V27`} />
        <path className={s.face} style={INK} d="M4 36H70V98H4Z" />
        <path className={s.hair} d="M7 39H67V95H7Z" />
        <path className={s.line} d="M2 98H72V102H2Z" />
        <path data-part="slots" className={s.hair} style={{ strokeWidth: 1.3 }} />
        <g data-part="none">
          <circle className={s.hair} style={{ strokeWidth: 1.6 }} cx="37" cy="67" r="13" />
          <path className={s.trace} d="M25 79L49 55" />
        </g>
        <path data-part="dots" className={s.line} />
        <g data-part="mark"><path className={s.line} d="M7 -4L12 0L7 4Z" /></g>
      </g>

      <g data-part="body">
        <path className={s.face} style={INK} d="M112 170C112 146 126 134 146 130H166C186 134 200 146 200 170Z" />
        <path className={s.trace} style={{ strokeWidth: 3 }} d="M127 141Q156 149 185 141M118 151Q156 160 194 151" />
      </g>
      <Hand name="left" />
      <Hand name="right" />

      <g data-part="head">
        <path className={s.face} style={INK} d="M-21 -7C-30 -11 -31 7 -21 6ZM21 -7C30 -11 31 7 21 6Z" />
        <path className={s.face} d={area(FACE)} />
        <path className={s.line} d={stroke(FACE, 2.6)} />
        <path className={s.fine} d={hatch(CHEEK, CHEEK_IN, 14)} />
        {(['eye-l', 'eye-r'] as const).map((name) => (
          <g key={name} data-part={name}>
            <ellipse className={s.face} style={{ ...INK, strokeWidth: 1.4 }} rx="6.4" ry="7.4" />
            <circle data-part={`${name}-in`} className={s.line} r="3.2" />
          </g>
        ))}
        <path data-part="mouth" className={s.line} />
        <path data-part="moustache" className={s.line} />
        <path className={s.face} style={{ ...INK, strokeWidth: 1.4 }} d="M-3 1C-8 4 -6 11 0 11C6 11 8 4 3 1" />
        <g data-part="cream">
          <g data-part="drips">
            <path className={s.face} style={INK} d="M-20 12C-20 22 -19 32 -15 32C-11 32 -12 24 -10 22C-7 22 -8 38 -3 38C2 38 0 24 4 23C8 23 7 31 11 31C16 31 18 20 20 12Z" />
          </g>
          <path className={s.face} style={INK} d="M-27 0C-34 -8 -25 -17 -19 -15C-16 -24 -5 -23 -1 -18C5 -25 16 -22 18 -15C27 -17 32 -7 26 0C33 8 26 17 19 16C15 24 4 23 0 18C-5 24 -16 23 -18 16C-27 18 -33 8 -27 0Z" />
          <path className={s.fine} d="M-22 6q4 6 10 4M12 13q8 1 10 -6M-18 -9q4 -5 9 -3M10 -14q6 -1 8 4M-6 10q6 5 12 1" />
          <circle className={s.line} cx="-9" cy="-4" r="4" />
          <circle className={s.line} cx="9" cy="-4" r="4" />
          <circle className={s.face} cx="-8" cy="-5.500" r="1.300" />
          <circle className={s.face} cx="10" cy="-5.500" r="1.300" />
        </g>
        <g data-part="hat">
          <path className={s.line} d="M-21 -15C-23 -34 -14 -44 0 -44C14 -44 23 -34 21 -15Z" />
          <path className={s.line} d="M-33 -19C-26 -13 -14 -12 0 -12C14 -12 26 -13 33 -19C34 -15 28 -8 0 -8C-28 -8 -34 -15 -33 -19Z" />
          <path className={s.hair} style={{ stroke: 'var(--plate)', strokeWidth: 1.4 }} d="M-21 -20Q0 -14 21 -20M-14 -26C-15 -33 -11 -38 -6 -40" />
        </g>
      </g>
      <path className={s.line} d="M156 131L139 123C136 128 136 137 139 142ZM156 131L173 123C176 128 176 137 173 142Z" />
      <circle className={s.face} style={{ ...INK, strokeWidth: 1.4 }} cx="156" cy="132" r="3.500" />

      <g data-part="stars">
        {[[-34, 2], [-18, -14], [18, -14], [34, 2]].map(([x, y]) => (
          <path
            key={x} className={s.face} style={{ ...INK, strokeWidth: 1.5 }}
            d={`M${x} ${y - 8}l2.200 5.200l5.600 .500l-4.300 3.700l1.300 5.500l-4.800 -2.900l-4.800 2.900l1.300 -5.500l-4.300 -3.700l5.600 -.500Z`}
          />
        ))}
      </g>

      <g data-part="pie">
        <ellipse className={s.shade} style={INK} rx="25" ry="22" />
        <ellipse className={s.hair} rx="19" ry="16.500" />
        <path className={s.fine} d="M-22 -4l5 1M-20 9l5 -3M22 -4l-5 1M20 9l-5 -3M-8 -20l2 5M8 -20l-2 5M-8 20l2 -5M8 20l-2 -5" />
      </g>

      <g data-part="gull">
        <Wing part="gull-far" />
        <path data-part="gull-legs" className={s.hair} style={{ strokeWidth: 1.6 }} d="M24 12V21l-5 1M29 12V21l-5 1" />
        <path className={s.face} style={INK} d="M9 -8C13 -16 23 -15 25 -8C36 -9 48 -4 60 1L49 5C42 13 22 15 15 7C12 4 9 -2 9 -8Z" />
        <path className={s.line} d="M46 -5L62 0L60 5L48 4Z" />
        <path className={s.shade} style={{ ...INK, strokeWidth: 1.3 }} d="M10 -9C4 -8 -1 -5 -2 1C2 -1 6 -1 11 -3Z" />
        <circle className={s.line} cx="15.500" cy="-8.500" r="1.900" />
        <path className={s.hair} style={{ strokeWidth: 1.4 }} d="M11 -13L18 -11" />
        <Wing part="gull-near" />
      </g>

      {Array.from({ length: BALLS }, (_, i) => (
        <g key={i} data-part={`ball${i}`} opacity="0">
          <circle className={s.line} r={BALL} />
          <path className={s.hair} style={{ stroke: 'var(--plate)', strokeWidth: 2 }} d="M-7.500 -2Q0 3.500 7.500 -2" />
        </g>
      ))}

      {/* 주머니에서 꺼내는 공은 선반 뒤에서 올라온다 */}
      <path className={s.face} d={`M${-FAR} ${SHELF}H${FAR + 312}V260H${-FAR}Z`} />
      <path className={s.line} d={`M${-FAR} ${SHELF - 1}H${FAR + 312}V${SHELF + 1.4}H${-FAR}Z`} />
      <path className={s.fine} d={Array.from({ length: 60 }, (_, i) => `M${-600 + i * 26 + (i % 3) * 5} ${SHELF + 5}h${12 + (i % 4) * 3}`).join('')} />
    </>
  )
}
