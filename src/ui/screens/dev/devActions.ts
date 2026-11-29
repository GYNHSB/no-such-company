import { ROOM_ADDRESS } from '@/data/mail'
import type { Message } from '@/data/types'
import { playDay } from '@/engine/autoplay'
import { newStory } from '@/engine/story'
import { useGameStore, type LaptopScreen } from '@/stores/gameStore'
import { showOnLaptop, useLaptopStore } from '@/stores/laptopStore'
import { useMonologueStore } from '@/stores/monologueStore'
import { PHONE_CHANNELS, usePhoneStore } from '@/stores/phoneStore'
import { scriptOf, useStoryStore } from '@/stores/storyStore'

// 개발 모드의 "엔진 보기" 패널에서 누르는 시험용 동작. 게임 진행을 건너뛰거나 값을 넣어 본다.
// 패널과 함께 개발 모드에서만 불러오므로 배포판에는 들어가지 않는다.

/** 건너뛸 때 앞날의 선택지에서 고르는 것(0부터). 둘째 것은 대체로 아무것도 넘기지 않고 경계심도 크게 오르지 않는다 */
const SKIP_PICK = 1

/**
 * 그 날의 처음으로 건너뛴다. index는 진행할 날(storyStore의 days)의 차례다(0이 첫날).
 * 앞날들은 엔진으로 끝까지 저절로 진행한 것으로 친다(playDay): 증거, 메시지, 은행 장부, 경계심, 기록이 쌓이고,
 * 휴대폰과 노트북에도 그동안 받은 것이 들어간다. 빈칸 문장은 맞추지 않은 채다.
 * 전날 밤에 잠든 것처럼 그 날의 날짜 카드부터 시작한다.
 */
export function skipToDay(index: number) {
  if (index <= 0) return useStoryStore.getState().begin()
  const { days } = useStoryStore.getState()
  // 보던 것을 닫는다. 노트북에서 눈을 뗐다는 신호가 새 상태에 가지 않게 먼저 한다
  useGameStore.setState({ view: 'room', seated: false })
  usePhoneStore.getState().reset()
  useLaptopStore.getState().reset()
  useMonologueStore.setState({ queue: [] })

  let state = newStory()
  for (let i = 0; i < index; i++) {
    const seen = state.messages.length
    state = playDay(scriptOf(days, i), state, SKIP_PICK)
    for (const message of state.messages.slice(seen)) {
      if (PHONE_CHANNELS.includes(message.channel)) {
        usePhoneStore.getState().receive(message, days[i].info)
      }
    }
  }

  for (const screen of state.laptopLog) showOnLaptop(screen as LaptopScreen)
  const game = useGameStore.getState()
  game.setSuspicion(state.suspicion)
  game.setWebcam(state.webcamOn)
  useGameStore.setState({
    hasPhone: true,
    // 앞날의 우편물은 이미 펼쳐 본 것이다
    mailTaken: state.messages.filter((m) => m.channel === 'post').map((m) => m.id),
  })
  // 전날이 끝난 상태로 두고 잠든다. 잠들면 기다리던 사건이 지워지고 다음 날의 날짜 카드가 뜬다
  useStoryStore.setState({
    story: { ...state, choice: null, scene: null, dateCard: null, dayOver: true },
    script: scriptOf(days, index - 1),
    examined: {},
  })
  useStoryStore.getState().sleep()
}

/** 시험용 우편물. 2일차의 등기 우편과 같은 것이라 겉봉(src/data/mail.ts)이 함께 보인다 */
const SAMPLE_MAIL: Message = {
  id: 'd2-post-registry',
  channel: 'post',
  from: '법인등기 안내',
  time: '08:40',
  body: `법인 설립 등기가 완료되었음을 알려 드립니다.\n상호: 주식회사 세움파트너스\n본점: ${ROOM_ADDRESS}\n대표이사: {name}`,
}

/**
 * 현관에 시험용 우편물을 도착시킨다. 우편이 오는 날의 대본이 없어도 우편물을 집어 열어 볼 수 있다.
 * 이미 펼쳐 본 뒤에 다시 누르면 현관에 다시 놓인다.
 * 대본을 거치지 않고 엔진의 상태에 메시지만 넣으므로, 집어도 대본의 사건은 일어나지 않는다.
 */
export function dropSampleMail() {
  const { story } = useStoryStore.getState()
  if (!story.messages.some((m) => m.id === SAMPLE_MAIL.id)) {
    useStoryStore.setState({ story: { ...story, messages: [...story.messages, SAMPLE_MAIL] } })
  }
  const game = useGameStore.getState()
  useGameStore.setState({ mailTaken: game.mailTaken.filter((id) => id !== SAMPLE_MAIL.id) })
  game.dropMail()
}
