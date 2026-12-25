import { describe, expect, it, test } from 'vitest'
import { decodeCircuit } from '../core/codec.ts'
import { LEVELS } from '../levels/index.ts'
import { findShare, nextPlace, parseHash, readPlace, shareCode, shareUrl } from './router.ts'

describe('주소 해석', () => {
  test.each([
    ['', { name: 'map' }],
    ['#', { name: 'map' }],
    ['#/', { name: 'map' }],
    ['#/level/2-3', { name: 'level', id: '2-3', code: null }],
    ['#/level/2-3/', { name: 'level', id: '2-3', code: null }],
    ['#/level/2-3/s/r1.a.b.1', { name: 'level', id: '2-3', code: 'r1.a.b.1' }],
    ['#/level/2-3/s/', { name: 'level', id: '2-3', code: '' }],
    ['#/level/2-3/s', { name: 'level', id: '2-3', code: '' }],
    ['#%2Flevel%2F2-3', { name: 'level', id: '2-3', code: null }],
    ['#/sandbox', { name: 'sandbox', code: null }],
    ['#/sandbox/s/r1...1', { name: 'sandbox', code: 'r1...1' }],
    ['#map', { name: 'map' }],
    ['#level-2-3', { name: 'level', id: '2-3', code: null }],
    ['#sandbox', { name: 'sandbox', code: null }],
    ['#level-', { name: 'unknown' }],
    ['#/level/', { name: 'unknown' }],
    ['#/level', { name: 'unknown' }],
    ['#/level/2-3/x', { name: 'unknown' }],
    ['#/nowhere', { name: 'unknown' }],
    ['#/level/%', { name: 'unknown' }],
  ])('%s', (hash, route) => {
    expect(parseHash(hash)).toEqual(route)
  })
})

test('공유 주소는 하위 경로를 지키고 다시 열면 같은 회로다', () => {
  const circuit = LEVELS[0].reference
  const url = shareUrl('https://school.example/some/path/?a=1#/level/1-1', '1-1', circuit)
  expect(url.startsWith('https://school.example/some/path/?a=1#/level/1-1/s/')).toBe(true)
  const route = parseHash(new URL(url).hash)
  expect(route.name === 'level' && decodeCircuit(route.code!)).toEqual(circuit)
})

describe('공유 코드', () => {
  const circuit = LEVELS[0].reference
  test.each([
    ['레벨', '1-1', { name: 'level', id: '1-1' }],
    ['자유 편집', null, { name: 'sandbox' }],
  ])('붙여 넣으면 같은 회로가 열린다: %s', (_, id, place) => {
    const code = shareCode(id, circuit)
    for (const text of [code, `  이거 봐 ${code}\n좋지`, `"${code}"`, shareUrl('https://school.example/a/', id, circuit)]) {
      const route = parseHash(`#${findShare(text)}`)
      expect(route).toMatchObject(place)
      expect('code' in route && decodeCircuit(route.code!)).toEqual(circuit)
    }
  })
  test.each(['', 'reflex', 'https://school.example/#/level/1-1', 'r1.a.b'])('공유 코드가 아니다: "%s"', (text) => {
    expect(findShare(text)).toBeNull()
  })
})

describe('방문 기록', () => {
  it('지나온 지도까지의 거리를 안다', () => {
    const map = { index: 0, map: null }
    const level = nextPlace(map, '#/')
    expect(level).toEqual({ index: 1, map: 0 })
    expect(nextPlace(level, '#/level/1-1')).toEqual({ index: 2, map: 0 })
  })

  it('지도를 거치지 않았으면 null 이다', () => {
    expect(nextPlace({ index: 0, map: null }, '#/level/1-1')).toEqual({ index: 1, map: null })
  })

  it('남이 적은 state 는 무시한다', () => {
    expect(readPlace(null)).toBeNull()
    expect(readPlace({ reflex: 'x' })).toBeNull()
    expect(readPlace({ reflex: { index: 2, map: 'x' } })).toEqual({ index: 2, map: null })
  })
})
