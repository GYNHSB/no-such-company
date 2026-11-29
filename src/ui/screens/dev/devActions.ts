import { playDay } from '@/engine/autoplay'
import { newStory } from '@/engine/story'
import { useFeedbackStore } from '@/stores/feedbackStore'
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
  // 건너뛰면 새 플레이로 묶고, 건너뛴 날의 피드백은 묻지 않는다(플레이하지 않은 날이다)
  useFeedbackStore.getState().newPlay()
  if (index <= 0) return useStoryStore.getState().begin()
  const { days } = useStoryStore.getState()
  for (const day of days.slice(0, index)) useFeedbackStore.getState().skip('day', day.info.day)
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
  game.setNight(state.night)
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
