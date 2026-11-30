import { describe, expect, it } from 'vitest'
import { laptopSignal } from '@/engine/laptopSignal'
import { phoneSignal } from '@/engine/phoneSignal'
import { choose, newStory, runLater, signal, startDay, type Step } from '@/engine/story'
import { SUSPICION } from '../rules'
import type { DayScript } from '../types'
import { day3 } from './day3'
import { GIVEN, gaveAll } from './given'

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
  flush(signal(step.state, day3, { type: 'interact', objectId }), day3)
const pick = (step: Step, choiceId: string) => flush(choose(step.state, day3, choiceId), day3)
const start = () => flush(startDay(newStory(), day3), day3)
/** 노트북을 켜서 팀장 메시지가 온 때 */
const read = () => press(start(), 'interact_laptop')

describe('3일차', () => {
  it('팀장의 한마디, 결심, 업무, 서명 요청, 휴대폰 확인을 거쳐 하루가 끝난다', () => {
    let step = press(start(), 'interact_laptop')
    expect(step.state.webcamOn).toBe(true)
    // 팀장 DM을 눌러 읽기 전에는 혼잣말도 답하기도 나오지 않는다(#237)
    expect(step.state.choice).toBeNull()
    expect(step.state.evidence).toEqual([])
    step = press(step, laptopSignal.workItem('dm_kim'))
    expect(step.state.evidence).toEqual(['leader_remark', 'webcam_light'])
    expect(step.state.choice?.prompt).toBe('팀장에게 뭐라고 답할까')
    // 답하기 전에는 다음으로 넘어가지 않는다
    expect(step.state.fired).not.toContain('d3_resolve')

    step = pick(step, 'd3_answer_nothing')
    // 업무 자료를 눌러 보기 전에는 자료에 대한 혼잣말도 증거도 나오지 않는다
    expect(step.state.goal).toBe(
      '팀장이 오늘 업무를 보냈습니다. 메신저에서 업무 자료를 눌러 확인하세요.',
    )
    expect(step.state.evidence).not.toContain('my_name_in_notice')
    step = press(step, laptopSignal.task('m_d3_work'))
    expect(step.state.evidence).toContain('my_name_in_notice')
    expect(step.state.choice?.prompt).toBe('전자 서명을 등록할까')

    step = pick(step, 'd3_sign_later')
    expect(step.state.goal).toBe('침대 쪽이나 현관 쪽으로 가서 휴대폰을 확인하세요.')
    expect(step.state.dayOver).toBe(false)

    step = press(step, phoneSignal.seeAccount('opened-1'))
    const s = step.state
    expect(s.fired).toEqual(day3.events.map((e) => e.id))
    expect(s.dayOver).toBe(true)
    expect(s.flags[GIVEN.signature]).toBeUndefined()
    // 맞장구 -10, 업무 -5, 미루기 +5. 0 아래로는 내려가지 않는다
    expect(s.suspicion).toBe(
      Math.max(0, SUSPICION.start + SUSPICION.delta.agree + SUSPICION.delta.taskDone) +
        SUSPICION.delta.taskPostponed,
    )
  })

  it('전자 서명 요청에 응하면 넘김 기록이 남는다', () => {
    let step = pick(press(read(), laptopSignal.workItem('dm_kim')), 'd3_answer_work')
    step = press(step, laptopSignal.task('m_d3_work'))
    step = pick(step, 'd3_sign_yes')
    expect(step.state.flags[GIVEN.signature]).toBe(true)
    expect(gaveAll(step.state.flags)).toBe(false)
  })

  it('가장 의심스러운 답을 고르면 경계심이 크게 오른다', () => {
    let step = pick(press(read(), laptopSignal.workItem('dm_kim')), 'd3_answer_ask')
    step = press(step, laptopSignal.task('m_d3_work'))
    step = pick(step, 'd3_sign_ask')
    expect(step.state.suspicion).toBe(
      SUSPICION.start +
        SUSPICION.delta.probeWrong +
        SUSPICION.delta.taskDone +
        SUSPICION.delta.probeRight,
    )
  })

  it('세 가지를 모두 넘겼을 때만 gaveAll이 참이다', () => {
    expect(gaveAll({ [GIVEN.signature]: true, [GIVEN.voice]: true })).toBe(false)
    expect(gaveAll({ [GIVEN.signature]: true, [GIVEN.voice]: true, [GIVEN.video]: true })).toBe(
      true,
    )
  })
})
