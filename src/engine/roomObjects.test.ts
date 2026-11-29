import { describe, expect, it } from 'vitest'
import { day1 } from '@/data/days/day1'
import { EXAMINE, type ExamineTable } from '@/data/examine'
import type { DayNumber, DayScript } from '@/data/types'
import { awaitedObjects, examinable, examineLine } from './roomObjects'
import { newStory, signal, startDay } from './story'

const table: ExamineTable = {
  interact_router: {
    name: '공유기',
    lines: ['평소 첫 줄', '평소 둘째 줄'],
    byDay: { 3: ['3일차 줄'] },
  },
  fridge: { name: '냉장고', lines: [], byDay: { 2: ['2일차에만 하는 말'] } },
}

describe('examineLine', () => {
  it('살펴볼 때마다 다음 줄이 나오고 끝나면 처음으로 돌아온다', () => {
    expect(examineLine(table, 1, 'interact_router', 0)).toBe('평소 첫 줄')
    expect(examineLine(table, 1, 'interact_router', 1)).toBe('평소 둘째 줄')
    expect(examineLine(table, 1, 'interact_router', 2)).toBe('평소 첫 줄')
  })

  it('그날 것을 따로 적었으면 그것이 나온다', () => {
    expect(examineLine(table, 3, 'interact_router', 0)).toBe('3일차 줄')
    expect(examineLine(table, 3, 'interact_router', 1)).toBe('3일차 줄')
  })

  it('살펴볼 말이 없는 물건이면 null이다', () => {
    expect(examineLine(table, 1, 'bed', 0)).toBeNull()
    expect(examineLine(table, 1, 'fridge', 0)).toBeNull()
  })
})

describe('examinable', () => {
  it('그날 살펴볼 말이 있는 물건만 고른다', () => {
    expect(examinable(table, 1)).toEqual(['interact_router'])
    expect(examinable(table, 2)).toEqual(['interact_router', 'fridge'])
  })
})

describe('awaitedObjects', () => {
  const script: DayScript = {
    info: { day: 1, week: 1, weekday: '월', title: '입사' },
    evidence: [],
    sentences: [],
    events: [
      { id: 'start', trigger: { type: 'dayStart' }, effects: [] },
      {
        id: 'mail',
        trigger: { type: 'interact', objectId: 'interact_mail', after: 'start' },
        effects: [],
      },
      {
        id: 'plug',
        trigger: {
          type: 'interact',
          objectId: ['interact_router_plug', 'btn_stop'],
          after: 'mail',
        },
        effects: [{ type: 'dayEnd' }],
      },
    ],
  }

  it('앞선 사건이 끝나지 않은 사건의 물건은 기다리지 않는다', () => {
    const { state } = startDay(newStory(), script)
    expect(awaitedObjects(state, script)).toEqual(['interact_mail'])
  })

  it('사건이 실행되면 그 물건은 빠지고 다음 사건의 것이 들어온다. 여러 개를 적었으면 모두 기다린다', () => {
    const started = startDay(newStory(), script).state
    const { state } = signal(started, script, { type: 'interact', objectId: 'interact_mail' })
    expect(awaitedObjects(state, script)).toEqual(['interact_router_plug', 'btn_stop'])
  })

  it('하루가 끝나면 기다리는 것이 없다', () => {
    let state = startDay(newStory(), script).state
    state = signal(state, script, { type: 'interact', objectId: 'interact_mail' }).state
    state = signal(state, script, { type: 'interact', objectId: 'btn_stop' }).state
    expect(awaitedObjects(state, script)).toEqual([])
  })

  it('1일차를 시작하면 노트북을 기다린다', () => {
    const { state } = startDay(newStory(), day1)
    expect(awaitedObjects(state, day1)).toContain('interact_laptop')
  })
})

describe('살펴보기 대사 표', () => {
  it('물건마다 이름이 있고, 어느 날에든 할 말이 한 줄은 있다', () => {
    for (const [id, entry] of Object.entries(EXAMINE)) {
      expect(entry.name, id).not.toBe('')
      for (const day of [1, 2, 3, 4, 5] as DayNumber[]) {
        expect(examineLine(EXAMINE, day, id, 0), `${id} ${day}일차`).toBeTruthy()
      }
    }
  })
})
