import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { EXAMINE } from '@/data/examine'
import { FADE_MS, useBathroomStore } from '@/stores/bathroomStore'
import { useGameStore, type View } from '@/stores/gameStore'
import { useMonologueStore } from '@/stores/monologueStore'
import { lockNotifications, usePhoneStore } from '@/stores/phoneStore'
import { WIPE_SEC } from '@/data/days/day5'
import {
  CABLES,
  CARRY_AIM,
  PLUG_IDS,
  plugObject,
  PROP_LABELS,
  PROP_NAMES,
  type PlugId,
} from '@/data/plugs'
import { GIVEN, RECORD } from '@/data/days/given'
import { hintOf } from '@/engine/hint'
import { phoneSignal } from '@/engine/phoneSignal'
import { awaitedObjects } from '@/engine/roomObjects'
import { goalOf, useStoryStore } from '@/stores/storyStore'
import { ChoiceMenu } from './common/ChoiceMenu'
import { ControlsGuide } from './common/ControlsGuide'
import { DateCard } from './common/DateCard'
import { DayBadge } from './common/DayBadge'
import { DayRecapCard } from './common/DayRecapCard'
import { dayRecapOf } from './common/dayRecap'
import { dayLabel } from './common/dayLabel'
import { EndingScreen } from './common/EndingScreen'
import { WipeCountdown } from './common/WipeCountdown'
import { GuideBanner } from './common/GuideBanner'
import { HeartRate } from './common/HeartRate'
import { MailView } from './MailView'
import { Monologue } from './common/Monologue'
import { PauseMenu } from './common/PauseMenu'
import { PhoneIcon, Pocket } from './common/Pocket'
import { useTextEntryFocused } from './common/textEntry'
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
  [CARRY_AIM.put]: '여기에 내려놓기',
  [CARRY_AIM.far]: '선이 닿지 않는다',
  ...Object.fromEntries(PROP_NAMES.map((name) => [name, `${PROP_LABELS[name]} 집기`])),
  // 화장실(bathroom.glb, 방의 화장실 문). 거울은 살펴보기 표(examine.ts)에 있다
  bathroom_door: '화장실 들어가기',
  interact_bath_door: '방으로 나가기',
  bath_light_switch: '화장실 불 켜고 끄기',
  interact_toilet: '변기에 앉기',
  interact_toilet_flush: '변기 물 내리기',
  interact_shower: '샤워기 켜고 끄기',
  interact_washbasin: '세면대 물 켜고 끄기',
}

/** 대본이 그 물건을 기다리는 동안에만 쓰는 글. 평소에는 살펴보는 물건이 그때는 다른 일을 한다 */
const AWAITED_LABELS: Record<string, string> = {}
/** 멀티탭의 플러그. 어느 기기의 것인지는 알려 주지 않는다 */
const PLUG_OBJECTS: readonly string[] = PLUG_IDS.map(plugObject)

/**
 * 커서 옆에 띄울 글. 할 일이 정해진 물건은 그 일을, 그 밖에 살펴볼 말이 있는 물건은 "공유기 살펴보기"처럼 보여 준다.
 * awaited는 대본이 지금 기다리는 물건이다
 */
function aimLabelOf(
  id: string,
  awaited: readonly string[],
  unplugged: readonly string[],
  crouch: { on: boolean; key: string },
  chairOut: boolean,
): string | undefined {
  if (id === CABLES)
    return crouch.on ? '전선 정리하기' : `전선 정리하기 · ${crouch.key}로 쭈그려 앉기`
  if (id === 'chair' && crouch.on) return chairOut ? '의자 넣기' : '의자 빼기'
  if (PLUG_OBJECTS.includes(id)) {
    return unplugged.some((plug) => plugObject(plug as PlugId) === id)
      ? '플러그 꽂기'
      : '플러그 뽑기'
  }
  if (awaited.includes(id) && AWAITED_LABELS[id]) return AWAITED_LABELS[id]
  if (AIM_LABELS[id]) return AIM_LABELS[id]
  return EXAMINE[id] ? `${EXAMINE[id].name} 살펴보기` : undefined
}

/** 터치로 쓰는 기기인지. 터치에서는 키와 조작 안내를 보여 주지 않는다 */
const TOUCH = window.matchMedia('(pointer: coarse)').matches

/** 진행이 이만큼(ms) 없으면 힌트를 알림으로 보낸다 */
const HINT_AFTER_MS = 40_000

/** 방을 다 불러온 뒤 이만큼(ms) 더 검은 바탕으로 덮어 둔다. 그사이 캐릭터가 바닥에 내려서서 시점이 자리를 잡는다 */
const ARRIVE_MS = 800
/** 검은 바탕이 걷히는 데 걸리는 시간(ms). StoryLayer.module.css의 .cover transition과 같아야 한다. 다 걷히면 조작 안내를 띄운다 */
const COVER_FADE_MS = 600

/** 걷거나 도는 키(조작 안내에 적힌 키와 방향키). 조작 안내가 떠 있을 때 누르면 안내를 닫는다 */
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

/** 결과 카드의 "넘긴 것"에 적을 이름. 넘김 기록의 순서대로다 */
const GAVE = [
  [GIVEN.signature, '전자 서명'],
  [GIVEN.voice, '음성'],
  [GIVEN.video, '영상'],
] as const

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
  /** 쭈그려 앉는 키의 이름("C"). 바닥의 전선을 가리킬 때 알려 준다 */
  crouchKeyLabel?: string
  /** 방을 아직 불러오는 중인지. 다 불러오고 캐릭터가 시작 자리에 선 뒤에 조작 안내를 띄운다 */
  loading?: boolean
}

export function StoryLayer({
  phoneKeyLabel,
  pickKeyLabel,
  crouchKeyLabel = 'C',
  loading = false,
}: StoryLayerProps) {
  const story = useStoryStore((s) => s.story)
  // 원격 초기화가 진행되는 동안(시작됐고, 멈추지도 다 지워지지도 않았다)에만 남은 시간을 띄운다
  const wipeEndsAt = useStoryStore((s) =>
    s.story.fired.includes('d5_wipe') &&
    !s.story.fired.includes('d5_wipe_stopped') &&
    !s.story.flags[RECORD.wiped] &&
    !s.story.ending
      ? s.due.d5_wiped
      : undefined,
  )
  // 하루가 끝났고 다음 날이 있으면 침대에 누우라는 말이 덧붙는다
  const goal = useStoryStore(goalOf)
  // 지금 기다리는 사건의 힌트. 진행이 한동안 없을 때 안내 알림으로 보낸다
  const hint = useStoryStore((s) => hintOf(s.story, s.script))
  /**
   * 조작 안내가 열려 있는지. 본편에 들어오면(새 게임이든 이어하기든) 열린 채로 시작해, 캐릭터가 시작 자리에 선 뒤에 보인다.
   * 열려 있는 동안은 혼잣말과 안내 알림이 기다린다. 혼잣말이 끝나야 다음 장면이 오므로 이야기도 함께 기다린다(#174).
   * 터치 기기에서는 키 안내가 쓸모없어 열지 않는다
   */
  const [guideOpen, setGuideOpen] = useState(!TOUCH)
  /** 어디까지 진행됐는지. 사건이 실행되거나 날이 바뀌면 달라진다 */
  const progress = `${story.day}:${story.fired.length}`
  const [stuckAt, setStuckAt] = useState<string | null>(null)
  /** 방에서 Esc로 연 설정 창이 떠 있어 게임이 멈췄는지(#218) */
  const paused = useGameStore((s) => s.paused)
  // 조작 안내가 열려 있거나 게임이 멈춘 동안은 막힌 것으로 치지 않는다. 닫힌 뒤부터 다시 잰다
  useEffect(() => {
    if (guideOpen || paused) return
    const id = setTimeout(() => setStuckAt(progress), HINT_AFTER_MS)
    return () => clearTimeout(id)
  }, [progress, guideOpen, paused])
  const view = useGameStore((s) => s.view)
  // 휴대폰을 내려놓으면 엔진에 알린다(phoneSignal.close). 대본이 "휴대폰을 내려놓으면" 넘어가는 장면에 쓴다(#241)
  useEffect(
    () =>
      useGameStore.subscribe((state, prev) => {
        if (prev.view === 'phone' && state.view !== 'phone')
          useStoryStore.getState().send({ type: 'interact', objectId: phoneSignal.close() })
      }),
    [],
  )
  // 선택지는 노트북 앞에 앉아 있을 때만 뜬다(대본의 진행 규칙). 다른 곳에 있으면 안내와 힌트가 노트북으로 부른다
  const choice = view === 'laptop' ? story.choice : null
  /** 같은 진행에서 정해진 시간이 지났는지. 날짜 카드나 선택지가 보일 때는 막힌 것이 아니다 */
  const stuck = stuckAt === progress && !story.dateCard && !choice
  const pick = useStoryStore((s) => s.pick)
  const dateCardDone = useStoryStore((s) => s.dateCardDone)
  const hasPhone = useGameStore((s) => s.hasPhone)
  // 소지품 칸의 휴대폰은 메시지가 오면 한 번 흔들린다(#248)
  const phoneBuzzAt = useGameStore((s) => s.buzzAt)
  // 노트북의 입력칸에 글자를 치는 중이면 휴대폰 꺼내기 키가 먹히지 않으니 키 표시도 숨긴다
  const typing = useTextEntryFocused()
  const aim = useGameStore((s) => s.aim)
  const unplugged = useGameStore((s) => s.unplugged)
  const talking = useMonologueStore((s) => s.queue.length > 0)
  const crouched = useGameStore((s) => s.crouched)
  const chairOut = useGameStore((s) => s.chairOut)
  const openView = useGameStore((s) => s.openView)
  const closeView = useGameStore((s) => s.closeView)
  /** 방을 걸어 다니거나 의자에 앉아 둘러보는 중인지. 이때 물건을 고르고 휴대폰을 꺼낼 수 있다 */
  const around = view === 'room' || view === 'seat'
  const script = useStoryStore((s) => s.script)
  // 오늘 받았고 안 읽은 메시지가 있으면 소지품 칸의 휴대폰에 빨간 점. 잠금 화면 알림과 같은 기준이다
  const phoneUnread = usePhoneStore(
    (s) => lockNotifications(s.received, s.readIds, script.info.day).length > 0,
  )
  const aimLabel =
    around && aim
      ? aimLabelOf(
          aim,
          awaitedObjects(story, script),
          unplugged,
          { on: crouched, key: crouchKeyLabel },
          chairOut,
        )
      : undefined
  // 화장실 변기에 앉아 있으면 보는 곳은 방(room)이지만 일어나기 단추를 띄운다
  const onToilet = useBathroomStore((s) => s.seated) && view === 'room'
  const fading = useBathroomStore((s) => s.fading)
  const sit = useBathroomStore((s) => s.sit)
  const leaveLabel = onToilet ? '일어나기' : LEAVE_LABELS[view]
  const leave = onToilet ? () => sit(false) : closeView
  const line = useMonologueStore((s) => s.queue[0] ?? null)
  // 안내는 혼잣말 한 줄이 지나간 뒤에 바꾼다. 같이 뜨면 혼잣말을 읽는 동안 안내가 지나가 버린다(#196).
  // 혼잣말이 다 끝날 때까지 미루면 긴 혼잣말(첫날은 여섯 줄, 30초쯤) 동안 무엇을 할지 알 수 없어서 한 줄만 기다린다
  const [shownGoal, setShownGoal] = useState(goal)
  /** 안내가 바뀌었을 때 떠 있던 혼잣말 줄. 이 줄이 지나가면 새 안내를 띄운다 */
  const [heldBy, setHeldBy] = useState<number | null>(null)
  if (shownGoal !== goal) {
    if (line === null || (heldBy !== null && heldBy !== line.id)) {
      setShownGoal(goal)
      setHeldBy(null)
    } else if (heldBy === null) setHeldBy(line.id)
  }
  const next = useMonologueStore((s) => s.next)
  const playerName = useGameStore((s) => s.playerName)
  // 선택지는 모두 팀장이 메신저로 보낸 말에 답하는 것이라, 방금 받은 메신저 메시지를 질문창으로 함께 띄운다
  const asked = choice ? story.messages.findLast((m) => m.channel === 'messenger') : undefined
  const choiceQuote = asked && {
    from: asked.from,
    text: asked.body.replaceAll('{name}', playerName),
  }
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

  // 조작 안내가 열린 채로 다른 것을 보면 닫는다. 돌아와도 다시 열리지 않는다(그리는 중에 바로 고친다)
  if (guideOpen && view !== 'room') setGuideOpen(false)
  /**
   * 본편에 들어온 뒤 방이 보이기까지의 차례. covered: 방을 불러오는 동안 검은 바탕이 덮고 있다 →
   * revealing: 캐릭터가 시작 자리에 서서 검은 바탕이 걷히는 중 → arrived: 방이 다 보인다(이때 조작 안내가 뜬다)
   */
  const [stage, setStage] = useState<'covered' | 'revealing' | 'arrived'>('covered')
  useEffect(() => {
    if (loading) return
    const reveal = setTimeout(() => setStage('revealing'), ARRIVE_MS)
    const arrive = setTimeout(() => setStage('arrived'), ARRIVE_MS + COVER_FADE_MS)
    return () => {
      clearTimeout(reveal)
      clearTimeout(arrive)
    }
  }, [loading])
  const arrived = stage === 'arrived'

  // 저장해 둔 진행을 이어서 시작했으면(시작 화면의 "이어하기") 그대로 두고, 아니면 1일차부터 연다
  useEffect(() => {
    if (!useStoryStore.getState().resumed) useStoryStore.getState().begin()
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
  const recap = holdForRecap ? dayRecapOf(story, days) : null

  /** 조작 안내를 띄울 수 없는 때. 날짜 카드, 하루 정리, 엔딩이 화면을 덮고 있다 */
  const guideBlocked = story.dateCard !== null || holdForRecap || Boolean(story.ending)
  /** 조작 안내가 지금 보이는지. 열려 있어도 캐릭터가 서기 전이나 날짜 카드 같은 것이 덮고 있으면 기다린다 */
  const guideShown = guideOpen && arrived && view === 'room' && !guideBlocked
  const guideRef = useRef({ open: guideOpen, shown: guideShown, ready: arrived && !guideBlocked })
  // 화면에 그리기 전에 맞춘다. 안내가 보이자마자 누른 Esc도 보이는 안내를 닫아야 한다
  useLayoutEffect(() => {
    guideRef.current = { open: guideOpen, shown: guideShown, ready: arrived && !guideBlocked }
  })
  // 조작 안내는 걷거나 돌 때와 Esc를 누를 때 닫힌다. 그 뒤 방에서 Esc를 누르면 게임을 멈추고 설정 창을 띄우고,
  // 한 번 더 누르면 닫는다(#218). 다른 것을 보다가 Esc로 닫은 그 순간에 설정 창이 열리지 않게,
  // 보던 것이 닫히기 전에(capture) 듣는다. 다른 키 처리보다 먼저 받으므로, 멈춘 동안의 키는 여기서 막는다
  useEffect(() => {
    if (TOUCH) return
    const press = (e: KeyboardEvent) => {
      const game = useGameStore.getState()
      // 멈춘 동안은 Esc로 돌아가는 것 말고는 걷기, 휴대폰 꺼내기, 살펴보기 같은 게임의 키를 받지 않는다.
      // 설정 창의 단추는 Tab과 Enter로 그대로 쓸 수 있다(막는 것은 전달이지 키의 기본 동작이 아니다)
      if (game.paused) {
        if (e.code === 'Escape' && !e.repeat) game.setPaused(false)
        e.stopImmediatePropagation()
        return
      }
      if (e.repeat) return
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea')) return
      const { open, shown, ready } = guideRef.current
      if (e.code === 'Escape') {
        // 화장실 변기에 앉아 있을 때의 Esc는 일어나는 키라서 설정 창을 열지 않는다(useViewKeys)
        const seatedInBathroom = useBathroomStore.getState().seated
        if (shown) setGuideOpen(false)
        else if (!open && ready && game.view === 'room' && !seatedInBathroom) game.setPaused(true)
      } else if (shown && MOVE_CODES.includes(e.code)) setGuideOpen(false)
    }
    window.addEventListener('keydown', press, true)
    return () => window.removeEventListener('keydown', press, true)
  }, [])

  // 하루를 여는 날짜 카드가 끝나기 전에는 왼쪽 위 날짜를 감춘다(카드의 날짜가 그 자리로 날아와 내려앉는다)
  const opening = story.dateCard !== null && story.fired.length === 0

  return (
    <div
      ref={layer}
      className={styles.layer}
      data-talking={(talking && !guideOpen && !paused) || undefined}
    >
      {/* 화장실을 드나들 때 화면을 잠깐 어둡게 가린다 */}
      <div
        className={styles.curtain}
        style={{ opacity: fading ? 1 : 0, transitionDuration: `${FADE_MS}ms` }}
      />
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
      {guideShown && (
        <ControlsGuide pickKeyLabel={pickKeyLabel} onClose={() => setGuideOpen(false)} />
      )}
      <div className={styles.hud}>
        {/* 침대에 누운 채로도, 노트북을 보다가도 휴대폰을 꺼낸다(#248). 메시지는 대부분 노트북을 보는 중에 온다 */}
        {(around || view === 'bed' || view === 'laptop') && (
          <Pocket
            items={
              hasPhone
                ? [
                    {
                      id: 'phone',
                      label: '휴대폰',
                      keyLabel: typing ? undefined : phoneKeyLabel,
                      icon: <PhoneIcon />,
                      onOpen: () => openView('phone'),
                      badge: phoneUnread,
                      nudge: phoneBuzzAt,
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
              (view === 'seat' || view === 'bed' || onToilet) && hasPhone
                ? `${styles.leave} ${styles.above}`
                : styles.leave
            }
            onClick={leave}
          >
            {leaveLabel}
            <kbd aria-hidden="true">Esc</kbd>
          </button>
        )}
      </div>
      <DayBadge text={opening ? null : `${story.day}일차`} />
      <HeartRate />
      {wipeEndsAt !== undefined && (
        <WipeCountdown endsAt={wipeEndsAt} durationMs={WIPE_SEC * 1000} paused={paused} />
      )}
      {/* 진행이 한동안 없으면 안내 자리에 힌트가 새 알림으로 온다. 진행되면 다시 대본의 안내로 돌아간다.
          조작 안내가 열려 있거나 게임이 멈춘 동안은 안내 알림과 혼잣말이 기다렸다가, 닫으면 그때 이어진다 */}
      <GuideBanner text={guideOpen || paused ? null : stuck && hint ? hint : shownGoal} />
      <Monologue
        line={guideOpen || paused ? null : line}
        onDone={next}
        place={view === 'phone' ? 'top' : 'bottom'}
      />
      {choice && (
        <div className={styles.interactive}>
          <ChoiceMenu
            prompt={choice.prompt}
            choices={choice.choices}
            onChoose={pick}
            quote={choiceQuote}
          />
        </div>
      )}
      {/* 방을 다 불러오고 캐릭터가 설 때까지 방 위의 것을 모두 덮는다. 날짜 카드만 그 위에 뜬다.
          날짜 카드가 떠 있는 동안은 글이 카드와 겹치지 않게 감춘다 */}
      <p className={styles.cover} data-gone={stage !== 'covered' || undefined} role="status">
        {stage === 'covered' && !story.dateCard && '불러오는 중…'}
      </p>
      {story.dateCard && !holdForRecap && (
        <DateCard key={story.dateCard} text={story.dateCard} onDone={dateCardDone} />
      )}
      {recap && (
        <div className={styles.interactive}>
          <DayRecapCard recap={recap} onNext={() => setRecapClosed(story.day)} />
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
              gave: GAVE.filter(([key]) => story.flags[key] === true).map(([, label]) => label),
              readOath: story.flags[RECORD.readOath] === true,
              vanished: story.flags[RECORD.vanished] === true,
              wiped: story.flags[RECORD.wiped] === true,
            }}
            onRestart={() => useStoryStore.getState().begin()}
          />
        </div>
      )}
      {/* 방에서 Esc를 누르면 게임을 멈추고 설정 창을 맨 위에 띄운다(#218) */}
      {paused && (
        <PauseMenu
          pickKeyLabel={pickKeyLabel}
          onResume={() => useGameStore.getState().setPaused(false)}
          // 몸이 끼었으면 게임을 이어 가며 시작 자리로 돌려보낸다(#289). 몸을 옮기는 것은 Player가 한다
          onBackToStart={() => {
            const game = useGameStore.getState()
            game.setPaused(false)
            game.returnToStart()
          }}
          onQuit={quitToTitle}
        />
      )}
    </div>
  )
}

/**
 * 설정 창에서 시작 화면으로 간다. 진행은 값이 바뀔 때마다 이미 저장돼 있어서(saveGame.ts) 따로 저장하지 않는다.
 * 기다리던 사건은 버리고(이어하기를 누르면 다시 건다), 멈춤을 푼 뒤 시작 화면을 띄운다
 */
function quitToTitle() {
  useStoryStore.getState().quit()
  useGameStore.setState({ paused: false, screen: 'title' })
}
