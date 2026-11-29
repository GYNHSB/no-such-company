import { describe, expect, it } from 'vitest'
import { DAY_FEEDBACK, ENDING_FEEDBACK } from '@/data/feedback'
import { visibleQuestions } from './feedbackForm'

const ids = (questions: { id: string }[]) => questions.map((q) => q.id)

describe('visibleQuestions', () => {
  it('하루 카드: 처음에는 재미만, 재미를 고르면 난이도, 난이도를 고르면 의견까지 보인다', () => {
    expect(ids(visibleQuestions(DAY_FEEDBACK.questions, {}))).toEqual(['fun'])
    expect(ids(visibleQuestions(DAY_FEEDBACK.questions, { fun: 4 }))).toEqual(['fun', 'difficulty'])
    expect(ids(visibleQuestions(DAY_FEEDBACK.questions, { fun: 4, difficulty: 3 }))).toEqual([
      'fun',
      'difficulty',
      'stuck',
    ])
  })

  it('엔딩 카드: 점수 문항 둘을 고르면 고르기와 글 문항이 함께 보인다', () => {
    expect(ids(visibleQuestions(ENDING_FEEDBACK.questions, { fun: 5 }))).toEqual([
      'fun',
      'difficulty',
    ])
    expect(ids(visibleQuestions(ENDING_FEEDBACK.questions, { fun: 5, difficulty: 2 }))).toEqual([
      'fun',
      'difficulty',
      'more',
      'best_worst',
    ])
  })
})
