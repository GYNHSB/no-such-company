import { beforeEach, describe, expect, it } from 'vitest'
import { DAY_FEEDBACK, ENDING_FEEDBACK } from '@/data/feedback'
import type { DayScript } from '@/data/types'
import { newStory } from '@/engine/story'
import {
  askedKey,
  FEEDBACK_KEY,
  feedbackConnected,
  keepFeedback,
  loadFeedback,
  playDataOf,
  useFeedbackStore,
} from './feedbackStore'
import type { SaveStorage } from './saveGame'

const day = (n: 1 | 2, cards: string[], sentences: string[]): DayScript => ({
  info: { day: n, week: n, weekday: '월', title: '시험' },
  events: [],
  evidence: cards.map((id) => ({ id, title: id, detail: '' })),
  sentences: sentences.map((id) => ({ id, day: n, text: '[0]', answers: [cards[0]] })),
})
const DAYS = [day(1, ['a', 'b'], []), day(2, ['c'], ['s1'])]

function fakeStorage(): SaveStorage & { items: Map<string, string> } {
  const items = new Map<string, string>()
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  }
}

const store = () => useFeedbackStore.getState()

beforeEach(() => {
  useFeedbackStore.setState({ responses: [], asked: [], preview: null })
  store().newPlay()
})

describe('playDataOf', () => {
  it('그날까지의 증거와 문장 수, 경계심, 참인 기록을 뽑는다. 이름은 넣지 않는다', () => {
    const story = {
      ...newStory(2),
      evidence: ['a', 'c'],
      solved: ['s1'],
      suspicion: 30,
      maxSuspicion: 45,
      flags: { 'given:voice': true, reported: false },
    }
    const play = playDataOf(story, DAYS)
    expect(play).toEqual({
      day: 2,
      ending: null,
      evidence: [2, 3],
      sentences: [1, 1],
      suspicion: 30,
      maxSuspicion: 45,
      flags: ['given:voice'],
    })
    expect(JSON.stringify(play)).not.toContain('name')
  })

  it('1일차에는 1일차의 증거만 센다', () => {
    expect(playDataOf(newStory(1), DAYS).evidence).toEqual([0, 2])
  })
})

describe('답하기와 건너뛰기', () => {
  const play = playDataOf(newStory(1), DAYS)

  it('답하면 플레이 데이터와 함께 보관하고, 그날은 다시 묻지 않는다', () => {
    store().submit('day', play, { fun: 4, stuck: '메일함' })
    const [response] = store().responses
    expect(response).toMatchObject({
      kind: 'day',
      playId: store().playId,
      play,
      answers: { fun: 4, stuck: '메일함' },
    })
    expect(store().asked).toEqual([askedKey('day', 1)])
  })

  it('보낼 곳이 연결되지 않았으면 보내지 않은 것으로 남는다', () => {
    expect(feedbackConnected()).toBe(false)
    store().submit('ending', play, { fun: 5 })
    expect(store().responses[0].sent).toBe(false)
  })

  it('같은 것을 다시 답하면 앞의 답을 바꾼다', () => {
    store().submit('day', play, { fun: 2 })
    store().submit('day', play, { fun: 5 })
    expect(store().responses.map((r) => r.answers)).toEqual([{ fun: 5 }])
  })

  it('건너뛰면 답은 남지 않고, 그날은 다시 묻지 않는다', () => {
    store().skip('day', 2)
    store().skip('day', 2)
    expect(store().responses).toEqual([])
    expect(store().asked).toEqual(['day:2'])
  })

  it('새 플레이를 시작하면 묻는 기록을 비우고 묶음 글자를 바꾼다. 보관한 답은 남는다', () => {
    store().submit('day', play, { fun: 3 })
    const before = store().playId
    store().newPlay()
    expect(store().playId).not.toBe(before)
    expect(store().asked).toEqual([])
    expect(store().responses).toHaveLength(1)
  })

  it('보관한 답을 지울 수 있다', () => {
    store().submit('day', play, { fun: 3 })
    store().clear()
    expect(store().responses).toEqual([])
  })
})

describe('브라우저에 보관하기', () => {
  it('적었다가 읽으면 같은 값이 나온다', () => {
    const storage = fakeStorage()
    const kept = { playId: 'p1', asked: ['day:1'], responses: [] }
    keepFeedback(kept, storage)
    expect(loadFeedback(storage)).toEqual(kept)
  })

  it('없거나 깨진 것은 읽지 않는다', () => {
    const storage = fakeStorage()
    expect(loadFeedback(storage)).toBeNull()
    storage.items.set(FEEDBACK_KEY, '{"playId":')
    expect(loadFeedback(storage)).toBeNull()
    storage.items.set(FEEDBACK_KEY, '{"playId":"p1"}')
    expect(loadFeedback(storage)).toBeNull()
    expect(loadFeedback(null)).toBeNull()
  })
})

describe('질문 데이터', () => {
  it('문항 id가 겹치지 않는다', () => {
    for (const form of [DAY_FEEDBACK, ENDING_FEEDBACK]) {
      const ids = form.questions.map((q) => q.id)
      expect(new Set(ids).size, form.title).toBe(ids.length)
    }
  })

  it('하루 끝 카드는 짧다(세 문항 이하)', () => {
    expect(DAY_FEEDBACK.questions.length).toBeLessThanOrEqual(3)
  })
})
