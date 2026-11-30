import { useKeyboardControls } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import type { EcctrlHandle, MovementInput } from 'ecctrl'
import { useEffect, useRef, type RefObject } from 'react'
import { Euler } from 'three'
import { keyboardMap, type GameAction } from './controls'

interface PlayerInputProps {
  target: RefObject<EcctrlHandle | null>
  /** false면 키를 누르고 있어도 멈춘다(노트북이나 휴대폰을 보는 동안). */
  active: boolean
  /** 좌우 키로 고개를 돌릴 수 있는지. 걷지 못해도 의자에 앉아 있으면 돌릴 수 있다. 주지 않으면 active를 따른다. */
  turning?: boolean
}

/** A, D로 몸을 돌리는 빠르기(라디안/초). 한 바퀴에 3초쯤 걸린다 */
const TURN_SPEED = 2.1

// 매 프레임 새로 만들지 않도록 재사용한다
const euler = new Euler(0, 0, 0, 'YXZ')

/** 걷기와 몸 돌리기에 쓰는 키 전부(KeyboardEvent.code) */
const MOVE_KEYS = keyboardMap.flatMap((entry) => entry.keys)

/**
 * 눌려 있던 걷기와 몸 돌리기 키를 모두 뗀 것으로 친다(#287).
 * 키를 누른 채 창이 포커스를 잃으면(다른 창을 누르거나 Alt+Tab, Cmd+Tab) 키를 뗀 신호가 오지 않아서,
 * drei의 KeyboardControls는 계속 눌린 것으로 알고 캐릭터가 제자리에서 돌거나 계속 걷는다.
 * KeyboardControls는 밖에서 상태를 바꾸는 길이 없어서, 키마다 뗀 신호(keyup)를 직접 보낸다
 */
function releaseMoveKeys() {
  for (const code of MOVE_KEYS) window.dispatchEvent(new KeyboardEvent('keyup', { code }))
}

/**
 * 키보드 입력을 매 프레임 캐릭터 컨트롤러에 전달한다. 앞뒤 키는 걷고, 좌우 키는 몸을 돌린다.
 * 걷는 방향은 보는 방향을 따르므로, 몸을 돌리면 화면도 같이 돌고 그쪽으로 걷게 된다.
 * 성능 규칙: useFrame 안에서는 setState를 쓰지 않고, 스토어는 getState()로 읽기만 한다.
 */
export function PlayerInput({ target, active, turning = active }: PlayerInputProps) {
  const [, getKeys] = useKeyboardControls<GameAction>()
  // 매 프레임 새 객체를 만들지 않도록 재사용한다.
  const movement = useRef<MovementInput>({})

  // 창이 포커스를 잃거나 탭이 가려지면 눌린 키를 모두 뗀 것으로 친다(#287). 돌아와서 다시 누르면 그대로 움직인다
  useEffect(() => {
    const hide = () => {
      if (document.visibilityState === 'hidden') releaseMoveKeys()
    }
    window.addEventListener('blur', releaseMoveKeys)
    document.addEventListener('visibilitychange', hide)
    return () => {
      window.removeEventListener('blur', releaseMoveKeys)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [])

  useFrame(({ camera }, delta) => {
    const player = target.current
    if (!player) return

    const keys = getKeys()
    const m = movement.current
    m.forward = active && keys.forward
    m.backward = active && keys.backward
    // 좌우 키는 옆으로 걷지 않고 몸을 돌린다
    m.leftward = false
    m.rightward = false
    const turn = (keys.leftward ? 1 : 0) - (keys.rightward ? 1 : 0)
    if (turning && turn !== 0) {
      euler.setFromQuaternion(camera.quaternion)
      euler.y += turn * TURN_SPEED * Math.min(delta, 0.1)
      camera.quaternion.setFromEuler(euler)
    }

    player.setMovement(m)
  })

  return null
}
