import { useGLTF } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { CuboidCollider, RigidBody, useRapier } from '@react-three/rapier'
import { useEffect, useMemo } from 'react'
import { Euler, Quaternion, Vector3, type Mesh } from 'three'
import { useBathroomStore } from '@/stores/bathroomStore'
import { BATHROOM_URL } from './bathroomParts'

/**
 * 옮겨 갈 자리(three 좌표, 발밑)와 바라볼 방향(y축 회전, 라디안).
 * 화장실: 문 안쪽에 서서 동쪽(변기와 세면대)을 본다(bathroom.glb의 spawn_bathroom과 같은 자리).
 * 방: 화장실 문 앞에 서서 서쪽(방 안쪽)을 본다.
 */
const SPOT = {
  bathroom: { x: 2.45, z: -1.04, yaw: -Math.PI / 2 },
  room: { x: 1.5, z: -1.04, yaw: Math.PI / 2 },
}
/** 변기에 앉은 눈. 변기 시트(bathroom.glb의 seat) 바로 위, 앉은 눈높이(anchors의 SEAT_EYE와 같은 1.15m)에서 문 쪽(서쪽)을 본다 */
const TOILET_EYE = { x: 3.42, y: 1.15, z: -1.05, yaw: Math.PI / 2 }
/** 몸(캡슐) 가운데의 높이. Player의 CENTER(뜨는 높이 0.2 + 반지름 0.18 + 원통 절반 0.4)와 같다 */
const BODY_Y = 0.78

const euler = new Euler(0, 0, 0, 'YXZ')

/** bathroom.glb의 col_* 상자를 충돌체로 만든다. 방의 것은 RoomColliders가 만든다 */
export function BathroomColliders() {
  const { scene } = useGLTF(BATHROOM_URL)

  const boxes = useMemo(() => {
    const position = new Vector3()
    const quaternion = new Quaternion()
    const scale = new Vector3()
    const list: { name: string; center: Vector3; half: Vector3 }[] = []
    scene.updateWorldMatrix(true, true)
    scene.traverse((child) => {
      const mesh = child as Mesh
      if (!mesh.isMesh || !mesh.name.startsWith('col_')) return
      mesh.geometry.computeBoundingBox()
      const bounds = mesh.geometry.boundingBox!
      mesh.matrixWorld.decompose(position, quaternion, scale)
      list.push({
        name: mesh.name,
        center: bounds.getCenter(new Vector3()).applyMatrix4(mesh.matrixWorld),
        // 화장실 상자는 모두 돌리지 않은 상자다
        half: bounds.getSize(new Vector3()).multiply(scale).multiplyScalar(0.5),
      })
    })
    return list
  }, [scene])

  return (
    <RigidBody type="fixed" colliders={false}>
      {boxes.map((b) => (
        <CuboidCollider key={b.name} args={b.half.toArray()} position={b.center.toArray()} />
      ))}
    </RigidBody>
  )
}

/**
 * 화장실을 드나든다. bathroomStore의 inside가 바뀌면 플레이어를 화장실 안이나 문 앞 방으로 옮기고 그쪽을 보게 한다.
 * seated가 켜지면 눈을 변기 위로 옮긴다(그동안 Player는 active=false로 둔다).
 * 문을 열고 걸어 들어가지 않는다(방 벽에 구멍이 없다). 화면을 가리는 것은 bathroomStore의 fading을 보고 화면 쪽에서 한다.
 * Physics 안, Player 뒤에 둔다.
 */
export function BathroomTrip() {
  const { world } = useRapier()
  const camera = useThree((s) => s.camera)

  // 방에 처음 들어설 때(새 게임, 이어하기)는 언제나 방에 서 있다. 지난 판의 화장실 안·변기에 앉은 상태를 지운다
  useEffect(() => useBathroomStore.setState({ inside: false, seated: false, fading: false }), [])

  useEffect(
    () =>
      useBathroomStore.subscribe((state, prev) => {
        // 앉으면 문 쪽을 본다. 눈 자리는 아래 useFrame이 붙잡는다
        if (state.seated && !prev.seated) {
          euler.setFromQuaternion(camera.quaternion)
          euler.y = TOILET_EYE.yaw
          camera.quaternion.setFromEuler(euler)
        }
        if (state.inside === prev.inside) return
        const spot = state.inside ? SPOT.bathroom : SPOT.room
        // 움직이는 몸은 플레이어(ecctrl)뿐이다
        world.forEachRigidBody((body) => {
          if (!body.isDynamic()) return
          body.setTranslation({ x: spot.x, y: BODY_Y, z: spot.z }, true)
          body.setLinvel({ x: 0, y: 0, z: 0 }, true)
        })
        euler.setFromQuaternion(camera.quaternion)
        euler.y = spot.yaw
        camera.quaternion.setFromEuler(euler)
      }),
    [world, camera],
  )

  // 앉아 있는 동안 눈을 변기 위에 둔다. Player는 멈춰 있고(active=false), 일어나면 다시 몸의 눈으로 데려간다.
  // Player 뒤에 두면 같은 프레임에서 늦게 돌아서, Player가 멈추기 전의 한 프레임에도 이 자리가 이긴다
  // (priority를 주면 R3F가 자동 그리기를 멈추므로 순서로 맞춘다)
  useFrame(() => {
    if (useBathroomStore.getState().seated)
      camera.position.set(TOILET_EYE.x, TOILET_EYE.y, TOILET_EYE.z)
  })

  return null
}
