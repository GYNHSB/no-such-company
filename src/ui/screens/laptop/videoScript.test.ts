import { describe, expect, it } from 'vitest'
import { fillName, INTERVIEW_STOPS, lineAt, stopAt } from './videoScript'

const lines = [
  { at: 0, text: 'a' },
  { at: 5, text: 'b' },
]

describe('lineAt', () => {
  it('지금 시각까지 나온 마지막 줄을 고른다', () => {
    expect(lineAt(lines, 0)?.text).toBe('a')
    expect(lineAt(lines, 4.9)?.text).toBe('a')
    expect(lineAt(lines, 30)?.text).toBe('b')
    expect(lineAt(lines.slice(1), 1)).toBeUndefined()
  })

  it('사라지는 시각이 지난 줄은 보여 주지 않는다', () => {
    const timed = [{ at: 1, until: 3, text: 'a' }]
    expect(lineAt(timed, 2)?.text).toBe('a')
    expect(lineAt(timed, 3)).toBeUndefined()
  })
})

describe('stopAt', () => {
  it('대답할 자리에 오면 그 자리를 주고, 대답한 자리는 지나간다', () => {
    expect(stopAt(INTERVIEW_STOPS, 3, [])).toBeUndefined()
    expect(stopAt(INTERVIEW_STOPS, 3.5, [])?.id).toBe('hello')
    expect(stopAt(INTERVIEW_STOPS, 5, ['hello'])).toBeUndefined()
    expect(stopAt(INTERVIEW_STOPS, 26, ['hello', 'thanks'])?.id).toBe('praise')
  })

  it('자리마다 기다림, 끊기는 화면, 이어 가는 곳이 시간 차례로 놓인다', () => {
    INTERVIEW_STOPS.forEach((stop, i) => {
      expect(stop.resume).toBeGreaterThan(stop.at)
      if (stop.drop) {
        expect(stop.drop.from).toBeGreaterThan(stop.at)
        expect(stop.resume).toBeGreaterThan(stop.drop.from)
      }
      if (INTERVIEW_STOPS[i + 1]) expect(stop.resume).toBeLessThan(INTERVIEW_STOPS[i + 1].at)
    })
  })

  it('화면이 끊기는 길이는 자리마다 다르다', () => {
    const lengths = INTERVIEW_STOPS.flatMap((stop) => stop.drop?.sec ?? [])
    expect(new Set(lengths).size).toBe(lengths.length)
  })
})

describe('fillName', () => {
  it('{name}을 모두 바꾼다', () => {
    expect(fillName('{name} 님, {name} 씨', '하나')).toBe('하나 님, 하나 씨')
  })
})
