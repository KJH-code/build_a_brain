import type { Acts } from '../acts.ts'
import { type Point, area, curve, stroke } from '../ink.ts'
import { clamp, lerp } from '../motion.ts'
import type { Rig } from '../rig.ts'
import { pose } from './cat.ts'

/** 고개가 다 돌아간 각도 */
const FULL = 0.62

/** 둥근 머리 위의 점이 고개를 돌린 만큼 옮겨 간 자리와 좁아진 폭 */
function on(angle: number, radius: number, turn: number): { x: number; wide: number } {
  const a = angle + turn * FULL
  return { x: Math.sin(a) * radius, wide: Math.max(0.12, Math.cos(a) / Math.cos(angle)) }
}

/** 뜬 만큼의 눈 모양 */
function eyeGap(lid: number): { top: Point[]; bottom: Point[] } {
  return {
    top: curve([[-14, 3], [-8, lerp(-10, 5, lid)], [3, lerp(-13, 7, lid)], [14, lerp(-3, 3, lid)]], 6),
    bottom: curve([[-14, 3], [-6, lerp(10, 7, lid)], [5, lerp(10, 8, lid)], [14, lerp(-3, 3, lid)]], 6),
  }
}

export function drawCat(rig: Rig, acts: Acts, time: number): void {
  const p = pose(acts, time)
  const lift = p.awake * 7
  rig.place('cat-body', { sy: 1 + p.breath * 0.012, ox: 170, oy: 146 })
  rig.place('cat-tail', { x: 82, y: 138, turn: p.tail * 14, sx: -1 })
  rig.place('cat-head', { x: 150 + p.turn * 5, y: 91 - lift + p.breath * 0.7, turn: p.turn * 5 + p.dizzy * Math.sin(time * 5) * 6 })

  for (const [name, dir] of [['l', -1], ['r', 1]] as const) {
    const ear = on(dir * 0.7, 44, p.trail * 0.8)
    const up = dir > 0 ? p.prick : 0
    rig.place(`cat-ear-${name}`, {
      x: ear.x, y: -24, turn: dir * (p.droop * 42 - p.awake * 5) + (p.turn - p.trail) * 16 + up * 15,
      sx: dir * clamp(ear.wide, 0.5, 1.25), sy: 1 + up * 0.2 - p.droop * 0.2,
    })
    const eye = on(dir * 0.47, 45, p.turn)
    rig.place(`cat-eye-${name}`, { x: eye.x, y: -3, sx: dir * clamp(eye.wide, 0.35, 1.08) })
    const { top, bottom } = eyeGap(p.lid)
    const gap = area([...top, ...bottom.toReversed()])
    rig.path(`cat-gap-${name}`, gap)
    rig.path(`cat-white-${name}`, gap)
    rig.path(`cat-top-${name}`, stroke(top, 3.4))
    rig.path(`cat-low-${name}`, stroke(bottom, 1.6))
    rig.show(`cat-ball-${name}`, p.lid > 0.86 ? 0 : 1 - p.dizzy)
    rig.show(`cat-swirl-${name}`, p.dizzy)
    rig.place(`cat-swirl-${name}`, { turn: p.spin })
    // 눈은 좌우를 뒤집어 그리니 바라보는 쪽도 뒤집는다
    const look = p.lookX * 5 * dir - p.cross * 6
    rig.place(`cat-pupil-${name}`, { x: look, y: p.lookY * 4, sx: lerp(0.5, 1.5, p.awake), sy: lerp(0.85, 1.05, p.awake) })
    const pad = on(dir * 0.3, 54, p.turn)
    rig.place(`cat-whisk-${name}`, { x: pad.x, y: 17, turn: (p.turn - p.trail) * 24 - dir * p.awake * 6 + dir * p.droop * 16, sx: dir * clamp(pad.wide, 0.45, 1.1) })
  }
  const nose = on(0, 54, p.turn)
  rig.place('cat-nose', { x: nose.x, y: 13, sx: nose.wide })
  rig.path('cat-mouth', p.sweat > 0.5 ? 'M-9 11q4 -4 9 0q5 4 9 0' : p.dizzy > 0.5 ? 'M-10 13q3 -6 6 -1q4 5 8 0q3 -4 6 1' : 'M0 4v4q-4 7 -12 4M0 8q4 7 12 4')
  const brow = on(0, 42, p.turn)
  rig.place('cat-brow', { x: brow.x, y: -28, sx: brow.wide })
  rig.show('cat-sweat', p.sweat)
  rig.place('cat-sweat', { x: 150 - p.turn * 44, y: 52 + p.sweat * 8 })
  rig.show('cat-stars', p.dizzy)
  rig.path('cat-stars', p.dizzy === 0 ? 'M0 0' : [0, 1, 2].map((i) => {
    const a = (p.spin / 60) + (i * Math.PI * 2) / 3
    const [x, y] = [150 + Math.cos(a) * 62, 27 + Math.sin(a) * 10]
    return `M${(x - 6).toFixed(1)} ${y.toFixed(1)}h12M${(x - 3).toFixed(1)} ${(y - 5).toFixed(1)}l6 10M${(x + 3).toFixed(1)} ${(y - 5).toFixed(1)}l-6 10`
  }).join(''))

  rig.show('cat-bug', p.bug)
  rig.place('cat-bug', { x: p.bugX + (p.perch ? p.turn * 5 : 0), y: p.bugY, turn: p.bugTurn, sx: lerp(1.1, 0.72, p.perch), sy: lerp(1.1, 0.72, p.perch) })
  rig.place('cat-wing-l', { sx: -p.flap })
  rig.place('cat-wing-r', { sx: p.flap })
  rig.show('cat-bell', p.bell)
  rig.place('cat-bell', { x: p.bellX, y: 129, turn: p.bellTurn })
  rig.show('cat-ring', p.ring)
  rig.place('cat-ring', { x: p.bellX, y: 129, sx: 0.9 + p.ring * 0.15, sy: 0.9 + p.ring * 0.15 })
}
