import { expect, test } from 'vitest'
import { DAY1_MAILS, OLD_MAILS, REJECTION_MAILS } from './mailScript'

test('불합격 메일은 53통이고 문구가 회사마다 섞여 있다', () => {
  expect(REJECTION_MAILS).toHaveLength(53)
  expect(new Set(REJECTION_MAILS.map((mail) => mail.id)).size).toBe(53)
  // 본문 8가지와 제목 5가지를 모두 쓴다
  expect(
    new Set(REJECTION_MAILS.map((mail) => mail.body.split('. ')[0])).size,
  ).toBeGreaterThanOrEqual(8)
  expect(
    new Set(REJECTION_MAILS.map((mail) => mail.subject.replace(/^\[.*?\] |^\S+ 채용/, ''))).size,
  ).toBeGreaterThan(1)
  // 바로 이웃한 메일끼리는 본문이 같지 않다
  REJECTION_MAILS.slice(1).forEach((mail, i) => expect(mail.body).not.toBe(REJECTION_MAILS[i].body))
  // 1일차 혼잣말이 인용하는 두 문장이 실제 메일에 있다
  for (const quote of [
    '귀하의 뛰어난 역량에도 불구하고',
    '아쉽게도 이번에는 함께하지 못하게 되었습니다',
  ])
    expect(REJECTION_MAILS.some((mail) => mail.body.startsWith(quote))).toBe(true)
})

test('받은편지함에는 불합격 메일 53통이 순서 그대로 있고 사이에 광고 메일이 섞여 있다', () => {
  const ads = OLD_MAILS.filter((mail) => mail.id.startsWith('ad_'))
  expect(ads).toHaveLength(10)
  expect(OLD_MAILS.filter((mail) => !mail.id.startsWith('ad_'))).toEqual(REJECTION_MAILS)
  expect(new Set(OLD_MAILS.map((mail) => mail.id)).size).toBe(63)
  // 맨 위와 맨 아래는 불합격 메일이다
  expect(OLD_MAILS[0]).toBe(REJECTION_MAILS[0])
  expect(OLD_MAILS.at(-1)).toBe(REJECTION_MAILS.at(-1))
})

test('면접 앱 안내 메일과 최종 합격 메일에 설치 버튼이 있다', () => {
  expect(DAY1_MAILS.map((mail) => mail.action)).toEqual([
    undefined,
    { id: 'btn_install_interview_app', label: '면접 앱 설치하기' },
    { id: 'btn_install_work_app', label: '업무 환경 설치하기' },
  ])
})
