import type { CSSProperties } from 'react'
import { type Point, area, curve, hatch, stroke } from '../ink.ts'
import s from '../scene.module.css'

// 강아지는 손이 닿는 가슴이 원점이고 왼쪽을 본다
const SKULL: Point[] = curve([[-2, -34], [-20, -40], [-36, -42], [-42, -50], [-36, -58], [-18, -61], [-6, -70], [8, -82], [28, -80], [44, -64], [50, -46]])
const JAW: Point[] = curve([[4, -36], [-10, -31], [-24, -31], [-33, -35], [-30, -27], [-16, -21], [2, -20]])
const BACK: Point[] = curve([[42, -66], [54, -42], [84, -18], [130, 0], [180, 18], [196, 48], [190, 90]])
const CHEST: Point[] = curve([[4, -26], [0, -10], [1, 10], [8, 32], [16, 56], [18, 96]])
const EAR: Point[] = curve([[-8, -2], [4, -8], [16, 2], [22, 22], [18, 40], [6, 42], [-4, 26], [-8, -2]])
const TAIL: Point[] = [...curve([[-4, -8], [14, -24], [22, -50]]), ...curve([[22, -50], [32, -26], [18, 4], [0, 10]])]
// 손은 손목이 원점이고 손가락이 위를 본다
const HAND: Point[] = curve([[-7, 5], [-8, -8], [-5, -20], [-3, -34], [2, -45], [8, -44], [9, -32], [9, -16], [11, -2], [7, 8]])
const THUMB: Point[] = curve([[-2, 4], [2, -8], [-1, -20], [-8, -28], [-13, -25], [-11, -14], [-10, -2]])
const FACE: Point[] = curve([[18, 0], [36, 4], [46, 16], [49, 28], [50, 33], [58, 45], [61, 51], [53, 54], [56, 59], [54, 62], [55, 67], [51, 71], [52, 80], [42, 87], [28, 84], [14, 78]])
const NAPE: Point[] = curve([[-46, 30], [-44, 60], [-36, 78], [-40, 96], [-64, 108], [-110, 120]])
const HAIR: Point[] = curve([[44, 15], [30, 13], [18, 22], [10, 34], [4, 32], [-2, 44], [-12, 56], [-30, 72], [-46, 60], [-54, 30], [-44, -4], [-10, -18], [26, -12], [44, 15]])

/** 폰에서도 읽히게 눈금 숫자보다 크게 쓰고, 뒤의 선에 묻히지 않게 종이색을 두른다 */
const NAME: CSSProperties = { fontSize: 13, fill: 'var(--ink)', stroke: 'var(--plate)', strokeWidth: 4, strokeLinejoin: 'round', paintOrder: 'stroke' }

function Muscle({ name }: { name: string }) {
  return (
    <>
      <path data-part={`dog-${name}-face`} className={s.face} />
      <path data-part={`dog-${name}-tint`} className={s.shade} />
      <path data-part={`dog-${name}-fibers`} className={s.hair} />
      <path data-part={`dog-${name}-ends`} className={s.fine} />
      <path data-part={`dog-${name}-edge`} className={s.line} />
    </>
  )
}

/** 달려드는 강아지를 팔로 막는 사람. 위팔의 살갗을 걷어 두 근육이 보인다 */
export function DogArt() {
  return (
    <>
      <g data-part="dog-man">
        <path className={s.face} d="M-46 40L-40 96L-110 120V240H40L34 92L26 76Z" />
        <path className={s.line} d={stroke(NAPE, 2.6, 'even')} />
        <path className={s.face} d={area([...FACE, [-20, 60], [-20, 0]])} />
        <path className={s.line} d={stroke(FACE, 2.8)} />
        <path className={s.line} d={stroke(curve([[17, 78], [16, 88], [24, 97]]), 2.2)} />
        <path className={s.shade} d={area(HAIR)} />
        <path className={s.line} d={stroke(HAIR, 2.8)} />
        <path className={s.hair} d="M-44 6Q-10 -8 28 6M-50 18Q-18 0 14 18M-52 32Q-28 10 2 26M-50 46Q-34 24 -6 38M-44 58Q-34 40 -16 50" />
        <path className={s.face} d="M2 40Q-6 36 -8 45Q-8 56 2 58Z" />
        <path className={s.hair} style={{ strokeWidth: 1.8 }} d="M3 40Q-6 35 -8 45Q-8 57 2 58M-1 44q-4 1 -3 7" />
        <path className={s.hair} style={{ strokeWidth: 2.4 }} d="M35 24q6 -4 11 -1" />
        <path data-part="dog-eye-open" className={s.line} d="M38 34a3.500 4.500 0 1 0 7 0a3.500 4.500 0 1 0 -7 0Z" />
        <path data-part="dog-eye-shut" className={s.hair} style={{ strokeWidth: 2 }} d="M35 35q5 -5 10 0" />
        <path data-part="dog-mouth" className={s.hair} style={{ strokeWidth: 1.8, strokeLinejoin: 'round' }} />
        <path data-part="dog-wet" className={s.hair} style={{ strokeWidth: 1.4 }} d="M14 52q5 -6 9 -1t9 -1t7 -2M15 59q5 -5 9 -1t9 -1M17 66q4 -4 8 -1t6 -1M30 90C31 94 35 96 35 100A5 5 0 0 1 25 100C25 96 29 94 30 90Z" />
        <g data-part="dog-sweat">
          <path className={s.face} style={{ stroke: 'var(--ink)', strokeWidth: 1.4 }} d="M66 6C67 11 70 13 70 17A4.500 4.500 0 0 1 61 17C61 13 65 11 66 6ZM80 22C81 26 83 28 83 31A3.500 3.500 0 0 1 76 31C76 28 79 26 80 22Z" />
        </g>
      </g>

      <g data-part="dog-dog">
        <g data-part="dog-tail">
          <path className={s.face} d={area(TAIL)} />
          <path className={s.line} d={stroke(TAIL, 2.4)} />
        </g>
        <path className={s.face} d={area([...BACK, ...CHEST.toReversed()])} />
        <path className={s.line} d={stroke(BACK, 3) + stroke(CHEST, 2.8)} />
        <path className={s.fine} d={hatch(BACK, curve([[34, -44], [46, -24], [80, 2], [126, 18], [164, 36], [176, 60], [172, 90]]), 40, { lo: 0.08 })} />
        <path className={s.hair} d="M8 -6l-6 5M10 2l-7 4M12 12l-7 4M15 22l-7 5M18 34l-7 4M20 46l-6 4M22 -8l-5 5M25 4l-6 5M28 18l-6 5" />
        <path className={s.face} d="M0 -20Q28 -20 50 -46L57 -38Q34 -10 0 -10Z" />
        <path className={s.hair} style={{ strokeWidth: 2 }} d="M0 -20Q28 -20 50 -46L57 -38Q34 -10 0 -10" />
        <circle className={s.shade} cx="8" cy="-5" r="6" style={{ stroke: 'var(--ink)', strokeWidth: 1.8 }} />
        <g data-part="dog-jaw">
          <g transform="translate(2 34)">
            <path className={s.line} d={area([[2, -38], [-14, -42], [-34, -42], [-33, -34], [-16, -26], [2, -24]])} />
            <path className={s.face} d={area(JAW)} />
            <path className={s.line} d={stroke(JAW, 2.4)} />
          </g>
        </g>
        <path data-part="dog-tongue" className={s.shade} style={{ stroke: 'var(--ink)', strokeWidth: 2 }} />
        <path data-part="dog-tongue-line" className={s.hair} />
        <path className={s.face} d={area([...SKULL, [44, -30], [10, -26]])} />
        <path className={s.line} d={stroke(SKULL, 3)} />
        <path className={s.line} d="M-44 -51Q-46 -60 -37 -61Q-30 -60 -31 -54Q-35 -48 -44 -51Z" />
        <path className={s.hair} d="M-24 -50h.1M-19 -46h.1M-26 -45h.1M-14 -51h.1" style={{ strokeWidth: 2.2 }} />
        <path className={s.fine} d="M10 -34q8 -2 14 -8M12 -30q9 -2 16 -9M8 -78l4 5M14 -80l4 6M21 -80l3 6" />
        <g data-part="dog-eye">
          <circle className={s.line} cx="3" cy="-61" r="5.200" />
          <circle className={s.face} cx="1.500" cy="-63" r="1.700" />
        </g>
        <path data-part="dog-squint" className={s.hair} style={{ strokeWidth: 2.4 }} d="M-4 -65L5 -60L-4 -56" />
        <g data-part="dog-plead">
          <circle className={s.line} cx="3" cy="-60" r="7" />
          <circle className={s.face} cx="0.500" cy="-62.500" r="2.800" />
          <circle className={s.face} cx="5" cy="-57" r="1.400" />
          <path className={s.hair} style={{ strokeWidth: 2 }} d="M-6 -73L5 -77" />
        </g>
        <path data-part="dog-whine" className={s.hair} style={{ strokeWidth: 1.8 }} d="M-52 -66q-5 -3 -4 -8t-4 -8M-42 -72q-4 -4 -2 -8t-2 -9M-60 -54q-6 -1 -7 -6t-7 -5" />
        <g data-part="dog-ear">
          <path className={s.shade} d={area(EAR)} />
          <path className={s.line} d={stroke(EAR, 2.8)} />
          <path className={s.fine} d="M2 4q8 14 8 30M8 4q8 12 8 28M-2 6q4 12 6 26" />
        </g>
      </g>

      <path data-part="dog-bone" className={s.face} style={{ stroke: 'var(--ink)', strokeWidth: 1.4 }} />
      <Muscle name="flex" />
      <path data-part="dog-fore-face" className={s.face} />
      <path data-part="dog-fore-shade" className={s.fine} />
      <path data-part="dog-fore-edge" className={s.line} />
      <Muscle name="extend" />
      <g data-part="dog-hand">
        <path className={s.face} d={area(HAND)} />
        <path className={s.line} d={stroke(HAND, 2.6)} />
        <path className={s.hair} d="M-1 -24q5 2 9 0M0 -34q4 2 8 0" />
        <path className={s.face} d={area(THUMB)} />
        <path className={s.line} d={stroke(THUMB, 2.2)} />
      </g>
      <g data-part="dog-sleeve">
        <path className={s.face} d="M-110 122L-20 92Q18 82 42 86Q52 104 40 126L20 128L14 240H-110Z" />
        <path className={s.line} d={stroke(curve([[-110, 122], [-40, 98], [0, 86], [42, 86]]), 2.6, 'even') + stroke(curve([[42, 86], [51, 104], [40, 126]]), 2.6) + stroke(curve([[40, 126], [24, 128], [16, 150], [14, 200]]), 2.4, 'even')} />
        <path className={s.hair} d="M36 88Q44 104 34 125" />
        <path className={s.fine} d="M20 128q-10 -8 -14 -20M18 138q-14 -8 -22 -22M10 92q6 8 6 18M-10 98q8 8 8 20" />
      </g>
      <g data-part="dog-names">
        <path className={s.hair} d="M108 83L102 95M126 141L112 135" />
        <text className={s.tick} x="112" y="79" style={NAME}>굽히는 근육</text>
        <text className={s.tick} x="154" y="149" style={NAME}>펴는 근육</text>
      </g>
      <path data-part="dog-shake" className={s.hair} style={{ strokeWidth: 1.8 }} d="M16 -22l5 -10M28 -20l9 -8M40 -20l10 -5M-12 15l-6 8M0 18l0 9" />
    </>
  )
}
