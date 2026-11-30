// 팀장 메시지를 "도착"과 "읽음" 두 사건으로 나누는 도우미(#281).
import { laptopSignal } from '@/engine/laptopSignal'
import type { Effect, GameEvent } from '../types'

/** 팀장 DM. 모레온 워크 사이드바의 id(src/ui/screens/work/workNav.ts의 DM_LEAD_ID)와 같다 */
const DM = 'dm_kim'

/** 메시지가 도착했을 때의 안내 */
export const NEW_MESSAGE_GOAL = '팀장에게서 메시지가 왔습니다. 메신저에서 확인하세요.'

/** 선택지가 붙은 메시지를 읽은 뒤의 안내 */
const ANSWER_GOAL = '팀장에게 답하세요.'

/** 메시지를 읽는 사건의 id. 이 사건 뒤에 일어날 사건은 after에 이것을 적는다 */
export const readId = (eventId: string) => `${eventId}_read`

/** 메시지가 도착할 때 바로 일어나야 하는 효과. 나머지(혼잣말, 안내, 선택지, 증거 등)는 읽은 뒤에 일어난다 */
const ON_ARRIVAL: readonly Effect['type'][] = ['message', 'flag', 'webcam', 'laptop']

/**
 * 팀장 메시지가 오는 사건을 둘로 나눈다.
 * 도착: 메시지만 오고, 대본이 팀장 DM 열기를 기다리는 동안 메신저에 안 읽음 표시가 붙는다. 안내는 NEW_MESSAGE_GOAL.
 * 읽음: 팀장 DM을 열면(이미 열어 둔 채 메시지가 오면 바로) 나머지 효과가 일어난다.
 *
 *   events: [...readFirst({ id: 'd4_morning', trigger: ..., effects: [메시지, 혼잣말, 안내] })]
 */
export function readFirst(event: GameEvent): GameEvent[] {
  const now = event.effects.filter((e) => ON_ARRIVAL.includes(e.type))
  const rest = event.effects.filter((e) => !ON_ARRIVAL.includes(e.type))
  // 읽은 뒤에도 "메시지가 왔습니다" 안내가 남지 않게, 안내 없이 선택지만 있으면 답하라는 안내를 붙인다
  const asks = rest.some((e) => e.type === 'choice') && !rest.some((e) => e.type === 'goal')
  const later: Effect[] = asks ? [...rest, { type: 'goal', text: ANSWER_GOAL }] : rest
  return [
    { ...event, effects: [...now, { type: 'goal', text: NEW_MESSAGE_GOAL }] },
    {
      id: readId(event.id),
      trigger: { type: 'interact', objectId: laptopSignal.workItem(DM), after: event.id },
      hint: "노트북 메신저 왼쪽 목록에서 '김아영 팀장'을 눌러 메시지를 읽어 보세요.",
      effects: later,
    },
  ]
}
