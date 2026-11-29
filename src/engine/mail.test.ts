import { describe, expect, it } from 'vitest'
import type { Message } from '@/data/types'
import { mailAtDoor, mailSignal } from './mail'

const post = (id: string): Message => ({
  id,
  channel: 'post',
  from: '보낸 곳',
  time: '08:40',
  body: '',
})
const sms: Message = { id: 'sms-1', channel: 'sms', from: '모레온', time: '09:00', body: '' }

describe('mailAtDoor', () => {
  it('우편이 오지 않았으면 현관에 아무것도 없다', () => {
    expect(mailAtDoor([sms], [])).toBeNull()
  })

  it('도착한 우편 가운데 아직 펼쳐 보지 않은 첫 번째를 돌려준다', () => {
    const messages = [sms, post('a'), post('b')]
    expect(mailAtDoor(messages, [])?.id).toBe('a')
    expect(mailAtDoor(messages, ['a'])?.id).toBe('b')
  })

  it('모두 펼쳐 봤으면 현관에 아무것도 없다', () => {
    expect(mailAtDoor([post('a')], ['a'])).toBeNull()
  })
})

describe('mailSignal', () => {
  it('서류를 펼쳐 본 신호의 이름은 mail_read:메시지id다', () => {
    expect(mailSignal.read('d2-post-registry')).toBe('mail_read:d2-post-registry')
  })
})
