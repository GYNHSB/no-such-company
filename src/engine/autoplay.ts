import type { DayScript } from '@/data/types'
import { awaitedObjects } from './roomObjects'
import { choose, runLater, signal, startDay, type StoryState } from './story'

/** 진행이 끝나지 않는 대본에서 멈추게 하는 한도. 하루의 사건 수보다 넉넉하게 잡았다 */
const MAX_STEPS = 300

/**
 * 하루를 처음부터 끝까지 저절로 진행해 본 뒤의 상태. 게임에는 쓰지 않고, 개발용 "N일차로 건너뛰기"와 대본 테스트가 쓴다.
 * 기다리면 일어나는 사건은 기다리지 않고 바로 실행하고, 선택지가 뜨면 pick번째를 고르고(넘치면 처음으로 돌아간다),
 * 그 밖에는 대본이 기다리는 것 가운데 첫 번째를 한다. 더 할 것이 없으면 멈춘다.
 * 빈칸 문장은 맞추지 않는다.
 */
export function playDay(script: DayScript, from: StoryState, pick = 0): StoryState {
  let { state, later } = startDay(from, script)
  const waiting = [...later]
  for (let step = 0; step < MAX_STEPS; step++) {
    const delayed = waiting.shift()
    const awaited = awaitedObjects(state, script)
    const next = delayed
      ? runLater(state, script, delayed.eventId)
      : state.choice
        ? choose(state, script, state.choice.choices[pick % state.choice.choices.length].id)
        : awaited.length
          ? signal(state, script, { type: 'interact', objectId: awaited[0] })
          : null
    if (!next) break
    ;({ state, later } = next)
    waiting.push(...later)
  }
  return state
}
