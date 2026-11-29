import type { ExamineTable } from '@/data/examine'
import type { DayNumber, DayScript } from '@/data/types'
import { allowed, type StoryState } from './story'

/**
 * 대본이 지금 기다리는 것(눌러야 하는 물건이나 버튼의 이름). 아직 실행되지 않았고 앞선 사건이 끝난
 * interact 사건의 objectId를 모은다. 방은 이 가운데 3D 물건 이름만 골라, 그 물건을 고를 수 있게 한다.
 * 하루가 끝났거나 게임이 끝났으면 기다리는 것이 없다. 조건(when)이 지금 맞지 않는 사건도 기다리는 것이 아니다.
 */
export function awaitedObjects(state: StoryState, script: DayScript): string[] {
  if (state.dayOver || state.ending) return []
  const ids = new Set<string>()
  for (const event of script.events) {
    const t = event.trigger
    if (t.type !== 'interact' || state.fired.includes(event.id)) continue
    if (t.after && !state.fired.includes(t.after)) continue
    if (!allowed(state, event.when)) continue
    for (const id of [t.objectId].flat()) ids.add(id)
  }
  return [...ids]
}

/** 그날 그 물건을 살펴보면 나올 말 전부. 그날 것을 따로 적었으면 그것을, 아니면 평소의 말을 쓴다 */
function linesOf(table: ExamineTable, day: DayNumber, objectId: string): readonly string[] {
  const entry = table[objectId]
  return entry?.byDay?.[day] ?? entry?.lines ?? []
}

/** 그날 살펴볼 말이 있는 물건의 이름 */
export function examinable(table: ExamineTable, day: DayNumber): string[] {
  return Object.keys(table).filter((id) => linesOf(table, day, id).length > 0)
}

/**
 * 물건을 살펴봤을 때 나올 말. count는 지금까지 그 물건을 살펴본 횟수(이번은 세지 않는다)이고,
 * 볼 때마다 다음 말로 넘어가다가 끝나면 처음으로 돌아온다. 살펴볼 말이 없는 물건이면 null이다.
 */
export function examineLine(
  table: ExamineTable,
  day: DayNumber,
  objectId: string,
  count: number,
): string | null {
  const lines = linesOf(table, day, objectId)
  return lines.length ? lines[count % lines.length] : null
}
