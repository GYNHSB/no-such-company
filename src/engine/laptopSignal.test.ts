import { describe, expect, it } from 'vitest'
import { laptopSearchSignals, laptopSignal } from './laptopSignal'

describe('laptopSignal.search', () => {
  it('앞뒤 빈칸은 떼고 사이의 빈칸은 하나로 줄인다', () => {
    expect(laptopSignal.search('  세움   파트너스 ')).toBe('laptop_search:세움 파트너스')
    expect(laptopSignal.search('세움\t파트너스')).toBe('laptop_search:세움 파트너스')
  })

  it('글자는 바꾸지 않는다', () => {
    expect(laptopSignal.search('success story')).toBe('laptop_search:success story')
  })
})

describe('laptopSearchSignals', () => {
  const target = laptopSignal.search('세움파트너스')

  it('띄어 쓰거나, 다른 말을 붙이거나, 기호를 붙여 검색해도 그 낱말의 신호가 나온다', () => {
    for (const query of ['세움 파트너스', '세움파트너스 사기', '(주)세움파트너스', '세움파트너스'])
      expect(laptopSearchSignals(query), query).toContain(target)
  })

  it('검색어 그대로의 신호도 내고, 같은 신호는 한 번만 낸다', () => {
    expect(laptopSearchSignals('세움파트너스')).toEqual([target])
    expect(laptopSearchSignals('세움 파트너스')[0]).toBe('laptop_search:세움 파트너스')
  })

  it('다른 말만 검색하면 나오지 않는다', () => {
    expect(laptopSearchSignals('모레온 후기')).not.toContain(target)
  })
})
