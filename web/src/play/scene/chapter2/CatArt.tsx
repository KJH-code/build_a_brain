import { type Point, area, curve, hatch, stroke } from '../ink.ts'
import s from '../scene.module.css'

const HEAD: Point[] = curve([
  [0, -39], [-20, -38], [-38, -27], [-49, -8], [-55, 10], [-46, 27], [-28, 38], [0, 42],
  [28, 38], [46, 27], [55, 10], [49, -8], [38, -27], [20, -38], [0, -39],
])
const CHEEK: Point[] = curve([[-49, -8], [-55, 10], [-46, 27], [-28, 38]])
const CHEEK_IN: Point[] = curve([[-41, -4], [-44, 10], [-37, 22], [-22, 31]])
const flip = (line: Point[]): Point[] => line.map(([x, y]) => [-x, y])
const EAR: Point[] = [...curve([[-15, 8], [-6, -14], [9, -38]]), ...curve([[9, -38], [17, -16], [15, 14]])]
const EAR_IN: Point[] = [...curve([[-7, 3], [0, -12], [9, -29]]), ...curve([[9, -29], [12, -12], [10, 7]])]
const BODY: Point[] = curve([[74, 146], [80, 112], [108, 74], [156, 50], [204, 54], [236, 84], [246, 122], [240, 146]])
const BODY_IN: Point[] = curve([[92, 146], [98, 118], [120, 88], [158, 66], [194, 70], [218, 94], [226, 122], [222, 146]])
const TAIL: Point[] = [
  ...curve([[-8, -6], [16, -10], [38, -4], [48, -18], [42, -32]]), ...curve([[42, -32], [54, -34], [61, -18], [50, 4], [28, 8], [-8, 8]]),
]
const WING_UP: Point[] = curve([[1, -3], [8, -20], [22, -25], [27, -16], [20, -4], [1, 0]])
const WING_LOW: Point[] = curve([[1, 0], [15, 0], [21, 9], [14, 18], [6, 13], [1, 2]])
/** 달팽이처럼 도는 눈 */
const SWIRL: Point[] = Array.from({ length: 40 }, (_, i): Point => {
  const a = i * 0.42
  return [Math.cos(a) * i * 0.29, Math.sin(a) * i * 0.27]
})

function Eye({ name }: { name: string }) {
  return (
    <g data-part={`cat-eye-${name}`}>
      <clipPath id={`scene-cat-${name}`}><path data-part={`cat-gap-${name}`} /></clipPath>
      <path data-part={`cat-white-${name}`} className={s.face} />
      <g data-part={`cat-ball-${name}`} clipPath={`url(#scene-cat-${name})`}>
        <circle className={s.shade} r="13" />
        <path className={s.fine} d="M-12 -4l4 2M-9 -9l3 4M-3 -12l1 5M4 -12l-1 5M9 -9l-3 4M12 -3l-4 1M-12 4l4 -1M-8 9l3 -4M8 9l-3 -4M12 4l-4 -1" />
        <g data-part={`cat-pupil-${name}`}>
          <ellipse className={s.line} rx="5" ry="9" />
          <circle className={s.face} cx="1.500" cy="-4" r="1.800" />
        </g>
      </g>
      <path data-part={`cat-swirl-${name}`} className={s.hair} style={{ strokeWidth: 1.7 }} d={`M${SWIRL.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`} />
      <path data-part={`cat-low-${name}`} className={s.line} />
      <path data-part={`cat-top-${name}`} className={s.line} />
    </g>
  )
}

function Ear({ name }: { name: string }) {
  return (
    <g data-part={`cat-ear-${name}`}>
      <path className={s.face} d={area(EAR)} />
      <path className={s.fine} d={hatch(EAR_IN.slice(0, 17), EAR_IN.slice(17).toReversed(), 12, { to: 0.8 })} />
      <path className={s.line} d={stroke(EAR, 3)} />
      <path className={s.hair} d="M-8 8q4 -9 11 -14M-3 9q3 -7 9 -10" />
    </g>
  )
}

function Wing({ name }: { name: string }) {
  return (
    <g data-part={`cat-wing-${name}`}>
      <path className={s.glass} d={area(WING_LOW)} />
      <path className={s.glass} d={area(WING_UP)} />
      <path className={s.line} d={stroke(WING_UP, 3.2) + stroke(WING_LOW, 2.6)} />
      <path className={s.line} d="M21 -24Q29 -22 26 -14Q24 -19 18 -21ZM17 17Q22 12 20 7Q17 12 12 16Z" />
      <path className={s.hair} d="M3 -3L20 -19M4 -2L22 -11M3 1L16 6M3 2L12 14" />
      <circle className={s.line} cx="16" cy="-13" r="2.400" />
    </g>
  )
}

/** 앞발을 모으고 엎드린 고양이. 왼쪽에는 나비가, 오른쪽에는 방울이 온다 */
export function CatArt() {
  return (
    <>
      <path className={s.rule} d="M-500 146H820" />
      <path className={s.fine} d="M-60 151h44M2 153h28M256 152h46M330 150h38M96 154h110" />
      <g data-part="cat-tail">
        <path className={s.face} d={area(TAIL)} />
        <path className={s.line} d={stroke(TAIL, 2.4)} />
        <path className={s.hair} style={{ strokeWidth: 2.6 }} d="M14 -7q4 6 2 12M27 -6q4 5 3 11M41 -9q7 0 12 5M46 -20q6 -2 13 0" />
      </g>
      <g data-part="cat-body">
        <path className={s.face} d={area(BODY)} />
        <path className={s.fine} d={hatch(BODY, BODY_IN, 44, { lo: 0.05, hi: 0.97, lean: 0.02 })} />
        <path className={s.line} d={stroke(BODY, 3.2)} />
        <path className={s.line} d={[
          stroke(curve([[190, 51], [198, 66], [200, 82]]), 5, 'fade'), stroke(curve([[212, 58], [218, 74], [219, 92]]), 5, 'fade'),
          stroke(curve([[231, 76], [232, 92], [229, 106]]), 4.6, 'fade'), stroke(curve([[242, 100], [238, 112], [230, 122]]), 4, 'fade'),
        ].join('')} />
        <path className={s.hair} style={{ strokeWidth: 1.5 }} d="M236 146q2 -20 -20 -24q-14 0 -18 12" />
      </g>
      <g data-part="cat-paws">
        <path className={s.face} d="M106 146C100 134 110 126 124 127C140 128 146 136 144 146Z" />
        <path className={s.face} d="M156 146C154 136 160 128 176 127C190 126 200 134 194 146Z" />
        <path className={s.line} d={stroke(curve([[107, 146], [106, 134], [122, 127], [140, 131], [144, 146]]), 2.4) + stroke(curve([[156, 146], [160, 131], [178, 127], [194, 134], [193, 146]]), 2.4)} />
        <path className={s.hair} style={{ strokeWidth: 1.3 }} d="M116 146v-6M126 146v-7M135 146v-6M166 146v-6M175 146v-7M184 146v-6" />
      </g>
      <g data-part="cat-head">
        <Ear name="l" />
        <Ear name="r" />
        <path className={s.face} d={area(HEAD)} />
        <path className={s.fine} d={hatch(CHEEK, CHEEK_IN, 17) + hatch(flip(CHEEK), flip(CHEEK_IN), 17)} />
        <path className={s.line} d={stroke(HEAD, 3.2, 'even')} />
        <path className={s.line} d={[-1, 1].map((d) => (
          stroke(curve([[d * 54, 4], [d * 45, 5], [d * 38, 3]]), 3.6, 'fade') + stroke(curve([[d * 52, 17], [d * 43, 16], [d * 37, 13]]), 3.4, 'fade')
        )).join('')} />
        <g data-part="cat-brow">
          <path className={s.line} d={[
            stroke(curve([[0, -10], [1, 0], [0, 10]]), 4, 'fade'), stroke(curve([[-11, -9], [-9, 1], [-11, 9]]), 4, 'fade'), stroke(curve([[11, -9], [9, 1], [11, 9]]), 4, 'fade'),
            stroke(curve([[-22, -4], [-19, 3], [-21, 8]]), 3, 'fade'), stroke(curve([[22, -4], [19, 3], [21, 8]]), 3, 'fade'),
          ].join('')} />
        </g>
        <Eye name="l" />
        <Eye name="r" />
        <g data-part="cat-nose">
          <path className={s.line} d="M-6 -3Q0 -6 6 -3Q4 3 0 5Q-4 3 -6 -3Z" />
          <path data-part="cat-mouth" className={s.hair} style={{ strokeWidth: 1.8 }} />
        </g>
        {['l', 'r'].map((name) => (
          <g key={name} data-part={`cat-whisk-${name}`}>
            <path className={s.hair} style={{ strokeWidth: 1.1 }} d="M4 -2Q24 -10 48 -9M5 2Q26 -1 50 3M4 6Q24 8 44 15" />
            <path className={s.line} d="M1 -1h1.600v1.600h-1.600ZM3 4h1.600v1.600h-1.600ZM-2 5h1.600v1.600h-1.600Z" />
          </g>
        ))}
      </g>
      <g data-part="cat-sweat">
        <path className={s.face} d="M0 -10C2 -3 7 1 7 6A7 7 0 0 1 -7 6C-7 1 -2 -3 0 -10Z" />
        <path className={s.hair} style={{ strokeWidth: 1.6 }} d="M0 -10C2 -3 7 1 7 6A7 7 0 0 1 -7 6C-7 1 -2 -3 0 -10ZM-3 6a3 3 0 0 0 3 3" />
      </g>
      <path data-part="cat-stars" className={s.hair} style={{ strokeWidth: 1.8 }} />
      <g data-part="cat-ring">
        <path className={s.hair} style={{ strokeWidth: 1.8 }} d="M-21 -9Q-25 0 -21 9M-28 -13Q-34 0 -28 13M21 -9Q25 0 21 9M28 -13Q34 0 28 13M-7 -25l-3 -9M7 -25l3 -9" />
      </g>
      <g data-part="cat-bell">
        <path className={s.hair} style={{ strokeWidth: 2.2 }} d="M-5 -15a5 5 0 1 1 10 0" />
        <circle className={s.face} r="16" />
        <path className={s.fine} d={hatch(curve([[15, -4], [14, 6], [6, 14], [-5, 15]]), curve([[7, -3], [6, 3], [2, 7], [-3, 7]]), 14)} />
        <circle className={s.hair} r="16" style={{ strokeWidth: 2.6 }} />
        <path className={s.hair} style={{ strokeWidth: 1.5 }} d="M-15 -3Q0 3 15 -3M-15.500 1Q0 7 15.500 1" />
        <path className={s.line} d="M-1.400 7L-1 15L1 15L1.400 7ZM-4 7a4 3 0 1 1 8 0a4 3 0 1 1 -8 0Z" />
      </g>
      <g data-part="cat-bug">
        <Wing name="l" />
        <Wing name="r" />
        <path className={s.line} d="M0 -8Q3 -5 2 2Q1 10 0 13Q-1 10 -2 2Q-3 -5 0 -8Z" />
        <path className={s.hair} style={{ strokeWidth: 1.1 }} d="M-1 -8Q-3 -14 -8 -17M1 -8Q3 -14 8 -17" />
      </g>
    </>
  )
}
