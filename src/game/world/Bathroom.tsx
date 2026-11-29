import { useGLTF, useTexture } from '@react-three/drei'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  Color,
  MeshBasicMaterial,
  Object3D,
  SRGBColorSpace,
  Vector3,
  type InstancedMesh,
  type Mesh,
  type MeshStandardMaterial,
} from 'three'
import { flushSound, startWater } from '@/game/audio/bathroomSounds'
import { nearness } from '@/game/audio/sound'
import { useBathroomStore } from '@/stores/bathroomStore'
import {
  BATHROOM_LIGHTMAP_URL,
  BATHROOM_PICKS,
  BATHROOM_URL,
  type BathroomPick,
} from './bathroomParts'

/** 천장등을 끄면 구운 빛에 곱하는 색(문틈으로 들어오는 방의 빛 정도) */
const LIGHT_OFF = new Color(0.07, 0.08, 0.11)
const NO_TINT = new Color(1, 1, 1)
const LAMP_OFF = new Color(0.35, 0.35, 0.35)

/** 샤워 물줄기 개수와 떨어지는 빠르기(m/초) */
const DROPS = 180
const DROP_SPEED = { min: 2.6, max: 3.6 }
/** 샤워기 헤드에서 물이 나오는 둥근 판의 반지름(m) */
const HEAD_RADIUS = 0.085
/** 세면대 물줄기 길이(m). 수도꼭지 끝에서 세면대 바닥까지 */
const TAP_FALL = 0.19
/** 변기 물이 도는 시간(초). 소리 길이와 같다 */
const FLUSH_SEC = 3

/**
 * 물줄기마다의 자리와 빠르기. 처음 한 번만 정한다.
 * y는 헤드에서 바닥까지 중 어디쯤인지(0~1), spread는 아래로 갈수록 퍼지는 정도
 */
const DROP_SEEDS = Array.from({ length: DROPS }, () => {
  const a = Math.random() * Math.PI * 2
  const r = Math.sqrt(Math.random()) * HEAD_RADIUS
  return {
    dx: Math.cos(a) * r,
    dz: Math.sin(a) * r,
    y: Math.random(),
    speed: DROP_SPEED.min + Math.random() * (DROP_SPEED.max - DROP_SPEED.min),
    spread: 1 + Math.random() * 0.6,
  }
})
const dummy = new Object3D()

/** object나 그 위 부모 중에서 누를 수 있는 물건의 이름 */
function pickOf(object: Object3D | null): BathroomPick | null {
  for (let o = object; o; o = o.parent) {
    if ((BATHROOM_PICKS as readonly string[]).includes(o.name)) return o.name as BathroomPick
  }
  return null
}

interface BathroomProps {
  /** 물건을 누르면 알린다. 물을 켜고 끄는 일은 이 컴포넌트가 스토어로 한다 */
  onPick?: (name: BathroomPick) => void
}

/**
 * 방 동쪽 벽의 화장실 문 뒤에 붙는 화장실. room.glb와 같은 좌표라 그 자리에 그대로 놓인다.
 * 방처럼 구운 조명을 입혀 그리고, 변기 물 내리기·샤워기·세면대 물을 스토어(bathroomStore)를 따라 보여 준다.
 * 거울은 김이 서린 그림이라 아무것도 비치지 않는다. Canvas 안에 둔다.
 */
export function Bathroom({ onPick }: BathroomProps) {
  const { scene } = useGLTF(BATHROOM_URL)
  const loaded = useTexture(BATHROOM_LIGHTMAP_URL)
  const light = useBathroomStore((s) => s.light)

  const room = useMemo(() => {
    const lightmap = loaded.clone()
    lightmap.flipY = false
    lightmap.colorSpace = SRGBColorSpace
    lightmap.channel = 1
    lightmap.needsUpdate = true
    const copy = scene.clone()
    copy.traverse((child) => {
      // col_*는 충돌 판정용 상자라 화면에는 그리지 않는다
      if (child.name.startsWith('col_')) child.visible = false
      const mesh = child as Mesh
      if (!mesh.isMesh) return
      const baked = mesh.material as MeshStandardMaterial
      const emissive = baked.emissive.getHex() !== 0
      // 방(Room)과 같이, 구운 값은 "빛"이라 계산 없는 재질에 색과 함께 입힌다
      const material = emissive
        ? new MeshBasicMaterial({ color: baked.emissive })
        : new MeshBasicMaterial({
            map: baked.map,
            color: baked.color,
            lightMap: mesh.geometry.attributes.uv1 ? lightmap : null,
            transparent: baked.transparent,
            opacity: baked.opacity,
            depthWrite: !baked.transparent,
          })
      material.userData.lamp = emissive
      material.userData.baseColor = material.color.clone()
      mesh.material = material
    })
    return copy
  }, [scene, loaded])

  // 물이 나오는 자리는 모델의 표시점(marker_*)에서 읽는다
  const marks = useMemo(() => {
    const at = (name: string) =>
      room.getObjectByName(name)?.getWorldPosition(new Vector3()) ?? new Vector3()
    return {
      head: at('marker_shower_head'),
      tap: at('marker_tap'),
      toilet: at('marker_toilet_water'),
    }
  }, [room])

  // 천장등을 끄면 어둡게 한다. 처음 색에서 매번 다시 곱한다
  useEffect(() => {
    room.traverse((child) => {
      const material = (child as Mesh).material as MeshBasicMaterial | undefined
      if (!material?.isMeshBasicMaterial || !material.userData.baseColor) return
      const tint = material.userData.lamp
        ? light
          ? NO_TINT
          : LAMP_OFF
        : light
          ? NO_TINT
          : LIGHT_OFF
      material.color.copy(material.userData.baseColor).multiply(tint)
    })
  }, [room, light])

  const click = (e: ThreeEvent<MouseEvent>) => {
    const name = pickOf(e.object)
    if (!name) return
    e.stopPropagation()
    const store = useBathroomStore.getState()
    if (name === 'interact_toilet') store.flush()
    if (name === 'interact_shower') store.toggleShower()
    if (name === 'interact_washbasin') store.toggleTap()
    onPick?.(name)
  }

  return (
    <>
      <primitive object={room} onClick={click} />
      <ShowerWater head={marks.head} />
      <TapWater tap={marks.tap} />
      <ToiletWater room={room} />
      <BathroomSounds head={marks.head} tap={marks.tap} toilet={marks.toilet} />
    </>
  )
}

/** 샤워기 헤드에서 떨어지는 가는 물줄기들. 켜져 있을 때만 보인다 */
function ShowerWater({ head }: { head: Vector3 }) {
  const ref = useRef<InstancedMesh>(null)
  const fall = useRef(DROP_SEEDS.map((d) => d.y))

  useFrame((_, delta) => {
    const mesh = ref.current
    if (!mesh) return
    const on = useBathroomStore.getState().shower
    mesh.visible = on
    if (!on) return
    const dt = Math.min(delta, 0.05)
    DROP_SEEDS.forEach((d, i) => {
      // fall: 헤드(0)에서 바닥(1)까지 내려온 정도
      let f = fall.current[i] + (d.speed * dt) / head.y
      if (f > 1) f -= 1
      fall.current[i] = f
      const widen = 1 + f * (d.spread - 1)
      dummy.position.set(head.x + d.dx * widen, head.y * (1 - f), head.z + d.dz * widen)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh
      ref={ref}
      args={[undefined, undefined, DROPS]}
      frustumCulled={false}
      visible={false}
    >
      <boxGeometry args={[0.004, 0.09, 0.004]} />
      <meshBasicMaterial color="#dcebf2" transparent opacity={0.5} depthWrite={false} />
    </instancedMesh>
  )
}

/** 세면대 수도꼭지에서 떨어지는 물줄기. 켜져 있을 때만 보이고 조금씩 흔들린다 */
function TapWater({ tap }: { tap: Vector3 }) {
  const ref = useRef<Mesh>(null)

  useFrame(({ clock }) => {
    const mesh = ref.current
    if (!mesh) return
    const on = useBathroomStore.getState().tap
    mesh.visible = on
    if (!on) return
    const wobble = 1 + 0.18 * Math.sin(clock.elapsedTime * 43)
    mesh.scale.set(wobble, 1, 2 - wobble)
  })

  return (
    <mesh ref={ref} position={[tap.x, tap.y - TAP_FALL / 2, tap.z]} visible={false}>
      <cylinderGeometry args={[0.005, 0.0065, TAP_FALL, 10]} />
      <meshBasicMaterial color="#e4f1f6" transparent opacity={0.6} depthWrite={false} />
    </mesh>
  )
}

/** 물을 내리면 변기 물(toilet_water)이 소용돌이치며 내려갔다가 다시 찬다 */
function ToiletWater({ room }: { room: Object3D }) {
  /** 처음 높이와 크기. 첫 프레임에 적어 둔다 */
  const base = useRef<{ y: number; x: number; z: number } | null>(null)

  useFrame((_, delta) => {
    const water = room.getObjectByName('toilet_water')
    if (!water) return
    base.current ??= { y: water.position.y, x: water.scale.x, z: water.scale.z }
    const b = base.current
    const { flushAt } = useBathroomStore.getState()
    const t = (performance.now() - flushAt) / 1000
    if (flushAt === 0 || t > FLUSH_SEC) {
      water.position.y = b.y
      water.scale.set(b.x, water.scale.y, b.z)
      return
    }
    water.rotation.y += delta * 9 * (1 - t / FLUSH_SEC)
    const sink = Math.sin(Math.PI * Math.min(1, t / (FLUSH_SEC * 0.7)))
    water.position.y = b.y - 0.03 * sink
    water.scale.set(b.x * (1 - 0.3 * sink), water.scale.y, b.z * (1 - 0.3 * sink))
  })

  return null
}

/** 화장실 물소리. 가까이 갈수록 커진다. 변기는 내린 순간에 한 번 */
function BathroomSounds({ head, tap, toilet }: { head: Vector3; tap: Vector3; toilet: Vector3 }) {
  const camera = useThree((state) => state.camera)
  const loops = useRef<{
    shower: ReturnType<typeof startWater>
    tap: ReturnType<typeof startWater>
  } | null>(null)

  // 효과 안에서 만들고 지운다. 개발 모드에서 효과가 두 번 돌아도 소리가 겹치지 않는다
  useEffect(() => {
    const started = { shower: startWater('shower'), tap: startWater('tap') }
    loops.current = started
    return () => {
      started.shower.stop()
      started.tap.stop()
      loops.current = null
    }
  }, [])

  useEffect(
    () =>
      useBathroomStore.subscribe((state, prev) => {
        if (state.flushAt !== prev.flushAt) {
          flushSound(nearness(camera.position.distanceTo(toilet), 1.5))
        }
      }),
    [camera, toilet],
  )

  useFrame(({ camera }) => {
    const l = loops.current
    if (!l) return
    const { shower, tap: tapOn } = useBathroomStore.getState()
    l.shower.level(shower ? nearness(camera.position.distanceTo(head), 1.5) : 0)
    l.tap.level(tapOn ? nearness(camera.position.distanceTo(tap), 1) : 0)
  })

  return null
}
