import { type ComponentType, memo, useLayoutEffect, useRef } from 'react'
import { type Playhead, STILL } from '../logic/playhead.ts'
import { playSound } from '../sound.ts'
import { ArmArt } from './ArmArt.tsx'
import type { Acts } from './acts.ts'
import { drawArm } from './armRig.ts'
import { EyeArt } from './EyeArt.tsx'
import { drawEye } from './eyeRig.ts'
import { HeartArt } from './HeartArt.tsx'
import { drawHeart } from './heartRig.ts'
import { Rig } from './rig.ts'
import type { Story } from './stories.ts'

const PLATES: Record<string, { Art: ComponentType; draw(rig: Rig, acts: Acts, time: number): void }> = {
  '1-1': { Art: EyeArt, draw: drawEye },
  '1-2': { Art: ArmArt, draw: drawArm },
  '1-3': { Art: HeartArt, draw: drawHeart },
}

interface Props {
  levelId: string
  story: Story
  acts: Acts
  playhead: Playhead
  /** 움직임 줄이기: 틱마다 자세만 바꾼다 */
  calm: boolean
}

/** 재생 커서를 따라 움직이는 몸. 프레임마다 그림을 바로 고치고 React 는 거치지 않는다. */
export const Scene = memo(function Scene({ levelId, story, acts, playhead, calm }: Props) {
  const svg = useRef<SVGSVGElement>(null)
  const { Art, draw } = PLATES[levelId]

  useLayoutEffect(() => {
    const root = svg.current!
    const rig = new Rig(root)
    const end = story.ending(acts)
    let seen = NaN
    const paint = () => {
      const { tick, cause } = playhead
      if (tick !== seen) {
        root.setAttribute('aria-label', story.say(acts, tick))
        // 재생이나 한 틱 앞으로 들어선 틱에서만 소리를 낸다
        if (cause !== 'seek' && tick > seen) {
          const entered = (t: number) => t > seen && t <= tick
          if (acts.outputs[story.output].some(({ t }) => entered(t))) playSound(story.sound)
          if (!end.ok && entered(end.fall ?? end.tick)) playSound('miss')
        }
        seen = tick
      }
      // 마지막 틱은 가운데에서 멈춘다. 끝난 뒤 자세가 되돌아가지 않는다
      draw(rig, acts, Math.min(acts.end + STILL, tick + (calm ? STILL : playhead.phase)))
    }
    paint()
    return playhead.onPaint(paint)
  }, [story, acts, playhead, calm, draw])

  return (
    <svg ref={svg} role="img" viewBox="0 0 312 160" data-testid="scene">
      <Art />
    </svg>
  )
})
