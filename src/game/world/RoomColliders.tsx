import { useGLTF } from '@react-three/drei'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { useLayoutEffect, useMemo } from 'react'
import { Quaternion, Vector3, type Mesh } from 'three'
import { CHAIR_COLLIDER, CHAIR_OUT } from './anchors'
import { ROOM_URL } from './assets'

type Vec3 = [number, number, number]

interface Box {
  name: string
  position: Vec3
  quaternion: [number, number, number, number]
  /** 가운데에서 각 면까지의 거리(m) */
  half: Vec3
}

/**
 * room.glb의 col_* 상자를 물리 충돌체로 만든다. 벽, 바닥, 천장, 가구가 모두 여기서 나온다.
 * 상자의 회전도 그대로 옮기므로 비스듬히 놓인 가구도 모양대로 막힌다.
 */
export function RoomColliders({ chairOut = false }: { chairOut?: boolean }) {
  const { scene } = useGLTF(ROOM_URL)

  const boxes = useMemo(() => {
    const list: Box[] = []
    const position = new Vector3()
    const quaternion = new Quaternion()
    const scale = new Vector3()
    scene.updateWorldMatrix(true, true)
    scene.traverse((child) => {
      const mesh = child as Mesh
      if (!mesh.isMesh || !mesh.name.startsWith('col_')) return
      mesh.geometry.computeBoundingBox()
      const bounds = mesh.geometry.boundingBox!
      mesh.matrixWorld.decompose(position, quaternion, scale)
      const size = bounds.getSize(new Vector3()).multiply(scale)
      list.push({
        name: mesh.name,
        position: bounds.getCenter(new Vector3()).applyMatrix4(mesh.matrixWorld).toArray(),
        quaternion: quaternion.toArray() as Box['quaternion'],
        half: [Math.abs(size.x) / 2, Math.abs(size.y) / 2, Math.abs(size.z) / 2],
      })
    })
    return list
  }, [scene])

  // 고르는 판정(InteractionRay)은 이 원본 장면으로 하므로, 빼 둔 의자는 여기서도 옮겨 둔다
  useLayoutEffect(() => {
    const chair = scene.getObjectByName('chair')
    if (!chair) return
    const home = (chair.userData.home ??= chair.position.toArray()) as Vec3
    chair.position.set(...home)
    if (chairOut) chair.position.add(new Vector3(...CHAIR_OUT))
    chair.updateWorldMatrix(true, true)
  }, [scene, chairOut])

  return (
    <RigidBody type="fixed" colliders={false}>
      {boxes.map((box) => {
        // 빼 둔 의자는 충돌 상자도 같이 옮긴다. 자리가 바뀌면 새로 만들게 key를 바꾼다
        const moved = chairOut && box.name === CHAIR_COLLIDER
        const position: Vec3 = moved
          ? [
              box.position[0] + CHAIR_OUT[0],
              box.position[1] + CHAIR_OUT[1],
              box.position[2] + CHAIR_OUT[2],
            ]
          : box.position
        return (
          <CuboidCollider
            key={moved ? `${box.name}_out` : box.name}
            args={box.half}
            position={position}
            quaternion={box.quaternion}
          />
        )
      })}
    </RigidBody>
  )
}
