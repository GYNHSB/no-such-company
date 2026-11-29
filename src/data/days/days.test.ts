import { describe, expect, it } from 'vitest'
import { playDay } from '@/engine/autoplay'
import { newStory, type StoryState } from '@/engine/story'
import type { DayScript } from '../types'
import { day1 } from './day1'
import { day2 } from './day2'
import { day3 } from './day3'
import { day4 } from './day4'
import { day5 } from './day5'

// 모든 날의 대본에 똑같이 거는 검사. 그 날만의 흐름은 dayN.test.ts가 본다.
// 새 날의 대본을 만들면 DAYS에 더하기만 하면 아래 검사가 그 날에도 돈다.

/** 진행 순서대로 둔 대본 전부 */
const DAYS: DayScript[] = [day1, day2, day3, day4, day5]

/** 플레이어가 하는 일이 아니라 화면이 때가 되면 보내는 신호로 일어나는 사건. 기다리면 되므로 힌트가 없다 */
// d5_wiped: 원격 초기화 화면이 끝까지 갔을 때, d5_no_report: 마지막 날이 끝난 뒤 잠들었을 때
const SCREEN_SIGNALS = ['d1_interview_end', 'd5_wiped', 'd5_no_report']

/** 그 날에 쓸 대본. 증거 카드와 문장은 첫날부터 그 날까지를 합친다(storyStore의 scriptOf와 같다) */
function scriptOf(index: number): DayScript {
  const until = DAYS.slice(0, index + 1)
  return {
    ...DAYS[index],
    evidence: until.flatMap((d) => d.evidence),
    sentences: until.flatMap((d) => d.sentences),
  }
}

/** 하루가 끝났거나, 그 자리에서 엔딩으로 가서 게임이 끝났는지 */
const finished = (state: StoryState) => state.dayOver || state.ending !== null

/** 앞날들을 끝까지 진행한 뒤의 상태. pick은 선택지에서 고르는 차례(0부터) */
function before(index: number, pick = 0): StoryState {
  return DAYS.slice(0, index).reduce((state, _, i) => playDay(scriptOf(i), state, pick), newStory())
}

/**
 * 그날을 끝까지 간 상태. 선택지에 따라 그 자리에서 엔딩으로 가는 날(5일차)이 있어서,
 * 선택지를 고르는 차례를 바꿔 가며 하루가 끝까지 가는 길을 찾는다
 */
function fullest(index: number): StoryState {
  const states = [0, 1, 2].map((pick) => playDay(scriptOf(index), before(index, pick), pick))
  return states.find((state) => state.dayOver) ?? states[0]
}

describe.each(DAYS.map((day, index) => ({ day, index, name: `${day.info.day}일차` })))(
  '$name 대본의 공통 검사',
  ({ day, index }) => {
    const script = scriptOf(index)

    it('대본이 기다리는 것을 차례로 하면 하루가 끝나거나 엔딩으로 간다', () => {
      const state = playDay(script, before(index))
      expect(finished(state)).toBe(true)
      expect(state.choice).toBeNull()
    })

    it('어느 선택지를 골라도 하루가 끝나거나 엔딩으로 간다', () => {
      for (const pick of [0, 1, 2]) {
        const state = playDay(script, before(index, pick), pick)
        expect(finished(state), `${pick + 1}번째 선택지`).toBe(true)
      }
    })

    it('끝까지 진행하면 그날의 증거 카드를 모두 얻는다', () => {
      const state = fullest(index)
      for (const card of day.evidence) expect(state.evidence, card.title).toContain(card.id)
    })

    it('빈칸 문장의 정답은 그날까지 얻을 수 있는 증거 카드다', () => {
      const state = fullest(index)
      for (const sentence of day.sentences) {
        expect(sentence.day, sentence.id).toBe(day.info.day)
        for (const answer of sentence.answers) expect(state.evidence, sentence.id).toContain(answer)
      }
    })

    it('플레이어가 해야 하는 사건마다 힌트가 있다', () => {
      for (const event of day.events) {
        if (event.trigger.type !== 'interact' || SCREEN_SIGNALS.includes(event.id)) continue
        // 선택지를 골라야 일어나는 사건은 선택지가 화면에 떠 있으므로 힌트가 필요 없다
        if ([event.trigger.objectId].flat().every((id) => id.startsWith('choice:'))) continue
        expect(event.hint, event.id).toBeTruthy()
      }
    })

    it('사건이 가리키는 앞선 사건이 그날의 대본에 있다', () => {
      const ids = day.events.map((event) => event.id)
      for (const event of day.events) {
        const t = event.trigger
        const before =
          t.type === 'afterEvent' ? t.eventId : t.type === 'interact' ? t.after : undefined
        if (before !== undefined) expect(ids, `${event.id}가 가리키는 ${before}`).toContain(before)
      }
    })

    it('사건, 증거 카드, 문장, 메시지의 id가 겹치지 않는다', () => {
      const messages = day.events.flatMap((event) =>
        event.effects.flatMap((fx) =>
          fx.type === 'message'
            ? [fx.message.id]
            : (fx.type === 'bankOpen' || fx.type === 'bankEntry') && fx.notice
              ? [fx.notice.id]
              : [],
        ),
      )
      for (const ids of [
        day.events.map((event) => event.id),
        day.evidence.map((card) => card.id),
        day.sentences.map((sentence) => sentence.id),
        messages,
      ]) {
        expect(new Set(ids).size, ids.join(', ')).toBe(ids.length)
      }
    })

    it('마지막 사건이 하루를 끝낸다', () => {
      const ends = day.events.filter((event) => event.effects.some((fx) => fx.type === 'dayEnd'))
      expect(ends.map((event) => event.id)).toHaveLength(1)
    })
  },
)

describe('모든 날을 통틀어', () => {
  it('증거 카드, 문장, 메시지의 id가 날끼리도 겹치지 않는다', () => {
    const all = (pick: (day: DayScript) => string[]) => DAYS.flatMap(pick)
    for (const ids of [
      all((day) => day.evidence.map((card) => card.id)),
      all((day) => day.sentences.map((sentence) => sentence.id)),
      all((day) =>
        day.events.flatMap((event) =>
          event.effects.flatMap((fx) => (fx.type === 'message' ? [fx.message.id] : [])),
        ),
      ),
    ]) {
      expect(new Set(ids).size, ids.join(', ')).toBe(ids.length)
    }
  })

  it('날짜가 차례대로다', () => {
    expect(DAYS.map((day) => day.info.day)).toEqual(DAYS.map((_, i) => i + 1))
  })
})
