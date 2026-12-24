import type { ReactNode } from 'react'

interface Props {
  title: string
  children: ReactNode
  /** 갈 곳. 링크와 버튼 */
  actions: ReactNode
}

/** 화면을 열 수 없을 때: 무엇이 잘못됐는지와 갈 곳 */
export function Notice({ title, children, actions }: Props) {
  return (
    <main className="notice">
      <svg className="notice-art" viewBox="0 0 280 72" aria-hidden="true">
        <circle cx="30" cy="38" r="15" />
        <path d="M18 28L6 16M15 39H2M20 49L9 62M31 23L34 8" />
        <path d="M45 38C70 36 84 50 116 46" />
        <path d="M116 46l9-6M116 46l11 0M116 46l8 6" />
        <path className="notice-gap" d="M134 45C146 43 152 40 164 38" />
        <path d="M172 37C200 33 214 42 244 38" />
        <circle cx="256" cy="38" r="12" />
      </svg>
      <h1>{title}</h1>
      <div className="notice-body">{children}</div>
      <p className="notice-actions">{actions}</p>
    </main>
  )
}
