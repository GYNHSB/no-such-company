import { useBathroomStore } from '@/stores/bathroomStore'

/** 화장실 모델과 미리 구운 조명. 원본은 assets-src/bathroom/bathroom.blend, 출처는 assets-src/CREDITS.md에 있다 */
export const BATHROOM_URL = `${import.meta.env.BASE_URL}models/bathroom.glb`
export const BATHROOM_LIGHTMAP_URL = `${import.meta.env.BASE_URL}models/bathroom_lightmap.png`

/**
 * 누르면 할 일이 있는 물건. bathroom_door는 room.glb의 화장실 문(누르면 화장실로 들어간다),
 * 나머지는 bathroom.glb의 이름이다(interact_bath_door를 누르면 방으로 나간다). 거울은 김이 서려 살펴보기만 한다
 */
export const BATHROOM_PICKS = [
  'bathroom_door',
  'interact_toilet',
  'interact_toilet_flush',
  'interact_shower',
  'interact_washbasin',
  'interact_bath_door',
  'bath_light_switch',
  'mirror_fog',
] as const
export type BathroomPick = (typeof BATHROOM_PICKS)[number]

/** 이름이 interact_*가 아니어도 누를 수 있는 물건(InteractionRay의 named에 넘긴다) */
export const BATHROOM_NAMED: readonly string[] = BATHROOM_PICKS.filter(
  (name) => !name.startsWith('interact_'),
)

const ACTIONS: Partial<Record<BathroomPick, () => void>> = {
  bathroom_door: () => useBathroomStore.getState().goInside(true),
  interact_bath_door: () => useBathroomStore.getState().goInside(false),
  // 아래쪽 변기를 누르면 앉고, 위쪽 물탱크(물 내리는 단추)를 누르면 물을 내린다
  interact_toilet: () => useBathroomStore.getState().sit(true),
  interact_toilet_flush: () => useBathroomStore.getState().flush(),
  interact_shower: () => useBathroomStore.getState().toggleShower(),
  interact_washbasin: () => useBathroomStore.getState().toggleTap(),
  bath_light_switch: () => useBathroomStore.getState().toggleLight(),
}

/** 화장실 물건을 골랐을 때 할 일(드나들기, 변기에 앉기, 물, 불). 화장실 물건이 아니면 false */
export function pickBathroom(name: string): boolean {
  if (!(BATHROOM_PICKS as readonly string[]).includes(name)) return false
  ACTIONS[name as BathroomPick]?.()
  return true
}
