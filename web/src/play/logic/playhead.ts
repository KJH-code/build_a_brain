/** 재생할 필름. grow 가 있으면 끝에서 멈추지 않고 한 틱씩 늘어난다. */
export interface Reel {
  readonly first: number
  readonly last: number
  grow?(): void
}

/** 고를 수 있는 배속. 공연도 이 가운데에서만 고르니, 속도 칸은 언제나 지금 속도를 보인다 */
export const SPEEDS = [1, 2, 4, 8, 16, 32, 64]
/** 끝이 없는 자유 편집에서 고를 수 있는 배속. 긴 공연을 위한 배속은 넣지 않는다 */
export const FREE_SPEEDS = [1, 2, 4, 16]
/** 1배속에서 1초에 지나는 틱 */
export const TICKS_PER_SECOND = 3
/** 멈춰 있을 때 신호를 그리는 자리: 선의 한가운데 */
export const STILL = 0.5

/**
 * 흐른 시간을 틱 수와 남은 위상으로 바꾼다.
 * 소수는 언제 다음 틱으로 가는지만 정한다. 무엇이 일어나는지는 정수 틱이 정한다.
 */
export function advance(phase: number, ms: number, speed: number): { ticks: number; phase: number } {
  // 탭이 잠들었다 깨어나도 한꺼번에 뛰지 않는다
  const total = phase + (Math.min(Math.max(ms, 0), 250) / 1000) * TICKS_PER_SECOND * speed
  const ticks = Math.floor(total)
  return { ticks, phase: total - ticks }
}

/** advance 와 같되 틱마다 빠르기가 다르다. speedAt(k) 는 k 틱 뒤의 배속이다 */
export function advanceBy(phase: number, ms: number, speedAt: (ahead: number) => number): { ticks: number; phase: number } {
  let left = Math.min(Math.max(ms, 0), 250)
  let ticks = 0
  for (;;) {
    const perMs = (TICKS_PER_SECOND * speedAt(ticks)) / 1000
    const need = (1 - phase) / perMs
    if (left < need) return { ticks, phase: phase + left * perMs }
    left -= need
    ticks += 1
    phase = 0
  }
}

/** 재생 커서. 틱이나 재생 상태가 바뀔 때만 구독자에게 알리고, 프레임마다의 위상은 따로 알린다. */
export class Playhead {
  tick = -1
  phase = STILL
  playing = false
  speed = 1
  /** 지금 틱에 온 까닭. 재생으로 흘러왔거나, 한 틱 앞으로 왔거나, 건너뛰었다 */
  cause: 'play' | 'step' | 'seek' = 'seek'
  /** 공연의 속도. 0 이면 공연이 아니다. 사람이 커서를 건드리면 0 으로 돌아간다 */
  pace = 0
  /** 공연의 틱마다의 빠르기. 사람이 공연 중에 속도를 고르면 없어진다 */
  private tempo: ((tick: number) => number) | null = null
  private reel: Reel
  private readonly listeners = new Set<() => void>()
  private readonly painters = new Set<() => void>()
  private readonly followers = new Set<() => void>()

  constructor(reel: Reel) {
    this.reel = reel
    this.tick = reel.first
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  /** 프레임마다 부를 그리기 함수 */
  readonly onPaint = (painter: () => void): (() => void) => {
    this.painters.add(painter)
    return () => { this.painters.delete(painter) }
  }

  /** 그 프레임을 모두 그린 뒤에 부를 함수. 여기서 커서를 옮겨도 그리기 함수가 틱을 놓치지 않는다 */
  readonly onPainted = (follower: () => void): (() => void) => {
    this.followers.add(follower)
    return () => { this.followers.delete(follower) }
  }

  readonly emit = (): void => {
    this.listeners.forEach((f) => f())
    this.paint()
  }

  private paint(): void {
    this.painters.forEach((f) => f())
    this.followers.forEach((f) => f())
  }

  /** 지금 흐르는 속도. 공연이면 공연의 속도다 */
  get rate(): number { return this.pace || this.speed }

  get range(): Reel { return this.reel }

  /** 필름을 바꾼다. 커서는 그대로 두되 범위 안으로 맞춘다 */
  load(reel: Reel): void {
    this.reel = reel
    this.cause = 'seek'
    this.tick = Math.min(reel.last, Math.max(reel.first, this.tick))
    this.emit()
  }

  seek(t: number, cause: 'step' | 'seek' = 'seek'): void {
    this.pace = 0
    this.playing = false
    this.cause = cause
    this.phase = STILL
    this.tick = Math.min(this.reel.last, Math.max(this.reel.first, Math.round(t)))
    this.emit()
  }

  /** 한 틱 앞이나 뒤로 */
  step(by: 1 | -1): void {
    if (by === 1 && this.tick === this.reel.last) this.reel.grow?.()
    this.seek(this.tick + by, by === 1 ? 'step' : 'seek')
  }

  play(): void {
    this.pace = 0
    if (!this.reel.grow && this.tick >= this.reel.last) this.tick = this.reel.first
    this.playing = true
    this.cause = 'seek'
    this.emit()
  }

  pause(): void {
    this.pace = 0
    this.playing = false
    this.phase = STILL
    this.emit()
  }

  toggle(): void {
    if (this.playing) this.pause()
    else this.play()
  }

  /** 처음부터 재생한다 */
  replay(): void {
    this.tick = this.reel.first
    this.phase = STILL
    this.play()
  }

  /** 공연: 처음부터 tempo 의 빠르기로 재생한다. 고른 속도(speed)는 그대로 둔다 */
  perform(tempo: number | ((tick: number) => number)): void {
    this.tick = this.reel.first
    this.phase = STILL
    this.tempo = typeof tempo === 'number' ? null : tempo
    this.pace = typeof tempo === 'number' ? tempo : tempo(this.tick)
    this.playing = true
    this.cause = 'seek'
    this.emit()
  }

  /** 공연 중에 사람이 고른 속도. 고르지 않았으면 null */
  get chosen(): number | null { return this.pace > 0 && this.tempo === null ? this.pace : null }

  /** 공연 중에 고르면 공연도 그 속도로 이어진다 */
  setSpeed(speed: number): void {
    this.speed = speed
    if (this.pace > 0) {
      this.pace = speed
      this.tempo = null
    }
    this.emit()
  }

  /** 재생 중에 ms 만큼 시간이 흘렀다 */
  frame(ms: number): void {
    if (!this.playing) return
    const { tick, tempo } = this
    const planned = this.pace > 0 && tempo !== null
    const next = planned ? advanceBy(this.phase, ms, (k) => tempo(tick + k)) : advance(this.phase, ms, this.rate)
    this.phase = next.phase
    if (next.ticks > 0) this.cause = 'play'
    for (let i = 0; i < next.ticks; i++) {
      if (this.tick < this.reel.last) this.tick += 1
      else if (this.reel.grow) {
        this.reel.grow()
        this.tick = this.reel.last
      } else {
        // 끝까지 간 것은 사람이 멈춘 것이 아니다. pace 를 남겨 둔다
        this.playing = false
        this.phase = STILL
        this.emit()
        return
      }
    }
    if (planned) this.pace = tempo(this.tick)
    if (next.ticks > 0) this.emit()
    else this.paint()
  }
}
