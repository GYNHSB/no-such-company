import type { EndingId } from '@/data/types'

/**
 * 엔딩 4종의 글(초안). 대본 v1-2에 엔딩 글이 없어서, 대본과 엔딩 판정(src/engine/ending.ts)에 맞춰 새로 썼다.
 * 대본 담당이 고치면 이 파일만 바꾸면 된다. {name}은 플레이어 이름으로 바뀐다.
 * shortcut: 대본 자료(src/data)에 엔딩 칸이 생기면 그쪽으로 옮긴다.
 */
export const ENDINGS: Record<
  EndingId,
  {
    /** 결과 카드에 크게 찍히는 결말 이름 */
    title: string
    /** 결과 카드 도장 글자 */
    stamp: string
    /** 엔딩 장면에서 한 줄씩 나오는 글 */
    lines: string[]
  }
> = {
  safe: {
    title: '휴, 위험했다',
    stamp: '신고 완료',
    lines: [
      '서명은 하지 않았다.',
      '증거는 내 손에 있었고, 나는 신고했다.',
      '세움파트너스의 대표 자리는 비어 있다.',
      '다음 날 아침, 메일함에는 불합격 메일이 한 통 더 와 있었다.',
      '이번에는 조금 안심이 됐다.',
    ],
  },
  escaped: {
    title: '끝내 잡지 못한 범죄조직',
    stamp: '수사 중',
    lines: [
      '신고는 했다.',
      '하지만 노트북 속 증거는 원격으로 모두 지워졌다.',
      '팀장의 계정도, 모레온도 하룻밤 사이에 사라졌다.',
      '나는 피해자로 남았다.',
      '그 사람은 지금도 어딘가에서 "남들이 안 보는 걸 보시더라고요"라고 말하고 있을 것이다.',
    ],
  },
  scapegoat: {
    title: '서류 위의 주범',
    stamp: '누명',
    lines: [
      '서류 위의 대표는 {name}이다.',
      '계좌도, 회사도, 안내문 속 이름도 전부 나다.',
      '진짜 운영자는 흔적 없이 사라졌다.',
      '내일 오후 두 시, 나는 경찰서에 혼자 간다.',
    ],
  },
  accomplice: {
    title: '공범',
    stamp: '공범',
    // 첫 줄은 어떻게 공범이 됐는지에 따라 causeLine이 넣는다
    lines: [
      '얼굴도, 목소리도, 이름도 내가 건넸다.',
      '"저희 서로 믿어야죠."',
      '6년 만에 들어간 회사에서, 나는 그들의 일부가 되었다.',
    ],
  },
}

/** 엔딩이 갈린 까닭을 고르는 데 쓰는 기록 */
export interface EndingCause {
  /** 5일차 취임 승낙서에 서명했다 */
  signed: boolean
  /** 5일차 취임식에서 승낙문을 읽었다 */
  readOath: boolean
  /** 경계심이 100이 되어 팀장이 잠적했다 */
  vanished: boolean
  reported: boolean
}

/**
 * 엔딩 장면의 첫 줄. 같은 엔딩이라도 어떻게 거기에 닿았는지에 따라 다르다(판정 순서는 src/engine/ending.ts).
 * 갈림길이 하나뿐인 엔딩은 null이고, 그때는 lines만 나온다. 새로 쓴 글이라 작가 확인이 필요하다.
 */
export function causeLine(ending: EndingId, cause: EndingCause): string | null {
  if (ending === 'accomplice') {
    if (cause.signed) return '내 손으로 서명했다.'
    if (cause.readOath) return '카메라를 보고, 내 입으로 승낙문을 읽었다.'
    return '달라는 것은 전부 보냈다.'
  }
  if (ending === 'scapegoat') {
    if (cause.vanished) return '너무 많이 물었다. 팀장이 먼저 눈치챘다.'
    if (!cause.reported) return '나는 신고하지 않았다.'
    return '신고는 했다. 하지만 증거를 하나로 엮지 못했다.'
  }
  return null
}

/** 결과 카드의 "까닭" 칸. 엔딩 장면을 건너뛰어도 왜 이렇게 끝났는지 카드에 남는다 */
export function reasonOf(ending: EndingId, cause: EndingCause): string {
  if (ending === 'safe') return '넘기지 않았고, 증거를 엮어 신고했다.'
  if (ending === 'escaped') return '신고했지만 노트북이 원격으로 지워졌다.'
  return causeLine(ending, cause) ?? ''
}

/**
 * 결과 카드 아래 "실제로 이런 일이 생기면" 안내.
 * shortcut: 번호는 널리 알려진 대표 번호만 넣었다. 배포 전에 팀이 공식 출처로 한 번 더 확인한다.
 */
export const HELP_LINES = [
  '업무를 이유로 신분증, 통장 사본, 얼굴 영상을 먼저 요구하는 회사는 의심해 보세요.',
  '명의가 도용된 것 같다면 경찰(112)이나 금융감독원(1332)에 바로 알리세요.',
]
