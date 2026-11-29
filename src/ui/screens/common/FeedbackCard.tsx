import { useState } from 'react'
import type { FeedbackForm, FeedbackQuestion } from '@/data/feedback'
import type { FeedbackAnswers } from '@/stores/feedbackStore'
import styles from './FeedbackCard.module.css'
import { visibleQuestions } from './feedbackForm'

interface Props {
  /** 물을 것(src/data/feedback.ts) */
  form: FeedbackForm
  /** 제목의 {day} 자리에 넣을 날 */
  day?: number
  /** 카드 아래에 보이는 안내. 답이 어디로 가는지 알린다 */
  notice: string
  /** "보내기"를 눌렀을 때. 답한 문항만 들어 있다 */
  onSubmit: (answers: FeedbackAnswers) => void
  /** 답하지 않고 닫을 때 */
  onSkip: () => void
  /** 닫기 단추의 글. 하루 정리에서 열었으면 "돌아가기" */
  closeLabel?: string
}

const SCALE = [1, 2, 3, 4, 5]

/**
 * 게임 화면 위에 띄우는 피드백 카드. 하루가 끝났을 때와 엔딩 뒤에 쓴다.
 * 게임 속 물건(휴대폰, 노트북)이 아니라 게임을 만든 사람들이 묻는 것으로 보이게, 장면을 가라앉히고 가운데에 따로 띄운다.
 * 모든 문항은 답하지 않아도 된다. 하나라도 답해야 보낼 수 있고, 언제든 닫을 수 있다.
 * 점수 문항은 하나씩 나온다. 앞의 점수를 고르면 다음 문항이 나타난다(visibleQuestions).
 */
export function FeedbackCard({ form, day, notice, onSubmit, onSkip, closeLabel = '닫기' }: Props) {
  const [answers, setAnswers] = useState<FeedbackAnswers>({})
  const answer = (id: string, value: number | string | string[]) =>
    setAnswers((prev) => ({ ...prev, [id]: value }))

  /** 빈 글과 아무것도 고르지 않은 것은 답하지 않은 것으로 친다 */
  const given = Object.fromEntries(
    Object.entries(answers)
      .map(([id, value]) => [id, typeof value === 'string' ? value.trim() : value] as const)
      .filter(([, value]) => (typeof value === 'number' ? true : value.length > 0)),
  )
  const ready = Object.keys(given).length > 0

  return (
    <div className={styles.scrim}>
      <form
        className={styles.card}
        aria-label="피드백"
        onSubmit={(e) => {
          e.preventDefault()
          if (ready) onSubmit(given)
        }}
      >
        <p className={styles.from}>게임을 만든 팀이 물어요</p>
        <h2 className={styles.title}>{form.title.replaceAll('{day}', String(day ?? ''))}</h2>

        {visibleQuestions(form.questions, answers).map((question) => (
          <Question
            key={question.id}
            question={question}
            value={answers[question.id]}
            onAnswer={(value) => answer(question.id, value)}
          />
        ))}

        <p className={styles.notice}>{notice}</p>
        <div className={styles.actions}>
          <button type="button" className={styles.skip} onClick={onSkip}>
            {closeLabel}
          </button>
          <button type="submit" className={styles.send} disabled={!ready}>
            보내기
          </button>
        </div>
      </form>
    </div>
  )
}

function Question({
  question,
  value,
  onAnswer,
}: {
  question: FeedbackQuestion
  value: number | string | string[] | undefined
  onAnswer: (value: number | string | string[]) => void
}) {
  const labelId = `feedback-${question.id}`
  if (question.type === 'scale') {
    return (
      <div className={styles.question} role="group" aria-labelledby={labelId}>
        <p id={labelId} className={styles.text}>
          {question.text}
        </p>
        <div className={styles.scale}>
          {SCALE.map((n) => (
            <button
              key={n}
              type="button"
              className={styles.step}
              aria-pressed={value === n}
              aria-label={`${n}점`}
              onClick={() => onAnswer(n)}
            >
              {n}
            </button>
          ))}
        </div>
        <p className={styles.ends} aria-hidden="true">
          <span>{question.low}</span>
          <span>{question.middle}</span>
          <span>{question.high}</span>
        </p>
      </div>
    )
  }
  if (question.type === 'choices') {
    const picked = Array.isArray(value) ? value : []
    return (
      <div className={styles.question} role="group" aria-labelledby={labelId}>
        <p id={labelId} className={styles.text}>
          {question.text}
        </p>
        <div className={styles.options}>
          {question.options.map((option) => (
            <button
              key={option.id}
              type="button"
              className={styles.option}
              aria-pressed={picked.includes(option.id)}
              onClick={() =>
                onAnswer(
                  picked.includes(option.id)
                    ? picked.filter((id) => id !== option.id)
                    : [...picked, option.id],
                )
              }
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
    )
  }
  return (
    <div className={styles.question}>
      <label htmlFor={labelId} className={styles.text}>
        {question.text}
      </label>
      <textarea
        id={labelId}
        className={styles.input}
        rows={2}
        maxLength={300}
        value={typeof value === 'string' ? value : ''}
        placeholder={question.placeholder}
        onChange={(e) => onAnswer(e.target.value)}
      />
    </div>
  )
}
