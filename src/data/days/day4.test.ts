import { describe, expect, it } from 'vitest'
import { laptopSignal } from '@/engine/laptopSignal'
import { phoneSignal } from '@/engine/phoneSignal'
import { choose, newStory, signal, startDay, submitSentence, type Step } from '@/engine/story'
import { SUSPICION } from '../rules'
import { day4 } from './day4'
import { NEW_MESSAGE_GOAL } from './leadMessage'
import { GIVEN } from './given'
import { settle } from './playTest'

/** 타이머를 기다린 셈 치고, 팀장 메시지가 오면 바로 DM을 열어 읽는다(playTest.ts) */
const flush = settle
const press = (step: Step, objectId: string) =>
  flush(signal(step.state, day4, { type: 'interact', objectId }), day4)
const pick = (step: Step, choiceId: string) => flush(choose(step.state, day4, choiceId), day4)
const start = () => flush(startDay(newStory(), day4), day4)
/** 노트북에 앉아 팀장이 보낸 업무 자료를 눌러 본다(업무는 자료를 열어 봐야 끝난다, #241) */
const work = (step: Step) =>
  press(press(step, 'interact_laptop'), laptopSignal.task('m_d4_morning'))

/** 음성 요청에 voice로, 영상 요청에 video로 답하며 4일차를 끝까지 간다 */
function play(voice: string, video: string): Step {
  let step = work(start())
  step = pick(step, voice)
  step = press(step, phoneSignal.endVideo('interview_recording'))
  step = press(step, phoneSignal.seePhoto('sns_handwriting', 2))
  step = press(step, phoneSignal.readPost('blabla_hanbit'))
  step = press(step, phoneSignal.read('d4-sms-victim-1'))
  return pick(step, video)
}

describe('4일차', () => {
  it('노트북에 앉으면 팀장 메시지가 안 읽음으로 오고, DM을 열어야 혼잣말과 안내가 나온다(#281)', () => {
    // 여기만 DM을 저절로 열지 않고 본다
    const arrived = signal(start().state, day4, { type: 'interact', objectId: 'interact_laptop' })
    expect(arrived.state.messages.map((m) => m.id)).toContain('m_d4_morning')
    expect(arrived.state.goal).toBe(NEW_MESSAGE_GOAL)
    expect(arrived.state.said).not.toContain('믿고 맡길 수 있어서 좋단다.')
    const read = press(arrived, laptopSignal.workItem('dm_kim'))
    expect(read.state.said).toContain('믿고 맡길 수 있어서 좋단다.')
    expect(read.state.goal).toBe(
      '팀장이 오늘 업무를 보냈습니다. 메신저에서 업무 자료를 눌러 확인하세요.',
    )
  })

  it('요청을 미루며 끝까지 가면 넘김 기록 없이 하루가 끝난다', () => {
    const s = play('d4_voice_later', 'd4_video_later').state
    expect(s.fired).toEqual(day4.events.map((e) => e.id))
    expect(s.evidence).toEqual(day4.evidence.map((c) => c.id))
    expect(s.messages.map((m) => m.id)).toEqual([
      'm_d4_morning',
      'm_d4_voice',
      'm_d4_voice_later',
      'd4-sms-victim-1',
      'd4-sms-victim-2',
      'd4-sms-victim-3',
      'm_d4_face_again',
      'm_d4_video_later',
    ])
    expect(s.flags[GIVEN.voice]).toBeUndefined()
    expect(s.flags[GIVEN.video]).toBeUndefined()
    expect(s.suspicion).toBe(
      SUSPICION.start + SUSPICION.delta.taskDone + 2 * SUSPICION.delta.taskPostponed,
    )
    expect(s.dayOver).toBe(true)
  })

  it('요청에 응하면 목소리와 얼굴 영상의 넘김 기록이 남는다', () => {
    const s = play('d4_voice_yes', 'd4_video_yes').state
    expect(s.flags[GIVEN.voice]).toBe(true)
    expect(s.flags[GIVEN.video]).toBe(true)
    expect(s.said).toContain('이 얼굴이 또 어디에 쓰일지 알면서.')
    // 마지막 업무(영상 요청에 답하기)를 마치면 밤이 되고, 잘 마음이 드는 말로 끝난다(#228)
    expect(s.said.at(-1)).toBe('내일은 끝내야 한다. 눈이라도 붙이자.')
    expect(s.night).toBe(true)
    expect(s.dayOver).toBe(true)
  })

  it('순서를 건너뛰어 휴대폰부터 보면 넘어가지 않는다', () => {
    const step = press(work(start()), phoneSignal.readPost('blabla_daon'))
    expect(step.state.evidence).toEqual([])
  })

  it('블라블라에서 그 칭찬을 검색하기만 해도 게시글 증거를 얻는다', () => {
    let step = pick(work(start()), 'd4_voice_later')
    step = press(step, phoneSignal.endVideo('interview_recording'))
    step = press(step, phoneSignal.seePhoto('sns_handwriting', 2))
    step = press(step, phoneSignal.search('blabla', '남들이 안 보는 걸  보시더라고요 '))
    expect(step.state.evidence).toContain('blabla_posts')
  })

  it('다른 말로 검색해도 그 글이 결과에 뜨면 게시글 증거를 얻는다', () => {
    let step = pick(work(start()), 'd4_voice_later')
    step = press(step, phoneSignal.endVideo('interview_recording'))
    step = press(step, phoneSignal.seePhoto('sns_handwriting', 2))
    // '한빛웍스'로 검색해 그 회사의 글이 결과에 떴다
    step = press(step, phoneSignal.found('blabla_hanbit'))
    expect(step.state.evidence).toContain('blabla_posts')
  })

  it('빈칸 문장 두 개는 SNS 게시물과 블라블라 게시글로 맞춘다', () => {
    let s = play('d4_voice_later', 'd4_video_later').state
    s = submitSentence(s, day4, 's4_praise', ['my_sns_post']).state
    s = submitSentence(s, day4, 's4_others', ['blabla_posts']).state
    expect(s.solved).toEqual(['s4_praise', 's4_others'])
  })
})
