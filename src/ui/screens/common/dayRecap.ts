import type { Channel, DayInfo, DayScript, Message } from '@/data/types'
import type { StoryState } from '@/engine/story'

/** 받은 메시지를 보낸 사람과 채널로 묶은 한 줄 */
export interface RecapMessages {
  from: string
  channel: Channel
  count: number
}

/** 하루가 끝났을 때 보여 줄 그날의 정리 */
export interface DayRecap {
  info: DayInfo
  /** 그날 얻은 증거 카드의 이름 */
  evidence: string[]
  /** 그날 받은 메시지. 보낸 사람과 채널마다 한 줄 */
  messages: RecapMessages[]
  /** 지금까지 맞춘 빈칸 문장 수와, 그날까지 열린 문장 수 */
  solved: number
  sentences: number
}

/** 대본의 사건이 보내는 메시지 전부(메시지 효과와 은행 알림) */
function messagesOf(day: DayScript): Message[] {
  return day.events.flatMap((event) =>
    event.effects.flatMap((fx) =>
      fx.type === 'message'
        ? [fx.message]
        : (fx.type === 'bankOpen' || fx.type === 'bankEntry') && fx.notice
          ? [fx.notice]
          : [],
    ),
  )
}

/**
 * 하루가 끝났을 때 그날 있었던 일을 엔진의 상태에서 뽑는다. 저장하지 않고 그때마다 계산한다.
 * story.day가 끝난 날이고, days는 진행하는 날의 대본 전부다. 그날의 대본이 없으면 null.
 * 증거와 메시지는 그날의 대본에 적힌 것 가운데 실제로 얻고 받은 것만 센다.
 */
export function dayRecapOf(story: StoryState, days: readonly DayScript[]): DayRecap | null {
  const day = days.find((d) => d.info.day === story.day)
  if (!day) return null
  const got = new Set(story.messages.map((m) => m.id))
  const groups = new Map<string, RecapMessages>()
  for (const m of messagesOf(day)) {
    if (!got.has(m.id) || m.from === '{name}') continue
    const key = `${m.from}|${m.channel}`
    const group = groups.get(key) ?? { from: m.from, channel: m.channel, count: 0 }
    groups.set(key, { ...group, count: group.count + 1 })
  }
  return {
    info: day.info,
    evidence: day.evidence.filter((card) => story.evidence.includes(card.id)).map((c) => c.title),
    messages: [...groups.values()],
    solved: story.solved.length,
    sentences: days.filter((d) => d.info.day <= story.day).flatMap((d) => d.sentences).length,
  }
}
