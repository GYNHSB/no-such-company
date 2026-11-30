import { useEffect, useState } from 'react'
import type { DayInfo, Message } from '@/data/types'
import { laptopSignal } from '@/engine/laptopSignal'
import { useLaptopStore } from '@/stores/laptopStore'
import { CHANNELS } from './channelScript'
import { ONBOARDING_FILES, ONBOARDING_FOLDER } from './onboardingFiles'
import { PROOFREAD_LABEL, PROOFREADS, fixTypo } from './proofread'
import { WorkChannelView } from './WorkChannelView'
import { WorkContractSign } from './WorkContractSign'
import { WorkFileComposer } from './WorkFileComposer'
import { WorkMailbox, type Mail } from './WorkMailbox'
import { WorkMessenger } from './WorkMessenger'
import { DM_LEAD_ID, MAIL_ID, WORK_NAV } from './workNav'
import { WorkProofread } from './WorkProofread'
import { WorkShell } from './WorkShell'
import { WorkVideoCapture } from './WorkVideoCapture'

interface Props {
  info: DayInfo
  /** 팀장에게 받은 메신저 메시지. 도착한 순서대로 */
  messages: readonly Message[]
  playerName: string
  /** 모레온 워크의 받은 메일함에 보일 메일. 새 메일이 위 */
  mails?: readonly Mail[]
  /** 입사 서류를 보냈는지 */
  docsSent: boolean
  /** 근로 계약서에 서명해 보냈는지 */
  contractSigned: boolean
  /** 본인 확인 영상을 보냈는지 */
  videoSent: boolean
  /** 서류 보내기(`btn_work_send`), 계약서 서명 보내기(`btn_work_contract_send`), 영상 보내기(`btn_work_video_send`)를 눌렀을 때 그 버튼 id */
  onPress: (buttonId: string) => void
  /** 메신저에서 업무 자료 카드를 눌렀을 때. 그 카드가 붙은 메시지의 id를 넘긴다 */
  onTask?: (messageId: string) => void
  /**
   * 대본이 플레이어가 열어 보기를 기다리는 사이드바 항목(workNav.ts의 id). 안 읽음 표시가 붙고,
   * 팀장 DM이면 처음에 DM 대신 전체 채널을 띄워 플레이어가 직접 눌러 읽게 한다(#237)
   */
  waiting?: readonly string[]
}

/** 내가 보낸 메시지. 메신저가 [이름] 줄을 파일 카드로 그린다 */
const mine = (id: string, time: string, body: string): Message => ({
  id,
  channel: 'messenger',
  from: '{name}',
  time,
  body,
})
const DOCS_SENT = mine(
  'm_sent_docs',
  '14:05',
  ONBOARDING_FILES.map((f) => `[${f.name}] ${f.kind} · ${f.size}`).join('\n'),
)
const CONTRACT_SENT = mine('m_sent_contract', '14:06', '[근로계약서_서명.pdf] PDF 문서 · 서명 완료')
const VIDEO_SENT = mine('m_sent_video', '14:22', '[본인확인_영상.mp4] 동영상 · 0:15')

/**
 * 본편의 모레온 워크. 1일차에 내 노트북에 설치한 업무 프로그램이다. 팀장 DM에서 입사 서류를 보내고, 근로 계약서에 서명하고, 본인 확인 영상을 보내고 안내문을 검수한다.
 * 메시지가 언제 오는지는 엔진이 정하고, 이 화면은 받은 것을 그리고 누른 버튼을 알리기만 한다.
 */
export function WorkScreen({
  info,
  messages,
  playerName,
  mails = [],
  docsSent,
  contractSigned,
  videoSent,
  onPress,
  onTask,
  waiting = [],
}: Props) {
  const [selectedId, setSelectedId] = useState(() =>
    waiting.includes(DM_LEAD_ID) ? 'general' : DM_LEAD_ID,
  )
  /** 사이드바 항목을 열면 엔진에도 알린다(laptopSignal.workItem) */
  const select = (id: string) => {
    setSelectedId(id)
    onPress(laptopSignal.workItem(id))
  }
  // 팀장 대화창을 보고 있는 중에 새 메시지가 오면 따로 누르지 않아도 읽은 것으로 친다(#281)
  const dmWaiting = waiting.includes(DM_LEAD_ID)
  useEffect(() => {
    if (dmWaiting && selectedId === DM_LEAD_ID) onPress(laptopSignal.workItem(DM_LEAD_ID))
  }, [dmWaiting, selectedId, onPress])
  const [proofreadDone, setProofreadDone] = useState<string[]>([])
  const [proofreading, setProofreading] = useState<{ id: string; sentence: string } | null>(null)

  /** 입사 서류와 함께 쓴 메시지(#233) */
  const docsNote = useLaptopStore((s) => s.docsNote)
  const lastId = messages.at(-1)?.id
  const shown = messages.flatMap((m) => {
    const body = proofreadDone.includes(m.id) ? fixTypo(m.body, PROOFREADS[m.id]) : m.body
    const after =
      m.id === 'm_docs' && docsSent
        ? [
            docsNote
              ? {
                  ...DOCS_SENT,
                  body: `${docsNote}
${DOCS_SENT.body}`,
                }
              : DOCS_SENT,
          ]
        : m.id === 'm_contract' && contractSigned
          ? [CONTRACT_SENT]
          : m.id === 'm_face' && videoSent
            ? [VIDEO_SENT]
            : []
    return [{ ...m, body }, ...after]
  })

  const composer = proofreading ? (
    <WorkProofread
      key={proofreading.id}
      sentence={proofreading.sentence}
      proofread={PROOFREADS[proofreading.id]}
      onDone={() => {
        setProofreadDone((ids) => [...ids, proofreading.id])
        setProofreading(null)
      }}
    />
  ) : lastId === 'm_face' && !videoSent ? (
    <WorkVideoCapture onSend={() => onPress('btn_work_video_send')} />
  ) : lastId === 'm_contract' && !contractSigned ? (
    <WorkContractSign playerName={playerName} onSign={() => onPress('btn_work_contract_send')} />
  ) : lastId === 'm_docs' && !docsSent ? (
    <WorkFileComposer
      files={ONBOARDING_FILES}
      folder={ONBOARDING_FOLDER}
      required={ONBOARDING_FILES.map((f) => f.id)}
      placeholder="김아영 팀장에게 메시지 보내기"
      onSend={(_, text) => {
        useLaptopStore.getState().setDocsNote(text)
        onPress('btn_work_send')
      }}
    />
  ) : undefined

  return (
    <WorkShell selectedId={selectedId} onSelect={select} unread={waiting}>
      {selectedId === MAIL_ID ? (
        <WorkMailbox mails={mails} playerName={playerName} />
      ) : selectedId === DM_LEAD_ID ? (
        <WorkMessenger
          name="김아영 팀장"
          days={[{ info, messages: shown }]}
          playerName={playerName}
          isTaskDone={(task, m) => task.label === PROOFREAD_LABEL && proofreadDone.includes(m.id)}
          onOpenTask={(task, m) => {
            onTask?.(m.id)
            const canProofread =
              task.label === PROOFREAD_LABEL && m.id in PROOFREADS && !proofreadDone.includes(m.id)
            if (canProofread) setProofreading({ id: m.id, sentence: task.content })
          }}
          composer={composer}
        />
      ) : (
        <WorkChannelView
          name={`# ${WORK_NAV.find((item) => item.id === selectedId)?.label}`}
          topic={CHANNELS[selectedId]?.topic}
          messages={CHANNELS[selectedId]?.messages ?? []}
          playerName={playerName}
        />
      )}
    </WorkShell>
  )
}
