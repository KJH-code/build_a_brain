import { type Point, area, bezier, curve, hatch, stroke } from './ink.ts'
import s from './scene.module.css'

const VENTRICLES: Point[] = curve([
  [128, 58], [122, 70], [124, 84], [136, 97], [154, 108], [174, 116], [187, 115], [198, 102], [205, 84], [203, 66], [194, 52], [176, 44], [150, 46], [128, 58],
])
const LEFT_EDGE: Point[] = curve([[194, 52], [203, 66], [205, 84], [198, 102], [187, 115]])
const LEFT_IN: Point[] = curve([[182, 56], [188, 68], [188, 84], [184, 98], [180, 110]])
const LOW_EDGE: Point[] = curve([[122, 70], [124, 84], [136, 97], [154, 108], [174, 116]])
const LOW_IN: Point[] = curve([[134, 66], [138, 80], [148, 90], [162, 99], [177, 107]])
/** 앞쪽 고랑을 따라 내려가는 관상동맥 */
const ARTERY: Point[] = curve([[176, 47], [172, 60], [176, 74], [174, 90], [180, 104], [184, 113]])
const RIGHT_ARTERY: Point[] = curve([[150, 48], [138, 56], [131, 68], [131, 82], [138, 94]])

const branch = (points: Point[], width: number) => stroke(curve(points, 6), width, 'fade')

export function HeartArt() {
  return (
    <>
      <g transform="translate(9.6 -1) scale(0.94)">
        <g data-part="vessels">
          <path className={s.face} d="M126 2L141 2L144 44L124 44Z" />
          <path className={s.line} d={stroke(bezier([[126, 1], [128, 18], [128, 30], [124, 46]]), 2.2, 'even')} />
          <path className={s.line} d={stroke(bezier([[141, 1], [141, 14], [142, 24], [145, 40]]), 1.6, 'even')} />
          <path className={s.hair} d="M126 1q7 4 15 0" />
          <path className={s.fine} d="M128 8l7 3M129 13l7 3M129 18l7 3M129 23l7 3M128 28l8 3M128 33l8 3" />
          <path className={s.face} d="M148 50C146 30 146 14 160 12C178 10 192 14 196 28L198 46L184 46C184 32 180 28 172 28C166 30 166 40 168 52Z" />
          <path className={s.face} d="M153 -2H161V16H153ZM167 -3H174V14H167ZM180 -1H188V18H180Z" />
          <path className={s.hair} style={{ strokeWidth: 1.6 }} d="M153 15V-2M161 11.500V-2M167 11V-3M174 11V-3M180 13L182 -1M188 17L190 0M153 -2q4 3 8 0M167 -3q3 3 7 0M182 -1q4 3 8 1" />
          <path className={s.line} d={stroke(curve([[148, 50], [146, 34], [147, 20], [153, 14]]), 2.4, 'even')} />
          <path className={s.line} d={stroke(curve([[188, 17], [195, 26], [198, 38], [198, 48]]), 2.4, 'even')} />
          <path className={s.fine} d="M190 22l-6 2M193 26l-7 2M195 31l-8 1M196 36l-8 1M197 41l-8 1M149 40l6 -1M149 35l6 -1M149 30l6 -1M150 25l6 0M151 20l6 1" />
        </g>
        <g data-part="atria">
          <path className={s.face} d={area(curve([[146, 38], [132, 36], [118, 44], [113, 58], [117, 72], [127, 78], [146, 60], [146, 38]]))} />
          <path className={s.line} d={stroke(curve([[146, 40], [132, 36], [118, 44], [113, 58], [117, 72], [127, 80]]), 2.6)} />
          <path className={s.fine} d={hatch(curve([[118, 45], [113, 58], [117, 72]]), curve([[130, 44], [126, 58], [130, 70]]), 11)} />
          <path className={s.face} d={area(curve([[180, 48], [190, 40], [202, 40], [209, 47], [205, 55], [208, 61], [198, 66], [180, 48]]))} />
          <path className={s.line} d={stroke(curve([[182, 45], [190, 40], [202, 40], [209, 47], [205, 54], [208, 61], [201, 66]]), 2.2)} />
          <path className={s.hair} d="M194 47q5 -1 8 2M196 54q4 -1 6 1" />
          <path className={s.face} d="M117 74L113 94L126 98L131 82Z" />
          <path className={s.hair} style={{ strokeWidth: 1.8 }} d="M117 73Q115 84 112 94M129 88L126 98M112 94q6 5 14 4" />
        </g>
        <g data-part="ventricles">
          <path className={s.face} d={area(VENTRICLES)} />
          <path className={s.fine} d={hatch(LEFT_EDGE, LEFT_IN, 24, { lean: 0.05 })} />
          <path className={s.fine} d={hatch(LEFT_EDGE, LEFT_IN, 15, { lo: 0.15, hi: 0.8, to: 0.55, lean: -0.08 })} />
          <path className={s.fine} d={hatch(LOW_EDGE, LOW_IN, 25, { lo: 0.05, lean: 0.05 })} />
          <path className={s.line} d={stroke(VENTRICLES, 3.4)} />
          <path className={s.line} d={stroke(ARTERY, 3, 'fade')} />
          <path className={s.line} d={[
            branch([[173, 62], [182, 68], [190, 80], [192, 90]], 1.8), branch([[175, 76], [182, 84], [186, 96]], 1.6),
            branch([[173, 66], [162, 72], [154, 82]], 1.6), branch([[175, 86], [166, 90], [160, 99]], 1.4),
            branch([[183, 69], [191, 70], [197, 76]], 1.2), branch([[162, 72], [154, 72], [147, 77]], 1.1),
          ].join('')} />
          <path className={s.line} d={stroke(RIGHT_ARTERY, 2.2, 'fade')} />
          <path className={s.line} d={branch([[131, 74], [140, 78], [148, 87]], 1.3)} />
          <path data-part="strain" className={s.hair} style={{ strokeWidth: 1.6 }} d="M112 104l-13 7M136 112l-7 12M212 74l15 -1M208 98l13 7M196 114l8 9" />
        </g>
        <g data-part="trunk">
          <path className={s.face} d={area(curve([[150, 54], [152, 40], [164, 31], [180, 30], [192, 24], [196, 34], [184, 42], [178, 54], [164, 58], [150, 54]]))} />
          <path className={s.line} d={stroke(curve([[150, 55], [152, 40], [164, 31], [180, 30], [192, 24]]), 2.4)} />
          <path className={s.line} d={stroke(curve([[196, 34], [184, 42], [178, 56]]), 2)} />
          <path className={s.hair} d="M192 24q5 4 4 10" />
          <path className={s.fine} d="M176 53l-6 -3M177 49l-7 -2M180 45l-8 -2M184 41l-8 -2M189 38l-7 -3M154 48l6 0M154 43l6 1" />
        </g>
      </g>
      <path data-part="grid" className={s.rule} />
      <text data-part="mark" className={s.tick} />
      <path data-part="ecg" className={s.trace} />
      <circle data-part="pen" className={s.line} r="2.600" />
    </>
  )
}
