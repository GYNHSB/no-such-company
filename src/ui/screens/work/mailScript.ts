import { SAMPLE_APPLICATIONS } from '@/ui/screens/laptop/jobSiteSample'
import type { Mail } from './WorkMailbox'

// shortcut: 대본 데이터(src/data/days)가 v1-2로 채워지기 전까지 쓰는 임시 값. 채워지면 그쪽에서 넘긴다.
// 본문은 대본 v1-2 문구 그대로다. 제목, 보낸 주소, 불합격 메일의 뒷문장은 대본에 없어 지어냈다.

/** 대본: 쉰세 통이 전부 이 문장으로 시작한다 */
export const REJECTION_OPENING = '귀하의 뛰어난 역량에도 불구하고'

/** 1일차 장면 2: 불합격 메일 53통. 취업 사이트 지원 현황의 서류 탈락 53건과 회사, 순서가 같다 */
export const REJECTION_MAILS: readonly Mail[] = SAMPLE_APPLICATIONS.map((application, index) => ({
  id: `reject_${index + 1}`,
  from: application.company,
  subject: '서류 전형 결과 안내',
  time: application.appliedAt,
  body: `${REJECTION_OPENING} 이번 채용에서는 모시지 못하게 되었습니다.`,
}))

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
