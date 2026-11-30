import type { EcctrlHandle } from 'ecctrl'
import { playDay } from '@/engine/autoplay'
import { newStory } from '@/engine/story'
import { useGameStore, type LaptopScreen } from '@/stores/gameStore'
import { showOnLaptop, useLaptopStore } from '@/stores/laptopStore'
import { useMonologueStore } from '@/stores/monologueStore'
import { PHONE_CHANNELS, usePhoneStore } from '@/stores/phoneStore'
import { scriptOf, useStoryStore } from '@/stores/storyStore'

// 개발 모드의 "엔진 보기" 패널에서 누르는 시험용 동작. 게임 진행을 건너뛰거나 값을 넣어 보고, 몸을 가두거나 떨어뜨려 본다.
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

/** 바닥 아래로 떨어뜨릴 때 몸 가운데를 놓는 높이(m). 몸(캡슐)의 위 끝도 바닥 상자(-0.1~0m)보다 아래에 온다 */
const BELOW_FLOOR = -0.8

/** 몸을 다루는 3D 쪽 코드. 화면 코드는 3D 코드를 바로 불러오지 않으므로(.oxlintrc.json) 누를 때 불러온다 */
const devPlayer = () => import('@/game/player/devPlayer')

/** Player가 적어 둔 몸. ecctrl이 몸을 만들기 전에는 body가 비어 있다 */
async function playerBody() {
  const handle = (await devPlayer()).devBody.current
  const body = handle?.body as EcctrlHandle['body'] | null | undefined
  return handle && body ? { handle, body } : null
}

/**
 * 몸을 지금 자리에 보이지 않는 벽으로 가둬 끼인 것처럼 만든다(#289, DevCage).
 * 설정 창(방에서 Esc)의 "시작 자리로 돌아가기"를 누르면 시작 자리로 옮겨지고 벽이 사라진다
 */
export async function trapPlayer() {
  const player = await playerBody()
  if (!player) return
  const { x, z } = player.handle.currPos
  ;(await devPlayer()).useDevCage.setState({ at: [x, z] })
}

/**
 * 몸을 지금 자리의 바닥 아래로 떨어뜨린다(#289). 바닥보다 1m 아래로 내려가면 Player가 저절로 시작 자리로 돌려보낸다
 */
export async function dropBelowFloor() {
  const player = await playerBody()
  if (!player) return
  const { x, z } = player.handle.currPos
  player.body.setTranslation({ x, y: BELOW_FLOOR, z }, true)
  player.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
}
