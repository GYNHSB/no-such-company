import { expect, test } from 'vitest'
import { DAY1_MAILS, OLD_MAILS, REJECTION_MAILS, REJECTION_OPENING } from './mailScript'

test('불합격 메일은 53통이고 모두 같은 문장으로 시작한다', () => {
  expect(REJECTION_MAILS).toHaveLength(53)
  expect(REJECTION_MAILS.every((mail) => mail.body.startsWith(REJECTION_OPENING))).toBe(true)
  expect(new Set(REJECTION_MAILS.map((mail) => mail.id)).size).toBe(53)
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
