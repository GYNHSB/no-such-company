import { describe, expect, it } from 'vitest'
import { mailSignal } from '@/engine/mail'
import { phoneSignal } from '@/engine/phoneSignal'
import { phoneUnlock } from '@/engine/phoneUnlock'
import {
  LAST_SLEEP_SIGNAL,
  choose,
  newStory,
  runLater,
  signal,
  startDay,
  submitSentence,
  type Step,
  type StoryState,
} from '@/engine/story'
import type { DayScript } from '../types'
import { day5 } from './day5'
import { plugObject } from '../plugs'
import { GIVEN, RECORD } from './given'
import { vanishEvent } from './vanish'

// 본편처럼 잠적 사건을 덧붙인 대본으로 본다(storyStore의 scriptOf와 같다)
const script: DayScript = { ...day5, events: [...day5.events, vanishEvent(5)] }

/** 타이머를 기다린 셈 치고 later에 쌓인 사건을 모두 실행한다 */
function flush(step: Step): Step {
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
  flush(signal(step.state, script, { type: 'interact', objectId }))
const pick = (step: Step, choiceId: string) => flush(choose(step.state, script, choiceId))
const start = (from: Partial<StoryState> = {}) =>
  flush(startDay({ ...newStory(), ...from }, script))

/** 현관의 우편물을 집어 들고 속 서류를 펼쳐 본다 */
const readMail = (step: Step, messageId: string) =>
  press(press(step, 'interact_mail'), mailSignal.read(messageId))

/** 우편물을 보고 노트북에 앉아 취임식의 첫 선택지가 뜰 때까지 간다 */
const toCeremony = (from: Partial<StoryState> = {}) =>
  press(readMail(start(from), 'd5-post-summons'), 'interact_laptop')

/** 마지막 증거를 보고 마지막 문장을 맞춘다 */
function solveLast(step: Step): Step {
  const seen = press(step, phoneSignal.remoteAdmin())
  return flush(submitSentence(seen.state, script, 's5_same_person', ['admin_account']))
}

const ALL_GIVEN = { [GIVEN.signature]: true, [GIVEN.voice]: true, [GIVEN.video]: true }

describe('5일차 갈래 가: 요청 세 가지에 모두 응했을 때', () => {
  it('취임식 없이 등기 우편이 오고 공범으로 끝난다', () => {
    const begun = start({ flags: ALL_GIVEN })
    expect(begun.state.fired).toEqual(['d5_wake_given'])

    expect(begun.state.messages.map((m) => m.id)).toEqual(['d5-post-registry'])
    // 집어 든 것만으로는 끝나지 않고, 속 서류를 펼쳐 봐야 끝난다
    expect(press(begun, 'interact_mail').state.ending).toBeNull()
    const s = readMail(begun, 'd5-post-registry').state
    expect(s.ending).toBe('accomplice')
    // 끝난 뒤에는 아무 사건도 일어나지 않는다
    expect(press({ state: s, later: [] }, 'interact_laptop').state.fired).toEqual(s.fired)
  })

  it('두 가지만 넘겼으면 등기 우편이 아니라 출석 요구서가 온다', () => {
    const s = press(
      start({ flags: { [GIVEN.signature]: true, [GIVEN.voice]: true } }),
      'interact_mail',
    ).state
    expect(s.messages.map((m) => m.id)).toEqual(['d5-post-summons'])
    expect(s.ending).toBeNull()
  })
})

describe('5일차 갈래 나: 취임식', () => {
  it('출석 요구서, 초대 메일을 거쳐 취임식의 서명 선택지가 뜬다', () => {
    const s = toCeremony().state
    expect(s.evidence).toEqual(['summons', 'inauguration_mail'])
    expect(s.laptop).toBe('inauguration')
    expect(s.choice?.prompt).toBe('취임 승낙서에 서명할까')
  })

  it('서명하면 그 자리에서 공범으로 끝난다', () => {
    const s = pick(toCeremony(), 'd5_sign_yes').state
    expect(s.flags[RECORD.signed]).toBe(true)
    expect(s.ending).toBe('accomplice')
    expect(s.fired).not.toContain('d5_read_request')
  })

  it('서명을 미뤄도 승낙문을 읽으면 공범으로 끝난다', () => {
    const asked = pick(toCeremony(), 'd5_sign_later')
    expect(asked.state.choice?.prompt).toBe('카메라를 보고 승낙문을 읽을까')
    expect(pick(asked, 'd5_read_yes').state.ending).toBe('accomplice')
  })

  it('경계심이 70 이하면 원격 초기화 없이 마지막 증거로 간다', () => {
    const s = pick(pick(toCeremony(), 'd5_sign_later'), 'd5_read_water').state
    expect(s.fired).toContain('d5_no_wipe')
    expect(s.fired).not.toContain('d5_wipe')
    expect(s.flags[phoneUnlock('remote_admin')]).toBe(true)
  })

  it('넘기지 않고 문장을 맞춘 뒤 신고하면 "휴, 위험했다"', () => {
    let step = pick(pick(toCeremony(), 'd5_sign_later'), 'd5_read_water')
    step = solveLast(step)
    expect(step.state.dayOver).toBe(true)
    expect(press(step, phoneSignal.callConnected('112')).state.ending).toBe('safe')
  })

  it('일부만 넘겼어도 취임식에서 넘기지 않고 신고하면 공범이 아니다', () => {
    let step = pick(
      pick(toCeremony({ flags: { [GIVEN.video]: true } }), 'd5_sign_later'),
      'd5_read_water',
    )
    step = solveLast(step)
    expect(press(step, phoneSignal.callConnected('1332')).state.ending).toBe('safe')
  })

  it('문장을 다 맞추지 못한 채 신고하면 처음 한 번은 끊고, 다시 걸면 서류 위의 주범', () => {
    const step = pick(pick(toCeremony(), 'd5_sign_later'), 'd5_read_water')
    const hungUp = press(step, phoneSignal.callConnected('112'))
    expect(hungUp.state.ending).toBeNull()
    expect(hungUp.state.flags[RECORD.reported]).toBeUndefined()
    expect(hungUp.state.said.at(-1)).toContain('다시 걸면')
    expect(press(hungUp, phoneSignal.callConnected('1332')).state.ending).toBe('scapegoat')
  })

  it('한 번 끊은 뒤 문장을 다 맞추고 신고하면 "휴, 위험했다"', () => {
    let step = pick(pick(toCeremony(), 'd5_sign_later'), 'd5_read_water')
    step = solveLast(press(step, phoneSignal.callConnected('112')))
    expect(press(step, phoneSignal.callConnected('112')).state.ending).toBe('safe')
  })

  it('신고하지 않고 잠들면 서류 위의 주범', () => {
    const step = solveLast(pick(pick(toCeremony(), 'd5_sign_later'), 'd5_read_water'))
    const s = press(step, LAST_SLEEP_SIGNAL).state
    expect(s.flags[RECORD.reported]).toBeUndefined()
    expect(s.ending).toBe('scapegoat')
  })
})

describe('5일차 원격 초기화', () => {
  /** 경계심 60에서 시작해 두 선택 뒤 80이 된다 */
  const toWipe = () => pick(pick(toCeremony({ suspicion: 60 }), 'd5_sign_later'), 'd5_read_mic')

  it('두 번째 선택 뒤 경계심이 70을 넘으면 시작된다', () => {
    const s = toWipe().state
    expect(s.suspicion).toBe(80)
    expect(s.laptop).toBe('wipe')
    expect(s.fired).not.toContain('d5_no_wipe')
  })

  it('막지 못하면(30초가 지나면), 신고하고 문장을 다 맞춰도 "잡히지 않은 사람"', () => {
    // toWipe는 타이머를 기다린 셈 치므로 이미 다 지워졌다
    let step = toWipe()
    expect(step.state.flags[RECORD.wiped]).toBe(true)
    step = solveLast(step)
    expect(press(step, phoneSignal.callConnected('112')).state.ending).toBe('escaped')
  })

  it('다른 플러그를 뽑으면 무슨 선인지 알려 줄 뿐 멈추지 않고, 공유기 플러그를 뽑아야 멈춘다', () => {
    const began = choose(
      pick(toCeremony({ suspicion: 60 }), 'd5_sign_later').state,
      script,
      'd5_read_mic',
    )
    const wrong = signal(began.state, script, { type: 'interact', objectId: plugObject('lamp') })
    expect(wrong.state.fired).not.toContain('d5_wipe_stopped')
    expect(wrong.state.said.at(-1)).toBe('아니다. 이건 스탠드 선이다.')
    // 공유기 몸통을 누르는 것으로는 뽑히지 않는다
    const body = signal(wrong.state, script, { type: 'interact', objectId: 'interact_router' })
    expect(body.state.fired).not.toContain('d5_wipe_stopped')

    const right = signal(body.state, script, { type: 'interact', objectId: plugObject('router') })
    expect(right.state.fired).toContain('d5_wipe_stopped')
    // 멈춘 뒤에는 다른 플러그를 뽑아도 대본이 반응하지 않는다
    const after = signal(right.state, script, { type: 'interact', objectId: plugObject('fan') })
    expect(after.state.fired).not.toContain('d5_pull_fan')
  })

  it('공유기를 뽑으면 멈추고, 그 뒤에는 지워지지 않는다', () => {
    // 초기화가 시작됐고 30초 타이머는 아직 돌고 있다
    const began = choose(
      pick(toCeremony({ suspicion: 60 }), 'd5_sign_later').state,
      script,
      'd5_read_mic',
    )
    expect(began.later).toEqual([{ eventId: 'd5_wiped', delaySec: 30 }])
    const stopped = signal(began.state, script, {
      type: 'interact',
      objectId: plugObject('router'),
    })
    // 그 뒤에 타이머가 끝나도 지워지지 않는다
    let step = flush({ state: stopped.state, later: [...began.later, ...stopped.later] })
    expect(step.state.flags[RECORD.wiped]).toBeUndefined()
    step = solveLast(step)
    expect(press(step, phoneSignal.callConnected('112')).state.ending).toBe('safe')
  })
})

describe('경계심 100', () => {
  it('취임식에서 가장 의심스러운 답만 고르면 팀장이 잠적하고 서류 위의 주범으로 끝난다', () => {
    // 4일차까지 가장 의심스럽게 골랐을 때의 경계심(대본 v1-3)
    const asked = pick(toCeremony({ suspicion: 60 }), 'd5_sign_why')
    expect(asked.state.suspicion).toBe(85)
    const s = pick(asked, 'd5_read_mic').state
    expect(s.suspicion).toBe(100)
    expect(s.maxSuspicion).toBe(100)
    expect(s.flags[RECORD.vanished]).toBe(true)
    expect(s.ending).toBe('scapegoat')
    expect(s.fired).not.toContain('d5_wipe')
  })
})
