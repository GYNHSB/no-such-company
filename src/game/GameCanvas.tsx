import { KeyboardControls, PerformanceMonitor, StatsGl, useGLTF } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Physics } from '@react-three/rapier'
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ComponentProps,
} from 'react'
import { EXAMINE } from '@/data/examine'
import { CABLES, PLUG_IDS, plugObject, PROP_NAMES } from '@/data/plugs'
import { mailAtDoor } from '@/engine/mail'
import { awaitedObjects, examinable } from '@/engine/roomObjects'
import { RoomSounds } from '@/game/audio/RoomSounds'
import { holdSound, setSoundMuted } from '@/game/audio/sound'
import { WebcamWatch } from '@/game/world/WebcamWatch'
import { CROUCH_KEY, keyboardMap, PHONE_KEY, PICK_KEY } from '@/game/input/controls'
import { useViewKeys } from '@/game/input/useViewKeys'
import { InteractionRay } from '@/game/interaction/InteractionRay'
import { LaptopView } from '@/game/player/LaptopView'
import { DevCage } from '@/game/player/DevCage'
import { Player } from '@/game/player/Player'
import { START } from '@/game/world/anchors'
import { Bathroom } from '@/game/world/Bathroom'
import {
  BATHROOM_NAMED,
  BATHROOM_PICKS,
  BATHROOM_URL,
  pickBathroom,
} from '@/game/world/bathroomParts'
import { BathroomColliders, BathroomTrip } from '@/game/world/BathroomTrip'
import { DeskPhone } from '@/game/world/DeskPhone'
import { Details } from '@/game/world/Details'
import { Laptop } from '@/game/world/Laptop'
import { LaptopDisplay, LaptopScreenPicker } from '@/game/world/LaptopDisplay'
import { LIGHT_SWITCH_BOX } from '@/game/world/lightSwitch'
import { PROP_HITS } from '@/game/world/powerStrip'
import { Props } from '@/game/world/Props'
import { Room } from '@/game/world/Room'
import { RoomColliders } from '@/game/world/RoomColliders'
import { cableGame } from '@/minigames/cables'
import { mosquitoHunt } from '@/minigames/mosquito'
import { useBathroomStore } from '@/stores/bathroomStore'
import { useGameStore, type View } from '@/stores/gameStore'
import { useMonologueStore } from '@/stores/monologueStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { useStoryStore } from '@/stores/storyStore'
import { StoryLayer } from '@/ui/screens/StoryLayer'

/** 개발 모드에서만 불러오는 "엔진 보기" 패널. 배포판 번들에는 들어가지 않는다 */
const StoryInspector = import.meta.env.DEV
  ? lazy(() => import('@/ui/screens/dev/StoryInspector'))
  : null

/** 전선 정리 미니게임. 열 때만 불러온다 */
const CableGame = lazy(cableGame.load)
/** 모기 잡기 미니게임(밤에 창문을 열면). 열 때만 불러온다 */
const MosquitoHunt = lazy(mosquitoHunt.load)

// 해상도 배율 상한. 고해상도 화면에서 3배 이상으로 렌더링하지 않도록 2로 제한한다.
const MAX_DPR = Math.min(2, window.devicePixelRatio)

/** 현관 바닥의 우편물. 우편물이 도착해 있을 때만 보이고 고를 수 있다 */
const MAIL = 'interact_mail'

/** 누르면 보는 것이 바뀌는 물건(room.glb의 interact_* 이름) */
const VIEWS: Record<string, View> = {
  interact_laptop: 'laptop',
  interact_phone: 'phone',
  bed: 'bed',
  chair: 'seat',
  [MAIL]: 'mail',
}

/** 누르면 켜고 끄는 물건 */
const SWITCHES: Record<string, () => void> = {
  desk_lamp: () => useGameStore.getState().toggleDeskLamp(),
  light_switch: () => useGameStore.getState().toggleCeilingLight(),
}

/** 언제든 고르면 할 일이 있는 물건. 여기에 그날 살펴볼 말이 있는 물건과 대본이 기다리는 물건이 더해진다 */
const ALWAYS_USABLE = [
  ...Object.keys(VIEWS),
  ...Object.keys(SWITCHES),
  ...PLUG_IDS.map(plugObject),
  ...PROP_NAMES,
  CABLES,
  // 화장실 문과 화장실 물건은 대본과 상관없이 언제든 쓴다
  ...BATHROOM_PICKS,
]

/** 책상 위 휴대폰 자리의 납작한 상자. 화면에는 DeskPhone이 대신 그리고, 집은 뒤에는 가리킬 수도 없다. */
const PHONE_SLAB = ['interact_phone']
/** room.glb에서 그리지 않는 물건. 휴대폰은 DeskPhone이, 노트북은 Laptop(laptop.glb)이 대신 그린다 */
// 벽 콘센트의 공유기 플러그(interact_router_plug)는 멀티탭(powerStrip.ts)이 대신하고,
// 벽 콘센트(outlets)는 멀티탭의 플러그가 꽂힌 것(Props.tsx)을 대신 그린다
const ROOM_HIDE = [...PHONE_SLAB, 'interact_laptop', 'interact_router_plug', 'outlets']
/** 의자에 앉아 있는 동안 고르지 않는 물건. 앉은 채로 침대에 눕는 것은 어색해서 뺀다 */
const SEATED_IGNORE = ['chair', 'bed']
/**
 * 이름이 interact_*가 아니지만 누를 수 있는 물건. room.glb에서 interact_*로 이름을 바꾸면 여기서 지운다.
 * 살펴볼 말이 있는 물건(src/data/examine.ts)도 이름 그대로 고른다.
 */
const NAMED = [
  'bed',
  'chair',
  'desk_lamp',
  'light_switch',
  ...PROP_NAMES,
  ...Object.keys(EXAMINE),
  ...BATHROOM_NAMED,
]
/** room.glb 밖에서 코드로 만든 누를 수 있는 물체 */
const EXTRA = [LIGHT_SWITCH_BOX, PROP_HITS]

/** 얽힌 전선 앞에 앉아 전선 정리(미니게임)를 연다. 쭈그려 앉아 의자를 빼 두어야 손이 닿는다 */
function tidy() {
  const { crouched, chairOut, openView } = useGameStore.getState()
  const { say } = useMonologueStore.getState()
  if (!crouched) return say('서서는 손이 닿지 않는다. 쭈그려 앉아야겠다.')
  if (!chairOut) return say('의자 다리에 선이 걸려 있다. 의자부터 빼야겠다.')
  openView('cables')
}

/** 물건을 골랐을 때. 고른 물건은 모두 엔진에 알리고(대본이 반응하거나 살펴보기 대사가 나온다), 보는 것을 바꾸거나 불을 켜고 끈다 */
function pick(id: string) {
  const game = useGameStore.getState()
  // 쭈그려 앉아 의자를 고르면 앉지 않고 책상에서 빼거나 다시 넣는다
  if (id === 'chair' && game.crouched) return game.toggleChair()
  if (id === CABLES) return tidy()
  // 밤에 창문을 열면 모기가 들어온다(모기 잡기). 창문 살펴보기 대신이다
  if (id === 'window' && game.night) {
    game.openView('mosquito')
    useMonologueStore.getState().say('앗! 안 돼! 잠깐 열었더니 모기가 들어왔어…')
    return
  }
  useStoryStore.getState().inspect(id)
  // 화장실 드나들기, 변기에 앉기, 물, 불
  pickBathroom(id)
  const view = VIEWS[id]
  if (view) useGameStore.getState().openView(view)
  SWITCHES[id]?.()
  // 플러그는 뽑거나 다시 꽂는다
  const plug = PLUG_IDS.find((other) => plugObject(other) === id)
  if (plug) useGameStore.getState().togglePlug(plug)
  // 선풍기와 헤어 드라이어는 집어 든다
  if ((PROP_NAMES as string[]).includes(id)) useGameStore.getState().carry(id)
}

/** 물건 찾기. 방의 물건에 화장실(bathroom.glb)의 물건을 더해 찾는다 */
function Picker(props: Omit<ComponentProps<typeof InteractionRay>, 'extra'>) {
  const { scene } = useGLTF(BATHROOM_URL)
  const extra = useMemo(() => [...EXTRA, scene], [scene])
  return <InteractionRay {...props} extra={extra} />
}

/** Suspense 안에 두면 그 안의 방과 그림을 다 불러온 뒤에 한 번 알린다 */
function Loaded({ onLoad }: { onLoad: () => void }) {
  useEffect(onLoad, [onLoad])
  return null
}

interface GameCanvasProps {
  /** 방을 다 불러와 화면에 보일 때 알린다 */
  onLoad?: () => void
}

/**
 * 원룸 3D 화면. 1인칭으로 걸어 다니며 둘러보고, 가까이에서 보고 있는 물건을 고르기 키나 클릭으로 고른다.
 * 노트북을 고르면 의자에 앉아 화면을 가득 채워 보고,
 * 책상 위 휴대폰을 고르면 집고, 침대를 고르면 눕고, 의자를 고르면 앉는다. 스탠드와 현관 옆 스위치를 고르면 불을 켜고 끈다.
 * 현관에 우편물이 와 있으면 집어서 본다. 그 밖의 물건은 살펴볼 말이 있거나 대본이 기다리는 것만 고를 수 있다.
 * 앉은 채로도 둘러보며 노트북과 휴대폰을 고를 수 있다.
 * 방의 화장실 문을 고르면 화면이 어두워졌다가 화장실 안으로 옮겨진다(BathroomTrip). 화장실 물건은 bathroomParts.ts에 있다.
 * 밤에 창문을 고르면 모기 잡기가 열린다.
 * 무엇을 보고 있는지는 gameStore의 view에 있다.
 * App에서 lazy import되므로 default export를 쓴다.
 */
export default function GameCanvas({ onLoad }: GameCanvasProps) {
  // 기기 성능에 따라 해상도 배율을 자동으로 조절한다.
  const [dpr, setDpr] = useState(Math.min(1.5, MAX_DPR))
  const view = useGameStore((s) => s.view)
  const hasPhone = useGameStore((s) => s.hasPhone)
  const seated = useGameStore((s) => s.seated)
  const lying = useGameStore((s) => s.lying)
  const aimAt = useGameStore((s) => s.aimAt)
  const night = useGameStore((s) => s.night)
  const ceilingLight = useGameStore((s) => s.ceilingLight)
  const deskLamp = useGameStore((s) => s.deskLamp)
  const mailTaken = useGameStore((s) => s.mailTaken)
  const unplugged = useGameStore((s) => s.unplugged)
  const propSpots = useGameStore((s) => s.propSpots)
  const carrying = useGameStore((s) => s.carrying)
  const chairOut = useGameStore((s) => s.chairOut)
  const plugSockets = useGameStore((s) => s.plugSockets)
  const cables = useGameStore((s) => s.cables)
  const closeView = useGameStore((s) => s.closeView)
  const stripSpot = useGameStore((s) => s.stripSpot)
  /** 화장실 변기에 앉아 있거나 화장실을 드나드는 중이면 걷지 않는다 */
  const onToilet = useBathroomStore((s) => s.seated)
  const bathFading = useBathroomStore((s) => s.fading)
  const story = useStoryStore((s) => s.story)
  const script = useStoryStore((s) => s.script)
  /** 방에서 Esc로 연 설정 창이 떠 있어 게임이 멈췄는지(#218). 멈춘 동안 방을 그리지 않고 소리도 멈춘다 */
  const paused = useGameStore((s) => s.paused)
  const muted = useSettingsStore((s) => s.muted)
  useEffect(() => setSoundMuted(muted), [muted])
  useEffect(() => holdSound(paused), [paused])
  /** 현관에 우편물이 놓여 있는지 */
  const mailWaiting = mailAtDoor(story.messages, mailTaken) !== null
  useViewKeys()
  /** 방을 다 불러왔는지. 다 불러와 캐릭터가 시작 자리에 선 뒤에 조작 안내를 띄운다 */
  const [loaded, setLoaded] = useState(false)
  const handleLoaded = useCallback(() => {
    setLoaded(true)
    onLoad?.()
  }, [onLoad])
  /** 방을 둘러보는 중인지(걷거나, 앉거나, 누워서) */
  const looking = view === 'room' || view === 'seat' || view === 'bed'
  // 집은 휴대폰과 오지 않은 우편물은 고를 수 없다. 앉아 있을 때는 책상 위의 것만 고르고, 앉아 있는 의자와 침대는 고르지 않는다
  const ignore = useMemo(
    () => [
      ...(hasPhone ? PHONE_SLAB : []),
      ...(mailWaiting ? [] : [MAIL]),
      ...(seated ? SEATED_IGNORE : []),
    ],
    [hasPhone, mailWaiting, seated],
  )
  const hide = useMemo(() => (mailWaiting ? ROOM_HIDE : [...ROOM_HIDE, MAIL]), [mailWaiting])
  // 5일차에 초기화를 멈춘 공유기 플러그는 다시 눌러도 뽑힌 채로 둔다
  const routerPulled = story.fired.includes('d5_wipe_stopped')
  // 스탠드는 플러그가 꽂혀 있어야 켜진다
  const lampOn = deskLamp && !unplugged.includes('lamp')
  // 플러그와 물건이 자리를 옮기면 고르는 판정이 자리를 다시 잰다
  // 뽑힌 플러그는 줄 끝이 있는 데 누워 있어서, 미니게임에서 줄을 옮기면 자리가 바뀐다
  const plugsAt = `${Object.values(plugSockets).join()}|${PLUG_IDS.map((id) => cables?.[id]?.slice(0, 3).join()).join(';')}`
  const moved = `${unplugged.join()}|${JSON.stringify(propSpots)}|${routerPulled}|${chairOut}|${plugsAt}|${JSON.stringify(stripSpot)}`
  // 고를 수 있는 물건: 언제든 쓰는 것, 그날 살펴볼 말이 있는 것, 대본이 지금 기다리는 것.
  // 내용이 같으면 같은 배열을 넘기려고 글자로 이어 붙여 비교한다(사건이 실행될 때마다 물건 찾기를 새로 만들지 않는다)
  const usableKey = [
    ...new Set([
      ...ALWAYS_USABLE,
      ...examinable(EXAMINE, story.day),
      ...awaitedObjects(story, script),
    ]),
  ].join('|')
  const usable = useMemo(() => usableKey.split('|'), [usableKey])

  return (
    <div className="game-canvas">
      {/* flat: 구운 조명 색이 톤 매핑으로 바뀌지 않게 한다 */}
      {/* 전선 정리 미니게임이 열려 있거나 설정 창으로 게임이 멈춘 동안 방은 그리기를 멈춘다
          (내리지는 않는다. 서 있던 자리가 남아야 한다). 그리지 않으면 걷기, 시점, 웹캠 판정도 함께 멈춘다 */}
      <Canvas
        flat
        dpr={dpr}
        frameloop={view === 'cables' || paused ? 'never' : 'always'}
        camera={{ position: START.position, fov: 70, near: 0.05 }}
      >
        <PerformanceMonitor onIncline={() => setDpr(MAX_DPR)} onDecline={() => setDpr(1)} />
        <color attach="background" args={[night ? '#0d1018' : '#b9c2c9']} />
        {/* 조명을 굽지 않은 물건(휴대폰, 우편물, 공유기 플러그)을 비추는 약한 빛. 천장등을 켜면 밝아진다. */}
        <ambientLight intensity={(night ? 0.3 : 1.2) + (ceilingLight ? (night ? 0.7 : 0.2) : 0)} />
        <KeyboardControls map={keyboardMap}>
          {/* 방 모델과 Rapier(WASM)를 비동기로 불러오므로 Suspense로 감싼다 */}
          <Suspense fallback={null}>
            <Physics>
              <Room
                hide={hide}
                night={night}
                ceilingLight={ceilingLight}
                deskLamp={lampOn}
                chairOut={chairOut}
              />
              <RoomColliders chairOut={chairOut} />
              <Bathroom />
              <BathroomColliders />
              {!hasPhone && <DeskPhone />}
              <Laptop />
              <Details />
              <primitive object={LIGHT_SWITCH_BOX} />
              <primitive object={PROP_HITS} />
              <Props
                routerPulled={routerPulled}
                active={view === 'room'}
                night={night}
                ceilingLight={ceilingLight}
              />
              <Player
                active={view === 'room' && !onToilet && !bathFading}
                rest={view === 'bed' || lying ? 'bed' : seated ? 'seat' : null}
                looking={looking}
              />
              {/* 개발 모드의 "엔진 보기" 패널에서 끼임을 재현하는 보이지 않는 벽(#289) */}
              {import.meta.env.DEV && <DevCage />}
              {/* Player 뒤에 둔다(변기에 앉은 눈 자리가 Player보다 늦게 정해져야 한다) */}
              <BathroomTrip />
              <LaptopView seated={view === 'laptop'} />
              <LaptopDisplay visible={view === 'laptop'} />
              <Picker
                enabled={(view === 'room' || view === 'seat') && !carrying && !onToilet && !paused}
                ignore={ignore}
                named={NAMED}
                usable={usable}
                revision={moved}
                onAim={aimAt}
                onPick={pick}
              />
              <RoomSounds />
              <WebcamWatch />
              <Loaded onLoad={handleLoaded} />
            </Physics>
          </Suspense>
        </KeyboardControls>
        {/* 개발 모드에서만 FPS·CPU·GPU 표시 (프로덕션 번들에서는 제거됨) */}
        {import.meta.env.DEV && <StatsGl className="dev-stats" />}
      </Canvas>
      <StoryLayer
        phoneKeyLabel={PHONE_KEY.label}
        pickKeyLabel={PICK_KEY.label}
        crouchKeyLabel={CROUCH_KEY.label}
        loading={!loaded}
      />
      {view === 'cables' && (
        <Suspense fallback={null}>
          <CableGame onExit={closeView} />
        </Suspense>
      )}
      {view === 'mosquito' && (
        <Suspense fallback={null}>
          <MosquitoHunt onExit={closeView} />
        </Suspense>
      )}
      {import.meta.env.DEV && view === 'laptop' && <LaptopScreenPicker />}
      {StoryInspector && (
        <Suspense fallback={null}>
          <StoryInspector />
        </Suspense>
      )}
    </div>
  )
}
