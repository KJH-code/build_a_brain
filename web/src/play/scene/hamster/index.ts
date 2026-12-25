import type { Acts, Ending } from '../acts.ts'
import { eachTime } from '../sounds.ts'
import type { Story } from '../stories.ts'
import { HamsterArt } from './HamsterArt.tsx'
import { type Kind, planner } from './plan.ts'
import { poseOf } from './pose.ts'
import { drawHamster } from './rig.ts'
import { endingOf, sayOf } from './words.ts'

const spat = eachTime('taken', 'seed')
const bare = eachTime('empty', 'empty')

/** 여섯 레벨이 한 햄스터를 함께 쓴다. 볼주머니가 곧 기억이다 */
function story(play: Kind['play'], done: string): Story {
  const kind: Kind = { play }
  const planOf = planner(kind)
  const endings = new WeakMap<Acts, Ending>()
  const ending = (acts: Acts): Ending => {
    let finish = endings.get(acts)
    if (!finish) endings.set(acts, finish = endingOf(kind, acts, planOf(acts)))
    return finish
  }
  const pose = (acts: Acts, time: number) => poseOf(kind, acts, planOf(acts), ending(acts), time)
  return {
    sounds: play === 'ask' ? (acts) => [...spat(acts), ...bare(acts)] : eachTime('out', 'seed'),
    done, pose, ending,
    say: (acts, tick) => sayOf(kind, acts, planOf(acts), ending(acts), tick),
    Art: HamsterArt,
    draw: (rig, acts, time) => drawHamster(rig, kind, planOf(acts), pose(acts, time), time),
  }
}

/** 4-6, 5-1 ~ 5-5: 볼주머니 */
export const hamster: Record<string, Story> = {
  '4-6': story('ask', '볼이 비었는지 알아요'),
  '5-1': story('once', '볼에 담은 만큼 꺼냈어요'),
  '5-2': story('halves', '두 배로 나눴어요'),
  '5-3': story('again', '꺼내고도 수를 기억해요'),
  '5-4': story('minus', '남은 만큼만 놓았어요'),
  '5-5': story('times', '접시를 줄줄이 채웠어요'),
}
