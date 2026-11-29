import { describe, expect, it } from 'vitest'
import { causeLine, reasonOf } from './endingText'

const none = { signed: false, readOath: false, vanished: false, reported: false }

describe('엔딩 장면의 첫 줄', () => {
  it('공범은 서명했는지, 승낙문을 읽었는지, 요청에 다 응했는지에 따라 다르다', () => {
    const lines = [
      causeLine('accomplice', { ...none, signed: true }),
      causeLine('accomplice', { ...none, readOath: true }),
      causeLine('accomplice', none),
    ]
    expect(lines[0]).toContain('서명')
    expect(lines[1]).toContain('승낙문')
    expect(new Set(lines).size).toBe(3)
  })

  it('서류 위의 주범은 잠적, 신고하지 않음, 문장을 못 맞춤에 따라 다르다', () => {
    // 판정 순서(ending.ts)와 같이 잠적이 먼저다
    expect(causeLine('scapegoat', { ...none, vanished: true, reported: true })).toContain('눈치')
    expect(causeLine('scapegoat', none)).toContain('신고하지 않았다')
    expect(causeLine('scapegoat', { ...none, reported: true })).toContain('엮지 못했다')
  })

  it('갈림길이 하나뿐인 엔딩에는 첫 줄을 더하지 않는다', () => {
    expect(causeLine('safe', { ...none, reported: true })).toBeNull()
    expect(causeLine('escaped', { ...none, reported: true })).toBeNull()
  })

  it('결과 카드의 까닭은 어느 엔딩이든 비어 있지 않다', () => {
    for (const ending of ['safe', 'escaped', 'scapegoat', 'accomplice'] as const)
      expect(reasonOf(ending, none)).not.toBe('')
    expect(reasonOf('scapegoat', none)).toBe(causeLine('scapegoat', none))
  })
})
