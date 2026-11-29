import { describe, expect, it } from 'vitest'
import { laptopSignal } from '@/engine/laptopSignal'
import { mailSignal } from '@/engine/mail'
import { phoneSignal } from '@/engine/phoneSignal'
import { phoneUnlock } from '@/engine/phoneUnlock'
import { newStory, runLater, signal, startDay, submitSentence, type Step } from '@/engine/story'
import { SUSPICION } from '../rules'
import type { DayScript } from '../types'
import { day2 } from './day2'

/** 타이머를 기다린 셈 치고 later에 쌓인 사건을 모두 실행한다 */
function flush(step: Step, script: DayScript): Step {
  let { state } = step
  const queue = [...step.later]
  while (queue.length) {
    const next = runLater(state, script, queue.shift()!.eventId)
    state = next.state
    queue.push(...next.later)
  }
  return { state, later: [] }
}
const press = (step: Step, objectId: string) =>
  flush(signal(step.state, day2, { type: 'interact', objectId }), day2)
const start = () => flush(startDay(newStory(), day2), day2)
/** 현관의 우편물을 집어 들고 속 서류를 펼쳐 본다 */
const readMail = (step: Step) =>
  press(press(step, 'interact_mail'), mailSignal.read('d2-post-line'))

describe('2일차', () => {
  it('우편물, 업무, 계좌 알림, 밤의 검색을 거쳐 하루가 끝난다', () => {
    let step = start()
    expect(step.state.goal).toBe('현관의 우편물을 확인하세요.')

    // 우편은 아침에 이미 와 있다. 집어 들면 겉봉만 보이고, 서류를 펼쳐야 증거를 얻는다
    expect(step.state.messages.map((m) => m.id)).toEqual(['d2-post-line'])
    step = press(step, 'interact_mail')
    expect(step.state.evidence).toEqual([])
    step = press(step, mailSignal.read('d2-post-line'))
    expect(step.state.evidence).toEqual(['line_opened_mail'])
    expect(step.state.goal).toBe('출근 시간입니다. 노트북을 켜세요.')
    expect(step.state.fired).not.toContain('d2_work')

    // 노트북에 앉으면 업무가 지나가고 계좌 알림까지 온다
    step = press(step, 'interact_laptop')
    expect(step.state.evidence).toContain('checked_notice')
    expect(step.state.bank.accounts.map((a) => a.id)).toEqual(['opened-1', 'opened-2'])
    expect(step.state.night).toBe(false)

    step = press(step, phoneSignal.read('d2-bank-open-2'))
    expect(step.state.evidence).toContain('account_alert')
    expect(step.state.night).toBe(true)
    expect(step.state.dateCard).toBe('그날 밤')
    expect(step.state.dayOver).toBe(false)

    step = press(step, laptopSignal.search(' 세움파트너스 '))
    const s = step.state
    expect(s.fired).toEqual(day2.events.map((e) => e.id))
    expect(s.evidence).toEqual(day2.evidence.map((c) => c.id))
    expect(s.suspicion).toBe(
      SUSPICION.start + SUSPICION.delta.taskDone + SUSPICION.delta.laptopSearch,
    )
    expect(s.dayOver).toBe(true)
  })

  it('우편물을 펼쳐 보기 전에는 노트북에 앉아도 업무가 시작되지 않는다', () => {
    expect(press(start(), 'interact_laptop').state.fired).toEqual(['d2_wake'])
    const picked = press(press(start(), 'interact_mail'), 'interact_laptop')
    expect(picked.state.fired).toEqual(['d2_wake', 'd2_post'])
  })

  it('우편물을 펼쳐 본 뒤 노트북에 앉으면 업무와 계좌 알림까지 이어진다', () => {
    const step = press(readMail(start()), 'interact_laptop')
    expect(step.state.fired).toEqual(expect.arrayContaining(['d2_work', 'd2_accounts']))
  })

  it('다른 말로 검색하면 넘어가지 않는다', () => {
    let step = press(
      press(readMail(start()), 'interact_laptop'),
      phoneSignal.seeAccount('opened-1'),
    )
    step = press(step, laptopSignal.search('모레온'))
    expect(step.state.dayOver).toBe(false)
  })

  it('빈칸을 여러 번 넣거나 주식회사를 붙여 검색해도 넘어간다', () => {
    const ready = () =>
      press(press(readMail(start()), 'interact_laptop'), phoneSignal.seeAccount('opened-1'))
    expect(press(ready(), laptopSignal.search('세움   파트너스')).state.dayOver).toBe(true)
    expect(press(ready(), laptopSignal.search('주식회사 세움파트너스')).state.dayOver).toBe(true)
  })

  it('본인 인증 문자만 읽어도 계좌 알림을 확인한 것으로 친다', () => {
    const step = press(press(readMail(start()), 'interact_laptop'), phoneSignal.read('d2-sms-cert'))
    expect(step.state.evidence).toContain('account_alert')
  })

  it('빈칸 문장은 개통 안내 우편으로 맞춘다', () => {
    const got = readMail(start()).state
    expect(submitSentence(got, day2, 's2_line', ['line_opened_mail']).state.solved).toEqual([
      's2_line',
    ])
  })

  it('하루를 시작하면 휴대폰에 블라블라 앱이 생긴다', () => {
    expect(start().state.flags[phoneUnlock('blabla')]).toBe(true)
  })

  it('날이 바뀌면 다시 낮이 된다', () => {
    expect(startDay({ ...newStory(), night: true }, day2).state.night).toBe(false)
  })
})
