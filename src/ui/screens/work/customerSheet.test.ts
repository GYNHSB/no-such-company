import { describe, expect, it } from 'vitest'
import type { Message } from '@/data/types'
import { day1 } from '@/data/days/day1'
import { day2 } from '@/data/days/day2'
import { day3 } from '@/data/days/day3'
import { day4 } from '@/data/days/day4'
import { isCustomerList, splitNames } from './customerList'
import { kindIn, LEDGER_BEFORE, ledgerAt } from './customerSheet'
import { splitTasks } from './messageTasks'

// 본편 대본에서 팀장이 보낸, 명단이 붙은 메시지들 (받은 순서)
const messages: Message[] = [day1, day2, day3, day4]
  .flatMap((day) => day.events.flatMap((event) => event.effects))
  .flatMap((effect) => (effect.type === 'message' ? [effect.message] : []))
  .filter((m) => m.channel === 'messenger' && splitTasks(m.body).tasks.some(isCustomerList))

const listOf = (m: Message) => splitNames(splitTasks(m.body).tasks.find(isCustomerList)!.content)
const kinds = (m: Message) => {
  const ledger = ledgerAt(messages, m.id, '나')
  return Object.fromEntries(listOf(m).map((name) => [name, kindIn(ledger, name)]))
}

describe('고객 명단 시트', () => {
  it('1~4일차 팀장 메시지에 명단이 하나씩 있다', () => {
    expect(messages.map((m) => m.id)).toEqual([
      'm_first_work',
      'm_d2_morning',
      'm_d3_work',
      'm_d4_morning',
    ])
  })

  it('1일차 원장에는 입사 전 고객만 있어서 명단의 고객이 모두 신규다', () => {
    expect(ledgerAt(messages, 'm_first_work', '나')).toEqual(LEDGER_BEFORE)
    expect(kinds(messages[0])).toEqual({ 황보미진: 'new', 도경석: 'new', 변하늘: 'new' })
  })

  it('앞선 날의 신규 고객은 플레이어가 담당자로 원장에 올라 있다', () => {
    const ledger = ledgerAt(messages, 'm_d2_morning', '나')
    expect(ledger.filter((row) => row.manager === '나').map((row) => row.name)).toEqual([
      '황보미진',
      '도경석',
      '변하늘',
    ])
    expect(kinds(messages[1])).toEqual({ 황보미진: 'known', 도경석: 'known', 변하늘: 'known' })
  })

  it('3일차에는 마동현만 신규이고, 4일차에는 모두 기존이다', () => {
    expect(kinds(messages[2])).toEqual({ 황보미진: 'known', 마동현: 'new', 도경석: 'known' })
    expect(Object.values(kinds(messages[3])).every((kind) => kind === 'known')).toBe(true)
  })
})
