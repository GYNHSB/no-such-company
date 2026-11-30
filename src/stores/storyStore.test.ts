import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BLANK_MAX_WRONG_IN_A_ROW } from '@/data/rules'
import type { DayScript } from '@/data/types'
import { sentenceResult } from '@/engine/story'
import { useGameStore } from './gameStore'
import { useLaptopStore } from './laptopStore'
import { useMonologueStore } from './monologueStore'
import { usePhoneStore } from './phoneStore'
import { goalOf, nextDayOf, scriptOf, useStoryStore } from './storyStore'

/** 이틀 치 대본. 첫날은 증거 하나와 문장 하나를 주고 끝나고, 둘째 날은 시작하면서 안내를 바꾼다 */
const first: DayScript = {
  info: { day: 1, week: 1, weekday: '월', title: '입사' },
  evidence: [{ id: 'card_one', title: '첫날 증거', detail: '' }],
  sentences: [{ id: 's_one', day: 1, text: '첫날에 얻은 것은 [0]이다', answers: ['card_one'] }],
  events: [
    {
      id: 'd1_start',
      trigger: { type: 'dayStart' },
      effects: [{ type: 'evidence', cardId: 'card_one' }],
    },
    {
      id: 'd1_last',
      trigger: { type: 'interact', objectId: 'btn_last' },
      effects: [{ type: 'goal', text: '1일차가 끝났습니다.' }, { type: 'dayEnd' }],
    },
    {
      id: 'd1_never',
      trigger: { type: 'interact', objectId: 'interact_laptop' },
      effects: [{ type: 'flag', key: 'day1_laptop', value: true }],
    },
  ],
}
const second: DayScript = {
  info: { day: 2, week: 3, weekday: '월', title: '흔적' },
  evidence: [{ id: 'card_two', title: '둘째 날 증거', detail: '' }],
  sentences: [{ id: 's_two', day: 2, text: '둘째 날에 얻은 것은 [0]이다', answers: ['card_two'] }],
  events: [
    {
      id: 'd2_start',
      trigger: { type: 'dayStart' },
      effects: [{ type: 'goal', text: '현관의 우편물을 확인하세요.' }],
    },
    {
      id: 'd2_laptop',
      trigger: { type: 'interact', objectId: 'interact_laptop' },
      effects: [{ type: 'flag', key: 'day2_laptop', value: true }],
    },
  ],
}

const store = () => useStoryStore.getState()
const press = (objectId: string) => store().send({ type: 'interact', objectId })

/** 새 게임을 시작해 첫날의 날짜 카드까지 넘긴다 */
function startWith(days: DayScript[]) {
  useGameStore.setState({ view: 'room', seated: false })
  useStoryStore.setState({ days })
  store().begin()
  store().dateCardDone()
}

describe('여러 날 진행', () => {
  beforeEach(() => startWith([first, second]))

  it('새 게임은 첫날부터 시작한다', () => {
    expect(store().story.day).toBe(1)
    expect(store().story.fired).toEqual(['d1_start'])
    expect(store().script.info.day).toBe(1)
  })

  it('하루가 끝나기 전에는 침대에 누워도 날이 넘어가지 않는다', () => {
    useGameStore.getState().openView('bed')
    expect(store().story.dateCard).toBeNull()
    expect(store().script.info.day).toBe(1)
  })

  it('하루가 끝나면 대본의 안내 대신 침대에 누우라는 말이 보이고, 맞출 문장이 남았으면 그 앞에 맞춰 보라는 말이 붙는다', () => {
    expect(goalOf(store())).toBeNull()
    press('btn_last')
    expect(store().story.goal).toBe('1일차가 끝났습니다.')
    expect(goalOf(store())).toBe(
      '메모장에서 남은 빈칸 문장을 맞춰 보세요. 침대에 누워 하루를 마치세요.',
    )
  })

  it('하루가 끝난 뒤 문장을 다 맞추면 맞춰 보라는 말이 빠진다', () => {
    press('btn_last')
    store().submit('s_one', ['card_one'])
    expect(goalOf(store())).toBe('침대에 누워 하루를 마치세요.')
  })

  it('연달아 틀려 오늘은 잠긴 문장은 남은 것으로 치지 않는다', () => {
    press('btn_last')
    for (let i = 0; i < BLANK_MAX_WRONG_IN_A_ROW; i++) store().submit('s_one', [])
    expect(sentenceResult(store().story, 's_one')).toBe('locked')
    expect(goalOf(store())).toBe('침대에 누워 하루를 마치세요.')
  })

  it('앞날의 문장이 남았으면 문장이 없는 날이 끝날 때도 맞춰 보라는 말이 붙는다', () => {
    const quiet: DayScript = {
      ...second,
      sentences: [],
      events: [
        {
          id: 'd2_last',
          trigger: { type: 'interact', objectId: 'btn_last' },
          effects: [{ type: 'goal', text: '2일차가 끝났습니다.' }, { type: 'dayEnd' }],
        },
      ],
    }
    const third: DayScript = {
      info: { day: 3, week: 4, weekday: '금', title: '셋째 날' },
      evidence: [],
      sentences: [],
      events: [],
    }
    startWith([first, quiet, third])
    press('btn_last')
    useGameStore.getState().openView('bed')
    store().dateCardDone()
    press('btn_last')
    expect(goalOf(store())).toBe(
      '메모장에서 남은 빈칸 문장을 맞춰 보세요. 침대에 누워 하루를 마치세요.',
    )
  })

  it('하루가 끝난 뒤 침대에 누우면 다음 날의 날짜 카드가 뜨고, 카드가 끝나면 그날이 시작된다', () => {
    press('btn_last')
    useGameStore.getState().openView('bed')
    expect(store().story.dateCard).toBe('2일차')
    expect(store().story.day).toBe(1)

    store().dateCardDone()
    expect(store().story.day).toBe(2)
    expect(store().story.fired).toEqual(['d2_start'])
    expect(store().story.dayOver).toBe(false)
    expect(goalOf(store())).toBe('현관의 우편물을 확인하세요.')
  })

  it('날짜 카드가 떠 있는 동안에 들어온 신호는 무시한다', () => {
    press('btn_last')
    useGameStore.getState().openView('bed')
    // 아직 2일차가 시작되지 않았다. 노트북을 눌러도 어느 날의 사건도 일어나지 않는다
    press('interact_laptop')
    expect(store().story.flags).toEqual({})
    store().dateCardDone()
    press('interact_laptop')
    expect(store().story.flags).toEqual({ day2_laptop: true })
  })

  it('날짜 카드가 떠 있는 동안 노트북 앞에 앉았으면 그날이 시작될 때 앉은 것으로 친다', () => {
    press('btn_last')
    useGameStore.getState().openView('bed')
    useGameStore.getState().openView('laptop')
    expect(store().story.flags).toEqual({})
    store().dateCardDone()
    expect(store().story.flags).toEqual({ day2_laptop: true })
  })

  it('날이 넘어가도 증거와 맞춘 문장이 이어지고, 앞날의 카드와 문장이 대본에 남는다', () => {
    store().submit('s_one', ['card_one'])
    press('btn_last')
    useGameStore.getState().openView('bed')
    store().dateCardDone()

    expect(store().story.evidence).toEqual(['card_one'])
    expect(sentenceResult(store().story, 's_one')).toBe('solved')
    expect(store().script.evidence.map((c) => c.id)).toEqual(['card_one', 'card_two'])
    expect(store().script.sentences.map((s) => s.id)).toEqual(['s_one', 's_two'])
  })

  it('둘째 날에도 첫날의 문장을 맞춰 볼 수 있다', () => {
    press('btn_last')
    useGameStore.getState().openView('bed')
    store().dateCardDone()
    store().submit('s_one', ['card_one'])
    expect(sentenceResult(store().story, 's_one')).toBe('solved')
  })
})

describe('마지막 날', () => {
  beforeEach(() => startWith([first]))

  it('다음 날이 없으면 하루가 끝나도 안내를 바꾸지 않고, 침대에 누워도 그대로다', () => {
    press('btn_last')
    expect(nextDayOf(store())).toBeNull()
    expect(goalOf(store())).toBe('1일차가 끝났습니다.')
    useGameStore.getState().openView('bed')
    expect(store().story.dateCard).toBeNull()
    expect(store().story.day).toBe(1)
  })
})

describe('휴대폰 내려놓기', () => {
  beforeEach(() => startWith([first]))

  it('앱을 연 채 내려놓았다가 다시 꺼내면 잠금 화면에서 시작한다', () => {
    useGameStore.getState().openView('phone')
    usePhoneStore.getState().openApp('messages', '모레온 인사팀')
    expect(usePhoneStore.getState().app).toBe('messages')

    useGameStore.getState().closeView()
    expect(usePhoneStore.getState().app).toBe('lock')
    expect(usePhoneStore.getState().thread).toBeNull()

    useGameStore.getState().openView('phone')
    expect(usePhoneStore.getState().app).toBe('lock')
  })

  it('휴대폰을 보지 않을 때 다른 곳으로 옮겨 봐도 휴대폰 화면은 그대로다', () => {
    usePhoneStore.getState().openApp('bank')
    useGameStore.getState().openView('laptop')
    useGameStore.getState().closeView()
    expect(usePhoneStore.getState().app).toBe('bank')
  })
})

describe('scriptOf', () => {
  it('사건은 그 날 것에 잠적 사건을 덧붙이고, 증거 카드와 문장은 첫날부터 그 날까지를 합친다', () => {
    const merged = scriptOf([first, second], 1)
    expect(merged.info.day).toBe(2)
    // 어느 날이든 경계심이 끝까지 차면 일어나는 잠적 사건이 그날 사건 뒤에 붙는다
    expect(merged.events.map((e) => e.id)).toEqual(['d2_start', 'd2_laptop', 'd2_vanish'])
    expect(merged.evidence).toHaveLength(2)
    expect(merged.sentences).toHaveLength(2)
    expect(scriptOf([first, second], 0).evidence).toHaveLength(1)
  })
})

describe('노트북 화면 띄우기', () => {
  const day: DayScript = {
    info: { day: 1, week: 1, weekday: '월', title: '입사' },
    evidence: [],
    sentences: [],
    events: [
      {
        id: 'start',
        trigger: { type: 'dayStart' },
        effects: [
          { type: 'laptop', screen: 'jobsite' },
          { type: 'laptop', screen: 'mail' },
          { type: 'laptop', screen: 'jobsite' },
        ],
      },
      {
        id: 'mail_seen',
        trigger: { type: 'interact', objectId: 'laptop_tab:mail' },
        effects: [{ type: 'flag', key: 'saw_mail', value: true }],
      },
      {
        id: 'off',
        trigger: { type: 'interact', objectId: 'btn_mail_close' },
        effects: [{ type: 'laptop', screen: 'off' }],
      },
    ],
  }
  beforeEach(() => startWith([day]))

  it('한 사건이 사이트 여럿을 띄우면 탭이 차례로 열리고 마지막 것이 앞에 온다', () => {
    expect(useLaptopStore.getState()).toMatchObject({
      tabs: ['jobsite', 'mail'],
      active: 'jobsite',
    })
    expect(useGameStore.getState().laptopScreen).toBe('jobsite')
    expect(store().story.laptopLog).toEqual(['jobsite', 'mail', 'jobsite'])
  })

  it('대본이 노트북을 꺼도 열린 탭은 남는다', () => {
    press('btn_mail_close')
    expect(useGameStore.getState().laptopScreen).toBe('off')
    expect(useLaptopStore.getState().tabs).toEqual(['jobsite', 'mail'])
  })

  it('새 게임을 시작하면 탭이 지워졌다가 첫 사건이 다시 연다', () => {
    useLaptopStore.getState().open('search')
    startWith([day])
    expect(useLaptopStore.getState().tabs).toEqual(['jobsite', 'mail'])
  })
})

describe('방에서 물건 고르기', () => {
  /** 우편물을 집으면 반응하는 사건과, 우편이 도착하는 사건이 있는 하루 */
  const room: DayScript = {
    info: { day: 1, week: 1, weekday: '월', title: '입사' },
    evidence: [],
    sentences: [],
    events: [
      {
        id: 'post_arrives',
        trigger: { type: 'dayStart' },
        effects: [
          {
            type: 'message',
            message: { id: 'post-1', channel: 'post', from: '보낸 곳', time: '08:40', body: '' },
          },
        ],
      },
      {
        id: 'mail_picked',
        trigger: { type: 'interact', objectId: 'interact_mail', after: 'post_arrives' },
        effects: [{ type: 'flag', key: 'picked', value: true }],
      },
    ],
  }
  const said = () => useMonologueStore.getState().queue.map((line) => line.text)

  beforeEach(() => {
    useGameStore.setState({ mailAt: 0, mailTaken: ['old'], playerName: '한결' })
    startWith([room])
  })

  it('우편이 도착하면 현관에 떨어지는 소리를 내고, 새 게임에서는 펼쳐 본 우편물을 비운다', () => {
    expect(useGameStore.getState().mailAt).toBeGreaterThan(0)
    expect(useGameStore.getState().mailTaken).toEqual([])
  })

  it('고른 물건의 이름을 엔진에 알린다. 대본의 사건이 일어나면 살펴보기 대사는 나오지 않는다', () => {
    store().inspect('interact_mail')
    expect(store().story.flags.picked).toBe(true)
    expect(said()).toEqual([])
  })

  it('받는 사건이 없으면 살펴보기 대사가 한 줄 나오고, 볼 때마다 다음 줄로 넘어간다', () => {
    store().inspect('interact_router')
    expect(said()).toHaveLength(1)
    expect(store().examined.interact_router).toBe(1)
    useMonologueStore.getState().next()
    store().inspect('interact_router')
    expect(said()).toHaveLength(1)
    expect(store().examined.interact_router).toBe(2)
  })

  it('하던 말이 남아 있으면 살펴보기 대사가 끼어들지 않는다', () => {
    useMonologueStore.getState().say('하던 말')
    store().inspect('interact_router')
    expect(said()).toEqual(['하던 말'])
    expect(store().examined.interact_router).toBeUndefined()
  })

  it('살펴볼 말이 없는 물건을 골라도 아무 말도 하지 않는다', () => {
    store().inspect('bed')
    expect(said()).toEqual([])
  })

  it('노트북과 휴대폰은 보는 것이 바뀔 때 알리므로 여기서는 알리지 않는다', () => {
    const before = store().story
    store().inspect('interact_laptop')
    store().inspect('interact_phone')
    expect(store().story).toBe(before)
  })
})

describe('늦게 오는 사건과 혼잣말', () => {
  /** 혼잣말을 한 뒤 1초 기다렸다가 다음 사건이 오는 대본 */
  const talky: DayScript = {
    info: { day: 1, week: 1, weekday: '월', title: '입사' },
    evidence: [],
    sentences: [],
    events: [
      {
        id: 'd1_talk',
        trigger: { type: 'dayStart' },
        effects: [{ type: 'monologue', lines: ['첫 줄.', '둘째 줄.'] }],
      },
      {
        id: 'd1_next',
        trigger: { type: 'afterEvent', eventId: 'd1_talk', delaySec: 1 },
        effects: [{ type: 'goal', text: '다음 장면' }],
      },
    ],
  }

  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('기다리는 시간은 밀려 있는 혼잣말이 다 나온 뒤부터 센다', () => {
    startWith([talky])
    // 혼잣말이 남아 있는 동안에는 시간이 지나도 다음 사건이 오지 않는다
    vi.advanceTimersByTime(5000)
    expect(store().story.fired).toEqual(['d1_talk'])

    useMonologueStore.getState().next()
    vi.advanceTimersByTime(5000)
    expect(store().story.fired).toEqual(['d1_talk'])

    // 마지막 줄까지 나오면 그때부터 1초를 센다
    useMonologueStore.getState().next()
    vi.advanceTimersByTime(900)
    expect(store().story.fired).toEqual(['d1_talk'])
    vi.advanceTimersByTime(200)
    expect(store().story.goal).toBe('다음 장면')
  })

  it('기다리는 사건이 일어날 시각을 타이머를 걸 때 적고, 처음부터 다시 하면 지운다', () => {
    startWith([talky])
    // 혼잣말이 남아 있는 동안에는 타이머가 걸리지 않아 시각도 없다
    expect(store().due.d1_next).toBeUndefined()
    useMonologueStore.getState().next()
    useMonologueStore.getState().next()
    expect(store().due.d1_next).toBe(Date.now() + 1000)

    store().begin()
    expect(store().due).toEqual({})
  })

  it('제한 시간은 혼잣말이 남아 있어도 바로 센다', () => {
    const limited: DayScript = {
      ...talky,
      events: [talky.events[0], { ...talky.events[1], id: 'd5_wiped' }],
    }
    startWith([limited])
    expect(store().due.d5_wiped).toBe(Date.now() + 1000)
    vi.advanceTimersByTime(1100)
    expect(store().story.fired).toEqual(['d1_talk', 'd5_wiped'])
  })

  it('처음부터 다시 하면 기다리던 사건을 버린다', () => {
    startWith([talky])
    store().begin()
    useMonologueStore.setState({ queue: [] })
    vi.advanceTimersByTime(5000)
    expect(store().story.fired).toEqual([])
  })

  describe('게임이 멈추면(설정 창, #218)', () => {
    const limited: DayScript = {
      ...talky,
      events: [
        talky.events[0],
        {
          ...talky.events[1],
          id: 'd5_wiped',
          trigger: { type: 'afterEvent', eventId: 'd1_talk', delaySec: 10 },
        },
      ],
    }
    afterEach(() => useGameStore.getState().setPaused(false))

    it('기다리던 사건의 시간이 멈췄다가, 다시 움직이면 남은 시간부터 잇는다', () => {
      startWith([limited])
      vi.advanceTimersByTime(4000)
      useGameStore.getState().setPaused(true)
      // 멈춘 동안은 아무리 지나도 일어나지 않는다
      vi.advanceTimersByTime(60_000)
      expect(store().story.fired).toEqual(['d1_talk'])

      // 다시 움직이면 남은 6초부터 센다. 끝나는 시각도 그만큼 뒤로 밀린다
      useGameStore.getState().setPaused(false)
      expect(store().due.d5_wiped).toBe(Date.now() + 6000)
      vi.advanceTimersByTime(5900)
      expect(store().story.fired).toEqual(['d1_talk'])
      vi.advanceTimersByTime(200)
      expect(store().story.fired).toEqual(['d1_talk', 'd5_wiped'])
    })

    it('멈춘 동안 새로 걸린 타이머도 다시 움직일 때부터 센다', () => {
      startWith([talky])
      useGameStore.getState().setPaused(true)
      // 혼잣말이 끝나 타이머가 걸리지만, 멈춰 있어서 세지 않는다
      useMonologueStore.getState().next()
      useMonologueStore.getState().next()
      vi.advanceTimersByTime(5000)
      expect(store().story.fired).toEqual(['d1_talk'])
      useGameStore.getState().setPaused(false)
      vi.advanceTimersByTime(1100)
      expect(store().story.goal).toBe('다음 장면')
    })

    it('시작 화면으로 가면 기다리던 사건을 버린다', () => {
      startWith([limited])
      useGameStore.getState().setPaused(true)
      store().quit()
      useGameStore.getState().setPaused(false)
      vi.advanceTimersByTime(60_000)
      expect(store().story.fired).toEqual(['d1_talk'])
      expect(store().due).toEqual({})
    })
  })
})
