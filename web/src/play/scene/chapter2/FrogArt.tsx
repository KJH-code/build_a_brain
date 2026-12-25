import { type Point, area, curve, hatch, stroke } from '../ink.ts'
import s from '../scene.module.css'

const BACK: Point[] = curve([[92, 60], [70, 68], [46, 88], [28, 112], [18, 134], [22, 146]])
const BACK_IN: Point[] = curve([[88, 72], [72, 80], [54, 98], [42, 118], [34, 134], [36, 146]])
const CHEST: Point[] = curve([[118, 104], [124, 116], [120, 132], [108, 146]])
const THIGH: Point[] = curve([[72, 142], [78, 122], [66, 106], [46, 106], [30, 122], [28, 140], [40, 147]])
const THIGH_IN: Point[] = curve([[64, 138], [68, 124], [60, 115], [48, 116], [40, 126], [38, 138], [44, 144]])
/** 윗머리: 입꼬리에서 뒤통수, 눈두덩을 지나 콧등까지 */
const CROWN: Point[] = [
  ...curve([[76, 98], [66, 82], [74, 66], [90, 58]]), ...curve([[90, 58], [98, 52], [113, 50], [130, 58]]),
  ...curve([[130, 58], [142, 66], [152, 76], [156, 86], [150, 93]]),
]
const LIP: Point[] = curve([[150, 93], [130, 96], [104, 98], [84, 99], [74, 94]])
const JAW: Point[] = curve([[76, 98], [84, 110], [104, 116], [128, 112], [146, 104], [151, 95]])
const LEAF: Point[] = curve([[-17, 0], [-6, -9], [8, -8], [19, 0], [8, 8], [-6, 8], [-17, 0]])
const REED: Point[] = curve([[0, 0], [-3, -40], [2, -86]])

function Cattail({ x, tall, lean }: { x: number; tall: number; lean: number }) {
  return (
    <g transform={`translate(${x} 150) rotate(${lean}) scale(1 ${tall})`}>
      <path className={s.line} d={stroke(REED, 2.6, 'even')} />
      <path className={s.line} d="M-4 -86Q-5 -116 1 -118Q8 -116 8 -86Q2 -82 -4 -86Z" />
      <path className={s.hair} d="M1 -118l1 -14" style={{ strokeWidth: 1.5 }} />
    </g>
  )
}

const blade = (x: number, dx: number, dy: number) => stroke(curve([[x, 152], [x + dx * 0.25, 152 + dy * 0.55], [x + dx, 152 + dy]]), 6, 'fade')

/** 물가에 앉은 개구리. 오른쪽 풀숲에서는 소리만 난다 */
export function FrogArt() {
  return (
    <>
      <path className={s.rule} d="M-500 146H820" />
      <path className={s.fine} d="M176 151h38M224 154h52M-70 152h54M330 151h44M160 156h22M190 147h20" />
      <Cattail x={278} tall={0.92} lean={-3} />
      <Cattail x={304} tall={1.05} lean={5} />
      <Cattail x={352} tall={0.8} lean={9} />
      <path className={s.line} d={blade(268, -22, -62) + blade(284, 8, -78) + blade(290, -10, -50) + blade(314, 26, -66) + blade(330, -12, -72) + blade(346, 22, -48)} />
      <path className={s.line} d={blade(-40, -18, -70) + blade(-30, 10, -52) + blade(-62, 6, -84)} />

      <path className={s.face} d="M2 146Q70 138 152 146Q160 150 148 153Q70 160 8 153Q-6 150 2 146Z" />
      <path className={s.hair} style={{ strokeWidth: 2 }} d="M2 146Q70 138 152 146Q160 150 148 153Q70 160 8 153Q-6 150 2 146Z" />
      <path className={s.fine} d="M20 149h30M64 152h42M118 149h22" />

      <g data-part="frog-body">
        <path className={s.face} d={area([...BACK, [108, 146], ...CHEST.toReversed(), [110, 90]])} />
        <path className={s.fine} d={hatch(BACK, BACK_IN, 30, { lean: 0.02 })} />
        <path className={s.line} d={stroke(BACK, 3.2) + stroke(CHEST, 2.6)} />
        <path className={s.line} d="M58 90a4 3.500 0 1 0 8 0a4 3.500 0 1 0 -8 0ZM46 100a3 2.500 0 1 0 6 0a3 2.500 0 1 0 -6 0ZM70 80a2.500 2 0 1 0 5 0a2.500 2 0 1 0 -5 0Z" />
        <path className={s.face} d={area(THIGH)} />
        <path className={s.fine} d={hatch(THIGH, THIGH_IN, 26, { lo: 0.05, hi: 0.9 })} />
        <path className={s.line} d={stroke(THIGH, 3)} />
        <path className={s.face} d="M34 139Q54 134 78 141L92 143Q96 148 90 149H36Q28 146 34 139Z" />
        <path className={s.hair} style={{ strokeWidth: 2.2 }} d="M34 139Q54 134 78 141L93 142M80 145L96 148M36 149H90" />
        <path className={s.face} d="M96 112Q90 128 98 138L96 146H124L112 137Q112 124 116 112Z" />
        <path className={s.hair} style={{ strokeWidth: 2.4 }} d="M97 114Q90 128 98 138L95 147M116 116Q110 126 112 136L126 146M104 140L103 148M108 139L115 148" />
      </g>
      <g data-part="frog-throat">
        <path className={s.face} d="M88 104Q92 124 112 123Q132 120 138 106Z" />
        <path className={s.hair} style={{ strokeWidth: 2 }} d="M88 106Q92 124 112 123Q132 120 137 108" />
        <path className={s.fine} d="M100 119q10 4 22 -1M106 115q8 2 16 -1" />
      </g>
      <path data-part="frog-inside" className={s.line} d="M78 96L148 90L146 102L104 113L84 106Z" />
      <g data-part="frog-jaw">
        <path className={s.face} d={area([...JAW, [136, 100], [104, 103], [82, 101]])} />
        <path className={s.line} d={stroke(JAW, 2.8)} />
        <path className={s.fine} d="M98 110l6 3M106 110l6 3M114 109l6 3M122 107l6 3" />
        <path className={s.hair} style={{ strokeWidth: 1.6 }} d="M82 101Q108 105 149 97" />
      </g>
      <g data-part="frog-tongue">
        <path data-part="frog-tongue-body" className={s.shade} style={{ stroke: 'var(--ink)', strokeWidth: 1.8 }} />
        <g data-part="frog-tip">
          <path className={s.shade} style={{ stroke: 'var(--ink)', strokeWidth: 1.8 }} d="M-9 -4C-4 -10 9 -10 10 0C9 10 -4 10 -9 4" />
        </g>
      </g>
      <g data-part="frog-top">
        <path className={s.face} d={area([...CROWN, ...LIP])} />
        <path className={s.line} d={stroke(CROWN, 3) + stroke(LIP, 3.2)} />
        <path className={s.line} d="M145 77a2 1.500 0 1 0 4 1Z" />
        <path className={s.fine} d="M136 70l5 5M130 70l6 6M124 72l6 6M70 90l8 -2M69 84l6 -1M70 77l5 0" />
        <g data-part="frog-drum">
          <ellipse className={s.face} cx="80" cy="82" rx="6.500" ry="7.500" />
          <ellipse className={s.hair} cx="80" cy="82" rx="6.500" ry="7.500" style={{ strokeWidth: 1.5 }} />
          <path className={s.fine} d="M76 79l4 -3M75.500 83l8 -5M77 87l7 -5" />
        </g>
        <path data-part="frog-drum-ring" className={s.hair} style={{ strokeWidth: 1.8 }} d="M69 74q-4 8 0 16M63 70q-7 12 0 24M91 75q3 7 0 14" />
        <g data-part="frog-eye">
          <circle className={s.face} cx="113" cy="48" r="20" />
          <circle className={s.shade} cx="113" cy="48" r="16" />
          <g data-part="frog-pupil">
            <ellipse className={s.line} rx="9" ry="7" />
            <circle className={s.face} cx="3" cy="-2.500" r="2.400" />
          </g>
          <path data-part="frog-lid" className={s.face} style={{ stroke: 'var(--ink)', strokeWidth: 2 }} />
          <path data-part="frog-happy" className={s.face} style={{ stroke: 'var(--ink)', strokeWidth: 3.2, strokeLinecap: 'round' }} d="M102 53Q113 39 124 53" />
          <circle className={s.hair} cx="113" cy="48" r="17" style={{ strokeWidth: 2 }} />
          <path className={s.line} d={stroke(curve([[91, 62], [92, 40], [104, 28], [122, 28], [134, 40], [135, 60]]), 3.6)} />
          <path className={s.hair} style={{ strokeWidth: 1.3 }} d="M95 66Q113 77 133 65" />
        </g>
      </g>

      <g data-part="frog-leaf">
        <path className={s.face} d={area(LEAF)} />
        <path className={s.line} d={stroke(LEAF, 2.2)} />
        <path className={s.hair} style={{ strokeWidth: 1.4 }} d="M-26 3Q-20 1 -16 0L18 0M-9 0l5 -6M-9 0l5 6M-1 0l6 -6M-1 0l6 6M7 0l5 -4M7 0l5 4" />
      </g>
      <path data-part="frog-buzz" className={s.hair} style={{ strokeWidth: 1.8 }} />
      <g data-part="frog-fly">
        <g data-part="frog-wing-far"><path className={s.glass} d="M0 0C2 -14 14 -20 20 -15C20 -8 10 0 0 0Z" /></g>
        <path className={s.hair} style={{ strokeWidth: 1.2 }} d="M-4 3l-4 6M0 4l-1 7M4 3l4 6" />
        <path className={s.line} d="M-6 -1C-4 -7 6 -7 14 1C10 7 -2 7 -6 -1Z" />
        <circle className={s.line} cx="-8" cy="-1" r="5" />
        <circle className={s.face} cx="-9.500" cy="-2" r="2" />
        <g data-part="frog-wing"><path className={s.glass} d="M0 0C4 -13 18 -18 23 -12C22 -5 11 1 0 0Z" /></g>
      </g>
      <g data-part="frog-sweat">
        <path className={s.face} style={{ stroke: 'var(--ink)', strokeWidth: 1.6 }} d="M72 22C74 29 78 32 78 37A6 6 0 0 1 66 37C66 32 70 29 72 22ZM55 42C56 46 59 49 59 52A4 4 0 0 1 51 52C51 49 54 46 55 42Z" />
      </g>
    </>
  )
}
