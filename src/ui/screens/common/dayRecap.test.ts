import { describe, expect, it } from 'vitest'
import type { DayScript } from '@/data/types'
import { newStory } from '@/engine/story'
import { dayRecapOf } from './dayRecap'

const mail = (id: string, from: string) => ({
  type: 'message' as const,
  message: { id, channel: 'mail' as const, from, time: '10:00', body: '' },
})

const DAYS: DayScript[] = [
  {
    info: { day: 1, week: 1, weekday: '월', title: '입사' },
    evidence: [{ id: 'old', title: '첫날 증거', detail: '' }],
    sentences: [],
    events: [{ id: 'd1', trigger: { type: 'dayStart' }, effects: [mail('m0', '모레온 인사팀')] }],
  },
  {
    info: { day: 2, week: 3, weekday: '수', title: '흔적' },
    evidence: [
      { id: 'got', title: '개통 안내 우편', detail: '' },
      { id: 'missed', title: '놓친 증거', detail: '' },
    ],
    sentences: [{ id: 's1', day: 2, text: '[0]', answers: ['got'] }],
    events: [
      {
        id: 'd2',
        trigger: { type: 'dayStart' },
        effects: [
          mail('m1', '모레온 인사팀'),
          mail('m2', '모레온 인사팀'),
          mail('m3', '{name}'),
          {
            type: 'bankOpen',
            account: { id: 'a', label: '입출금통장' },
            notice: { id: 'b1', channel: 'bank', from: '하나로은행', time: '11:27', body: '' },
          },
        ],
      },
      { id: 'later', trigger: { type: 'dayStart' }, effects: [mail('m9', '오지 않은 메일')] },
    ],
  },
]

describe('dayRecapOf', () => {
  it('그날 대본의 증거와 메시지 가운데 실제로 얻고 받은 것만 모은다', () => {
    const story = {
      ...newStory(2),
      evidence: ['old', 'got'],
      solved: [],
      messages: ['m0', 'm1', 'm2', 'm3', 'b1'].map((id) => ({
        id,
        channel: 'mail' as const,
        from: '',
        time: '',
        body: '',
      })),
    }
    expect(dayRecapOf(story, DAYS)).toEqual({
      info: DAYS[1].info,
      evidence: ['개통 안내 우편'],
      // 내가 보낸 메시지({name})는 세지 않는다
      messages: [
        { from: '모레온 인사팀', channel: 'mail', count: 2 },
        { from: '하나로은행', channel: 'bank', count: 1 },
      ],
      solved: 0,
      sentences: 1,
    })
  })

  it('그날의 대본이 없으면 null', () => {
    expect(dayRecapOf(newStory(5), DAYS)).toBeNull()
  })
})
