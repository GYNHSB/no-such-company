import { OrbitControls } from '@react-three/drei'
import { Canvas, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useState, type CSSProperties } from 'react'
import { Vector3 } from 'three'
import { Bathroom } from '@/game/world/Bathroom'
import type { BathroomPick } from '@/game/world/bathroomParts'
import { Room } from '@/game/world/Room'
import { useBathroomStore } from '@/stores/bathroomStore'
import { useMonologueStore } from '@/stores/monologueStore'
import { Monologue } from '@/ui/screens/common/Monologue'

/**
 * 시점. 좌표는 게임(three.js) 좌표다. Blender의 (x, y, z)는 여기서 (x, z, -y)가 된다.
 * look은 바라보는 곳. 그 바로 앞을 중심으로 돌려서 제자리에서 둘러보는 느낌을 낸다.
 */
const VIEWS = {
  door: { label: '문 앞', eye: [2.3, 1.5, -1.05], look: [3.5, 0.9, -0.5] },
  sink: { label: '세면대', eye: [2.75, 1.5, -0.9], look: [3.75, 1.25, 0] },
  shower: { label: '샤워', eye: [3.1, 1.6, -1.0], look: [2.5, 1.1, 0.35] },
  // 위에서 볼 때는 눈을 과녁보다 조금 남쪽(+z)에 두어 북쪽(현관)이 화면 위로 오게 한다
  top: { label: '위에서 (방과 함께)', eye: [1.2, 7, 0.5], look: [1.2, 0, 0.45] },
} as const
type ViewName = keyof typeof VIEWS

/** 거울을 살펴볼 때의 혼잣말 */
const MIRROR_LINE = '김이 서려서 아무것도 안 보인다.'

/** 시점을 바꾸면 카메라와 둘러보는 중심을 옮긴다 */
function Rig({ view }: { view: ViewName }) {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as { target: Vector3; update: () => void } | null
  useEffect(() => {
    const { eye, look } = VIEWS[view]
    camera.position.fromArray(eye)
    const target =
      view === 'top'
        ? new Vector3().fromArray(look)
        : new Vector3().fromArray(eye).lerp(new Vector3().fromArray(look), 0.25)
    controls?.target.copy(target)
    camera.lookAt(new Vector3().fromArray(look))
    controls?.update()
  }, [view, camera, controls])
  return null
}

/**
 * 화장실 미리 보기. 본편(방)에는 아직 붙이지 않았다. 방 동쪽 벽의 화장실 문 뒤에 놓이는 자리 그대로 보여 준다.
 * 변기, 샤워기, 세면대를 누르거나 아래 단추로 물을 켜고 끈다. 드래그하면 둘러보고, 휠로 앞뒤로 움직인다.
 */
export default function BathroomPage() {
  const [view, setView] = useState<ViewName>('door')
  const shower = useBathroomStore((s) => s.shower)
  const tap = useBathroomStore((s) => s.tap)
  const light = useBathroomStore((s) => s.light)
  const line = useMonologueStore((s) => s.queue[0] ?? null)
  const next = useMonologueStore((s) => s.next)
  const bath = useBathroomStore.getState

  const pick = (name: BathroomPick) => {
    if (name === 'mirror_fog') useMonologueStore.getState().say(MIRROR_LINE)
  }

  return (
    <main style={{ position: 'fixed', inset: 0, background: '#0b0d12' }}>
      <Canvas flat camera={{ fov: 70, near: 0.02 }}>
        <Suspense fallback={null}>
          {/* 위에서 볼 때만 방을 함께 그려 화장실이 붙는 자리를 확인한다 */}
          {view === 'top' && <Room />}
          <Bathroom onPick={pick} />
        </Suspense>
        <OrbitControls
          makeDefault
          enablePan={false}
          rotateSpeed={-0.35}
          minDistance={0.05}
          maxDistance={view === 'top' ? 9 : 1.4}
        />
        <Rig view={view} />
      </Canvas>

      <Monologue line={line} onDone={next} />

      <div style={bar}>
        {(Object.keys(VIEWS) as ViewName[]).map((v) => (
          <button key={v} type="button" style={v === view ? on : button} onClick={() => setView(v)}>
            {VIEWS[v].label}
          </button>
        ))}
        <span style={{ width: 12 }} />
        <button type="button" style={button} onClick={() => bath().flush()}>
          변기 물 내리기
        </button>
        <button type="button" style={shower ? on : button} onClick={() => bath().toggleShower()}>
          샤워기 {shower ? '끄기' : '켜기'}
        </button>
        <button type="button" style={tap ? on : button} onClick={() => bath().toggleTap()}>
          세면대 물 {tap ? '끄기' : '켜기'}
        </button>
        <button type="button" style={light ? on : button} onClick={() => bath().toggleLight()}>
          불 {light ? '끄기' : '켜기'}
        </button>
        <button type="button" style={button} onClick={() => pick('mirror_fog')}>
          거울 보기
        </button>
      </div>
      <p style={hint}>변기·샤워기·세면대·거울을 눌러도 돼요 · 드래그로 둘러보기 · 휠로 앞뒤</p>
    </main>
  )
}

// shortcut: 테스트 페이지 전용 단추라 토큰 대신 숫자로 둔다
const bar: CSSProperties = {
  position: 'absolute',
  top: 16,
  left: 16,
  right: 16,
  display: 'flex',
  flexWrap: 'wrap',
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
const hint: CSSProperties = {
  position: 'absolute',
  left: 16,
  bottom: 16,
  margin: 0,
  color: 'rgb(232 234 240 / 0.7)',
  font: '12px system-ui, sans-serif',
}
