import { useCallback, useEffect, useState } from 'react'
import { ENVELOPES } from '@/data/mail'
import { mailAtDoor, mailSignal } from '@/engine/mail'
import { useGameStore } from '@/stores/gameStore'
import { useStoryStore } from '@/stores/storyStore'
import { MailCloseup } from './common/MailCloseup'

/**
 * 본편에서 현관의 우편물을 집어 들었을 때의 클로즈업. 도착한 우편(channel: 'post') 가운데 아직 펼쳐 보지 않은 것을 보여 준다.
 * 겉봉(src/data/mail.ts)이 있으면 겉봉부터 보이고, 속 서류를 펼치면 엔진에 mail_read:메시지id를 알린다.
 * 서류를 펼친 우편물은 집은 것으로 적혀 현관에서 사라진다. 겉봉만 보고 내려놓으면 현관에 그대로 있다.
 */
export function MailView() {
  const name = useGameStore((s) => s.playerName)
  const closeView = useGameStore((s) => s.closeView)
  // 들고 있는 동안에는 처음 집은 우편물을 계속 본다(펼치면 "현관의 우편물"에서는 빠지기 때문이다)
  const [mail] = useState(() =>
    mailAtDoor(useStoryStore.getState().story.messages, useGameStore.getState().mailTaken),
  )

  const onStage = useCallback(
    (stage: 'envelope' | 'letter') => {
      if (!mail || stage !== 'letter') return
      useGameStore.getState().takeMail(mail.id)
      useStoryStore.getState().send({ type: 'interact', objectId: mailSignal.read(mail.id) })
    },
    [mail],
  )

  // 집을 우편물이 없으면 바로 방으로 돌아간다
  useEffect(() => {
    if (!mail) closeView()
  }, [mail, closeView])

  if (!mail) return null
  return (
    <MailCloseup
      message={mail}
      name={name}
      envelope={ENVELOPES[mail.id]}
      onStage={onStage}
      onClose={closeView}
    />
  )
}
