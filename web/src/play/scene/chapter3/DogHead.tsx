import { type Point, area, curve, hatch, stroke } from '../ink.ts'
import s from '../scene.module.css'

const SKULL: Point[] = curve([[0, -36], [18, -34], [31, -20], [35, 0], [29, 18], [17, 30], [0, 34], [-17, 30], [-29, 18], [-35, 0], [-31, -20], [-18, -34], [0, -36]])
// 귀는 뿌리가 원점이고 바깥쪽 아래로 늘어진다
const EAR: Point[] = curve([[-5, -4], [8, -7], [19, 4], [25, 23], [21, 40], [12, 42], [5, 30], [1, 14], [-5, -4]])
const PATCH: Point[] = curve([[8, -31], [21, -29], [30, -17], [32, -2], [24, 7], [12, 5], [6, -9], [8, -31]])
const spiral = Array.from({ length: 22 }, (_, i): Point => [Math.cos(i * 0.62) * i * 0.3, Math.sin(i * 0.62) * i * 0.3])

/** 앞에서 본 강아지 얼굴. 가운데가 원점이고 반지름은 35쯤이다 */
export function DogHead() {
  return (
    <g data-part="dog-head">
      <path data-part="dog-bristle" className={s.line} />
      <path className={s.face} d={area(SKULL)} />
      <path className={s.shade} d={area(PATCH)} />
      <path className={s.fine} d={hatch(PATCH.slice(0, 32), PATCH.slice(24).toReversed(), 13, { lo: 0.05, hi: 0.95 })} />
      <path className={s.line} d={stroke(SKULL, 2.4, 'even')} />
      {[-1, 1].map((side) => (
        <g key={side} transform={`scale(${side} 1)`}>
          <g data-part={side < 0 ? 'dog-ear-l' : 'dog-ear-r'}>
            <path className={s.shade} d={area(EAR)} />
            <path className={s.fine} d="M9 0q9 12 10 32M4 4q9 14 9 32M14 2q7 10 8 24M8 14q3 10 3 20" />
            <path className={s.line} d={stroke(EAR, 2.2, 'even')} />
          </g>
        </g>
      ))}
      <path className={s.hair} d="M-6 -35l-3 -6M0 -36l0 -8M6 -35l4 -6" style={{ strokeWidth: 1.4 }} />
      <path data-part="dog-brow" className={s.hair} style={{ strokeWidth: 2.2 }} />
      <g data-part="dog-open">
        {[-15, 15].map((x) => (
          <g key={x} transform={`translate(${x} -5)`}>
            <circle data-part={x < 0 ? 'dog-white-l' : 'dog-white-r'} className={s.glass} r="8" style={{ strokeWidth: 1.5, fillOpacity: 1 }} />
            <g data-part={x < 0 ? 'dog-pupil-l' : 'dog-pupil-r'}>
              <ellipse className={s.line} rx="4.2" ry="5" />
              <circle className={s.face} cx="1.4" cy="-2" r="1.5" />
            </g>
          </g>
        ))}
      </g>
      <path data-part="dog-shut" className={s.hair} style={{ strokeWidth: 2.2 }} />
      <g data-part="dog-dizzy">
        {[-15, 15].map((x) => (
          <g key={x} transform={`translate(${x} -5)`}>
            <circle className={s.face} r="7.500" />
            <path className={s.hair} style={{ strokeWidth: 1.4 }} d={`M${spiral.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')}`} />
          </g>
        ))}
      </g>
      <path data-part="dog-gape" className={s.line} />
      <g data-part="dog-tongue">
        <path className={s.shade} d="M-5 0C-6 8 -5 13 0 13C5 13 6 8 5 0Z" />
        <path className={s.hair} style={{ strokeWidth: 1.4 }} d="M-5 0C-6 8 -5 13 0 13C5 13 6 8 5 0M0 2v6" />
      </g>
      <path data-part="dog-mouth" className={s.hair} style={{ strokeWidth: 1.9 }} />
      <path className={s.line} d="M-7 4Q0 1 7 4Q7 10 0 12.500Q-7 10 -7 4Z" />
      <path className={s.face} d="M-4 5.500q3 -1.500 5 -1q-2 1 -4 2.500Z" />
      <path className={s.soft} d="M-13 14h1.500v1.500h-1.500ZM-17 11h1.500v1.500h-1.500ZM12 14h1.500v1.500h-1.500ZM16 11h1.500v1.500h-1.500Z" />
    </g>
  )
}
