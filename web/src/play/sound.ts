/** 소리의 이름. step 이 있는 소리는 음높이를 고를 수 있다 */
export type SoundName =
  | 'place' | 'link' | 'erase'
  | 'fire'
  | 'blink' | 'slap' | 'beat'
  | 'miss' | 'clear'

/** 소리를 낸다. 꺼져 있거나 낼 수 없는 환경이면 아무 일도 하지 않는다. step 은 낮은 음부터 0, 1, 2… */
export function playSound(_name: SoundName, _step = 0): void {}
