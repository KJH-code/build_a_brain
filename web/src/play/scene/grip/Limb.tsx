import s from '../scene.module.css'

/** 굵기가 고른 팔다리. 굵은 잉크 선 위에 종이색 선을 겹쳐 테두리만 남긴다 */
export function Limb({ name, width, edge = 1.8 }: { name: string; width: number; edge?: number }) {
  const line = { strokeLinejoin: 'round' as const }
  return (
    <>
      <path data-part={`${name}-edge`} className={s.hair} style={{ ...line, strokeWidth: width + edge * 2 }} />
      <path data-part={`${name}-fill`} className={s.hair} style={{ ...line, stroke: 'var(--plate)', strokeWidth: width }} />
    </>
  )
}
