/** 그림의 움직이는 조각들. 프레임마다 React 를 거치지 않고 여기서 바로 고친다 */
export class Rig {
  private readonly parts = new Map<string, SVGElement>()
  private readonly last = new Map<string, string>()

  constructor(root: SVGSVGElement) {
    for (const el of root.querySelectorAll<SVGElement>('[data-part]')) this.parts.set(el.dataset.part!, el)
  }

  /** 달라졌을 때만 고친다 */
  private set(part: string, name: string, value: string): void {
    const key = `${part} ${name}`
    if (this.last.get(key) === value) return
    this.last.set(key, value)
    this.parts.get(part)!.setAttribute(name, value)
  }

  path(part: string, d: string): void { this.set(part, 'd', d) }

  text(part: string, value: string): void {
    const el = this.parts.get(part)!
    if (el.textContent !== value) el.textContent = value
  }

  show(part: string, opacity: number): void { this.set(part, 'opacity', Math.min(1, Math.max(0, opacity)).toFixed(2)) }

  /** (x, y) 로 옮기고 그 점을 중심으로 돌리고 늘린다 */
  place(part: string, { x = 0, y = 0, turn = 0, sx = 1, sy = 1, ox = 0, oy = 0 }): void {
    const n = (v: number) => v.toFixed(2)
    this.set(part, 'transform', `translate(${n(x + ox)} ${n(y + oy)}) rotate(${n(turn)}) scale(${n(sx)} ${n(sy)}) translate(${n(-ox)} ${n(-oy)})`)
  }
}
