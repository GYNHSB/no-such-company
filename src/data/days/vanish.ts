// 대본 v1-3 "언제든: 경계심 100". 어느 날이든 경계심이 끝까지 차면 팀장이 잠적하고 서류 위의 주범 엔딩으로 간다.
// 날마다 되풀이해 적지 않도록, 그날의 대본에 이 사건을 덧붙여 쓴다(storyStore의 scriptOf).
import { SUSPICION_MAX_SIGNAL } from '@/engine/story'
import type { DayNumber, GameEvent } from '../types'
import { RECORD } from './given'

export const vanishEvent = (day: DayNumber): GameEvent => ({
  id: `d${day}_vanish`,
  trigger: { type: 'interact', objectId: SUSPICION_MAX_SIGNAL },
  note: '경계심이 100이 된 순간. 메신저가 끊기고 모레온 워크에 다시 접속할 수 없다',
  effects: [
    {
      type: 'message',
      message: {
        id: `m_d${day}_vanish`,
        channel: 'messenger',
        from: '김아영 팀장',
        time: '',
        body: '{name} 씨, 그동안 수고 많으셨어요.',
      },
    },
    {
      type: 'monologue',
      lines: ['팀장이 사라졌다.', '회사도, 메신저도.', '남은 건 내 이름이 적힌 서류뿐이다.'],
    },
    { type: 'flag', key: RECORD.vanished, value: true },
    { type: 'ending', ending: 'scapegoat' },
  ],
})
