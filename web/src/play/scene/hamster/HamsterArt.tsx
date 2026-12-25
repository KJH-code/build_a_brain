import { type Point, area, curve, hatch, open, stroke } from '../ink.ts'
import s from '../scene.module.css'
import { BIRDS, TRAYS } from './pose.ts'
import h from './hamster.module.css'
import { seed } from './shapes.ts'

const FAR = 760
const EAR: Point[] = curve([[-13, 14], [-17, -2], [-6, -14], [8, -9], [14, 8]])
const EAR_IN: Point[] = curve([[-8, 11], [-10, 0], [-4, -7], [4, -4], [8, 7]])
// 손은 손바닥 가운데가 원점이고 손끝이 왼쪽이다
const FINGERS: Point[] = curve([[34, 0], [12, 1], [-8, 3], [-26, -3], [-37, -9], [-42, -6], [-38, 1], [-24, 10], [-4, 17], [18, 19], [40, 17]])
const THUMB: Point[] = curve([[36, -4], [22, -10], [6, -15], [-6, -16], [-9, -11], [-2, -7], [10, -2], [20, 4]])
const PUFF: Point[] = curve([[-15, 2], [-13, -11], [0, -17], [12, -10], [17, 0], [12, 12], [0, 16], [-11, 12], [-15, 2]])

function Paw({ name }: { name: string }) {
  return (
    <g data-part={name}>
      <path className={h.edge} d="M-11 16C-14 4 -12 -7 0 -8C12 -7 14 4 11 16Z" />
      <path className={s.hair} style={{ strokeWidth: 1.2 }} d="M-4 -7v7M4 -7v7" />
    </g>
  )
}

function Bird({ name }: { name: string }) {
  return (
    <g data-part={name}>
      <path className={s.hair} style={{ strokeWidth: 1.3 }} d="M-4 14v7M5 14v7M-8 21h8M1 21h8" />
      <path className={s.line} d="M13 1L27 -4L25 1L28 5L14 8Z" />
      <path className={s.face} d={area(PUFF)} />
      <path className={s.line} d={stroke(PUFF, 2, 'even')} />
      <path className={s.fine} d="M-3 13q6 1 11 -4M0 9q5 0 8 -4M-2 -18l-2 -5M1 -18l1 -6" />
      <path className={s.hair} style={{ strokeWidth: 1.3 }} d="M1 0Q12 -2 13 5Q6 9 1 0" />
      <g data-part={`${name}-open`}>
        <path className={s.line} d="M-13 -8L-27 -12L-14 -2L-23 5L-12 3Z" />
        <circle className={s.line} cx="-5" cy="-6" r="2.400" />
      </g>
      <g data-part={`${name}-shut`}>
        <path className={s.line} d="M-14 -5L-23 -1L-14 2Z" />
        <path className={h.bold} style={{ strokeWidth: 1.5 }} d="M-9 -5q3 -4 6 0" />
      </g>
    </g>
  )
}

/** 상 앞에 앉은 햄스터. 볼 속은 도판처럼 들여다보인다 */
export function HamsterArt() {
  const edge: Point[] = [[-FAR, 150], [156, 149], [312 + FAR, 150]]
  return (
    <>
      <path className={s.face} d="M44 156C40 128 52 104 90 104C128 104 140 128 136 156Z" />
      <path className={s.line} d={stroke(curve([[43, 156], [44, 128], [58, 106]]), 2.4)} />
      <path className={s.line} d={stroke(curve([[137, 156], [136, 128], [122, 106]]), 2.4)} />
      <path className={s.fine} d={hatch(curve([[136, 122], [137, 148]]), curve([[122, 126], [122, 148]]), 9)} />

      <g data-part="head">
        {[[50, 22, -24], [130, 22, 24]].map(([x, y, turn]) => (
          <g key={x} transform={`translate(${x} ${y}) rotate(${turn}) scale(${x < 90 ? 1 : -1} 1)`}>
            <path className={s.face} d={area(EAR)} />
            <path className={s.shade} d={area(EAR_IN)} />
            <path className={s.line} d={stroke(EAR, 2.6)} />
            <path className={s.fine} d={open(EAR_IN)} />
          </g>
        ))}
        <path data-part="face" className={s.face} />
        <path className={s.fine} d={hatch(curve([[74, 15], [90, 13], [106, 15]]), curve([[84, 42], [90, 46], [96, 42]]), 11)} />
        <path data-part="pouches" className={h.pouch} />
        <path data-part="cheekseeds" className={h.seed} />
        <path data-part="outline" className={s.line} />
        <path data-part="fur" className={s.fine} />
        <g data-part="look">
          <g data-part="eyes">
            <circle className={s.line} cx="68" cy="56" r="7.200" />
            <circle className={s.line} cx="112" cy="56" r="7.200" />
            <g data-part="glint">
              <circle className={s.face} cx="68" cy="54" r="2.400" />
              <circle className={s.face} cx="112" cy="54" r="2.400" />
            </g>
          </g>
          <path data-part="happy" className={h.bold} style={{ strokeWidth: 2.6 }} d="M60 58q8 -11 16 0M104 58q8 -11 16 0" />
          <path data-part="brows" className={h.bold} />
          <path className={s.line} d="M85 68Q90 65.500 95 68Q94 73 90 74Q86 73 85 68Z" />
          <path data-part="lips" className={h.bold} />
          <path data-part="mouth" className={s.line} />
          <path data-part="teeth" className={h.edge} style={{ strokeWidth: 0.9 }} d="M86 78h4v6h-4ZM90 78h4v6h-4Z" />
          <path className={s.hair} d="M62 73L40 68M62 77L38 78M118 73L140 68M118 77L142 78" />
        </g>
        <path data-part="sweat" className={h.edge} style={{ strokeWidth: 1.2 }} d="M132 26C137 34 138 41 132 42C126 41 127 34 132 26Z" />
        <path data-part="note" className={h.bold} d="M139 20q5 -5 9 0q4 5 9 0M144 9q4 -4 7 0q3 4 7 0" />
        <path data-part="cheer" className={h.bold} d="M29 30l-9 -7M24 42l-11 -3M151 30l9 -7M156 42l11 -3" />
      </g>

      <g data-part="branch">
        <path className={s.line} d={stroke(curve([[166, 74], [214, 71], [270, 73], [330, 67], [FAR, 40]]), 4.5, 'even')} />
        <path className={s.hair} d="M184 71q-6 -8 -14 -8M296 70q8 6 18 5" />
      </g>
      {Array.from({ length: BIRDS }, (_, i) => <Bird key={i} name={`bird${i}`} />)}

      <path className={s.face} d={`${open(edge)}V230H${-FAR}Z`} />
      <path className={s.line} d={stroke(edge, 2.2, 'even')} />
      <path className={s.fine} d={hatch([[-300, 151], [612, 151]], [[-306, 160], [606, 160]], 130)} />

      {Array.from({ length: TRAYS }, (_, i) => (
        <g key={i} data-part={`tray${i}`}>
          <path data-part={`tray${i}-rim`} className={h.edge} />
          <path data-part={`tray${i}-slots`} className={h.slot} />
        </g>
      ))}
      {/* 담을 씨앗이 든 그릇 */}
      <path className={h.seed} d={[[8, 137, -50], [17, 133, 20], [27, 136, 65], [21, 128, -30]].map(([x, y, a]) => seed(x, y, 0.9, a)).join('')} />
      <path className={h.edge} d="M-2 137H38Q36 157 24 157H12Q0 157 -2 137Z" />
      <path className={s.fine} d="M27 154q6 -4 8 -13M22 155q6 -4 8 -14M3 142h30" />
      <path data-part="marks" className={h.bold} />
      <path data-part="seeds" className={h.seed} />

      <g data-part="hand">
        <path className={s.face} d={area([...FINGERS, [FAR, 40], [FAR, -20]])} />
        <path className={s.line} d={stroke([...FINGERS, ...curve([[40, 17], [100, 20], [FAR, 40]])], 2.4, 'even')} />
        <path className={s.line} d={stroke(curve([[34, 0], [60, -8], [120, -11], [FAR, -20]]), 2.4, 'even')} />
        <path className={s.hair} d="M-26 3q8 1 14 5M-12 7q9 1 16 5" />
        <path className={s.face} d={area(THUMB)} />
        <path className={s.line} d={stroke(THUMB, 2)} />
        <path className={s.fine} d={hatch(curve([[-4, 16], [40, 16], [110, 19]]), curve([[2, 10], [46, 9], [116, 12]]), 18)} />
      </g>

      <Paw name="paw-l" />
      <Paw name="paw-r" />
      <path data-part="mound" className={s.face} />
      <path data-part="heap" className={h.seed} />
      <path data-part="air" className={h.seed} />
    </>
  )
}
