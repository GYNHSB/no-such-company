import { RECORD, gaveAll } from '@/data/days/given'
import type { EndingId } from '@/data/types'

/** 엔딩 판정에 쓰는 기록 */
export interface EndingInput {
  signedInauguration: boolean // 5일차 취임 서류 서명
  gaveNewInfo: boolean // 승낙에 필요한 것을 다 넘김: 요청 세 가지에 모두 응했거나, 취임식에서 승낙문을 읽음
  vanished: boolean // 경계심 100으로 잠적
  reported: boolean // 신고함
  allSentencesSolved: boolean
  laptopWiped: boolean // 원격 초기화를 못 막음
}

/** 판정 순서: 공범 → 서류 위의 주범 → 잡히지 않은 사람 → 휴 위험했다 */
export function decideEnding(s: EndingInput): EndingId {
  if (s.signedInauguration || s.gaveNewInfo) return 'accomplice'
  if (s.vanished || !s.reported || !s.allSentencesSolved) return 'scapegoat'
  if (s.laptopWiped) return 'escaped'
  return 'safe'
}

/**
 * 엔진에 쌓인 기록에서 엔딩 판정에 넣을 값을 뽑는다.
 * flags는 엔딩용 기록, solved는 맞춘 빈칸 문장 id, sentenceIds는 첫날부터 그날까지 열린 빈칸 문장 id 전부다.
 * 요청 세 가지(전자 서명, 음성 녹음, 영상 재촬영)는 모두 넘겼을 때만 공범이다. 일부만 넘긴 것은 공범이 아니다(대본 v1-3)
 */
export function endingInput(
  flags: Record<string, boolean>,
  solved: readonly string[],
  sentenceIds: readonly string[],
): EndingInput {
  return {
    signedInauguration: flags[RECORD.signed] === true,
    gaveNewInfo: gaveAll(flags) || flags[RECORD.readOath] === true,
    vanished: flags[RECORD.vanished] === true,
    reported: flags[RECORD.reported] === true,
    allSentencesSolved: sentenceIds.every((id) => solved.includes(id)),
    laptopWiped: flags[RECORD.wiped] === true,
  }
}
