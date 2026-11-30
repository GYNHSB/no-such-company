import type { DayScript } from '@/data/types'
import { newStory, type StoryState } from '@/engine/story'
import { useGameStore, type LaptopScreen, type PropSpot } from './gameStore'
import { useLaptopStore, type BrowserTab } from './laptopStore'
import { useMonologueStore } from './monologueStore'
import { usePhoneStore, type CallLog, type Received } from './phoneStore'
import { scriptOf, useStoryStore } from './storyStore'

// 진행 상황을 브라우저 저장소에 적어 두고, 다시 열었을 때 이어서 할 수 있게 한다.
// 저장은 엔진과 스토어의 값을 그대로 옮겨 적은 사본이다. 게임이 읽는 원본은 언제나 엔진과 스토어다.
// 플레이어 이름도 함께 적지만 이 브라우저 안에만 둔다. 어디로도 보내지 않는다.

/** 저장소에서 쓰는 이름 */
export const SAVE_KEY = 'sign-game:save'
/**
 * 저장한 모양의 번호. 아래 SaveData의 모양을 바꾸면 올린다. 번호가 다른 옛 저장은 읽지 않고 버린다.
 * 엔진 상태(StoryState)에 칸이 늘어난 것은 번호를 올리지 않아도 알아챈다(usable).
 */
export const SAVE_VERSION = 3

/** 통화 기록의 날짜는 글(ISO)로 바꿔 적는다 */
type SavedCall = Omit<CallLog, 'id' | 'date'> & { date: string }

export interface SaveData {
  version: number
  /** 플레이어가 입력한 이름 */
  name: string
  story: {
    state: StoryState
    /** 진행하던 날. 날짜 카드가 떠서 날이 넘어가는 중이면 곧 시작할 날이다 */
    day: number
    /** 방의 물건마다 살펴본 횟수 */
    examined: Record<string, number>
  }
  phone: {
    received: Received[]
    readIds: string[]
    calls: SavedCall[]
    /** 입사 1주 차 월요일(ISO) */
    weekOne: string
  }
  room: {
    hasPhone: boolean
    mailTaken: string[]
    ceilingLight: boolean
    deskLamp: boolean
    unplugged: string[]
    propSpots: Partial<Record<string, PropSpot>>
    chairOut: boolean
    plugSockets: Record<string, number>
    cables: Partial<Record<string, number[]>> | null
    stripSpot: PropSpot | null
    cableTies: { members: [number, number][] }[]
  }
  laptop: {
    tabs: BrowserTab[]
    active: BrowserTab | null
    screen: LaptopScreen
  }
  /** 화면 아래 창에 나오던 혼잣말과 그 뒤에서 기다리던 줄. 맨 앞이 나오던 줄이다. 이름은 이미 들어가 있다 */
  monologue: string[]
}

/** 저장소에서 쓰는 것만 추린 모양. 테스트에서는 가짜를 넘긴다 */
export type SaveStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** 브라우저의 저장소. 쓸 수 없으면(사생활 보호 창, 저장소가 막힌 브라우저) null이고, 그때는 저장 없이 게임만 된다 */
export function browserStorage(): SaveStorage | null {
  try {
    if (typeof window === 'undefined') return null
    const storage = window.localStorage
    // 읽기는 되는데 쓰기가 막힌 경우가 있어서 한 번 써 본다
    storage.setItem(`${SAVE_KEY}:check`, '1')
    storage.removeItem(`${SAVE_KEY}:check`)
    return storage
  } catch {
    return null
  }
}

/** 지금의 엔진과 스토어 값을 저장할 모양으로 옮겨 적는다 */
export function snapshot(): SaveData {
  const { story, script, examined } = useStoryStore.getState()
  const phone = usePhoneStore.getState()
  const game = useGameStore.getState()
  const laptop = useLaptopStore.getState()
  return {
    version: SAVE_VERSION,
    name: game.playerName,
    story: { state: story, day: script.info.day, examined },
    phone: {
      received: phone.received,
      readIds: phone.readIds,
      calls: phone.calls.map(({ number, kind, time, date }) => ({
        number,
        kind,
        time,
        date: date.toISOString(),
      })),
      weekOne: phone.weekOne.toISOString(),
    },
    room: {
      hasPhone: game.hasPhone,
      mailTaken: game.mailTaken,
      ceilingLight: game.ceilingLight,
      deskLamp: game.deskLamp,
      unplugged: game.unplugged,
      propSpots: game.propSpots,
      chairOut: game.chairOut,
      plugSockets: game.plugSockets,
      cables: game.cables,
      stripSpot: game.stripSpot,
      cableTies: game.cableTies,
    },
    laptop: { tabs: laptop.tabs, active: laptop.active, screen: game.laptopScreen },
    monologue: useMonologueStore.getState().queue.map((line) => line.text),
  }
}

/**
 * 읽어 온 저장을 지금의 게임에서 이어할 수 있는지. 하나라도 맞지 않으면 그 저장은 쓰지 않는다.
 * - 저장한 모양의 번호가 같아야 한다
 * - 엔진 상태에 지금 있는 칸이 모두 있어야 한다(엔진에 칸이 늘어난 뒤의 옛 저장을 거른다)
 * - 진행하던 날의 대본이 있고, 실행했다고 적힌 사건이 그 대본에 모두 있어야 한다(대본이 바뀐 뒤의 옛 저장을 거른다)
 */
export function usable(save: unknown, days: readonly DayScript[]): save is SaveData {
  const data = save as Partial<SaveData> | null
  if (!data || data.version !== SAVE_VERSION) return false
  if (typeof data.name !== 'string' || data.name.trim() === '') return false
  const state = data.story?.state
  if (!state || !data.phone || !data.room || !data.laptop) return false
  if (!Array.isArray(data.monologue)) return false
  if (Object.keys(newStory()).some((key) => !(key in state))) return false
  const index = days.findIndex((d) => d.info.day === data.story?.day)
  if (index < 0) return false
  // 날이 넘어가는 중(날짜 카드)이면 사건 기록은 전날 것이다
  const scriptDay = days.findIndex((d) => d.info.day === state.day)
  if (scriptDay < 0) return false
  const known = scriptOf(days, scriptDay).events.map((event) => event.id)
  return state.fired.every((id) => known.includes(id))
}

/** 저장해 둔 진행을 읽는다. 없거나, 깨졌거나, 지금의 게임과 맞지 않으면 null */
export function readSave(
  storage: SaveStorage | null = browserStorage(),
  days: readonly DayScript[] = useStoryStore.getState().days,
): SaveData | null {
  if (!storage) return null
  try {
    const save: unknown = JSON.parse(storage.getItem(SAVE_KEY) ?? 'null')
    return usable(save, days) ? save : null
  } catch {
    return null
  }
}

/** 지금 진행을 저장소에 적는다. 적지 못해도(용량이 찼을 때 등) 게임은 그대로 간다 */
export function writeSave(storage: SaveStorage | null = browserStorage()) {
  try {
    storage?.setItem(SAVE_KEY, JSON.stringify(snapshot()))
  } catch {
    // 저장하지 못한 것뿐이다
  }
}

/** 저장을 지운다. 시작 화면의 "새로하기"가 부른다 */
export function clearSave(storage: SaveStorage | null = browserStorage()) {
  try {
    storage?.removeItem(SAVE_KEY)
  } catch {
    // 지우지 못해도 새 게임이 시작되면 덮어쓴다
  }
}

/**
 * 저장해 둔 진행을 엔진과 스토어에 되돌린다. 시작 화면의 "이어하기"가 본편으로 들어가기 전에 부른다.
 * 방 안에서 서 있던 자리와 보던 방향은 저장하지 않아서 시작 자리에서 방을 보며 시작한다.
 * 나오던 혼잣말은 그 줄의 처음부터 다시 나온다.
 * 이름은 여기서 되돌리지 않는다(시작 화면이 저장해 둔 이름으로 본편을 시작한다).
 */
export function resumeFrom(save: SaveData) {
  const { state, day, examined } = save.story
  useMonologueStore.setState({ queue: [] })
  if (save.monologue.length) useMonologueStore.getState().say(...save.monologue)

  usePhoneStore.setState({
    received: save.phone.received,
    readIds: save.phone.readIds,
    calls: [],
    app: 'lock',
    thread: null,
    weekOne: new Date(save.phone.weekOne),
  })
  // 통화 기록은 다시 적어서 id를 새로 받는다(스토어가 id를 차례로 붙인다)
  for (const call of save.phone.calls) {
    usePhoneStore.getState().logCall({ ...call, date: new Date(call.date) })
  }

  useLaptopStore.setState({ tabs: save.laptop.tabs, active: save.laptop.active })
  useGameStore.setState({
    view: 'room',
    seated: false,
    lying: false,
    hasPhone: save.room.hasPhone,
    mailTaken: save.room.mailTaken,
    ceilingLight: save.room.ceilingLight,
    deskLamp: save.room.deskLamp,
    unplugged: save.room.unplugged,
    propSpots: save.room.propSpots,
    carrying: null,
    crouched: false,
    chairOut: save.room.chairOut,
    plugSockets: save.room.plugSockets,
    cables: save.room.cables,
    stripSpot: save.room.stripSpot,
    cableTies: save.room.cableTies,
    laptopScreen: save.laptop.screen,
  })
  // 엔진의 값을 따라가는 방의 값(경계심, 웹캠, 밤)도 맞춘다
  const game = useGameStore.getState()
  game.setSuspicion(state.suspicion)
  game.setWebcam(state.webcamOn)
  game.setNight(state.night)

  useStoryStore.getState().resume({ story: state, day, examined })
}

/**
 * 진행이 바뀔 때마다 저장한다. 앱이 뜰 때 한 번 부르고, 돌려받은 함수로 멈춘다.
 * 본편에 들어가 있을 때만 적는다. 시작 화면에서는 적지 않아서, "이어하기"와 "새로하기"를 고르기 전의 저장이 덮이지 않는다.
 * 바뀐 것이 여럿이어도 한 번만 적도록 다음 차례로 미뤄서 적는다.
 */
export function startAutoSave(storage: SaveStorage | null = browserStorage()): () => void {
  if (!storage) return () => {}
  let pending: ReturnType<typeof setTimeout> | null = null
  const flush = () => {
    pending = null
    if (useGameStore.getState().screen === 'world') writeSave(storage)
  }
  const schedule = () => {
    pending ??= setTimeout(flush, 0)
  }
  const stops = [
    useStoryStore.subscribe((s, prev) => {
      if (s.story !== prev.story || s.script !== prev.script || s.examined !== prev.examined)
        schedule()
    }),
    usePhoneStore.subscribe((s, prev) => {
      // 열어 둔 앱은 저장하지 않는다
      if (s.received !== prev.received || s.readIds !== prev.readIds || s.calls !== prev.calls)
        schedule()
    }),
    // 커서가 가리키는 물건처럼 자주 바뀌는 값은 저장하지 않는다. 저장하는 값이 바뀔 때만 적는다
    useGameStore.subscribe((s, prev) => {
      if (
        s.screen !== prev.screen ||
        s.hasPhone !== prev.hasPhone ||
        s.mailTaken !== prev.mailTaken ||
        s.ceilingLight !== prev.ceilingLight ||
        s.deskLamp !== prev.deskLamp ||
        s.unplugged !== prev.unplugged ||
        s.propSpots !== prev.propSpots ||
        s.chairOut !== prev.chairOut ||
        s.plugSockets !== prev.plugSockets ||
        s.cables !== prev.cables ||
        s.stripSpot !== prev.stripSpot ||
        s.cableTies !== prev.cableTies ||
        s.laptopScreen !== prev.laptopScreen
      )
        schedule()
    }),
    useLaptopStore.subscribe(schedule),
    // 혼잣말이 한 줄 넘어갈 때마다 남은 줄을 적는다
    useMonologueStore.subscribe(schedule),
  ]
  return () => {
    stops.forEach((stop) => stop())
    if (pending) clearTimeout(pending)
  }
}
