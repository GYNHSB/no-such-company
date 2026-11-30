// 대본 테스트 전용 도우미. 게임은 쓰지 않는다.
import { laptopSignal } from '@/engine/laptopSignal'
import { awaitedObjects } from '@/engine/roomObjects'
import { runLater, signal, type Step } from '@/engine/story'
import type { DayScript } from '../types'

/** 팀장 DM을 여는 신호(leadMessage.ts의 readFirst가 기다린다) */
const OPEN_DM = laptopSignal.workItem('dm_kim')

/**
 * 타이머를 기다린 셈 치고 later에 쌓인 사건을 모두 실행한다.
 * 팀장 메시지가 와서 대본이 DM 열기를 기다리면 바로 열어 읽는다(메시지를 곧바로 확인하는 플레이어, #281)
 */
export function settle(step: Step, script: DayScript): Step {
  let { state } = step
  const queue = [...step.later]
  for (;;) {
    while (queue.length) {
      const next = runLater(state, script, queue.shift()!.eventId)
      state = next.state
      queue.push(...next.later)
    }
    if (!awaitedObjects(state, script).includes(OPEN_DM)) return { state, later: [] }
    const read = signal(state, script, { type: 'interact', objectId: OPEN_DM })
    state = read.state
    queue.push(...read.later)
  }
}
