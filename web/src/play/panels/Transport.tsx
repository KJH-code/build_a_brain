import { useSyncExternalStore } from 'react'
import { FREE_SPEEDS, type Playhead, SPEEDS } from '../logic/playhead.ts'
import { playSound, setSoundOn, soundOn, subscribeSound } from '../sound.ts'
import { Icon } from './Icon.tsx'
import s from './panels.module.css'

function SoundKey() {
  const on = useSyncExternalStore(subscribeSound, soundOn)
  const toggle = () => {
    setSoundOn(!on)
    // 켰을 때만 들린다
    playSound('place')
  }
  return (
    <button className={s.soundKey} aria-label="소리" aria-pressed={on} title={on ? '소리 끄기' : '소리 켜기'} onClick={toggle}>
      <Icon name={on ? 'sound' : 'mute'} />
    </button>
  )
}

/** 재생 버튼 줄. end 가 null 이면 끝이 없는 실행이다. sound 면 소리 버튼을 붙인다. */
export function Transport({ playhead, end, sound = false }: { playhead: Playhead; end: number | null; sound?: boolean }) {
  const playing = useSyncExternalStore(playhead.subscribe, () => playhead.playing)
  const speed = useSyncExternalStore(playhead.subscribe, () => playhead.rate)
  const tick = useSyncExternalStore(playhead.subscribe, () => playhead.tick)
  return (
    <div className={sound ? `${s.transport} ${s.transportFull}` : s.transport}>
      <button className={s.key} aria-label="처음으로" title="처음으로" onClick={() => playhead.seek(playhead.range.first)}>
        <Icon name="first" />
      </button>
      <button className={s.key} aria-label="한 틱 뒤로" title="한 틱 뒤로" onClick={() => playhead.step(-1)}><Icon name="back" /></button>
      <button className={s.playKey} aria-label={playing ? '정지' : '재생'} title={playing ? '정지' : '재생'} onClick={() => playhead.toggle()}>
        <Icon name={playing ? 'pause' : 'play'} />
      </button>
      <button className={s.key} aria-label="한 틱 앞으로" title="한 틱 앞으로" onClick={() => playhead.step(1)}><Icon name="next" /></button>
      <select className={s.speed} aria-label="속도" value={speed} onChange={(e) => playhead.setSpeed(Number(e.target.value))}>
        {(end === null ? FREE_SPEEDS : SPEEDS).map((v) => <option key={v} value={v}>{v}배</option>)}
      </select>
      <p className={s.clock}>
        <b data-testid="tick">{tick < 0 ? '시작' : tick}</b>
        {tick >= 0 && (end === null ? '틱' : ` / ${end}틱`)}
      </p>
      {sound && <SoundKey />}
    </div>
  )
}
