import type { Message } from '@/data/types'

/**
 * 우편물로 한 일의 신호 이름. 대본에서는 interact 트리거의 objectId로 쓴다.
 * 현관의 우편물을 집어 든 것은 물건 이름 그대로 interact_mail로 온다.
 *
 *   trigger: { type: 'interact', objectId: mailSignal.read('d2-post-registry'), after: 'd2_mail' }
 */
export const mailSignal = {
  /** 우편물 속 서류를 펼쳐 봤다. 겉봉이 없는 우편물은 집어 들자마자 온다 */
  read: (messageId: string) => `mail_read:${messageId}`,
}

/**
 * 지금 현관에 놓여 있는 우편물. 도착한 우편(channel: 'post') 가운데 아직 펼쳐 보지 않은 것의 첫 번째다.
 * taken은 이미 펼쳐 본 우편물의 메시지 id(gameStore의 mailTaken). 없으면 null이고, 현관에 우편물이 보이지 않는다.
 */
export function mailAtDoor(messages: readonly Message[], taken: readonly string[]): Message | null {
  return messages.find((m) => m.channel === 'post' && !taken.includes(m.id)) ?? null
}
