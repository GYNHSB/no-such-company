import { INTERVIEW_TALK_SRC } from '@/ui/screens/laptop/videoScript'

/** 원룸 모델과 미리 구운 조명. 원본은 assets-src/room/room.blend, 출처는 assets-src/CREDITS.md에 있다. */
export const ROOM_URL = `${import.meta.env.BASE_URL}models/room.glb`
export const LIGHTMAP_URL = `${import.meta.env.BASE_URL}models/room_lightmap.png`
/** 책상 위 노트북. room.glb의 옛 노트북(interact_laptop) 대신 그린다. 출처는 assets-src/CREDITS.md에 있다. */
export const LAPTOP_URL = `${import.meta.env.BASE_URL}models/laptop.glb`
/** 바닥의 선풍기와 헤어 드라이어. 원본은 assets-src/props/props.blend, 출처는 assets-src/CREDITS.md에 있다. */
export const PROPS_URL = `${import.meta.env.BASE_URL}models/props.glb`
/** 전선 정리 미니게임의 무대와 구운 조명. 방의 멀티탭 둘레를 가져온 것이다. 원본은 assets-src/cables/cables.blend */
export const CABLES_URL = `${import.meta.env.BASE_URL}models/cables.glb`
export const CABLES_LIGHTMAP_URL = `${import.meta.env.BASE_URL}models/cables_lightmap.png`
/** 1일차 화상 면접 영상. talk은 면접 전체, listen은 대답을 기다리는 동안 돌리는 듣는 모습. 출처는 assets-src/CREDITS.md에 있다. */
export const INTERVIEW_VIDEO = {
  talk: INTERVIEW_TALK_SRC,
  listen: `${import.meta.env.BASE_URL}videos/interview_laptop_listen.mp4`,
}
