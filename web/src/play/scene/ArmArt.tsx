import { curve, hatch, area, stroke, type Point } from './ink.ts'
import s from './scene.module.css'

// 손은 손목이 원점이고 손끝이 왼쪽이다
const BACK: Point[] = curve([[6, -13], [-14, -14], [-34, -17], [-50, -14]])
const PALM: Point[] = curve([[-50, 5], [-34, 8], [-18, 13], [-2, 14], [8, 12]])
const THUMB: Point[] = curve([[-6, 0], [-20, 3], [-34, 9], [-48, 11], [-55, 14], [-51, 19], [-38, 19], [-24, 17], [-10, 14]])
// 손가락은 손등 끝이 원점이다
const FINGER: Point[] = curve([[4, -9], [-14, -10], [-24, -8], [-40, -6], [-54, -1], [-59, 5], [-54, 9], [-40, 8], [-22, 8], [4, 10]])
const FAR: Point[] = curve([[-20, -10], [-38, -9], [-56, -5], [-66, 1], [-62, 6], [-52, 6]])

/** 엄지 쪽에서 본 편 손 */
function Hand({ name }: { name: string }) {
  return (
    <g data-part={name}>
      <g data-part={`${name}-far`}>
        <path className={s.face} d={area(FAR)} />
        <path className={s.line} d={stroke(FAR, 1.7)} />
      </g>
      <path className={s.face} d={area([...BACK, ...PALM])} />
      <g data-part={`${name}-finger`}>
        <path className={s.face} d={area(FINGER)} />
        <path className={s.line} d={stroke(FINGER, 2.3)} />
        <path className={s.hair} d="M-50 -2q-5 1 -7 6M-26 -7q2 3 1 6M-23 -7q2 3 1 5M-3 -8q3 3 2 7M-24 7q-1 -3 0 -5M-42 7q-1 -2 0 -4" />
        <path className={s.fine} d={hatch(curve([[-50, 8], [-22, 8], [2, 9]]), curve([[-47, 3], [-19, 2], [5, 2]]), 13)} />
      </g>
      <path className={s.line} d={stroke(BACK, 2.6, 'swell')} />
      <path className={s.line} d={stroke(PALM, 2)} />
      <path className={s.fine} d="M-12 -9q-12 -2 -24 -3M-14 -5q-10 -1 -18 -1" />
      <path className={s.face} d={area(THUMB)} />
      <path className={s.line} d={stroke(THUMB, 2)} />
      <path className={s.hair} d="M-53 14q4 -3 9 -2M-35 10q2 3 1 6" />
    </g>
  )
}

export function ArmArt() {
  return (
    <>
      <path data-part="armface" className={s.face} />
      <path data-part="armshade" className={s.fine} />
      <path data-part="armtop" className={s.line} />
      <path data-part="armlow" className={s.line} />
      <path data-part="hairs" className={s.hair} />
      <Hand name="own" />
      <g data-part="bump">
        <path className={s.face} d="M140 115q10 -13 20 0Z" />
        <path className={s.hair} style={{ strokeWidth: 1.5 }} d="M138 114.500q3 0 5 -4q7 -7 14 0q2 4 5 4" />
        <path className={s.hair} d="M136 104l-6 -5M150 99v-8M164 104l6 -5" />
      </g>

      <path data-part="trail" className={s.soft} />
      <g data-part="bug">
        <g data-part="farwing"><path className={s.glass} d="M0 0C6 -16 20 -26 34 -25C32 -14 16 -3 0 0Z" /></g>
        <path className={s.hair} style={{ strokeWidth: 1 }} d="M-3 -13L-9 -20L-17 0M2 -13L5 -21L-2 0M6 -13L17 -23L21 0l3 0" />
        <g data-part="belly">
          <path className={s.face} d="M4 -18C12 -22 26 -16 34 -6C24 -4 10 -8 4 -13Z" />
          <path data-part="blood" className={s.soft} d="M5 -16C12 -19 25 -13 33 -6C24 -5 11 -8 5 -13Z" />
          <path className={s.hair} style={{ strokeWidth: 1.4 }} d="M4 -18C12 -22 26 -16 34 -6C24 -4 10 -8 4 -13" />
          <path className={s.hair} d="M11 -19q-1 5 -1 9M16 -18q-1 6 -1 10M21 -15q-1 5 -1 8M26 -12q-1 4 -1 6" />
        </g>
        <path className={s.line} d="M-7 -15C-6 -22 2 -24 6 -19C8 -15 5 -11 0 -11C-4 -11 -7 -12 -7 -15Z" />
        <path className={s.hair} style={{ strokeWidth: 1 }} d="M-5 -12L-13 -17L-22 0l-3 0M0 -11L-3 -17L-9 0M4 -12L11 -17L12 0l3 0" />
        <g data-part="head">
          <circle className={s.line} cx="-11" cy="-15" r="4.200" />
          <circle className={s.face} cx="-12.500" cy="-16" r="1.300" />
          <path className={s.hair} d="M-13 -18q-3 -5 -8 -5M-12 -19q-1 -5 -5 -8M-17 -24l-1 -3M-19 -23l-3 -1" />
          <path data-part="sting" className={s.hair} style={{ strokeWidth: 1.5 }} d="M-13 -12L-17 1" />
        </g>
        <g data-part="wing">
          <path className={s.glass} d="M0 0C4 -14 20 -22 36 -18C32 -8 14 0 0 0Z" />
          <path className={s.fine} d="M1 -1C10 -10 22 -15 34 -17M4 -2C14 -6 22 -9 31 -13" />
        </g>
      </g>

      <g data-part="sleeve">
        <path className={s.face} d="M4 -15L230 -34L760 -70V86L230 40L6 16Z" />
        <path className={s.line} d={stroke(curve([[4, -15], [60, -21], [230, -34], [760, -70]]), 2.4, 'even')} />
        <path className={s.line} d={stroke(curve([[6, 16], [60, 22], [230, 40], [760, 86]]), 2.4, 'even')} />
        <path className={s.fine} d={hatch(curve([[34, 19], [230, 40]]), curve([[42, 6], [230, 16]]), 26, { to: 0.8 })} />
        <path className={s.face} d="M2 -18L26 -21Q31 0 28 21L5 19Q9 0 2 -18Z" />
        <path className={s.line} d={stroke([[2, -18], [26, -21], ...curve([[26, -21], [31, 0], [28, 21]]), [5, 19], ...curve([[5, 19], [9, 0], [2, -18]])], 2, 'even')} />
        <path className={s.hair} d="M14 11a2.500 2.500 0 1 0 5 0a2.500 2.500 0 1 0 -5 0M44 -14q8 4 18 3M46 -8q6 6 12 7" />
      </g>
      <Hand name="hand" />
      <path data-part="clap" className={s.hair} style={{ strokeWidth: 1.8 }} />
      <path data-part="hurt" className={s.line} />
    </>
  )
}
