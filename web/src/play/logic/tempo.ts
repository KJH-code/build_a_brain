import { SPEEDS, TICKS_PER_SECOND } from './playhead.ts'

/** 틱마다의 빠르기(배속). SPEEDS 에 있는 값만 쓴다 */
export type Tempo = (tick: number) => number

/** 공연에서 케이스 하나를 어디까지 보여주고, 어디를 눈여겨보게 할지 */
export interface Cue {
  /** 멈출 틱 */
  stop: number
  /** 신호가 오간 틱 */
  beats: readonly number[]
  /** 나쁜 일이 벌어지는 틱. 좋은 결말이면 멈출 틱이다 */
  turn: number
}

/** 읽히는 빠르기. 1초에 6틱이다 */
const READ = 2
const TOP = SPEEDS[SPEEDS.length - 1]
/** 이 안에 끝나는 공연은 내내 읽히는 빠르기로 간다 (초) */
const SHORT = 10
/** 공연 전체가 넘지 않을 길이 (초) */
const LONG = 11
/** 아무리 서둘러도 케이스 하나는 이만큼 보여준다 (초) */
const GLIMPSE = 0.4
/** 결말의 앞뒤로 천천히 보여줄 틱 */
const AROUND = 3
/** 케이스가 바뀔 때마다 몇 번까지 두 배로 빨라지는가 */
const CLIMBS = [1, 2, 3, 4, 5]

/** 케이스를 처음(-1)부터 stop 까지 보여주는 데 드는 시간 (초). 처음과 끝은 틱의 한가운데다 */
export function secondsOf(tempo: Tempo, stop: number): number {
  let sum = 0
  for (let t = -1; t <= stop; t++) sum += (t === -1 || t === stop ? 0.5 : 1) / tempo(t)
  return sum / TICKS_PER_SECOND
}

/**
 * 눈여겨볼 틱에서는 제 빠르기로 가고, 거기서 한 틱 멀어질 때마다 두 배로 빨라진다.
 * 아무 일도 없는 긴 틈은 저절로 금방 지나가고, 결말 앞에서는 차츰 느려진다.
 */
function spread(length: number, marks: readonly (readonly [tick: number, speed: number])[]): number[] {
  const speeds = Array<number>(length).fill(TOP)
  for (const [tick, speed] of marks) {
    const i = tick + 1
    if (i >= 0 && i < length) speeds[i] = Math.min(speeds[i], speed)
  }
  for (let i = 1; i < length; i++) speeds[i] = Math.min(speeds[i], speeds[i - 1] * 2)
  for (let i = length - 2; i >= 0; i--) speeds[i] = Math.min(speeds[i], speeds[i + 1] * 2)
  return speeds
}

function speedsOf({ stop, beats, turn }: Cue, busy: number, last: boolean): number[] {
  // 신호 앞의 예비 동작과 뒤의 움직임까지가 신호 하나다
  const marks = beats.flatMap((t) => [t - 1, t, t + 1].map((at) => [at, busy] as const))
  marks.push([-1, busy], [stop, busy])
  if (last) {
    for (let d = -AROUND; d <= AROUND; d++) marks.push([turn + d, READ])
    marks.push([stop - 1, READ], [stop, READ])
  }
  return spread(stop + 2, marks)
}

/** 짧은 케이스는 번쩍하고 지나가지 않게 덜 서두른다 */
function tempoOf(cue: Cue, busy: number, last: boolean): Tempo {
  const tempo = follow(speedsOf(cue, busy, last))
  return busy > READ && secondsOf(tempo, cue.stop) < GLIMPSE ? tempoOf(cue, busy / 2, last) : tempo
}

const follow = (speeds: readonly number[]): Tempo => (tick) => speeds[Math.min(speeds.length - 1, Math.max(0, tick + 1))]

/**
 * 케이스마다의 빠르기. 짧은 공연은 내내 읽히는 빠르기다.
 * 길면 첫 케이스를 되도록 천천히 보여주고, 다음 케이스부터 점점 서두르다가, 마지막 결말에서 다시 느려진다.
 */
export function plan(cues: readonly Cue[]): Tempo[] {
  const long = (tempos: Tempo[]) => tempos.reduce((sum, tempo, i) => sum + secondsOf(tempo, cues[i].stop), 0)
  const steady = cues.map((): Tempo => () => READ)
  if (long(steady) <= SHORT) return steady
  let tempos = steady
  for (let lead = READ; lead <= TOP; lead *= 2) {
    for (const climb of CLIMBS) {
      tempos = cues.map((cue, i) => (
        tempoOf(cue, Math.min(TOP, lead * 2 ** Math.min(i, climb)), i === cues.length - 1)
      ))
      if (long(tempos) <= LONG) return tempos
    }
  }
  return tempos
}
