import { SAMPLE_APPLICATIONS } from '@/ui/screens/laptop/jobSiteSample'
import type { Mail } from './WorkMailbox'

// shortcut: 대본 데이터(src/data/days)가 v1-2로 채워지기 전까지 쓰는 임시 값. 채워지면 그쪽에서 넘긴다.
// 본문은 대본 v1-2 문구 그대로다. 제목, 보낸 주소, 불합격 메일의 문구는 대본에 없어 지어냈다.

/** 불합격 메일 제목. company는 보낸 회사 이름이다 */
const REJECTION_SUBJECTS: readonly ((company: string) => string)[] = [
  () => '서류 전형 결과 안내',
  (company) => `[${company}] 서류 전형 결과 안내드립니다`,
  () => '지원 결과 안내',
  (company) => `${company} 채용 전형 결과`,
  () => '서류 심사 결과를 알려 드립니다',
]

/**
 * 불합격 메일 본문. 회사마다 말은 조금씩 다르지만 전부 같은 얘기다(#232).
 * 첫 두 문장은 1일차 혼잣말이 그대로 인용한다(src/data/days/day1.ts)
 */
const REJECTION_BODIES: readonly ((company: string) => string)[] = [
  () => '귀하의 뛰어난 역량에도 불구하고 이번 채용에서는 모시지 못하게 되었습니다.',
  () => '아쉽게도 이번에는 함께하지 못하게 되었습니다. 지원해 주셔서 진심으로 감사드립니다.',
  (company) =>
    `${company}에 관심을 가지고 지원해 주셔서 감사합니다. 신중히 검토했으나 이번 전형에서는 좋은 소식을 전하지 못하게 되었습니다.`,
  () => '서류 전형 결과, 안타깝게도 다음 단계로 모시지 못하게 되었음을 알려 드립니다.',
  () => '지원자가 많아 부득이하게 모든 분을 모실 수 없었습니다. 이번에는 아쉬운 소식을 전합니다.',
  () =>
    '귀하의 경험과 역량은 충분히 인상적이었으나, 이번 포지션과는 방향이 맞지 않아 함께하기 어렵게 되었습니다.',
  () =>
    '보내 주신 서류를 꼼꼼히 살펴보았습니다. 다만 이번 채용에서는 다른 지원자와 함께하기로 결정했습니다.',
  () => '이번 채용은 마감되었으며, 아쉽게도 귀하를 모시지 못하게 되었습니다.',
]

/** 본문 뒤에 붙는 맺음말 */
const REJECTION_CLOSINGS: readonly string[] = [
  '다음 기회에 다시 뵙기를 바랍니다.',
  '귀하의 앞날에 좋은 일이 가득하길 바랍니다.',
  '인재풀에 등록해 두고, 맞는 자리가 생기면 먼저 연락드리겠습니다.',
  '앞으로의 길을 응원하겠습니다.',
]

/**
 * index번째 메일에 쓸 문구 번호. 순서대로 돌리면 규칙이 보여서, 정해진 수로 흩어 고르고 바로 앞 메일과 같으면 다음 것을 쓴다.
 * 늘 같은 결과가 나와야 해서(저장, 테스트) 무작위 수는 쓰지 않는다
 */
function spread(index: number, salt: number, count: number, before: number | undefined): number {
  // 정수 해시(섞기). 곱한 뒤 윗자리를 아랫자리로 내려 섞어야 나머지가 고르게 나온다
  let h = Math.imul(index + 1, 0x9e3779b1) ^ salt
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  h ^= h >>> 13
  const at = (h >>> 0) % count
  return at === before ? (at + 1) % count : at
}

/** 1일차 장면 2: 불합격 메일 53통. 취업 사이트 지원 현황의 서류 탈락 53건과 회사, 순서가 같다 */
export const REJECTION_MAILS: readonly Mail[] = SAMPLE_APPLICATIONS.reduce<{
  mails: Mail[]
  last?: [number, number, number]
}>(
  ({ mails, last }, application, index) => {
    const subject = spread(index, 11, REJECTION_SUBJECTS.length, last?.[0])
    const body = spread(index, 23, REJECTION_BODIES.length, last?.[1])
    const closing = spread(index, 37, REJECTION_CLOSINGS.length, last?.[2])
    const { company } = application
    mails.push({
      id: `reject_${index + 1}`,
      from: company,
      subject: REJECTION_SUBJECTS[subject](company),
      time: application.appliedAt,
      body: `${REJECTION_BODIES[body](company)} ${REJECTION_CLOSINGS[closing]}`,
    })
    return { mails, last: [subject, body, closing] }
  },
  { mails: [] },
).mails

/** 불합격 메일 사이에 섞여 있는 광고 메일. 회사와 상품은 모두 지어낸 것이다. 줄거리와 상관없다 */
const AD_MAILS: readonly Omit<Mail, 'id' | 'time'>[] = [
  {
    from: '오늘한끼',
    subject: '(광고) 첫 주문 5,000원 할인 쿠폰이 도착했어요',
    body: '혼자 먹는 저녁도 든든하게. 오늘 밤 12시까지 쓸 수 있는 쿠폰을 넣어 드렸어요.',
  },
  {
    from: '합격스쿨',
    subject: '(광고) 자기소개서 첨삭 패키지 40% 특가',
    body: '서류에서 자꾸 떨어진다면? 현직자가 하루 만에 고쳐 드립니다. 이번 주까지만 이 가격.',
  },
  {
    from: '늘봄카드',
    subject: '(광고) {name} 님께만 드리는 연회비 면제 혜택',
    body: '지금 신청하면 첫해 연회비가 0원. 심사 결과에 따라 발급이 제한될 수 있습니다.',
  },
  {
    from: '방구하기',
    subject: '(광고) 이번 주 새로 올라온 원룸 모아 보기',
    body: '보증금 500, 월세 40부터. 관심 지역에 새 매물 12건이 올라왔어요.',
  },
  {
    from: '데일리핏',
    subject: '(광고) 홈트레이닝 30일 무료 체험',
    body: '집에서 하루 15분. 결제 정보 없이 바로 시작해 보세요.',
  },
  {
    from: '커리어온',
    subject: '(광고) 취업 준비생 온라인 박람회 사전 등록',
    body: '120개 기업이 참여합니다. 사전 등록하면 모의 면접 이용권을 드려요.',
  },
  {
    from: '책한권',
    subject: '(광고) 이달의 전자책 무제한, 첫 달 100원',
    body: '면접 대비 도서부터 소설까지. 언제든 해지할 수 있어요.',
  },
  {
    from: '모아통신',
    subject: '(광고) 요금제 바꾸고 매달 8,000원 아끼세요',
    body: '쓰던 번호 그대로, 약정 없이. 데이터 15GB 요금제를 확인해 보세요.',
  },
  {
    from: '디자인클래스',
    subject: '(광고) 포트폴리오 완성반 마감 임박',
    body: '4주 만에 포트폴리오 한 권. 남은 자리 3석.',
  },
  {
    from: '오늘한끼',
    subject: '(광고) 장바구니에 담아 둔 상품이 기다리고 있어요',
    body: '컵밥 6개 묶음이 곧 품절돼요. 지금 주문하면 내일 새벽에 도착합니다.',
  },
]

/** 불합격 메일 몇 통마다 광고 메일이 하나 끼는지 */
const AD_EVERY = 5

/**
 * 1일차 아침에 받은편지함에 이미 쌓여 있는 메일. 불합격 메일 53통 사이에 광고 메일이 섞여 있다.
 * 광고 메일의 받은 날은 바로 위 불합격 메일과 같게 해서 날짜 순서가 어긋나지 않는다
 */
export const OLD_MAILS: readonly Mail[] = REJECTION_MAILS.flatMap((mail, index) => {
  const ad = AD_MAILS[Math.floor(index / AD_EVERY)]
  // 다섯 통 묶음의 셋째 자리 뒤에 넣는다. 맨 위나 맨 아래에 광고가 오지 않는다
  return ad && index % AD_EVERY === 2
    ? [mail, { ...ad, id: `ad_${Math.floor(index / AD_EVERY) + 1}`, time: mail.time }]
    : [mail]
})

const HR = { from: '모레온 인사팀', address: 'recruit@moraeon.example' }

/** 1일차 장면 4·6: 도착하는 순서대로 */
export const DAY1_MAILS: readonly Mail[] = [
  {
    ...HR,
    id: 'm_pass',
    subject: '서류 전형 결과 안내',
    time: '10:12',
    body: '{name} 님, 서류 전형에 합격하셨습니다. 보내 주신 포트폴리오를 인상 깊게 보았습니다.',
  },
  {
    ...HR,
    id: 'm_app',
    subject: '화상 면접 안내',
    time: '10:15',
    body: "보안을 위해 면접은 전용 '보안 화상면접 앱'으로만 진행합니다. 설치 후 접속해 주세요.",
    action: { id: 'btn_install_interview_app', label: '면접 앱 설치하기' },
  },
  {
    ...HR,
    id: 'm_final',
    subject: '최종 합격 안내',
    time: '13:30',
    body: "{name} 님, 최종 합격을 축하드립니다. 저희는 전원 재택이라 업무는 전용 프로그램 '모레온 워크'로 진행합니다. 아래 버튼으로 업무 환경을 설치해 주세요. 설치하면 필요한 설정이 자동으로 끝납니다.",
    action: { id: 'btn_install_work_app', label: '업무 환경 설치하기' },
  },
]

// shortcut: 임시 주소. 원격 관리 프로그램 관리자 계정 화면(#55)과 같은 값이어야 하므로 확정되면 한곳에서 가져온다.
export const INVITE_SENDER_ADDRESS = 'admin@seum-partners.example'

/** 5일차 장면 2: 취임식 초대 */
export const DAY5_MAILS: readonly Mail[] = [
  {
    id: 'm_d5_invite',
    from: '세움파트너스 운영지원',
    address: INVITE_SENDER_ADDRESS,
    subject: '대표이사 취임식 안내',
    time: '09:10',
    body: '{name} 님, 그동안의 성과를 인정받아 대표이사로 모시게 되었습니다. 오전 10시, 화상으로 취임식을 진행합니다.',
  },
]
