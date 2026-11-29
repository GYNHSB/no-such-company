/** 화장실 모델과 미리 구운 조명. 원본은 assets-src/bathroom/bathroom.blend, 출처는 assets-src/CREDITS.md에 있다 */
export const BATHROOM_URL = `${import.meta.env.BASE_URL}models/bathroom.glb`
export const BATHROOM_LIGHTMAP_URL = `${import.meta.env.BASE_URL}models/bathroom_lightmap.png`

/** 누르면 할 일이 있는 물건(bathroom.glb의 이름). 거울은 김이 서려 살펴보기만 한다 */
export const BATHROOM_PICKS = [
  'interact_toilet',
  'interact_shower',
  'interact_washbasin',
  'mirror_fog',
] as const
export type BathroomPick = (typeof BATHROOM_PICKS)[number]
