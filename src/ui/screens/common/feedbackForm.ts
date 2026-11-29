import type { FeedbackQuestion } from '@/data/feedback'
import type { FeedbackAnswers } from '@/stores/feedbackStore'

/**
 * 지금 보여 줄 문항. 차례대로 보여 주다가 아직 답하지 않은 점수 문항에서 멈춘다.
 * 그래서 재미를 고르면 난이도가, 난이도를 고르면 그 뒤의 문항이 나타난다.
 * 고르기와 글 문항은 답하지 않아도 되므로 멈추지 않는다(뒤의 문항과 함께 보인다).
 */
export function visibleQuestions(
  questions: readonly FeedbackQuestion[],
  answers: FeedbackAnswers,
): FeedbackQuestion[] {
  const shown: FeedbackQuestion[] = []
  for (const question of questions) {
    shown.push(question)
    if (question.type === 'scale' && answers[question.id] === undefined) break
  }
  return shown
}
