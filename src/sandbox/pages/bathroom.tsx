import { KeyboardControls, useGLTF } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Physics } from '@react-three/rapier'
import { Suspense, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { keyboardMap, PHONE_KEY, PICK_KEY } from '@/game/input/controls'
import { InteractionRay } from '@/game/interaction/InteractionRay'
import { Player } from '@/game/player/Player'
import { Bathroom } from '@/game/world/Bathroom'
import { BathroomColliders, BathroomTrip } from '@/game/world/BathroomTrip'
import {
  BATHROOM_NAMED,
  BATHROOM_PICKS,
  BATHROOM_URL,
  pickBathroom,
  type BathroomPick,
} from '@/game/world/bathroomParts'
import { Room } from '@/game/world/Room'
import { RoomColliders } from '@/game/world/RoomColliders'
import { FADE_MS, useBathroomStore } from '@/stores/bathroomStore'
import { useGameStore } from '@/stores/gameStore'
import { useMonologueStore } from '@/stores/monologueStore'
import { Monologue } from '@/ui/screens/common/Monologue'
import { PhoneView } from '@/ui/screens/phone/PhoneView'

/** 거울을 살펴볼 때의 혼잣말 */
const MIRROR_LINE = '김이 서려서 아무것도 안 보인다.'

/** 고를 물건을 가리킬 때 화면 아래에 보일 말 */
function labelOf(id: BathroomPick, s: ReturnType<typeof useBathroomStore.getState>) {
  const labels: Record<BathroomPick, string> = {
    bathroom_door: '화장실 들어가기',
    interact_bath_door: '방으로 나가기',
    interact_toilet: '변기에 앉기',
    interact_toilet_flush: '변기 물 내리기',
    interact_shower: s.shower ? '샤워기 끄기' : '샤워기 켜기',
    interact_washbasin: s.tap ? '세면대 물 끄기' : '세면대 물 켜기',
    bath_light_switch: s.light ? '화장실 불 끄기' : '화장실 불 켜기',
    mirror_fog: '거울 보기',
  }
  return labels[id]
}

function pick(id: string) {
  if (!pickBathroom(id)) return
  if (id === 'mirror_fog') useMonologueStore.getState().say(MIRROR_LINE)
}

/** 변기에 앉아 있을 때의 키. 휴대폰 키로 휴대폰을 보고, Esc로 휴대폰을 내려놓거나 일어난다 */
function useSeatKeys() {
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.repeat || !useBathroomStore.getState().seated) return
      const { view, openView, closeView } = useGameStore.getState()
      if (view === 'phone') {
        if (e.code === 'Escape') closeView()
        return
      }
      if (e.code === PHONE_KEY.code) openView('phone')
      else if (e.code === 'Escape') useBathroomStore.getState().sit(false)
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])
}

/** 화장실 물건만 고르게 한다. 방의 물건(노트북, 침대 등)은 본편에서 확인한다. 앉아 있는 동안은 고르지 않는다 */
function Picker({ enabled, onAim }: { enabled: boolean; onAim: (id: string | null) => void }) {
  const { scene } = useGLTF(BATHROOM_URL)
  const extra = useMemo(() => [scene], [scene])
  return (
    <InteractionRay
      enabled={enabled}
      named={BATHROOM_NAMED}
      usable={BATHROOM_PICKS}
      extra={extra}
      onAim={onAim}
      onPick={pick}
    />
  )
}

/**
 * 화장실 드나들기. 현관에서 시작해 방을 걸어 다니다가 화장실 문을 누르면 화면이 어두워졌다가 화장실 안으로 옮겨진다.
 * 안쪽 문을 누르면 방으로 나온다. 방 쪽 불 스위치, 변기, 샤워기, 세면대, 거울을 가까이 가서 클릭하거나 고르기 키(E)로 누른다.
 * 변기 아래쪽을 누르면 앉고, 위쪽 물탱크를 누르면 물을 내린다. 앉은 채로 Q로 휴대폰을 보고, Esc로 일어난다.
 * 본편(방)에는 아직 붙이지 않았다.
 */
export default function BathroomPage() {
  const [aim, setAim] = useState<string | null>(null)
  const state = useBathroomStore()
  const line = useMonologueStore((s) => s.queue[0] ?? null)
  const next = useMonologueStore((s) => s.next)
  const phone = useGameStore((s) => s.view === 'phone')
  const openView = useGameStore((s) => s.openView)
  useSeatKeys()

  return (
    <main style={{ position: 'fixed', inset: 0, background: '#0b0d12' }}>
      {/* flat: 구운 조명 색이 톤 매핑으로 바뀌지 않게 한다(본편과 같다) */}
      <Canvas flat camera={{ fov: 70, near: 0.05 }}>
        <color attach="background" args={['#b9c2c9']} />
        <KeyboardControls map={keyboardMap}>
          <Suspense fallback={null}>
            <Physics>
              <Room />
              <RoomColliders />
              <Bathroom />
              <BathroomColliders />
              {/* 변기에 앉으면 걷지 않고 둘러보기만 한다. 휴대폰을 보는 동안은 둘러보지 않는다 */}
              <Player active={!state.fading && !state.seated} rest={null} looking={!phone} />
              <BathroomTrip />
              <Picker enabled={!state.seated} onAim={setAim} />
            </Physics>
          </Suspense>
        </KeyboardControls>
      </Canvas>

      {/* 드나들 때 화면을 잠깐 어둡게 가린다 */}
      <div style={{ ...curtain, opacity: state.fading ? 1 : 0 }} />

      {phone && (
        <div style={phoneLayer}>
          <PhoneView />
        </div>
      )}

      <Monologue line={line} onDone={next} place={phone ? 'top' : 'bottom'} />

      {state.seated && !phone && (
        <div style={seatBar}>
          <button type="button" style={button} onClick={() => openView('phone')}>
            <kbd style={key}>{PHONE_KEY.label}</kbd> 휴대폰 보기
          </button>
          <button type="button" style={button} onClick={() => state.sit(false)}>
            <kbd style={key}>Esc</kbd> 일어나기
          </button>
        </div>
      )}

      {aim && !state.seated && (
        <p style={prompt}>
          <kbd style={key}>{PICK_KEY.label}</kbd> {labelOf(aim as BathroomPick, state)}
        </p>
      )}

      <div style={bar}>
        <button type="button" style={button} onClick={() => state.goInside(!state.inside)}>
          {state.inside ? '방으로 나가기' : '화장실 들어가기'}
        </button>
        <button type="button" style={state.light ? on : button} onClick={state.toggleLight}>
          불 {state.light ? '끄기' : '켜기'}
        </button>
        <button type="button" style={button} onClick={state.flush}>
          변기 물 내리기
        </button>
        <button type="button" style={state.shower ? on : button} onClick={state.toggleShower}>
          샤워기 {state.shower ? '끄기' : '켜기'}
        </button>
        <button type="button" style={state.tap ? on : button} onClick={state.toggleTap}>
          세면대 물 {state.tap ? '끄기' : '켜기'}
        </button>
      </div>
      <p style={hint}>
        W·S 걷기 · A·D 돌기 · 커서 쪽으로 둘러보기 · 가까이 가서 클릭이나 {PICK_KEY.label}로 누르기
        · 화장실 문은 처음 선 자리의 왼쪽 벽
      </p>
    </main>
  )
}

// shortcut: 테스트 페이지 전용 화면이라 토큰 대신 숫자로 둔다
const curtain: CSSProperties = {
  position: 'absolute',
  inset: 0,
  background: '#000',
  pointerEvents: 'none',
  transition: `opacity ${FADE_MS}ms ease`,
}
const bar: CSSProperties = {
  position: 'absolute',
  top: 16,
  right: 16,
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'flex-end',
  gap: 8,
}
const button: CSSProperties = {
  padding: '6px 12px',
  border: '1px solid rgb(255 255 255 / 0.15)',
  borderRadius: 8,
  background: 'rgb(11 13 18 / 0.75)',
  color: '#e8eaf0',
  font: '13px system-ui, sans-serif',
  cursor: 'pointer',
}
const on: CSSProperties = { ...button, background: '#e8eaf0', color: '#0b0d12' }
const phoneLayer: CSSProperties = { position: 'absolute', inset: 0 }
const seatBar: CSSProperties = {
  position: 'absolute',
  left: '50%',
  bottom: 56,
  transform: 'translateX(-50%)',
  display: 'flex',
  gap: 8,
}
const hint: CSSProperties = {
  position: 'absolute',
  left: 16,
  bottom: 16,
  margin: 0,
  color: 'rgb(232 234 240 / 0.8)',
  font: '12px system-ui, sans-serif',
  textShadow: '0 1px 2px rgb(0 0 0 / 0.6)',
}
const prompt: CSSProperties = {
  position: 'absolute',
  left: '50%',
  bottom: 56,
  transform: 'translateX(-50%)',
  margin: 0,
  padding: '6px 12px',
  borderRadius: 8,
  background: 'rgb(11 13 18 / 0.7)',
  color: '#e8eaf0',
  font: '14px system-ui, sans-serif',
}
const key: CSSProperties = {
  display: 'inline-block',
  minWidth: 20,
  padding: '0 6px',
  marginRight: 4,
  border: '1px solid rgb(255 255 255 / 0.3)',
  borderRadius: 4,
  textAlign: 'center',
}
