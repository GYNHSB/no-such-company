import { create } from 'zustand'
import { day1 } from '@/data/days/day1'
import { day2 } from '@/data/days/day2'
import { day3 } from '@/data/days/day3'
import { day4 } from '@/data/days/day4'
import { day5 } from '@/data/days/day5'
import { vanishEvent } from '@/data/days/vanish'
import { PLUG_IDS } from '@/data/plugs'
import { SUSPICION } from '@/data/rules'
import { EXAMINE } from '@/data/examine'
import type { DayScript } from '@/data/types'
import { laptopSignal } from '@/engine/laptopSignal'
import { checkTransfer, type TransferCheck, type TransferRequest } from '@/engine/bank'
import { examineLine } from '@/engine/roomObjects'
import {
  LAST_SLEEP_SIGNAL,
  affect,
  choose,
  closeDateCard,
  newStory,
  pendingLater,
  runLater,
  sentenceOpen,
  sentenceResult,
  signal,
  startDay,
  submitSentence,
  transfer,
  type Delayed,
  type Signal,
  type Step,
  type StoryState,
} from '@/engine/story'
import { dayLabel } from '@/ui/screens/common/dayLabel'
import { playerSpot, useGameStore, type LaptopScreen } from './gameStore'
import { showOnLaptop, useLaptopStore } from './laptopStore'
import { useMonologueStore } from './monologueStore'
import { PHONE_CHANNELS, usePhoneStore } from './phoneStore'
import { useStoryLog } from './storyLog'

// 진행할 날의 대본을 차례대로 둔다. day2~5가 생기면 여기에 더하기만 하면 된다.
const DAYS: DayScript[] = [day1, day2, day3, day4, day5]

/** 웹캠 앞에서 휴대폰을 꺼냈을 때의 혼잣말. 들켰다는 것을 플레이어가 알게 한다. 대본에 없는 새 글이다 */
const CAUGHT_LINE = '…웹캠 앞이다. 방금 그게 보였을까.'
/** 노트북 앞에 앉거나 휴대폰을 보면 그 물건을 누른 것으로 엔진에 알린다(맨 아래의 구독) */
const VIEW_OBJECT: Partial<Record<string, string>> = {
  laptop: 'interact_laptop',
  phone: 'interact_phone',
}

/** 다음 날이 있을 때, 하루가 끝난 뒤 화면 위에 보이는 안내 */
const SLEEP_HINT = '침대에 누워 하루를 마치세요.'
/** 하루가 끝났을 때 맞출 빈칸 문장이 남았으면 침대 안내 앞에 붙이는 말. 앞날의 문장도 남을 수 있어 "오늘"이라고 하지 않는다 */
const SENTENCE_HINT = '메모장에서 남은 빈칸 문장을 맞춰 보세요.'

/**
 * 그 날에 쓸 대본. 사건은 그 날 것만 쓰고, 증거 카드와 빈칸 문장은 첫날부터 그 날까지의 것을 모두 합친다.
 * 날이 넘어가도 앞날에 얻은 증거와 문장이 메모 앱에 남고, 엔진이 앞날의 문장도 판정할 수 있다.
 */
export function scriptOf(days: readonly DayScript[], index: number): DayScript {
  const until = days.slice(0, index + 1)
  return {
    ...days[index],
    // 어느 날이든 경계심이 끝까지 차면 팀장이 잠적한다
    events: [...days[index].events, vanishEvent(days[index].info.day)],
    evidence: until.flatMap((d) => d.evidence),
    sentences: until.flatMap((d) => d.sentences),
  }
}

/** 지금 날의 다음 날 대본. 마지막 날이면 null */
export function nextDayOf(state: Pick<StoryStore, 'days' | 'script'>): DayScript | null {
  const index = state.days.findIndex((d) => d.info.day === state.script.info.day)
  return index >= 0 && index + 1 < state.days.length ? scriptOf(state.days, index + 1) : null
}

/**
 * 메모장에 보이는 빈칸 문장 가운데 오늘 더 맞춰 볼 수 있는 것이 남았는지.
 * 맞춘 문장과, 연달아 틀려 오늘은 잠긴 문장은 남은 것으로 치지 않는다
 */
function sentencesLeft({ script, story }: Pick<StoryStore, 'script' | 'story'>): boolean {
  return script.sentences.some((sentence) => {
    if (!sentenceOpen(story, sentence)) return false
    const result = sentenceResult(story, sentence.id)
    return result !== 'solved' && result !== 'locked'
  })
}

/**
 * 화면 위에 보일 안내. 하루가 끝났고 다음 날이 있으면 대본의 안내 대신 침대에 누우라는 말을 보이고,
 * 맞출 빈칸 문장이 남았으면 그 앞에 메모장에서 맞춰 보라는 말을 붙인다.
 * 하루가 끝났다는 것은 침대 안내로 알 수 있어서, 대본이 하루 끝에 적는 "N일차가 끝났습니다."는 보이지 않는다
 */
export function goalOf(state: Pick<StoryStore, 'days' | 'script' | 'story'>): string | null {
  const { goal, dayOver } = state.story
  if (!dayOver || !nextDayOf(state)) return goal
  return sentencesLeft(state) ? `${SENTENCE_HINT} ${SLEEP_HINT}` : SLEEP_HINT
}

interface StoryStore {
  story: StoryState
  /** 진행할 날의 대본 전부. 차례대로 넘어간다 */
  days: DayScript[]
  /** 지금 날의 대본(scriptOf). 날짜 카드가 떠 있는 동안에는 곧 시작할 날의 대본이다 */
  script: DayScript
  /**
   * 방의 물건마다 살펴본 횟수. 살펴볼 때마다 다음 말이 나오게 센다.
   * 엔진이 판단에 쓰지 않는 값이라 엔진이 아니라 여기에 둔다
   */
  examined: Record<string, number>
  /**
   * 기다리는 사건이 일어날 시각(사건 id → Date.now()와 같은 ms). 타이머를 걸 때 적는다.
   * 화면이 남은 시간을 엔진과 똑같이 보여 줄 때 읽는다(원격 초기화의 진행 막대)
   */
  due: Record<string, number>
  /** 1일차 날짜 카드부터 다시 연다. 날짜 카드가 끝나면 그날 첫 사건이 시작된다 */
  begin: () => void
  /** 물건이나 화면 버튼을 눌렀을 때 */
  send: (sig: Signal) => void
  /**
   * 방에서 물건을 골랐을 때. 그 물건의 이름을 엔진에 알리고, 그 일로 일어난 사건이 없으면 살펴보기 대사
   * (src/data/examine.ts)를 한 줄 띄운다. 대본의 사건이 먼저다.
   * 노트북과 휴대폰은 보는 것이 바뀔 때 알리므로 여기서는 알리지 않는다
   */
  inspect: (objectId: string) => void
  /** 선택지를 골랐을 때 */
  pick: (choiceId: string) => void
  /** 메모 앱에서 빈칸 문장을 맞춰 봤을 때. cardIds는 빈칸 순서대로 놓은 카드 id. 판정은 엔진이 한다 */
  submit: (sentenceId: string, cardIds: string[]) => void
  /**
   * 은행 앱에서 송금했을 때. 보낼 수 있는지는 엔진이 확인하고, 그 결과를 돌려준다.
   * ok가 아니면 아무것도 바뀌지 않는다. 화면은 돌려받은 값으로 안내를 보여 준다
   */
  transfer: (request: TransferRequest) => TransferCheck
  /**
   * 플레이어가 잠들었을 때(침대에 누웠을 때). 하루가 끝났고 다음 날이 있으면 다음 날의 날짜 카드를 띄운다.
   * 아직 하루가 끝나지 않았거나 마지막 날이면 아무 일도 없다
   */
  sleep: () => void
  /** 날짜 카드가 끝났을 때 */
  dateCardDone: () => void
  /**
   * 저장해 둔 진행을 이어서 시작했는지. true면 본편 화면이 뜰 때 1일차부터 다시 열지 않는다.
   * begin으로 새 게임을 시작하면 false로 돌아간다
   */
  resumed: boolean
  /**
   * 저장해 둔 진행으로 되돌린다(src/stores/saveGame.ts가 부른다). day는 그때 진행하던 날이다.
   * 몇 초 뒤에 일어나기로 돼 있던 사건은 타이머가 저장되지 않아서, 그 시간을 처음부터 다시 기다린다
   */
  resume: (saved: { story: StoryState; day: number; examined: Record<string, number> }) => void
  /** 켜진 웹캠에 보이는 곳에서 휴대폰을 꺼냈을 때. 경계심이 오른다(대본 v1-3의 진행 규칙) */
  caughtWithPhone: () => void
  /**
   * 게임이 멈추거나(설정 창, #218) 다시 움직일 때. 멈추면 기다리던 사건의 남은 시간을 적어 두고 타이머를 멈추고,
   * 다시 움직이면 남은 시간부터 잇는다. 원격 초기화의 남은 시간(due)도 그만큼 뒤로 민다
   */
  hold: (paused: boolean) => void
  /** 본편을 떠나 시작 화면으로 갈 때. 기다리던 사건을 모두 버린다(진행은 이미 저장돼 있어 이어하기로 다시 건다) */
  quit: () => void
}

/**
 * 제한 시간으로 쓰는 사건. 혼잣말이 끝나기를 기다리지 않고 앞 사건이 일어난 그때부터 센다.
 * 말이 나오는 동안에도, 플레이어가 어디에 있든 시간이 흐른다(5일차 원격 초기화)
 */
const TIME_LIMITS = ['d5_wiped']

/** 걸어 둔 타이머 하나. 게임이 멈춘 동안에는 setTimeout을 풀고 남은 시간만 적어 둔다 */
interface Timer {
  eventId: string
  fire: () => void
  /** 걸려 있는 setTimeout. 멈춰 있으면 null */
  handle: ReturnType<typeof setTimeout> | null
  /** 아직 남은 시간(ms). 멈출 때 다시 잰다 */
  left: number
}
let timers: Timer[] = []
/** 게임이 멈춰 있는지(설정 창). 멈춘 동안 새로 거는 타이머도 남은 시간만 적어 두고 기다린다 */
let held = false
/** 혼잣말이 끝나기를 기다리는 것들을 그만두게 하는 함수 */
let waits: (() => void)[] = []

function arm(timer: Timer) {
  timer.handle = setTimeout(timer.fire, timer.left)
}

/** 기다리던 사건을 모두 버린다. 날이 바뀌거나 처음부터 다시 할 때 쓴다 */
function dropPending() {
  timers.forEach((timer) => timer.handle !== null && clearTimeout(timer.handle))
  timers = []
  waits.forEach((stop) => stop())
  waits = []
}

/** 밀려 있는 혼잣말이 다 나온 뒤에 run을 부른다. 혼잣말이 없으면 바로 부른다 */
function afterMonologue(run: () => void) {
  if (useMonologueStore.getState().queue.length === 0) return run()
  const stop = useMonologueStore.subscribe((state) => {
    if (state.queue.length > 0) return
    stop()
    waits = waits.filter((wait) => wait !== stop)
    run()
  })
  waits.push(stop)
}

/** 신호를 기록에 남길 이름으로 바꾼다 */
function describe(sig: Signal): string {
  switch (sig.type) {
    case 'dayStart':
      return '하루 시작'
    case 'interact':
      return sig.objectId
    case 'evidenceCollected':
      return `증거 획득 ${sig.cardId}`
    case 'sentenceSolved':
      return `문장 맞춤 ${sig.sentenceId}`
  }
}

export const useStoryStore = create<StoryStore>()((set, get) => {
  /** 엔진이 돌려준 새 상태를 받아, 늘어난 것만 다른 스토어로 보내고 늦게 올 사건의 타이머를 건다 */
  const apply = ({ state, later }: Step) => {
    const prev = get().story
    const script = get().script
    set({ story: state })

    const name = useGameStore.getState().playerName
    const lines = state.said.slice(prev.said.length).map((l) => l.replaceAll('{name}', name))
    // 게임이 끝났으면 밀려 있던 혼잣말은 버리고 마지막 사건의 혼잣말만 들려준다. 엔딩 화면은 그 뒤에 뜬다
    if (state.ending && !prev.ending) useMonologueStore.setState({ queue: [] })
    if (lines.length) useMonologueStore.getState().say(...lines)

    const arrived = state.messages.slice(prev.messages.length)
    for (const m of arrived) {
      // 우편물은 현관 문틈으로 떨어진다. 현관에 보일지는 방이 받은 메시지에서 계산한다(mailAtDoor)
      if (m.channel === 'post') useGameStore.getState().dropMail()
      if (!PHONE_CHANNELS.includes(m.channel)) continue
      usePhoneStore.getState().receive(m, script.info)
      useGameStore.getState().buzzPhone()
    }

    const game = useGameStore.getState()
    // 대본이 노트북에 띄우라고 한 화면을 순서대로 띄운다. 한 사건이 사이트 여럿을 띄우면 탭이 차례로 열린다
    for (const screen of state.laptopLog.slice(prev.laptopLog.length)) {
      showOnLaptop(screen as LaptopScreen)
    }
    if (state.suspicion !== prev.suspicion) game.setSuspicion(state.suspicion)
    if (state.webcamOn !== prev.webcamOn) game.setWebcam(state.webcamOn)
    if (state.night !== prev.night) game.setNight(state.night)

    later.forEach(wait)
  }

  /**
   * delaySec 뒤에 그 사건을 실행하도록 타이머를 건다.
   * 기다리는 시간은 지금 밀려 있는 혼잣말이 다 나온 뒤부터 센다.
   * 그래야 다음 메시지와 선택지가 뜰 때 앞 장면의 혼잣말이 남아 있지 않다. 제한 시간(TIME_LIMITS)만 바로 센다
   */
  const wait = ({ eventId, delaySec }: Delayed) => {
    const start = () => {
      const ms = delaySec * 1000
      const timer: Timer = {
        eventId,
        handle: null,
        left: ms,
        fire: () => {
          timers = timers.filter((t) => t !== timer)
          const before = get().story
          apply(runLater(before, get().script, eventId))
          note(`${delaySec}초 기다린 사건 ${eventId}`, before)
        },
      }
      timers.push(timer)
      set((s) => ({ due: { ...s.due, [eventId]: Date.now() + ms } }))
      if (!held) arm(timer)
    }
    if (TIME_LIMITS.includes(eventId)) start()
    else afterMonologue(start)
  }

  /** 개발 모드의 "엔진 보기" 패널에 방금 알린 일과 그 결과(새로 실행된 사건)를 남긴다. 배포판에서는 남기지 않는다 */
  const note = (what: string, before: StoryState) => {
    if (!import.meta.env.DEV) return
    const after = get().story
    // 하루를 새로 시작하면 사건 기록이 비워지므로, 그때는 실행된 것 전부가 새 사건이다
    const fresh = after.day === before.day ? before.fired : []
    useStoryLog.getState().add(
      what,
      after.fired.filter((id) => !fresh.includes(id)),
    )
  }

  return {
    story: newStory(),
    days: DAYS,
    script: scriptOf(DAYS, 0),
    examined: {},
    due: {},
    begin: () => {
      dropPending()
      set({ due: {} })
      usePhoneStore.getState().reset()
      useMonologueStore.setState({ queue: [] })
      useLaptopStore.getState().reset()
      useGameStore.getState().setLaptopScreen('off')
      useGameStore.setState({
        mailTaken: [],
        unplugged: [],
        propSpots: {},
        carrying: null,
        crouched: false,
        chairOut: false,
        plugSockets: Object.fromEntries(PLUG_IDS.map((id, i) => [id, i])),
        cables: null,
        stripSpot: null,
        cableTies: [],
      })
      useGameStore.getState().setNight(false)
      // 처음부터 다시 할 때를 위해 방과 휴대폰, 경계심, 웹캠도 처음으로 돌린다
      useGameStore.setState({ view: 'room', hasPhone: false, webcamOn: false })
      useGameStore.getState().setSuspicion(newStory().suspicion)
      if (import.meta.env.DEV) useStoryLog.getState().clear()
      const first = scriptOf(get().days, 0)
      set({
        story: { ...newStory(), dateCard: dayLabel(first.info) },
        script: first,
        examined: {},
        resumed: false,
      })
    },
    resumed: false,
    resume: ({ story, day, examined }) => {
      dropPending()
      set({ due: {} })
      const { days } = get()
      const index = Math.max(
        0,
        days.findIndex((d) => d.info.day === day),
      )
      const script = scriptOf(days, index)
      set({ story, script, examined, resumed: true })
      if (import.meta.env.DEV) {
        useStoryLog.getState().clear()
        useStoryLog.getState().add(`저장해 둔 진행을 이어함 (${script.info.day}일차)`, [])
      }
      pendingLater(story, script).forEach(wait)
    },
    send: (sig) => {
      const before = get().story
      // 날짜 카드가 떠서 날이 넘어가는 중에는 신호를 받지 않는다. 전날 대본도, 아직 시작하지 않은 다음 날 대본도 아닌 때다
      if (before.day !== get().script.info.day) return
      apply(signal(before, get().script, sig))
      note(`신호 ${describe(sig)}`, before)
    },
    inspect: (objectId) => {
      if (Object.values(VIEW_OBJECT).includes(objectId)) return
      const before = get().story
      // 날짜 카드가 떠서 날이 넘어가는 중에는 살펴보지 않는다
      if (before.day !== get().script.info.day) return
      get().send({ type: 'interact', objectId })
      const after = get().story
      // 대본의 사건이 일어났으면 그 사건이 먼저다. 하던 말이 남아 있을 때도 끼어들지 않는다
      if (after.fired.length !== before.fired.length) return
      if (useMonologueStore.getState().queue.length) return
      const count = get().examined[objectId] ?? 0
      const line = examineLine(EXAMINE, after.day, objectId, count)
      if (!line) return
      set({ examined: { ...get().examined, [objectId]: count + 1 } })
      useMonologueStore
        .getState()
        .say(line.replaceAll('{name}', useGameStore.getState().playerName))
      if (import.meta.env.DEV)
        useStoryLog.getState().add(`살펴보기 ${objectId} (${count + 1}번째)`, [])
    },
    pick: (choiceId) => {
      const before = get().story
      apply(choose(before, get().script, choiceId))
      note(`선택지 고름 ${choiceId}`, before)
    },
    submit: (sentenceId, cardIds) => {
      const before = get().story
      apply(submitSentence(before, get().script, sentenceId, cardIds))
      note(`빈칸 맞춰 보기 ${sentenceId} ← ${cardIds.join(', ')}`, before)
    },
    transfer: (request) => {
      const before = get().story
      const check = checkTransfer(before.bank, request)
      apply(transfer(before, get().script, request))
      note(`송금 ${request.to} ${request.amount}원 (${check})`, before)
      return check
    },
    sleep: () => {
      const { story } = get()
      const next = nextDayOf(get())
      // 마지막 날이 끝난 뒤 잠들면 신고하지 않고 끝내는 길이다. 대본의 사건이 이 신호를 기다린다
      if (story.dayOver && !story.dateCard && !next) {
        get().send({ type: 'interact', objectId: LAST_SLEEP_SIGNAL })
        return
      }
      if (!story.dayOver || story.dateCard || !next) return
      // 전날에 기다리던 사건은 버린다
      dropPending()
      set({ due: {}, script: next, story: { ...story, dateCard: dayLabel(next.info) } })
      if (import.meta.env.DEV) useStoryLog.getState().add(`잠듦 → ${next.info.day}일차로`, [])
    },
    caughtWithPhone: () => {
      const before = get().story
      // 날짜 카드가 떠서 날이 넘어가는 중에는 세지 않는다
      if (before.day !== get().script.info.day || before.dateCard) return
      apply(
        affect(before, get().script, [
          { type: 'suspicion', delta: SUSPICION.delta.phoneInWebcamView },
          { type: 'monologue', lines: [CAUGHT_LINE] },
        ]),
      )
      note('웹캠 앞에서 휴대폰을 꺼냄', before)
    },
    hold: (paused) => {
      if (paused === held) return
      held = paused
      const now = Date.now()
      const due = { ...get().due }
      for (const timer of timers) {
        if (paused) {
          if (timer.handle !== null) clearTimeout(timer.handle)
          timer.handle = null
          timer.left = Math.max(0, (due[timer.eventId] ?? now) - now)
        } else {
          due[timer.eventId] = now + timer.left
          arm(timer)
        }
      }
      if (!paused) set({ due })
    },
    quit: () => {
      dropPending()
      held = false
      set({ due: {} })
    },
    dateCardDone: () => {
      const { story, script } = get()
      set({ story: closeDateCard(story) })
      // 하루를 여는 날짜 카드였으면 그날을 시작한다
      if (story.day !== script.info.day || !story.fired.length) {
        const before = get().story
        apply(startDay(before, script))
        note(`${script.info.day}일차 시작`, { ...before, fired: [] })
        // 날짜 카드가 떠 있는 동안 이미 노트북 앞에 앉았거나 휴대폰을 꺼냈으면, 그때 보낸 신호는 버려졌다.
        // 보는 것이 다시 바뀌어야만 신호가 가므로, 그날이 시작될 때 한 번 더 알린다
        const objectId = VIEW_OBJECT[useGameStore.getState().view]
        if (objectId) get().send({ type: 'interact', objectId })
      }
    },
  }
})

// 게임이 멈추면(설정 창) 기다리던 사건의 시간도 멈추고, 다시 움직이면 남은 시간부터 잇는다(#218)
useGameStore.subscribe((s, prev) => {
  if (s.paused !== prev.paused) useStoryStore.getState().hold(s.paused)
})

useGameStore.subscribe((s, prev) => {
  if (s.view === prev.view) return
  // 노트북을 보다가 다른 곳을 보면 노트북에서 눈을 뗀 것이다
  if (prev.view === 'laptop') {
    useStoryStore.getState().send({ type: 'interact', objectId: laptopSignal.leave() })
  }
  // 휴대폰을 내려놓으면 화면이 꺼진다. 다시 꺼내면 언제나 잠금 화면에서 시작해, 그사이 온 알림이 먼저 보인다
  if (prev.view === 'phone') usePhoneStore.getState().openApp('lock')
  // 켜진 웹캠에 보이는 곳에서 휴대폰을 꺼내면 들킨다. 침대나 현관 쪽에서는 보이지 않는다
  if (s.view === 'phone' && playerSpot.watched) useStoryStore.getState().caughtWithPhone()
  const objectId = VIEW_OBJECT[s.view]
  if (objectId) useStoryStore.getState().send({ type: 'interact', objectId })
  // 침대에 누우면 잠든다. 하루가 끝난 뒤라면 다음 날로 넘어간다
  if (s.view === 'bed') useStoryStore.getState().sleep()
})
