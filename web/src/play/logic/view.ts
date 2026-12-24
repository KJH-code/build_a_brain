import { CELL, type Pt } from './geometry.ts'

/** 화면 = 판 * scale + (x, y) */
export interface View { scale: number; x: number; y: number }
export interface Size { w: number; h: number }

const MARGIN = 14
const MAX_SCALE = 3

export function fitView(size: Size, cols: number, rows: number): View {
  const w = cols * CELL
  const h = rows * CELL
  const scale = Math.max(0.05, Math.min(1.7, (size.w - MARGIN * 2) / w, (size.h - MARGIN * 2) / h))
  return { scale, x: (size.w - w * scale) / 2, y: (size.h - h * scale) / 2 }
}

export const toWorld = (v: View, p: Pt): Pt => ({ x: (p.x - v.x) / v.scale, y: (p.y - v.y) / v.scale })
export const toScreen = (v: View, p: Pt): Pt => ({ x: p.x * v.scale + v.x, y: p.y * v.scale + v.y })

/** 배율을 제한하고, 판이 화면 밖으로 완전히 나가지 않게 붙든다. */
export function clampView(v: View, size: Size, cols: number, rows: number): View {
  const least = fitView(size, cols, rows).scale
  const scale = Math.min(MAX_SCALE, Math.max(least, v.scale))
  const hold = (at: number, length: number, room: number) => {
    const keep = Math.min(length, room) / 2
    return Math.min(room - keep, Math.max(keep - length, at))
  }
  return { scale, x: hold(v.x, cols * CELL * scale, size.w), y: hold(v.y, rows * CELL * scale, size.h) }
}

/** 화면의 점 at 을 붙잡은 채 확대한다 */
export function zoomAt(v: View, at: Pt, factor: number, size: Size, cols: number, rows: number): View {
  const { scale } = clampView({ ...v, scale: v.scale * factor }, size, cols, rows)
  const p = toWorld(v, at)
  return clampView({ scale, x: at.x - p.x * scale, y: at.y - p.y * scale }, size, cols, rows)
}
