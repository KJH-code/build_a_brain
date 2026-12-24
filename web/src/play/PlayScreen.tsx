import type { PlayScreenProps } from './props.ts'

export function PlayScreen({ level, onExit }: PlayScreenProps) {
  return (
    <main>
      <button onClick={onExit}>목록</button>
      <h1>{level.name}</h1>
    </main>
  )
}
