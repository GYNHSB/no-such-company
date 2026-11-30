// 1일차부터 엔딩까지를 엔진으로 한 번에 이어서 돌린다. 날마다의 테스트는 그날만 보므로,
// 날을 넘어 이어지는 것(넘김 기록, 경계심, 증거 카드와 빈칸 문장)과 대본 v1-3의 "엔딩 갈래"를 여기서 본다.
import { describe, expect, it } from 'vitest'
import { laptopSignal } from '@/engine/laptopSignal'
import { mailSignal } from '@/engine/mail'
import { phoneSignal } from '@/engine/phoneSignal'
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
import { scriptOf } from '@/stores/storyStore'
import type { DayScript } from '../types'
import { day1 } from './day1'
import { day2 } from './day2'
import { day3 } from './day3'
import { day4 } from './day4'
import { day5 } from './day5'

const DAYS = [day1, day2, day3, day4, day5]

/** 한 판. 지금 날의 대본과 엔진 상태를 들고 다닌다 */
class Run {
  state: StoryState = newStory()
  script: DayScript = scriptOf(DAYS, 0)
  /** 날마다 끝났을 때의 경계심 */
  suspicionAt: number[] = []

  private settle(step: Step) {
    let { state } = step
    const queue = [...step.later]
    while (queue.length) {
      const next = runLater(state, this.script, queue.shift()!.eventId)
      state = next.state
      queue.push(...next.later)
    }
    this.state = state
    return this
  }
  day(n: number) {
    if (n > 1) {
      expect(this.state.dayOver, `${n - 1}일차가 끝나야 다음 날로 간다`).toBe(true)
      this.suspicionAt.push(this.state.suspicion)
    }
    this.script = scriptOf(DAYS, n - 1)
    return this.settle(startDay(this.state, this.script))
  }
  press(...objectIds: string[]) {
    for (const objectId of objectIds) {
      this.settle(signal(this.state, this.script, { type: 'interact', objectId }))
    }
    return this
  }
  pick(choiceId: string) {
    expect(
      this.state.choice?.choices.map((c) => c.id),
      `선택지 ${choiceId}가 떠 있어야 한다`,
    ).toContain(choiceId)
    return this.settle(choose(this.state, this.script, choiceId))
  }
  solve(sentenceId: string, cardId: string) {
    return this.settle(submitSentence(this.state, this.script, sentenceId, [cardId]))
  }
}

/** 요청 세 가지와 3일차의 답을 어떻게 고를지 */
interface Picks {
  answer: string
  sign: string
  voice: string
  video: string
}
const LATER: Picks = {
  answer: 'd3_answer_nothing',
  sign: 'd3_sign_later',
  voice: 'd4_voice_later',
  video: 'd4_video_later',
}
const GIVE_ALL: Picks = {
  answer: 'd3_answer_nothing',
  sign: 'd3_sign_yes',
  voice: 'd4_voice_yes',
  video: 'd4_video_yes',
}
const MOST_SUSPICIOUS: Picks = {
  answer: 'd3_answer_ask',
  sign: 'd3_sign_ask',
  voice: 'd4_voice_ask',
  video: 'd4_video_ask',
}

/** 1~4일차를 끝까지 가서 5일차를 시작한다. solve가 참이면 그날 밤에 빈칸 문장을 맞춘다 */
function toDay5(picks: Picks, solve = true): Run {
  const run = new Run()
  run
    .day(1)
    .press(
      'interact_laptop',
      laptopSignal.tab('mail'),
      'btn_mail_close',
      'interact_phone',
      laptopSignal.mail('m_pass'),
      laptopSignal.mail('m_app'),
      'btn_install_interview_app',
      'btn_interview_join',
      'interview_end',
      laptopSignal.mail('m_final'),
      'btn_install_work_app',
      'btn_workapp_install',
      'btn_workapp_open',
      'btn_work_send',
      'btn_work_contract_send',
      'btn_work_video_send',
    )
  run
    .day(2)
    .press(
      'interact_mail',
      mailSignal.read('d2-post-line'),
      'interact_laptop',
      laptopSignal.task('m_d2_morning'),
      phoneSignal.read('d2-bank-open-1'),
      phoneSignal.close(),
      laptopSignal.search('세움파트너스'),
    )
  if (solve) run.solve('s2_line', 'line_opened_mail')
  run
    .day(3)
    .press('interact_laptop', laptopSignal.workItem('dm_kim'))
    .pick(picks.answer)
    .press(laptopSignal.task('m_d3_work'))
    .pick(picks.sign)
  run.press(phoneSignal.seeAccount('opened-1'))
  run.day(4).press('interact_laptop', laptopSignal.task('m_d4_morning')).pick(picks.voice)
  run.press(
    phoneSignal.endVideo('interview_recording'),
    phoneSignal.seePhoto('sns_handwriting', 2),
    phoneSignal.readPost('blabla_daon'),
    phoneSignal.read('d4-sms-victim-1'),
  )
  run.pick(picks.video)
  if (solve) run.solve('s4_praise', 'my_sns_post').solve('s4_others', 'blabla_posts')
  return run.day(5)
}

/** 5일차 아침의 우편물을 집어 들고 속 서류를 펼쳐 본다 */
const SUMMONS = ['interact_mail', mailSignal.read('d5-post-summons')]
const REGISTRY = ['interact_mail', mailSignal.read('d5-post-registry')]

/** 5일차 취임식에서 두 번 다 답한다 */
const answerCeremony = (run: Run, sign: string, read: string) =>
  run
    .press(...SUMMONS, 'interact_laptop')
    .pick(sign)
    .pick(read)

/** 마지막 증거를 보고 마지막 문장을 맞춘다 */
const solveLast = (run: Run) =>
  run.press(phoneSignal.remoteAdmin()).solve('s5_same_person', 'admin_account')

describe('1일차부터 엔딩까지', () => {
  it('날마다 사건이 이어지고, 증거 카드와 빈칸 문장을 모두 얻는다', () => {
    const run = solveLast(answerCeremony(toDay5(LATER), 'd5_sign_later', 'd5_read_water'))
    // 5일차에 이 길에서 일어나지 않는 갈래(등기 우편, 원격 초기화)와 아직 오지 않은 끝(신고, 잠들기)을 빼면 모두 실행된다
    const notOnThisPath = [
      'd5_wake_given',
      'd5_registry',
      'd5_registry_read',
      'd5_wipe',
      'd5_wipe_stopped',
      'd5_wiped',
      'd5_pull_dryer',
      'd5_pull_lamp',
      'd5_pull_fan',
      'd5_pull_phone',
      'd5_pull_laptop',
      'd5_report',
      'd5_report_anyway',
      'd5_report_early',
      'd5_no_report',
    ]
    expect([...run.state.fired].sort()).toEqual(
      day5.events
        .map((e) => e.id)
        .filter((id) => !notOnThisPath.includes(id))
        .sort(),
    )
    expect(run.state.evidence).toEqual(DAYS.flatMap((d) => d.evidence.map((c) => c.id)))
    expect(run.state.solved).toEqual(DAYS.flatMap((d) => d.sentences.map((s) => s.id)))
  })

  it('휴, 위험했다: 요청을 미루고, 취임식에서 넘기지 않고, 문장 4개를 맞추고, 신고한다', () => {
    const run = solveLast(answerCeremony(toDay5(LATER), 'd5_sign_later', 'd5_read_water'))
    run.press(phoneSignal.callConnected('112'))
    expect(run.state.ending).toBe('safe')
    // 엔딩별 대본과 같은 경계심: 4일차 끝 10, 마지막 20
    expect(run.suspicionAt.at(-1)).toBe(10)
    expect(run.state.suspicion).toBe(20)
  })

  it('서류 위의 주범: 신고하지 않고 잠든다', () => {
    const run = solveLast(answerCeremony(toDay5(LATER), 'd5_sign_later', 'd5_read_water'))
    run.press(LAST_SLEEP_SIGNAL)
    expect(run.state.ending).toBe('scapegoat')
  })

  it('서류 위의 주범: 앞날의 문장을 맞추지 않은 채 신고한다', () => {
    const run = solveLast(answerCeremony(toDay5(LATER, false), 'd5_sign_later', 'd5_read_water'))
    // 문장이 남아서 처음 한 번은 끊고, 다시 걸어야 신고가 된다
    run.press(phoneSignal.callConnected('112'), phoneSignal.callConnected('112'))
    expect(run.state.solved).toEqual(['s5_same_person'])
    expect(run.state.ending).toBe('scapegoat')
  })

  it('공범: 요청 세 가지에 모두 응하면 취임식 없이 등기 우편이 온다', () => {
    const run = toDay5(GIVE_ALL)
    expect(run.state.fired).toEqual(['d5_wake_given'])
    run.press(...REGISTRY)
    expect(run.state.ending).toBe('accomplice')
    expect(run.state.messages.map((m) => m.id)).not.toContain('d5-post-summons')
    expect(run.state.suspicion).toBe(0)
  })

  it('공범: 요청을 두 가지만 넘겼으면 취임식이 열리고, 거기서 서명하면 끝난다', () => {
    const run = toDay5({ ...GIVE_ALL, video: 'd4_video_later' })
    run.press(...SUMMONS, 'interact_laptop').pick('d5_sign_yes')
    expect(run.state.ending).toBe('accomplice')
  })

  it('잡히지 않은 사람: 의심스러운 답을 골라 경계심이 70을 넘고, 원격 초기화를 막지 못한다', () => {
    const run = toDay5(MOST_SUSPICIOUS)
    // 대본 v1-3: 가장 의심스럽게 고르면 4일차 끝에 60
    expect(run.suspicionAt).toEqual([10, 15, 45, 60])
    answerCeremony(run, 'd5_sign_later', 'd5_read_mic')
    expect(run.state.suspicion).toBe(80)
    // 타이머를 기다린 셈 치므로 초기화는 이미 끝까지 갔다
    expect(run.state.fired).toContain('d5_wiped')
    solveLast(run).press(phoneSignal.callConnected('112'))
    expect(run.state.ending).toBe('escaped')
  })

  it('서류 위의 주범: 가장 의심스러운 답만 고르면 취임식에서 경계심이 100이 되어 팀장이 잠적한다', () => {
    const run = toDay5(MOST_SUSPICIOUS)
    run.press(...SUMMONS, 'interact_laptop').pick('d5_sign_why')
    expect(run.state.suspicion).toBe(85)
    expect(run.state.ending).toBeNull()
    run.pick('d5_read_mic')
    expect(run.state.suspicion).toBe(100)
    expect(run.state.ending).toBe('scapegoat')
    expect(run.state.messages.at(-1)?.id).toBe('m_d5_vanish')
  })
})
