import { create } from 'zustand'
import { PLUG_IDS } from '@/data/plugs'
import { SUSPICION } from '@/data/rules'

/** 지금 보여줄 화면. 게임은 URL 라우팅 대신 이 상태로 화면을 전환한다. */
export type Screen = 'title' | 'world'

/** 방 안에서 무엇을 보고 있는지. room: 방을 걸어 다님, seat: 의자에 앉아 둘러봄, laptop: 의자에 앉아 노트북을 봄, phone: 휴대폰을 손에 쥠, bed: 침대에 누움, mail: 현관의 우편물을 집어 듦, cables: 멀티탭 앞에 쭈그려 앉아 전선을 정리함(미니게임), mosquito: 밤에 창문을 열었다가 들어온 모기를 잡음(미니게임) */
export type View = 'room' | 'seat' | 'laptop' | 'phone' | 'bed' | 'mail' | 'cables' | 'mosquito'

/**
 * 노트북에 떠 있는 화면(src/ui/screens/laptop). off: 열린 창이 없는 바탕화면.
 * jobsite, mail, search는 브라우저의 사이트이고, browser는 브라우저 창에서 사이트가 아닌 탭(새 탭)이 앞에 있을 때다.
 */
export type LaptopScreen =
  | 'off'
  | 'browser'
  | 'jobsite'
  | 'mail'
  | 'install'
  | 'interview'
  | 'workInstall'
  | 'work'
  | 'search'
  | 'inauguration'
  | 'wipe'

/** 방에서 옮겨 놓은 물건의 자리(m)와 도는 각(y축, 라디안) */
export interface PropSpot {
  at: [number, number, number]
  turn: number
}

interface GameState {
  screen: Screen
  view: View
  /** 의자에 앉아 있는지. 앉은 채로 노트북이나 휴대폰을 보다가 닫으면 앉은 자리로 돌아온다. */
  seated: boolean
  /** 침대에 누워 있는지. 누운 채로 휴대폰을 보다가 닫으면 다시 누운 자리로 돌아온다(#270) */
  lying: boolean
  /** 노트북을 보다가 휴대폰을 꺼냈는지. 그 휴대폰을 닫으면 노트북으로 돌아온다(#248). 저장하지 않는다 */
  phoneFromLaptop: boolean
  /** 책상 위 휴대폰을 집었는지. 집은 뒤에는 책상에서 사라지고 언제든 꺼낼 수 있다. */
  hasPhone: boolean
  /** 화면 가운데 점이 가리키는 누를 수 있는 물건(room.glb의 interact_* 이름). 없으면 null */
  aim: string | null
  /** 팀장의 경계심(0~100). 높을수록 숨과 심장 소리가 빨라진다. */
  suspicion: number
  /** 노트북 웹캠이 켜져 있는지 */
  webcamOn: boolean
  /** 밤인지. 방이 어두워지고 화면 빛이 보인다. */
  night: boolean
  /** 마지막으로 휴대폰 알림이 온 시각(performance.now(), ms). 0이면 아직 없음 */
  buzzAt: number
  /** 마지막으로 현관에 우편물이 들어온 시각(performance.now(), ms). 0이면 아직 없음 */
  mailAt: number
  /** 펼쳐 본 우편물(우편 메시지의 id). 펼쳐 본 우편물은 현관에서 사라진다. 엔진이 판단에 쓰지 않고 방만 아는 값이다 */
  mailTaken: string[]
  /** 천장등과 책상 스탠드가 켜져 있는지. 플레이어가 스위치와 스탠드를 눌러 켜고 끈다. */
  ceilingLight: boolean
  deskLamp: boolean
  /** 멀티탭에서 뽑아 둔 플러그(src/data/plugs.ts의 이름) */
  unplugged: string[]
  /** 집어서 옮겨 놓은 물건의 자리(props.glb의 물건 이름 → 자리). 옮긴 적 없는 물건은 없다 */
  propSpots: Partial<Record<string, PropSpot>>
  /** 손에 들고 있는 물건(props.glb의 이름). 없으면 null. 저장하지 않는다 */
  carrying: string | null
  /** 쭈그려 앉았는지. 저장하지 않는다 */
  crouched: boolean
  /**
   * 게임이 멈춰 있는지(방에서 Esc로 연 설정 창, #218). 멈춘 동안 3D 화면과 소리, 혼잣말, 힌트,
   * 대본의 "몇 초 뒤" 사건이 모두 멈추고, Esc 말고는 키를 받지 않는다. 저장하지 않는다
   */
  paused: boolean
  setPaused: (paused: boolean) => void
  /**
   * 몸이 끼었을 때 시작 자리로 돌려보내 달라고 한 횟수(설정 창의 "시작 자리로 돌아가기", #289).
   * 값이 바뀌면 Player가 몸을 현관 안쪽 시작 자리로 옮긴다. 저장하지 않는다
   */
  backToStart: number
  /** 몸을 시작 자리로 돌려보낸다. 쭈그려 앉아 있었으면 일어선다 */
  returnToStart: () => void
  /** 의자를 책상에서 빼 두었는지. 앉으면 다시 책상 앞으로 온다 */
  chairOut: boolean
  /** 플러그마다 꽂힌(뽑혀 있으면 마지막으로 꽂혀 있던) 구멍의 차례. 전선 정리 미니게임에서 옮겨 꽂는다 */
  plugSockets: Record<string, number>
  /**
   * 전선 정리 미니게임에서 놓아 둔 전선의 모양(플러그 이름 → 마디의 자리). null이면 처음의 얽힌 모양이다.
   * 방과 미니게임은 이 모양을 지금의 플러그와 물건 자리에 맞춰 가라앉혀 그린다(src/minigames/cables/layout.ts)
   */
  cables: Partial<Record<string, number[]>> | null
  /** 멀티탭을 옮겨 놓은 자리. null이면 처음 자리다(src/game/world/powerStrip.ts의 STRIP_HOME) */
  stripSpot: PropSpot | null
  /** 찍찍이로 묶어 둔 곳. 묶인 마디들은 [줄의 차례, 마디의 차례]다(줄의 차례는 src/minigames/cables/layout.ts) */
  cableTies: { members: [number, number][] }[]
  /** 노트북에 떠 있는 화면. 장면 진행(엔진)이 바꾼다 */
  laptopScreen: LaptopScreen
  /** 시작 화면에서 플레이어가 입력한 이름. 자료의 {name} 자리에 들어간다. 브라우저 밖으로 보내지 않는다. */
  playerName: string
  /** 이름을 받아 게임을 시작한다. 앞뒤 빈칸은 지운다. */
  start: (name: string) => void
  /** 보는 것을 바꾼다. 휴대폰을 한 번 열면 집은 것으로 친다. */
  openView: (view: View) => void
  /**
   * 보던 것을 닫는다. 노트북을 보다가 꺼낸 휴대폰이면 노트북으로, 누운 채로 본 휴대폰이면 침대로,
   * 앉아서 노트북이나 휴대폰을 보던 중이면 앉은 자리로, 그 밖에는 방으로 돌아간다.
   */
  closeView: () => void
  aimAt: (id: string | null) => void
  setSuspicion: (value: number) => void
  setWebcam: (on: boolean) => void
  setNight: (night: boolean) => void
  /** 휴대폰 알림. 진동이 울린다. */
  buzzPhone: () => void
  /** 현관 문틈으로 우편물이 들어온다 */
  dropMail: () => void
  /** 우편물 속 서류를 펼쳐 봤다. 그 우편물은 현관에서 사라진다 */
  takeMail: (id: string) => void
  toggleCeilingLight: () => void
  toggleDeskLamp: () => void
  /** 플러그를 뽑거나 다시 꽂는다 */
  togglePlug: (id: string) => void
  toggleCrouch: () => void
  toggleChair: () => void
  /** 뽑혀 있는 플러그를 그 구멍에 꽂는다 */
  plugInto: (id: string, socket: number) => void
  /** 플러그를 뽑는다 */
  unplug: (id: string) => void
  setCables: (cables: Partial<Record<string, number[]>>) => void
  /** 물건을 집어 든다 */
  carry: (name: string) => void
  /** 들고 있던 물건을 그 자리에 내려놓는다 */
  putDown: (spot: PropSpot) => void
  setLaptopScreen: (screen: LaptopScreen) => void
}

/**
 * 플레이어가 지금 서 있는 자리에 대해 3D 쪽이 매 프레임 적어 두는 값. 스토어 상태가 아니라서 바뀌어도 화면이 다시 그려지지 않는다.
 * watched: 켜진 웹캠에 보이는 곳에 있는지(WebcamWatch가 적는다)
 */
export const playerSpot = { watched: false }

export const useGameStore = create<GameState>()((set) => ({
  screen: 'title',
  view: 'room',
  seated: false,
  lying: false,
  phoneFromLaptop: false,
  hasPhone: false,
  aim: null,
  suspicion: SUSPICION.start,
  webcamOn: false,
  night: false,
  buzzAt: 0,
  mailAt: 0,
  mailTaken: [],
  ceilingLight: false,
  deskLamp: false,
  unplugged: [],
  propSpots: {},
  carrying: null,
  crouched: false,
  paused: false,
  setPaused: (paused) => set({ paused }),
  backToStart: 0,
  returnToStart: () => set((state) => ({ backToStart: state.backToStart + 1, crouched: false })),
  chairOut: false,
  plugSockets: Object.fromEntries(PLUG_IDS.map((id, i) => [id, i])),
  cables: null,
  stripSpot: null,
  cableTies: [],
  laptopScreen: 'off',
  playerName: '',
  start: (name) => set({ screen: 'world', playerName: name.trim() }),
  openView: (view) =>
    set((state) => ({
      view,
      // 노트북과 휴대폰은 앉은 채로도, 선 채로도 본다. 그 밖의 것을 보면 앉았는지가 정해진다
      seated: view === 'laptop' || view === 'phone' ? state.seated : view === 'seat',
      // 휴대폰은 누운 채로도 본다. 그 밖의 것을 보면 누웠는지가 정해진다
      lying: view === 'phone' ? state.lying : view === 'bed',
      phoneFromLaptop: view === 'phone' && state.view === 'laptop',
      hasPhone: state.hasPhone || view === 'phone',
      crouched: false,
      // 의자에 앉으려면(노트북을 볼 때도 앉는다) 빼 둔 의자를 다시 당겨 온다
      chairOut: view === 'seat' || view === 'laptop' ? false : state.chairOut,
    })),
  closeView: () =>
    set((state) => {
      // 노트북을 보다가 꺼낸 휴대폰을 닫으면 하던 일로 돌아간다
      if (state.phoneFromLaptop && state.view === 'phone')
        return { view: 'laptop', phoneFromLaptop: false }
      // 누운 채로 보던 휴대폰을 닫으면 다시 눕는다
      if (state.lying && state.view === 'phone') return { view: 'bed' }
      const back = state.seated && (state.view === 'laptop' || state.view === 'phone')
      return { view: back ? 'seat' : 'room', seated: back, lying: false }
    }),
  aimAt: (aim) => set({ aim }),
  setSuspicion: (value) => set({ suspicion: Math.min(SUSPICION.max, Math.max(0, value)) }),
  setWebcam: (webcamOn) => set({ webcamOn }),
  setNight: (night) => set({ night }),
  buzzPhone: () => set({ buzzAt: performance.now() }),
  dropMail: () => set({ mailAt: performance.now() }),
  takeMail: (id) =>
    set((state) =>
      state.mailTaken.includes(id) ? state : { mailTaken: [...state.mailTaken, id] },
    ),
  toggleCeilingLight: () => set((state) => ({ ceilingLight: !state.ceilingLight })),
  toggleDeskLamp: () => set((state) => ({ deskLamp: !state.deskLamp })),
  togglePlug: (id) =>
    set((state) => {
      if (!state.unplugged.includes(id)) return { unplugged: [...state.unplugged, id] }
      // 다시 꽂을 때는 있던 구멍에 꽂는다. 그 사이 다른 플러그가 거기 꽂혔으면 빈 구멍 가운데 첫 번째에 꽂는다
      const taken = PLUG_IDS.filter(
        (other) => other !== id && !state.unplugged.includes(other),
      ).map((other) => state.plugSockets[other])
      const socket = taken.includes(state.plugSockets[id])
        ? PLUG_IDS.findIndex((_, i) => !taken.includes(i))
        : state.plugSockets[id]
      return {
        unplugged: state.unplugged.filter((other) => other !== id),
        plugSockets: { ...state.plugSockets, [id]: socket },
      }
    }),
  plugInto: (id, socket) =>
    set((state) => ({
      unplugged: state.unplugged.filter((other) => other !== id),
      plugSockets: { ...state.plugSockets, [id]: socket },
    })),
  unplug: (id) =>
    set((state) =>
      state.unplugged.includes(id) ? state : { unplugged: [...state.unplugged, id] },
    ),
  setCables: (cables) => set({ cables }),
  toggleCrouch: () => set((state) => ({ crouched: !state.crouched })),
  toggleChair: () => set((state) => ({ chairOut: !state.chairOut })),
  carry: (carrying) => set({ carrying }),
  putDown: (spot) =>
    set((state) =>
      state.carrying
        ? { carrying: null, propSpots: { ...state.propSpots, [state.carrying]: spot } }
        : state,
    ),
  setLaptopScreen: (laptopScreen) => set({ laptopScreen }),
}))
