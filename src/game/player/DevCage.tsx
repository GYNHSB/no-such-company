import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { useEffect } from 'react'
import { useGameStore } from '@/stores/gameStore'
import { useDevCage } from './devPlayer'

/** 몸 가운데에서 가두는 벽의 안쪽 면까지(m). 몸 반지름(0.18)보다 조금 커서 몸이 벽에 박히지 않는다 */
const INNER = 0.21
/** 벽 두께의 절반(m) */
const HALF_THICK = 0.05
/** 벽 높이의 절반(m). 바닥(0m)에서 천장(2.4m)까지 막는다 */
const HALF_HEIGHT = 1.2

/**
 * 개발 모드에서 끼임을 재현하는 보이지 않는 벽(#289). 가둔 자리를 네 벽으로 둘러싸서 걸어 나가지 못하게 한다.
 * 방의 가구와 겹쳐 놓으면 물리 엔진이 대부분 몸을 밀어내서, 실제 가구로는 늘 끼이게 만들 수 없다.
 * 설정 창의 "시작 자리로 돌아가기"를 누르면 벽이 사라진다. Physics 안에 두고, 개발 모드에서만 그린다
 */
export function DevCage() {
  const at = useDevCage((s) => s.at)

  useEffect(
    () =>
      useGameStore.subscribe((state, prev) => {
        if (state.backToStart !== prev.backToStart) useDevCage.setState({ at: null })
      }),
    [],
  )

  if (!at) return null
  const [x, z] = at
  const offset = INNER + HALF_THICK
  const span = offset + HALF_THICK
  return (
    // 자리가 바뀌면 새로 만든다
    <RigidBody key={`${x},${z}`} type="fixed" colliders={false}>
      <CuboidCollider
        args={[HALF_THICK, HALF_HEIGHT, span]}
        position={[x + offset, HALF_HEIGHT, z]}
      />
      <CuboidCollider
        args={[HALF_THICK, HALF_HEIGHT, span]}
        position={[x - offset, HALF_HEIGHT, z]}
      />
      <CuboidCollider
        args={[span, HALF_HEIGHT, HALF_THICK]}
        position={[x, HALF_HEIGHT, z + offset]}
      />
      <CuboidCollider
        args={[span, HALF_HEIGHT, HALF_THICK]}
        position={[x, HALF_HEIGHT, z - offset]}
      />
    </RigidBody>
  )
}
