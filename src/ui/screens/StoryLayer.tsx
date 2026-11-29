import { useEffect, useRef, useState } from 'react'
import { EXAMINE } from '@/data/examine'
import { DAY_FEEDBACK, ENDING_FEEDBACK, FEEDBACK_NOTICE } from '@/data/feedback'
import { useGameStore, type View } from '@/stores/gameStore'
import { useMonologueStore } from '@/stores/monologueStore'
import { RECORD } from '@/data/days/given'
import { hintOf } from '@/engine/hint'
import { awaitedObjects } from '@/engine/roomObjects'
import {
  askedKey,
  feedbackConnected,
  feedbackOn,
  playDataOf,
  useFeedbackStore,
  type FeedbackAnswers,
  type FeedbackKind,
} from '@/stores/feedbackStore'
import { goalOf, useStoryStore } from '@/stores/storyStore'
import { ChoiceMenu } from './common/ChoiceMenu'
import { DateCard } from './common/DateCard'
import { DayBadge } from './common/DayBadge'
import { DayRecapCard } from './common/DayRecapCard'
import { dayRecapOf } from './common/dayRecap'
import { dayLabel } from './common/dayLabel'
import { EndingScreen } from './common/EndingScreen'
import { FeedbackCard } from './common/FeedbackCard'
import { GuideBanner } from './common/GuideBanner'
import { HeartRate } from './common/HeartRate'
import { MailView } from './MailView'
import { Monologue } from './common/Monologue'
import { PhoneIcon, Pocket } from './common/Pocket'
import { preloadHand } from './phone/phoneContent'
import { PhoneView } from './phone/PhoneView'
import styles from './StoryLayer.module.css'

/** 방에서 고를 수 있는 물건으로 할 수 있는 일(room.glb의 물건 이름 → 화면에 보일 글) */
const AIM_LABELS: Record<string, string> = {
  interact_laptop: '노트북 보기',
  interact_phone: '휴대폰 집기',
  bed: '침대에 눕기',
  chair: '의자에 앉기',
  desk_lamp: '스탠드 켜고 끄기',
  light_switch: '전등 켜고 끄기',
  interact_mail: '우편물 확인하기',
  // 대본이 기다릴 때만 고를 수 있다(5일차에 노트북이 지워질 때)
  interact_router_plug: '공유기 전원 뽑기',
}

/** 대본이 그 물건을 기다리는 동안에만 쓰는 글. 평소에는 살펴보는 물건이 그때는 다른 일을 한다 */
const AWAITED_LABELS: Record<string, string> = {
  // 5일차에 노트북이 지워질 때
  interact_router: '공유기 전원 뽑기',
}

/**
 * 커서 옆에 띄울 글. 할 일이 정해진 물건은 그 일을, 그 밖에 살펴볼 말이 있는 물건은 "공유기 살펴보기"처럼 보여 준다.
 * awaited는 대본이 지금 기다리는 물건이다
 */
function aimLabelOf(id: string, awaited: readonly string[]): string | undefined {
  if (awaited.includes(id) && AWAITED_LABELS[id]) return AWAITED_LABELS[id]
  if (AIM_LABELS[id]) return AIM_LABELS[id]
  return EXAMINE[id] ? `${EXAMINE[id].name} 살펴보기` : undefined
}

/** 터치로 쓰는 기기인지. 터치에서는 키와 조작 안내를 보여 주지 않는다 */
const TOUCH = window.matchMedia('(pointer: coarse)').matches

/** 진행이 이만큼(ms) 없으면 힌트를 알림으로 보낸다 */
const HINT_AFTER_MS = 40_000

/** 걷거나 도는 키(조작 안내에 적힌 키와 방향키). 한 번 누르면 조작 안내를 치운다 */
const MOVE_CODES = [
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]

/** 보던 것을 닫는 단추의 글. 노트북은 화면이 단추 자리를 가려서 Esc로만 닫는다 */
const LEAVE_LABELS: Partial<Record<View, string>> = {
  phone: '휴대폰 내려놓기',
  bed: '일어나기',
  seat: '일어나기',
}

/**
 * 본편 3D 방 위에 겹치는 화면 전부. 휴대폰과 우편물 클로즈업, 왼쪽 위 날짜, 안내, 혼잣말, 선택지, 하루 정리, 날짜 카드,
 * 그리고 오른쪽 아래의 소지품 칸과 돌아가기 단추, 커서 옆에 뜨는 고를 수 있는 물건 안내, 조작 안내,
 * 진행이 한동안 없으면 안내 자리에 힌트가 알림으로 온다.
 * 무엇을 띄울지는 storyStore(엔진 상태)가 정한다. 그려지면 1일차를 처음부터 시작한다(저장해 둔 진행을 이어할 때는 그대로 둔다).
 * 노트북 화면은 3D 화면 자리에 붙어 있어서 여기가 아니라 LaptopDisplay가 그린다.
 */
interface StoryLayerProps {
  /** 휴대폰을 꺼내는 키의 이름("Q"). 소지품 칸에 보여 준다. 키는 3D 쪽(src/game)에서 정해서 넘긴다 */
  phoneKeyLabel?: string
  /** 가까이에서 보고 있는 물건을 고르는 키의 이름("E"). 물건 안내에 보여 준다 */
  pickKeyLabel?: string
}

export function StoryLayer({ phoneKeyLabel, pickKeyLabel }: StoryLayerProps) {
  const story = useStoryStore((s) => s.story)
  // 하루가 끝났고 다음 날이 있으면 침대에 누우라는 말이 덧붙는다
  const goal = useStoryStore(goalOf)
  // 지금 기다리는 사건의 힌트. 진행이 한동안 없을 때 안내 알림으로 보낸다
  const hint = useStoryStore((s) => hintOf(s.story, s.script))
  /** 어디까지 진행됐는지. 사건이 실행되거나 날이 바뀌면 달라진다 */
  const progress = `${story.day}:${story.fired.length}`
  const [stuckAt, setStuckAt] = useState<string | null>(null)
  useEffect(() => {
    const id = setTimeout(() => setStuckAt(progress), HINT_AFTER_MS)
    return () => clearTimeout(id)
  }, [progress])
  const view = useGameStore((s) => s.view)
  // 선택지는 노트북 앞에 앉아 있을 때만 뜬다(대본의 진행 규칙). 다른 곳에 있으면 안내와 힌트가 노트북으로 부른다
  const choice = view === 'laptop' ? story.choice : null
  /** 같은 진행에서 정해진 시간이 지났는지. 날짜 카드나 선택지가 보일 때는 막힌 것이 아니다 */
  const stuck = stuckAt === progress && !story.dateCard && !choice
  const pick = useStoryStore((s) => s.pick)
  const dateCardDone = useStoryStore((s) => s.dateCardDone)
  const hasPhone = useGameStore((s) => s.hasPhone)
  const aim = useGameStore((s) => s.aim)
  const openView = useGameStore((s) => s.openView)
  const closeView = useGameStore((s) => s.closeView)
  /** 방을 걸어 다니거나 의자에 앉아 둘러보는 중인지. 이때 물건을 고르고 휴대폰을 꺼낼 수 있다 */
  const around = view === 'room' || view === 'seat'
  const script = useStoryStore((s) => s.script)
  const aimLabel = around && aim ? aimLabelOf(aim, awaitedObjects(story, script)) : undefined
  const leaveLabel = LEAVE_LABELS[view]
  const line = useMonologueStore((s) => s.queue[0] ?? null)
  const next = useMonologueStore((s) => s.next)
  const playerName = useGameStore((s) => s.playerName)
  const info = useStoryStore((s) => s.script.info)
  const days = useStoryStore((s) => s.days)
  // 고를 수 있는 물건의 안내는 커서 옆에 띄운다. 커서가 움직일 때마다 다시 그리지 않도록 자리만 CSS 변수로 넘긴다.
  // 커서가 없으면(터치 기기, 커서가 창 밖에 있을 때) 화면 가운데에 띄운다.
  const layer = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = layer.current
    if (!element) return
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      element.style.setProperty('--cursor-x', `${e.clientX}px`)
      element.style.setProperty('--cursor-y', `${e.clientY}px`)
      element.toggleAttribute('data-cursor', true)
    }
    const leave = () => element.removeAttribute('data-cursor')
    window.addEventListener('pointermove', move)
    document.documentElement.addEventListener('mouseleave', leave)
    return () => {
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('mouseleave', leave)
    }
  }, [])

  /** 플레이어가 한 번이라도 걷거나 돌았는지. 그 뒤에는 조작 안내를 보이지 않는다 */
  const [moved, setMoved] = useState(false)
  useEffect(() => {
    if (moved) return
    const press = (e: KeyboardEvent) => {
      if (MOVE_CODES.includes(e.code)) setMoved(true)
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [moved])

  // 저장해 둔 진행을 이어서 시작했으면(시작 화면의 "이어하기") 그대로 두고, 아니면 1일차부터 연다.
  // 새로 시작하면 피드백도 새 플레이로 묶는다
  useEffect(() => {
    if (useStoryStore.getState().resumed) return
    useStoryStore.getState().begin()
    useFeedbackStore.getState().newPlay()
  }, [])
  // 휴대폰을 처음 들 때 손 이미지가 늦게 뜨지 않게 미리 받아 둔다
  useEffect(preloadHand, [])

  // 하루 정리. 하루가 끝나 침대에 누우면 다음 날 카드가 뜨기 전에 그날의 정리를 보여 준다
  /** 날이 넘어가는 중인지(전날이 끝나 잠들었고, 다음 날 카드가 아직 끝나지 않았다). 끝난 날은 story.day다 */
  const between = story.dateCard !== null && story.day !== script.info.day
  /** 이번에 넘어가는 동안 "다음 날로"를 눌러 닫은 정리(끝난 날) */
  const [recapClosed, setRecapClosed] = useState<number | null>(null)
  // 다음 날이 시작되면(넘어가는 중이 아니면) 닫은 기록을 비운다. 처음부터 다시 해도 그날의 정리가 다시 보인다.
  // 그리는 중에 바로 고친다(React의 "앞의 값에 맞춰 상태 고치기"). 효과로 고치면 한 번 더 그린다
  if (!between && recapClosed !== null) setRecapClosed(null)
  /** 끝난 날의 정리를 보여 줄 차례인지. 보여 주는 동안 다음 날 카드는 기다린다 */
  const holdForRecap = between && recapClosed !== story.day

  // 피드백. 하루 정리의 "평가하기"와 엔딩 결과 카드의 "피드백 남기기"에서 묻는다.
  // 보낼 곳이 연결되지 않은 배포판에서는 두 단추를 보여 주지 않는다(feedbackOn)
  const asked = useFeedbackStore((s) => s.asked)
  const preview = useFeedbackStore((s) => s.preview)
  /** 엔진 보기 패널에서 띄워 본 하루 정리도 함께 보여 준다 */
  const recap = holdForRecap || preview === 'day' ? dayRecapOf(story, days) : null
  /** 하루 정리에서 "평가하기"를 눌러 피드백 카드를 연 중인지 */
  const [dayRating, setDayRating] = useState(false)
  /** 그날의 평가를 이미 보냈는지 */
  const dayAnswered = useFeedbackStore((s) =>
    s.responses.some((r) => r.playId === s.playId && r.kind === 'day' && r.play.day === story.day),
  )
  const canRate = feedbackOn() && !asked.includes(askedKey('day', story.day))
  /** 엔딩 결과 카드에서 피드백 카드를 연 중인지 */
  const [endingFeedback, setEndingFeedback] = useState(false)
  /** 이번 플레이에서 엔딩 피드백을 보냈는지. 닫기만 했으면 단추가 남아 다시 열 수 있다 */
  const endingAnswered = useFeedbackStore((s) =>
    s.responses.some((r) => r.playId === s.playId && r.kind === 'ending'),
  )
  const feedbackNotice = feedbackConnected() ? FEEDBACK_NOTICE.connected : FEEDBACK_NOTICE.local
  /**
   * 피드백 카드를 닫는다. 답했으면 플레이 데이터를 붙여 보관하고, 보낼 곳이 있으면 보낸다.
   * 하루 평가를 답하지 않고 닫으면 하루 정리로 돌아갈 뿐이다(다시 평가할 수 있다)
   */
  const closeFeedback = (kind: FeedbackKind, answers: FeedbackAnswers | null) => {
    const feedback = useFeedbackStore.getState()
    if (answers) feedback.submit(kind, playDataOf(story, days), answers)
    else if (kind === 'ending') feedback.skip(kind, story.day)
    if (kind === 'day') setDayRating(false)
    else {
      setEndingFeedback(false)
      feedback.setPreview(null)
    }
  }
  /** 하루 정리의 "다음 날로". 평가하지 않았으면 건너뛴 것으로 적는다 */
  const closeRecap = () => {
    const feedback = useFeedbackStore.getState()
    setDayRating(false)
    if (preview === 'day') return feedback.setPreview(null)
    if (!dayAnswered) feedback.skip('day', story.day)
    setRecapClosed(story.day)
  }

  // 하루를 여는 날짜 카드가 끝나기 전에는 왼쪽 위 날짜를 감춘다(카드의 날짜가 그 자리로 날아와 내려앉는다)
  const opening = story.dateCard !== null && story.fired.length === 0

  return (
    <div ref={layer} className={styles.layer}>
      {view === 'phone' && (
        <div className={styles.interactive}>
          <PhoneView />
        </div>
      )}
      {view === 'mail' && (
        <div className={styles.interactive}>
          <MailView />
        </div>
      )}
      {aimLabel && (
        <p className={styles.aim}>
          {!TOUCH && pickKeyLabel && <kbd aria-hidden="true">{pickKeyLabel}</kbd>}
          {aimLabel}
        </p>
      )}
      {view === 'room' && !TOUCH && !moved && !story.choice && (
        <p className={styles.hint}>
          <kbd>W</kbd>
          <kbd>S</kbd> 걷기
          <kbd>A</kbd>
          <kbd>D</kbd> 돌기
          <span>마우스를 움직이면 그쪽을 봐요</span>
        </p>
      )}
      <div className={styles.hud}>
        {around && (
          <Pocket
            items={
              hasPhone
                ? [
                    {
                      id: 'phone',
                      label: '휴대폰',
                      keyLabel: phoneKeyLabel,
                      icon: <PhoneIcon />,
                      onOpen: () => openView('phone'),
                    },
                  ]
                : []
            }
          />
        )}
        {leaveLabel && (
          <button
            type="button"
            className={
              view === 'seat' && hasPhone ? `${styles.leave} ${styles.above}` : styles.leave
            }
            onClick={closeView}
          >
            {leaveLabel}
            <kbd aria-hidden="true">Esc</kbd>
          </button>
        )}
      </div>
      <DayBadge text={opening ? null : `${story.day}일차`} />
      <HeartRate />
      {/* 진행이 한동안 없으면 안내 자리에 힌트가 새 알림으로 온다. 진행되면 다시 대본의 안내로 돌아간다 */}
      <GuideBanner text={stuck && hint ? hint : goal} />
      <Monologue line={line} onDone={next} place={view === 'phone' ? 'top' : 'bottom'} />
      {choice && (
        <div className={styles.interactive}>
          <ChoiceMenu prompt={choice.prompt} choices={choice.choices} onChoose={pick} />
        </div>
      )}
      {story.dateCard && !holdForRecap && (
        <DateCard key={story.dateCard} text={story.dateCard} onDone={dateCardDone} />
      )}
      {recap && !dayRating && (
        <div className={styles.interactive}>
          <DayRecapCard
            recap={recap}
            onRate={canRate ? () => setDayRating(true) : undefined}
            rated={dayAnswered}
            onNext={closeRecap}
          />
        </div>
      )}
      {recap && dayRating && (
        <div className={styles.interactive}>
          <FeedbackCard
            key={`day-${story.day}`}
            form={DAY_FEEDBACK}
            day={story.day}
            notice={feedbackNotice}
            closeLabel="돌아가기"
            onSubmit={(answers) => closeFeedback('day', answers)}
            onSkip={() => closeFeedback('day', null)}
          />
        </div>
      )}
      {/* 게임이 끝났으면 마지막 혼잣말이 다 나온 뒤 엔딩 장면과 결과 카드를 띄운다. 판정은 엔진이 했다 */}
      {story.ending && line === null && (
        <div className={styles.interactive}>
          <EndingScreen
            ending={story.ending}
            name={playerName}
            record={{
              period: dayLabel(info),
              evidence: [story.evidence.length, days.flatMap((d) => d.evidence).length],
              sentences: [story.solved.length, days.flatMap((d) => d.sentences).length],
              signed: story.flags[RECORD.signed] === true,
              reported: story.flags[RECORD.reported] === true,
              maxSuspicion: story.maxSuspicion,
            }}
            onRestart={() => {
              useStoryStore.getState().begin()
              useFeedbackStore.getState().newPlay()
            }}
            onFeedback={feedbackOn() ? () => setEndingFeedback(true) : undefined}
            feedbackSent={endingAnswered}
          />
        </div>
      )}
      {(endingFeedback || preview === 'ending') && (
        <div className={styles.interactive}>
          <FeedbackCard
            form={ENDING_FEEDBACK}
            notice={feedbackNotice}
            onSubmit={(answers) => closeFeedback('ending', answers)}
            onSkip={() => closeFeedback('ending', null)}
          />
        </div>
      )}
    </div>
  )
}
