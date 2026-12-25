import type { Acts } from './acts.ts'
import { type ArmPose, FLATTEN, PERCH, pose } from './arm.ts'
import { type Point, area, curve, hatch, stroke } from './ink.ts'
import { clamp, lerp } from './motion.ts'
import type { Rig } from './rig.ts'

/** 넓은 띠에서도 팔이 끊기지 않게 화면 밖까지 그린다 */
const FAR = 760

/** 눌리면 가운데가 꺼지고 양옆이 솟는 살 */
const skin = (x: number) => 119 - 6 * clamp((x - 96) / 44) - Math.min(12, Math.max(0, x - 210) * 0.05)
const press = (x: number, dent: number) => {
  const d = (x - PERCH) / 34
  return dent * 9 * (1 - 0.55 * d * d) * Math.exp(-d * d / 2)
}

function draw(rig: Rig, p: ArmPose): void {
  const xs = Array.from({ length: 30 }, (_, i) => 94 + i * 7).concat(400, FAR)
  const top = xs.map((x): Point => [x, skin(x) + press(x, p.dent)])
  const low = curve([[94, 142], [130, 148], [200, 156], [300, 164], [FAR, 186]])
  rig.path('armface', area([...top, ...low.toReversed()]))
  rig.path('armtop', stroke(top, 2.4, 'even'))
  rig.path('armlow', stroke(low, 3, 'even'))
  const middle = low.map(([x, y]): Point => [x + 10, y - 17])
  rig.path('armshade', hatch(low, middle, 34, { hi: 0.76, lo: 0.02 }))
  let hairs = ''
  for (let i = 0; i < 18; i++) {
    const x = 112 + i * 13 + (i % 3) * 3
    if (Math.abs(x - PERCH) < 22) continue
    const y = skin(x) + press(x, p.dent)
    hairs += `M${x} ${y.toFixed(1)}q3 -3 ${7 + (i % 2) * 2} ${-4 - (i % 3)}`
  }
  rig.path('hairs', hairs)
  // 맞으면 제 손도 움찔하고 손가락이 들린다
  const jolt = Math.max(0, p.dent)
  rig.place('own', { x: 100, y: 131, turn: -5 + jolt * 4, sx: 0.88, sy: 0.88 })
  rig.place('own-finger', { x: -48, y: -4, turn: -7 + jolt * 26 + p.hurt * 14 })
  rig.place('own-far', { x: -44, y: -5, turn: -9 + jolt * 28 + p.hurt * 16 })
  rig.show('bump', p.bump)
  rig.place('bump', { sy: p.bump, ox: PERCH, oy: 115 })

  // 손은 손목을 따라 움직이고, 손목은 어깨 쪽에서 내려온다
  const down = p.hand
  const wristX = lerp(266, 236, down)
  const wristY = lerp(60, 97, down) + Math.max(0, p.dent) * 4 * clamp(down)
  rig.place('hand', { x: wristX, y: wristY, turn: lerp(22, -3, down) })
  rig.place('sleeve', { x: wristX, y: wristY, turn: lerp(-16, -20, down) })
  const curl = lerp(-6, 2, p.fingers) + (p.hand - p.fingers) * 34
  rig.place('hand-finger', { x: -48, y: -4, turn: curl })
  rig.place('hand-far', { x: -44, y: -5, turn: curl - 4 })

  rig.show('clap', p.hurt > 0 ? 0 : p.clap)
  rig.path('clap', 'M116 96l-12 -8M124 87l-8 -12M112 106l-14 -2')
  const [cx, cy] = [PERCH + 18, 96]
  rig.show('hurt', p.hurt)
  rig.path('hurt', [-168, -146, -124, -102, -80, -58].map((deg, i) => {
    const a = (deg * Math.PI) / 180
    const near = 34 + (i % 2) * 4
    const far = near + (i % 2 ? 12 : 19)
    return stroke([[cx + Math.cos(a) * near * 1.5, cy + Math.sin(a) * near], [cx + Math.cos(a) * far * 1.5, cy + Math.sin(a) * far]], 3.4, 'fade')
  }).join(''))

  rig.show('bug', p.bug)
  rig.place('bug', {
    x: p.bugX, y: p.bugY + Math.max(0, press(PERCH, p.dent)) * clamp(p.flat), turn: p.bugTurn,
    sx: 1.25 * (1 + 0.3 * p.flat), sy: 1.25 * (1 - FLATTEN * p.flat),
  })
  const fat = 1 + p.belly * 0.95
  rig.place('belly', { sx: 1 + p.belly * 0.22, sy: fat, turn: -p.belly * 8, ox: 4, oy: -15 })
  rig.show('blood', p.belly)
  rig.place('head', { turn: lerp(16, -4, p.sting), ox: -7, oy: -15 })
  rig.place('sting', { sy: 1 + p.sting * 0.25, ox: -13, oy: -12 })
  const lift = p.wings * 34 + p.beat * 40
  rig.place('wing', { x: 1, y: -20, turn: 14 - lift })
  rig.place('farwing', { x: 1, y: -20, turn: 26 - p.wings * 26 + p.beat * 34 })
}

export function drawArm(rig: Rig, acts: Acts, time: number): void {
  const p = pose(acts, time)
  draw(rig, p)
  let trail = ''
  for (let k = 2; k <= 11 && p.wings > 0.1; k++) {
    const at = time - k * 0.13
    if (at < -1) break
    const { bugX, bugY, wings, bug } = pose(acts, at)
    const r = (1.5 - k * 0.09) * Math.min(1, wings * bug)
    if (r > 0.1) trail += `M${(bugX - r).toFixed(1)} ${(bugY - 14).toFixed(1)}a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(2 * r).toFixed(2)} 0a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(-2 * r).toFixed(2)} 0`
  }
  rig.path('trail', trail || 'M0 0')
}
