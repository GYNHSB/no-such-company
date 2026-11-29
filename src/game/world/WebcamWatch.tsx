import { useFrame } from '@react-three/fiber'
import { playerSpot, useGameStore } from '@/stores/gameStore'
import { inWebcamView } from './zones'

/**
 * 플레이어가 지금 켜진 노트북 웹캠에 보이는 곳에 있는지 살펴 playerSpot에 적는다. 그리는 것은 없다.
 * 매 프레임 바뀔 수 있는 값이라 스토어 상태가 아니라 ref처럼 직접 적는다(화면이 다시 그려지지 않는다).
 */
export function WebcamWatch() {
  useFrame(({ camera }) => {
    const { x, y, z } = camera.position
    playerSpot.watched = useGameStore.getState().webcamOn && inWebcamView([x, y, z])
  })
  return null
}
