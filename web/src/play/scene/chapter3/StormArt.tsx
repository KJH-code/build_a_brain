import { Limb } from '../grip/Limb.tsx'
import s from '../scene.module.css'
import { DogHead } from './DogHead.tsx'

const BOLT = 'M66 10L46 41L60 40L44 72L82 33L67 34L80 10Z'

export function StormArt() {
  return (
    <>
      <clipPath id="scene-storm-pane"><path d="M18 9H108V82H18Z" /></clipPath>
      <path className={s.hair} style={{ strokeWidth: 1.4 }} d="M-420 146H720" />
      <path className={s.fine} d="M-60 152h50M10 153h60M330 152h70M-230 152h90" />
      <g data-part="window">
        <path className={s.shade} d="M18 9H108V82H18Z" />
        <g clipPath="url(#scene-storm-pane)">
          <path
            data-part="night" className={s.fine}
            d={Array.from({ length: 26 }, (_, i) => `M${-60 + i * 7} 84l${40 + (i % 3) * 5} ${-76 + (i % 4) * 3}`).join('')}
          />
          <path className={s.soft} d="M16 84V70L28 60L40 69V74H52V63H66V73H78L88 58L98 68V74H110V84Z" />
          <path data-part="glow" className={s.face} d="M16 7H110V84H16Z" />
          <g data-part="bolt">
            <path className={s.line} d={BOLT} />
            <path className={s.hair} style={{ strokeWidth: 1.6 }} d="M50 47l-13 10l3 5l-10 9M70 41l11 8l-3 6l9 8" />
          </g>
          <g data-part="car">
            <path className={s.face} d="M34 -7L150 -36V26L34 -1Z" />
            <path className={s.hair} d="M34 -7L150 -36M34 -1L150 26" />
            <path className={s.face} d="M-34 2V-9Q-22 -10 -17 -20H9Q17 -11 33 -9Q37 -6 36 2Z" />
            <path className={s.hair} style={{ strokeWidth: 2 }} d="M-34 2V-9Q-22 -10 -17 -20H9Q17 -11 33 -9Q37 -6 36 2ZM-17 -10H12M-5 -19V-10" />
            <circle className={s.line} cx="-19" cy="3" r="6" />
            <circle className={s.line} cx="20" cy="3" r="6" />
            <circle className={s.face} cx="-19" cy="3" r="2.200" />
            <circle className={s.face} cx="20" cy="3" r="2.200" />
          </g>
        </g>
        <path className={s.hair} style={{ strokeWidth: 3 }} d="M18 9H108V82H18Z" />
        <path className={s.hair} style={{ strokeWidth: 1.1 }} d="M12 3H114V88H12Z" />
        <path className={s.hair} style={{ strokeWidth: 2.2 }} d="M18 34H108" />
        <path className={s.face} d="M4 88H122V95H4Z" />
        <path className={s.hair} style={{ strokeWidth: 1.8 }} d="M4 88H122V95H4Z" />
      </g>
      <path data-part="flash" className={s.line} />
      <path data-part="thunder" className={s.line} />

      <Limb name="tail" width={8} />
      <DogHead />
      <path data-part="blanket" className={s.face} />
      <path data-part="stripes" className={s.hair} style={{ stroke: 'var(--ink-soft)', strokeWidth: 3.2 }} />
      <path data-part="stripes-fine" className={s.fine} />
      <path data-part="blanket-line" className={s.line} />
      <path data-part="folds" className={s.hair} />
      {['paw-l', 'paw-r'].map((name) => (
        <g key={name} data-part={name}>
          <path className={s.face} d="M-10 9C-13 -3 -8 -9 0 -9C8 -9 13 -3 10 9Q0 14 -10 9Z" />
          <path className={s.hair} style={{ strokeWidth: 1.9 }} d="M-10 9C-13 -3 -8 -9 0 -9C8 -9 13 -3 10 9Q0 14 -10 9ZM-3.500 11V4M3.500 11V4" />
        </g>
      ))}
      <path data-part="shiver" className={s.hair} style={{ strokeWidth: 1.7 }} />

      <g data-part="pot">
        <path className={s.face} d="M-15 -17H15V-4Q14 0 9 0H-9Q-14 0 -15 -4Z" />
        <path className={s.hair} style={{ strokeWidth: 2 }} d="M-15 -17H15V-4Q14 0 9 0H-9Q-14 0 -15 -4ZM-17 -17H17M15 -13Q22 -14 22 -9T15 -7M-15 -13Q-22 -14 -22 -9T-15 -7" />
        <path className={s.fine} d="M4 -13V-3M7 -13V-3M10 -13V-4M12 -13V-6" />
      </g>
      <path data-part="clang" className={s.line} />
    </>
  )
}
