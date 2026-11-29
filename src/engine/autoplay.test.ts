import { describe, expect, it } from 'vitest'
import { day1 } from '@/data/days/day1'
import type { DayScript } from '@/data/types'
import { playDay } from './autoplay'
import { newStory } from './story'

const script: DayScript = {
  info: { day: 1, week: 1, weekday: '월', title: '입사' },
  evidence: [],
  sentences: [],
  events: [
    { id: 'start', trigger: { type: 'dayStart' }, effects: [] },
    {
      id: 'later',
      trigger: { type: 'afterEvent', eventId: 'start', delaySec: 30 },
      effects: [
        {
          type: 'choice',
          prompt: '어느 쪽?',
          choices: [
            { id: 'a', label: '가', effects: [{ type: 'flag', key: 'a', value: true }] },
            { id: 'b', label: '나', effects: [{ type: 'flag', key: 'b', value: true }] },
          ],
        },
      ],
    },
    {
      id: 'press',
      trigger: { type: 'interact', objectId: ['btn_one', 'btn_two'], after: 'later' },
      effects: [{ type: 'dayEnd' }],
    },
  ],
}

describe('playDay', () => {
  it('기다리는 사건을 바로 실행하고, 선택지를 고르고, 대본이 기다리는 것을 해서 하루를 끝낸다', () => {
    const state = playDay(script, newStory())
    expect(state.fired).toEqual(['start', 'later', 'press'])
    expect(state.flags).toEqual({ a: true })
    expect(state.choice).toBeNull()
    expect(state.dayOver).toBe(true)
  })

  it('pick번째 선택지를 고른다. 선택지 수를 넘으면 처음으로 돌아간다', () => {
    expect(playDay(script, newStory(), 1).flags).toEqual({ b: true })
    expect(playDay(script, newStory(), 2).flags).toEqual({ a: true })
  })

  it('1일차 대본을 끝까지 진행한다', () => {
    const state = playDay(day1, newStory())
    expect(state.dayOver).toBe(true)
    expect(state.fired).toHaveLength(day1.events.length)
  })
})
