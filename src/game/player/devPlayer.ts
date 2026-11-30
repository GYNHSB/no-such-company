import type { EcctrlHandle } from 'ecctrl'
import { create } from 'zustand'

// 개발 모드의 "엔진 보기" 패널이 끼임과 바닥 빠짐을 재현하는 데 쓰는 것(#289). 배포판에서는 쓰지 않는다.

/**
 * Player가 적어 두는 몸(ecctrl). 패널이 몸을 옮겨 볼 때 쓴다.
 * 개발 모드에서만 적고, 배포판에서는 늘 비어 있다. 스토어 상태가 아니라서 바뀌어도 화면이 다시 그려지지 않는다
 */
export const devBody: { current: EcctrlHandle | null } = { current: null }

/**
 * 몸을 가둬 둔 자리(x, z). null이면 가두지 않았다. 패널이 정하고 DevCage가 그 자리에 벽을 세운다.
 * 배포판에서는 아무도 쓰지 않으므로 빌드가 지우도록 PURE 표시를 붙인다(붙이지 않으면 만드는 코드가 남는다)
 */
export const useDevCage = /* @__PURE__ */ create<{ at: [number, number] | null }>(() => ({
  at: null,
}))
