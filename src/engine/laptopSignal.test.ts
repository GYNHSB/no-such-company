import { describe, expect, it } from 'vitest'
import { laptopSignal } from './laptopSignal'

describe('laptopSignal.search', () => {
  it('앞뒤 빈칸은 떼고 사이의 빈칸은 하나로 줄인다', () => {
    expect(laptopSignal.search('  세움   파트너스 ')).toBe('laptop_search:세움 파트너스')
    expect(laptopSignal.search('세움\t파트너스')).toBe('laptop_search:세움 파트너스')
  })

  it('글자는 바꾸지 않는다', () => {
    expect(laptopSignal.search('success story')).toBe('laptop_search:success story')
  })
})
