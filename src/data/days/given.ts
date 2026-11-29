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

/** 엔딩을 가르는 그 밖의 기록의 이름. 대본에서는 flag 효과의 key로 쓰고, 엔진이 엔딩을 판정할 때 읽는다 */
export const RECORD = {
  /** 5일차 취임식에서 승낙서에 서명했다 */
  signed: 'signedInauguration',
  /** 5일차 취임식에서 승낙문을 카메라 보고 읽었다 */
  readOath: 'readOath',
  /** 경계심이 100이 되어 팀장이 잠적했다 */
  vanished: 'vanished',
  /** 신고했다 */
  reported: 'reported',
  /** 원격 초기화를 막지 못했다 */
  wiped: 'laptopWiped',
} as const
