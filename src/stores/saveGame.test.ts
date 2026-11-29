import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DayScript } from '@/data/types'
import { useGameStore } from './gameStore'
import { useLaptopStore } from './laptopStore'
import { useMonologueStore } from './monologueStore'
import { usePhoneStore } from './phoneStore'
import {
  clearSave,
  readSave,
  resumeFrom,
  SAVE_KEY,
  SAVE_VERSION,
  snapshot,
  startAutoSave,
  writeSave,
  type SaveStorage,
} from './saveGame'
import { useStoryStore } from './storyStore'

/** 이틀 치 대본. 첫날은 문자가 오고 노트북에 메일함이 뜨고, 버튼을 누르면 5초 뒤에 하루가 끝난다 */
const first: DayScript = {
  info: { day: 1, week: 1, weekday: '월', title: '입사' },
  evidence: [{ id: 'card_one', title: '첫날 증거', detail: '' }],
  sentences: [],
  events: [
    {
      id: 'd1_start',
      trigger: { type: 'dayStart' },
      effects: [
        { type: 'evidence', cardId: 'card_one' },
        { type: 'laptop', screen: 'mail' },
        { type: 'suspicion', delta: 20 },
        {
          type: 'message',
          message: {
            id: 'sms-1',
            channel: 'sms',
            from: '모레온',
            time: '10:11',
            body: '안녕하세요',
          },
        },
        {
          type: 'message',
          message: { id: 'post-1', channel: 'post', from: '보낸 곳', time: '08:40', body: '' },
        },
      ],
    },
    {
      id: 'd1_press',
      trigger: { type: 'interact', objectId: 'btn_go', after: 'd1_start' },
      effects: [{ type: 'goal', text: '기다리세요.' }],
    },
    {
      id: 'd1_last',
      trigger: { type: 'afterEvent', eventId: 'd1_press', delaySec: 5 },
      effects: [{ type: 'goal', text: '1일차가 끝났습니다.' }, { type: 'dayEnd' }],
    },
  ],
}
const second: DayScript = {
  info: { day: 2, week: 3, weekday: '수', title: '흔적' },
  evidence: [],
  sentences: [],
  events: [
    { id: 'd2_start', trigger: { type: 'dayStart' }, effects: [{ type: 'goal', text: '둘째 날' }] },
  ],
}
const DAYS = [first, second]

/** 브라우저 저장소 대신 쓰는 가짜 */
function fakeStorage(): SaveStorage & { items: Map<string, string> } {
  const items = new Map<string, string>()
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  }
}

const story = () => useStoryStore.getState()
const press = (objectId: string) => story().send({ type: 'interact', objectId })

/** 새 게임을 시작해 첫날의 날짜 카드까지 넘긴다 */
function startGame() {
  useGameStore.setState({
    screen: 'world',
    view: 'room',
    seated: false,
    hasPhone: false,
    playerName: '한결',
    ceilingLight: false,
    deskLamp: false,
  })
  useStoryStore.setState({ days: DAYS })
  story().begin()
  story().dateCardDone()
}

/** 다른 창에서 새로 연 것처럼 엔진과 스토어를 처음 상태로 돌린다 */
function reopen() {
  useGameStore.setState({ screen: 'title', playerName: '' })
  story().begin()
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('저장하고 다시 읽기', () => {
  it('저장한 적이 없으면 읽을 것이 없다', () => {
    expect(readSave(fakeStorage(), DAYS)).toBeNull()
    expect(readSave(null, DAYS)).toBeNull()
  })

  it('진행을 적었다가 읽으면 같은 값이 나온다', () => {
    startGame()
    usePhoneStore.getState().markRead(['sms-1'])
    usePhoneStore
      .getState()
      .logCall({ number: '112', kind: 'out', time: '15:12', date: new Date(2026, 10, 30) })
    useGameStore.getState().openView('phone')
    useGameStore.getState().takeMail('post-1')
    const storage = fakeStorage()
    writeSave(storage)

    const save = readSave(storage, DAYS)
    expect(save).toEqual(JSON.parse(JSON.stringify(snapshot())))
    expect(save?.name).toBe('한결')
    expect(save?.story.day).toBe(1)
    expect(save?.story.state.fired).toEqual(['d1_start'])
    expect(save?.phone.readIds).toEqual(['sms-1'])
    expect(save?.room).toMatchObject({ hasPhone: true, mailTaken: ['post-1'] })
    expect(save?.laptop).toEqual({ tabs: ['mail'], active: 'mail', screen: 'mail' })
  })

  it('지우면 읽을 것이 없다', () => {
    startGame()
    const storage = fakeStorage()
    writeSave(storage)
    clearSave(storage)
    expect(readSave(storage, DAYS)).toBeNull()
  })
})

describe('쓸 수 없는 저장은 버린다', () => {
  /** 저장한 것을 고쳐서 다시 넣는다 */
  function tampered(change: (save: Record<string, unknown>) => void) {
    startGame()
    const storage = fakeStorage()
    writeSave(storage)
    const save = JSON.parse(storage.items.get(SAVE_KEY)!) as Record<string, unknown>
    change(save)
    storage.items.set(SAVE_KEY, JSON.stringify(save))
    return storage
  }

  it('깨진 글', () => {
    const storage = fakeStorage()
    storage.items.set(SAVE_KEY, '{"version":')
    expect(readSave(storage, DAYS)).toBeNull()
  })

  it('저장한 모양의 번호가 다른 것', () => {
    const storage = tampered((save) => (save.version = SAVE_VERSION + 1))
    expect(readSave(storage, DAYS)).toBeNull()
  })

  it('엔진 상태에 지금 있는 칸이 빠진 것(엔진이 바뀌기 전의 저장)', () => {
    const storage = tampered((save) => {
      const state = (save.story as { state: Record<string, unknown> }).state
      delete state.bank
    })
    expect(readSave(storage, DAYS)).toBeNull()
  })

  it('실행했다고 적힌 사건이 대본에 없는 것(대본이 바뀌기 전의 저장)', () => {
    const storage = tampered((save) => {
      const state = (save.story as { state: { fired: string[] } }).state
      state.fired.push('d1_removed_event')
    })
    expect(readSave(storage, DAYS)).toBeNull()
  })

  it('진행하던 날의 대본이 없는 것', () => {
    const storage = tampered((save) => ((save.story as { day: number }).day = 9))
    expect(readSave(storage, DAYS)).toBeNull()
  })
})

describe('이어하기', () => {
  it('저장해 둔 엔진과 휴대폰, 방, 노트북의 값이 돌아온다', () => {
    startGame()
    usePhoneStore.getState().markRead(['sms-1'])
    usePhoneStore
      .getState()
      .logCall({ number: '112', kind: 'out', time: '15:12', date: new Date(2026, 10, 30) })
    useGameStore.getState().openView('phone')
    useGameStore.getState().toggleDeskLamp()
    const weekOne = usePhoneStore.getState().weekOne
    const storage = fakeStorage()
    writeSave(storage)
    const before = story().story

    reopen()
    expect(story().story.fired).toEqual([])
    resumeFrom(readSave(storage, DAYS)!)

    expect(story().resumed).toBe(true)
    expect(story().story).toEqual(before)
    expect(story().script.info.day).toBe(1)
    const phone = usePhoneStore.getState()
    expect(phone.received.map((r) => r.message.id)).toEqual(['sms-1'])
    expect(phone.readIds).toEqual(['sms-1'])
    expect(phone.weekOne).toEqual(weekOne)
    expect(phone.calls).toHaveLength(1)
    expect(phone.calls[0]).toMatchObject({ number: '112', date: new Date(2026, 10, 30) })
    expect(phone.app).toBe('lock')
    const game = useGameStore.getState()
    expect(game).toMatchObject({
      view: 'room',
      hasPhone: true,
      deskLamp: true,
      laptopScreen: 'mail',
      suspicion: before.suspicion,
    })
    expect(useLaptopStore.getState().tabs).toEqual(['mail'])
  })

  it('나오던 혼잣말과 뒤에서 기다리던 줄이 그 줄부터 다시 나온다', () => {
    startGame()
    useMonologueStore.getState().say('첫 줄', '둘째 줄', '셋째 줄')
    useMonologueStore.getState().next()
    const storage = fakeStorage()
    writeSave(storage)
    expect(readSave(storage, DAYS)?.monologue).toEqual(['둘째 줄', '셋째 줄'])

    reopen()
    expect(useMonologueStore.getState().queue).toEqual([])
    resumeFrom(readSave(storage, DAYS)!)
    expect(useMonologueStore.getState().queue.map((line) => line.text)).toEqual([
      '둘째 줄',
      '셋째 줄',
    ])
  })

  it('몇 초 뒤에 오기로 돼 있던 사건은 그 시간을 처음부터 다시 기다린다', () => {
    startGame()
    press('btn_go')
    vi.advanceTimersByTime(3000)
    const storage = fakeStorage()
    writeSave(storage)

    reopen()
    resumeFrom(readSave(storage, DAYS)!)
    vi.advanceTimersByTime(4000)
    expect(story().story.dayOver).toBe(false)
    vi.advanceTimersByTime(1000)
    expect(story().story.dayOver).toBe(true)
    expect(story().story.goal).toBe('1일차가 끝났습니다.')
  })

  it('이어한 뒤에 버려진 옛 타이머는 일어나지 않는다', () => {
    startGame()
    const storage = fakeStorage()
    writeSave(storage)
    press('btn_go')
    // 5초를 기다리는 중에 그 전의 저장으로 되돌린다
    resumeFrom(readSave(storage, DAYS)!)
    vi.advanceTimersByTime(6000)
    expect(story().story.fired).toEqual(['d1_start'])
  })

  it('날이 넘어가는 중(날짜 카드)에 저장한 것도 이어진다', () => {
    startGame()
    press('btn_go')
    vi.advanceTimersByTime(5000)
    story().sleep()
    expect(story().story.dateCard).toBe('2일차 · 입사 3주 차')
    const storage = fakeStorage()
    writeSave(storage)

    reopen()
    resumeFrom(readSave(storage, DAYS)!)
    expect(story().script.info.day).toBe(2)
    story().dateCardDone()
    expect(story().story).toMatchObject({ day: 2, fired: ['d2_start'], goal: '둘째 날' })
  })

  it('새 게임을 시작하면 이어한 표시가 지워진다', () => {
    startGame()
    const storage = fakeStorage()
    writeSave(storage)
    resumeFrom(readSave(storage, DAYS)!)
    story().begin()
    expect(story().resumed).toBe(false)
  })
})

describe('자동 저장', () => {
  it('본편에서 진행이 바뀌면 저장한다', () => {
    startGame()
    const storage = fakeStorage()
    const stop = startAutoSave(storage)
    expect(storage.items.has(SAVE_KEY)).toBe(false)
    press('btn_go')
    vi.advanceTimersByTime(0)
    expect(readSave(storage, DAYS)?.story.state.fired).toEqual(['d1_start', 'd1_press'])
    stop()
  })

  it('시작 화면에서는 저장하지 않아서 앞의 저장이 덮이지 않는다', () => {
    startGame()
    press('btn_go')
    const storage = fakeStorage()
    writeSave(storage)
    const stop = startAutoSave(storage)
    reopen()
    vi.advanceTimersByTime(0)
    expect(readSave(storage, DAYS)?.story.state.fired).toEqual(['d1_start', 'd1_press'])
    stop()
  })

  it('커서가 가리키는 물건처럼 저장하지 않는 값이 바뀔 때는 적지 않는다', () => {
    startGame()
    const storage = fakeStorage()
    const stop = startAutoSave(storage)
    useGameStore.getState().aimAt('bed')
    vi.advanceTimersByTime(0)
    expect(storage.items.has(SAVE_KEY)).toBe(false)
    stop()
  })

  it('혼잣말이 한 줄 넘어가면 남은 줄을 다시 적는다', () => {
    startGame()
    const storage = fakeStorage()
    const stop = startAutoSave(storage)
    useMonologueStore.getState().say('첫 줄', '둘째 줄')
    vi.advanceTimersByTime(0)
    expect(readSave(storage, DAYS)?.monologue).toEqual(['첫 줄', '둘째 줄'])
    useMonologueStore.getState().next()
    vi.advanceTimersByTime(0)
    expect(readSave(storage, DAYS)?.monologue).toEqual(['둘째 줄'])
    stop()
  })

  it('멈춘 뒤에는 저장하지 않는다', () => {
    startGame()
    const storage = fakeStorage()
    startAutoSave(storage)()
    press('btn_go')
    vi.advanceTimersByTime(0)
    expect(storage.items.has(SAVE_KEY)).toBe(false)
  })
})
