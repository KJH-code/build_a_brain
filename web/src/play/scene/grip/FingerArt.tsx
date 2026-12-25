import { type Point, area, curve, hatch, stroke } from '../ink.ts'
import s from '../scene.module.css'
import { BabyHead } from './BabyHead.tsx'
import { Limb } from './Limb.tsx'

// 아기 손은 손목이 원점이고 손끝이 위쪽이다
const PALM: Point[] = curve([[-14, 6], [-24, -8], [-33, -24], [-34, -42], [-28, -52], [0, -56], [27, -51], [33, -38], [30, -20], [20, -4], [15, 6]])
// 어른 손은 집게손가락 끝이 원점이다. 넓은 띠에서도 끊기지 않게 멀리까지 그린다
const TOP: Point[] = curve([[1, 0], [4, -9], [14, -14], [34, -15], [58, -17], [70, -16], [104, -20], [128, -24], [180, -40], [260, -54], [560, -84]])
const LOW: Point[] = curve([[1, 0], [4, 9], [16, 14], [40, 14], [64, 17], [80, 16], [106, 19]])
const FOLD: Point[] = curve([[106, 19], [96, 28], [98, 42], [112, 48], [132, 46], [140, 52], [168, 62], [260, 74], [560, 110]])
const BLANKET: Point[] = curve([[-420, 116], [-60, 118], [4, 122], [40, 113], [74, 114], [104, 122], [128, 150], [136, 176]])

export function FingerArt() {
  return (
    <>
      <path className={s.shade} d="M-420 58C-120 44 -30 40 10 38C70 26 118 44 120 86C122 118 96 132 40 136H-420Z" />
      <path className={s.hair} style={{ stroke: 'var(--ink-soft)', strokeWidth: 1.3 }} d="M-420 58C-120 44 -30 40 10 38C70 26 118 44 120 86C122 104 114 116 100 124" />
      <path className={s.fine} d="M108 66q-10 -14 -24 -18M112 78q-3 -9 -8 -14M4 46q-10 6 -14 16M-8 48q-12 7 -16 18" />
      <BabyHead />
      <Limb name="arm" width={27} />
      <path className={s.face} d={area([...BLANKET, [-420, 176]])} />
      <path className={s.line} d={stroke(BLANKET, 2.4, 'even')} />
      <path className={s.fine} d={hatch(BLANKET, BLANKET.map(([x, y]): Point => [x - 8, y + 12]), 74, { lo: 0.1, hi: 0.97 })} />
      <path className={s.hair} d="M20 128q8 12 6 34M58 124q10 14 12 38M-24 130q4 14 0 32" />

      <path data-part="arm-crease" className={s.hair} />
      <g data-part="palm">
        <path className={s.face} d={area(PALM)} />
        <path className={s.line} d={stroke(PALM, 2.4, 'even')} />
        <path className={s.hair} d="M-26 -36q20 2 24 24M-22 -44q24 10 46 0M-12 0q12 5 25 0" />
        <path className={s.fine} d="M24 -34l6 4M22 -29l7 5M21 -24l6 4M19 -19l6 4M17 -14l5 4M-28 -24l6 2M-26 -19l6 2M-23 -14l5 2" />
      </g>
      <g data-part="finger">
        <path className={s.face} d={area([...TOP, ...FOLD.toReversed(), ...LOW.toReversed()])} />
        <path className={s.line} d={stroke(TOP, 2.6, 'even')} />
        <path className={s.line} d={stroke(LOW, 2.4, 'even')} />
        <path className={s.line} d={stroke(FOLD, 2.4, 'even')} />
        <path className={s.hair} style={{ strokeWidth: 1.2 }} d="M6 -10q12 -1 20 -4M8 -8q3 5 12 3q7 -1 8 -9M106 19q14 6 34 5M132 46q6 -6 20 -7" />
        <path className={s.hair} d="M58 -16q4 5 2 11M63 -16q5 5 3 12M69 -16q3 5 2 9M58 15q4 -4 3 -8M112 -20q6 6 4 14M118 -21q5 6 4 12" />
        <path className={s.fine} d={hatch(LOW, LOW.map(([x, y]): Point => [x + 4, y - 7]), 26, { lo: 0.25 })} />
        <path className={s.fine} d={hatch(FOLD, FOLD.map(([x, y]): Point => [x + 8, y - 11]), 40, { lo: 0.2 })} />
      </g>
      {[0, 1, 2, 3].map((i) => <Limb key={i} name={`digit${i}`} width={15.5} edge={1.6} />)}
      <path data-part="roots" className={s.hair} style={{ stroke: 'var(--plate)', strokeWidth: 12 }} />
      <path data-part="nails" className={s.hair} style={{ strokeWidth: 1.1 }} />
      <Limb name="thumb" width={14} edge={1.6} />
      <path data-part="pull" className={s.hair} style={{ strokeWidth: 1.6 }} />
      <path data-part="ouch" className={s.line} />
    </>
  )
}
