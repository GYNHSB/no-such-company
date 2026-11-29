/**
 * 팀장의 요청에 응해 넘긴 것을 적어 두는 기록의 이름(대본 v1-3의 "넘김 기록"). 대본에서는 flag 효과의 key로 쓴다.
 * 세 가지를 모두 넘기면 5일차에 취임식 없이 등기 우편이 오고 공범 엔딩으로 간다.
 * 하나라도 넘기지 않으면 5일차에 취임식이 열린다.
 */
export const GIVEN = {
  /** 3일차 전자 서명 등록 */
  signature: 'given:signature',
  /** 4일차 음성 녹음 */
  voice: 'given:voice',
  /** 4일차 영상 재촬영 */
  video: 'given:video',
} as const

/** 세 가지를 모두 넘겼는지 */
export const gaveAll = (flags: Record<string, boolean>): boolean =>
  Object.values(GIVEN).every((key) => flags[key] === true)
