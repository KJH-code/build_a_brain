import { Limb } from '../grip/Limb.tsx'
import { type Point, area, curve, hatch, stroke } from '../ink.ts'
import s from '../scene.module.css'
import { DogHead } from './DogHead.tsx'

const BELLY: Point[] = curve([[84, 108], [98, 88], [128, 74], [164, 70], [200, 78], [226, 96], [238, 118], [232, 138], [200, 146], [140, 147], [96, 145], [82, 128], [84, 108]])
const BACK: Point[] = curve([[238, 118], [232, 138], [200, 146], [140, 147], [92, 145]])
const BACK_IN: Point[] = curve([[228, 118], [220, 130], [196, 136], [140, 138], [96, 136]])
const CUSHION: Point[] = curve([[2, 128], [6, 100], [30, 88], [72, 88], [102, 98], [110, 124], [100, 145], [56, 149], [12, 146], [2, 128]])
// 손은 손목이 원점이고 손끝이 아래쪽이다
const HAND: Point[] = curve([[-17, -8], [-22, 8], [-24, 26], [-16, 34], [4, 36], [22, 32], [24, 16], [17, -8]])

export function ScratchArt() {
  return (
    <>
      <path className={s.hair} style={{ strokeWidth: 1.4 }} d="M-420 147H720" />
      <path className={s.fine} d="M-70 153h52M120 153h70M330 153h60M-250 153h90" />
      <path data-part="slots" className={s.hair} style={{ stroke: 'var(--ink-soft)', strokeWidth: 1.2, strokeDasharray: '2.500 2.500' }} />
      <path data-part="prints" className={s.line} />
      <path className={s.shade} d={area(CUSHION)} />
      <path className={s.line} d={stroke(CUSHION, 2.2, 'even')} />
      <path className={s.fine} d="M10 122q10 14 28 18M8 112q4 8 10 13M96 140q8 -6 9 -16" />
      <path className={s.hair} d="M2 142l-9 7M4 146l-5 8M106 143l8 6" style={{ strokeWidth: 1.6 }} />
      <Limb name="wag" width={8} />
      <Limb name="hind-far" width={14} />
      <Limb name="fore-far" width={12} />
      <g data-part="body">
        <path className={s.face} d={area(BELLY)} />
        <path className={s.line} d={stroke(BELLY, 2.6, 'even')} />
        <path className={s.fine} d={hatch(BACK, BACK_IN, 44)} />
        <path className={s.fine} d="M130 100q34 -9 66 3M140 108q24 -5 44 2" />
        <path className={s.hair} d="M122 78l-4 -5M132 74l-3 -6M188 75l3 -6M200 79l4 -5M212 86l5 -4M168 124q3 -3 6 0" style={{ strokeWidth: 1.3 }} />
      </g>
      <Limb name="hind" width={16} />
      <path data-part="joint" className={s.hair} style={{ stroke: 'var(--plate)', strokeWidth: 21 }} />
      <path data-part="pad" className={s.line} />
      <Limb name="fore" width={13} />
      <path data-part="joint-fore" className={s.hair} style={{ stroke: 'var(--plate)', strokeWidth: 18 }} />
      <path data-part="whoosh" className={s.hair} style={{ strokeWidth: 1.8 }} />
      <DogHead />

      <g data-part="hand">
        <path className={s.face} d="M-19 -6L-34 -160H12L19 -6Z" />
        <path className={s.hair} style={{ strokeWidth: 2.4 }} d="M-19 -6L-34 -160M19 -6L12 -160" />
        <path className={s.shade} d="M-23 -26L-24 -14Q0 -7 24 -14L22 -26Q0 -19 -23 -26Z" />
        <path className={s.hair} style={{ strokeWidth: 2 }} d="M-23 -26L-24 -14Q0 -7 24 -14L22 -26Q0 -19 -23 -26Z" />
      </g>
      <Limb name="thumb" width={10} />
      <g data-part="hand-back">
        <path className={s.face} d={area(HAND)} />
        <path className={s.line} d={stroke(HAND, 2.3, 'even')} />
        <path className={s.hair} d="M-13 27q3 -4 6 0M-1 30q3 -4 6 0M11 28q3 -4 6 0M-9 6l-2 12M1 6v14M10 6l2 12" />
      </g>
      {[0, 1, 2, 3].map((i) => <Limb key={i} name={`claw${i}`} width={9.5} edge={1.5} />)}
      <path data-part="itch" className={s.hair} style={{ strokeWidth: 1.6 }} />
      <path data-part="stars" className={s.line} />
    </>
  )
}
