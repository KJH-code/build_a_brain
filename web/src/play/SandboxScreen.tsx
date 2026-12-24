import type { SandboxScreenProps } from './props.ts'

export function SandboxScreen({ onExit }: SandboxScreenProps) {
  return (
    <main>
      <button onClick={onExit}>목록</button>
      <h1>자유 편집</h1>
    </main>
  )
}
