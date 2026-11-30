import { useEffect, useState } from 'react'
import type { DayInfo, Message } from '@/data/types'
import { laptopSignal } from '@/engine/laptopSignal'
import { useLaptopStore } from '@/stores/laptopStore'
import { CHANNELS } from './channelScript'
import { isCustomerList, splitNames } from './customerList'
import { ledgerAt } from './customerSheet'
import type { MessageTask } from './messageTasks'
import { ONBOARDING_FILES, ONBOARDING_FOLDER } from './onboardingFiles'
import { PROOFREAD_LABEL, PROOFREADS, fixTypo } from './proofread'
import { WorkChannelView } from './WorkChannelView'
import { WorkContractSign } from './WorkContractSign'
import { WorkCustomerSheet } from './WorkCustomerSheet'
import { WorkFileComposer } from './WorkFileComposer'
import { WorkMailbox, type Mail } from './WorkMailbox'
import { WorkMessenger } from './WorkMessenger'
import { DM_LEAD_ID, MAIL_ID, WORK_NAV } from './workNav'
import { WorkProofread } from './WorkProofread'
import { WorkShell } from './WorkShell'
import { WorkTaskView } from './WorkTaskView'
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
  const workDone = useLaptopStore((s) => s.workDone)
  const finishWork = useLaptopStore((s) => s.finishWork)
  // 메신저에서 눌러 연 업무 자료. 입력창 자리에 그 자료의 화면(검수, 명단 시트, 자료 보기)이 뜬다(#242)
  const [opened, setOpened] = useState<{ message: Message; task: MessageTask } | null>(null)
  const isDone = (messageId: string, label: string) => workDone.includes(`${messageId}/${label}`)

  /** 입사 서류와 함께 쓴 메시지(#233) */
  const docsNote = useLaptopStore((s) => s.docsNote)
  const lastId = messages.at(-1)?.id
  const shown = messages.flatMap((m) => {
    const body = isDone(m.id, PROOFREAD_LABEL) ? fixTypo(m.body, PROOFREADS[m.id]) : m.body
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

  /** 연 업무 자료의 화면. 검수는 할 일이 남았을 때, 명단은 언제나 시트를, 나머지(투자 안내문, 마친 검수)는 자료 보기를 연다 */
  const taskComposer = ({ message, task }: { message: Message; task: MessageTask }) => {
    const finish = () => {
      finishWork(`${message.id}/${task.label}`)
      setOpened(null)
    }
    const done = isDone(message.id, task.label)
    if (!done && task.label === PROOFREAD_LABEL && message.id in PROOFREADS)
      return (
        <WorkProofread
          key={message.id}
          sentence={task.content}
          proofread={PROOFREADS[message.id]}
          onDone={finish}
        />
      )
    // 명단은 마친 뒤에도 시트로 다시 열어 본다(마친 모양 그대로)
    if (isCustomerList(task))
      return (
        <WorkCustomerSheet
          key={`${message.id}/${done}`}
          title={task.label}
          names={splitNames(task.content)}
          ledger={ledgerAt(messages, message.id, playerName)}
          playerName={playerName}
          done={done}
          onDone={finish}
          onClose={() => setOpened(null)}
        />
      )
    return <WorkTaskView task={task} onClose={() => setOpened(null)} />
  }
  const flowComposer =
    lastId === 'm_face' && !videoSent ? (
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
          isTaskDone={(task, m) => isDone(m.id, task.label)}
          onOpenTask={(task, m) => {
            onTask?.(m.id)
            setOpened({ message: m, task })
          }}
          composer={opened ? taskComposer(opened) : flowComposer}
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
