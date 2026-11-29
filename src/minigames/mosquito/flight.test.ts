import { describe, expect, it } from 'vitest'
import { caught, fly, nearEar, spawn } from './flight'

const SCREEN = { width: 1000, height: 600 }

describe('모기 나는 길', () => {
  it('오래 날아도 날 수 있는 칸 밖으로 나가지 않는다', () => {
    let m = spawn()
    for (let i = 0; i < 2000; i++) {
      m = fly(m, 1 / 60)
      expect(m.x).toBeGreaterThanOrEqual(0.06)
      expect(m.x).toBeLessThanOrEqual(0.94)
      expect(m.y).toBeGreaterThanOrEqual(0.1)
      expect(m.y).toBeLessThanOrEqual(0.8)
    }
  })

  it('멈춰 있는 동안은 움직이지 않는다', () => {
    const m = { ...spawn(), pause: 1 }
    const after = fly(m, 0.5)
    expect(after.x).toBe(m.x)
    expect(after.y).toBe(m.y)
  })
})

describe('잡았는지 판정', () => {
  const m = { ...spawn(), x: 0.5, y: 0.5 }

  it('모기 자리를 치면 잡는다', () => {
    expect(caught({ x: 500, y: 300 }, m, SCREEN)).toBe(true)
  })

  it('멀리 치면 놓친다', () => {
    expect(caught({ x: 590, y: 300 }, m, SCREEN)).toBe(false)
  })

  it('멈춘 모기는 조금 빗나가도 잡는다', () => {
    expect(caught({ x: 560, y: 300 }, m, SCREEN)).toBe(false)
    expect(caught({ x: 560, y: 300 }, { ...m, pause: 1 }, SCREEN)).toBe(true)
  })
})

it('화면 끝으로 갈수록 귀에 가깝다', () => {
  expect(nearEar({ ...spawn(), x: 0.5 })).toBe(0)
  expect(nearEar({ ...spawn(), x: 0.06 })).toBe(1)
})
