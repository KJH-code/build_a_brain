import { type Point, area, curve, stroke } from '../ink.ts'
import s from '../scene.module.css'

const HEAD: Point[] = curve([[0, -31], [20, -26], [31, -9], [32, 8], [22, 23], [0, 29], [-22, 23], [-32, 8], [-31, -9], [-20, -26], [0, -31]])

/** 앞에서 본 아기 얼굴. 가운데가 원점이고 반지름은 30쯤이다 */
export function BabyHead() {
  return (
    <g data-part="baby-head">
      {[-1, 1].map((side) => (
        <g key={side} transform={`scale(${side} 1)`}>
          <path className={s.face} d="M29 -5C39 -9 40 9 29 11Z" />
          <path className={s.hair} style={{ strokeWidth: 1.7 }} d="M29 -5C39 -9 40 9 29 11M32 0q3 2 0 6" />
        </g>
      ))}
      <path className={s.face} d={area(HEAD)} />
      <path className={s.line} d={stroke(HEAD, 2.3, 'even')} />
      <path className={s.line} d={stroke(curve([[-5, -29], [-3, -40], [7, -44], [12, -36], [5, -33], [3, -38]]), 2.6)} />
      <path className={s.hair} d="M-11 -27q-1 -6 -5 -8M7 -28q4 -4 8 -4M-22 -18q3 -5 7 -7M16 -23q4 3 6 6" />
      <path className={s.fine} d="M-25 7l5 5M-22 5l5 5M-19 4l4 4M25 7l-5 5M22 5l-5 5M19 4l-4 4M-12 25q12 5 24 0" />
      <path data-part="baby-brow" className={s.hair} style={{ strokeWidth: 1.9 }} />
      <g data-part="baby-open">
        {[-12, 12].map((x) => (
          <g key={x}>
            <ellipse className={s.line} cx={x} cy="-1" rx="3.7" ry="4.6" />
            <circle className={s.face} cx={x + 1.3} cy="-3" r="1.4" />
          </g>
        ))}
      </g>
      <path data-part="baby-shut" className={s.hair} style={{ strokeWidth: 2 }} />
      <path className={s.hair} style={{ strokeWidth: 1.3 }} d="M-2.500 6q2.500 2.500 5 0" />
      <path data-part="baby-mouth" className={s.line} />
      <g data-part="baby-tear">
        <path className={s.face} d="M0 -6C2 -2 4 0 4 3A4 4 0 0 1 -4 3C-4 0 -2 -2 0 -6Z" />
        <path className={s.hair} style={{ strokeWidth: 1.2 }} d="M0 -6C2 -2 4 0 4 3A4 4 0 0 1 -4 3C-4 0 -2 -2 0 -6Z" />
      </g>
    </g>
  )
}
