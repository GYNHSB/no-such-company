import type { MiniGameModule } from '../contract'

/**
 * 전선 정리 미니게임. 방의 멀티탭 앞에서 연다(gameStore의 view가 'cables').
 * 3D지만 계약의 주석과 달리 방을 내리지 않는다: 방의 캔버스는 멈추기만 하고 그 위에 이 게임의 캔버스가 뜬다.
 * 방을 내리면 플레이어가 서 있던 자리가 사라져서다
 */
export const cableGame: MiniGameModule = {
  id: 'cables',
  dimension: '3d',
  load: () => import('./CableGame'),
}
