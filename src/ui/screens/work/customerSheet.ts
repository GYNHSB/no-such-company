import type { Message } from '@/data/types'
import { earlierNames, type CustomerKind } from './customerList'

/**
 * 고객 명단 시트(#242)의 데이터와 규칙. 화면은 WorkCustomerSheet가 그린다.
 * 오늘 명단의 고객을 "고객 원장" 탭과 대조해 신규와 기존을 나누고, 신규 고객은 담당자를 플레이어 이름으로 올린다.
 * 날마다 원장의 담당자 칸에 플레이어 이름이 늘어나서, 4일차 항의 문자("세움파트너스 대표 {name} 씨 맞죠?")로 이어진다.
 */

/** 고객 원장의 한 줄 */
export interface LedgerRow {
  name: string
  /** 가운데 번호를 가린 연락처 */
  phone: string
  /** 가입 상품 */
  product: string
  /** 담당자. 플레이어가 올린 고객이면 플레이어 이름이다 */
  manager: string
}

type CustomerInfo = Pick<LedgerRow, 'phone' | 'product'>

// shortcut: 원장의 고객, 연락처, 상품은 대본에 없어 임시로 정한 값이다. 대본에 들어가면 그 값을 받는다
/** 입사하기 전부터 원장에 있던 고객. 담당자는 팀장이다 */
export const LEDGER_BEFORE: readonly LedgerRow[] = [
  { name: '공지환', phone: '010-****-4417', product: '세움 안심채권형', manager: '김아영' },
  { name: '서윤아', phone: '010-****-0952', product: '세움 안심채권형', manager: '김아영' },
]

/** 명단에 오르는 고객의 연락처와 가입 상품. 상품 이름은 1일차에 검수한 안내문("원금 100% 보장, 매월 8%")에서 온다 */
const CUSTOMERS: Readonly<Record<string, CustomerInfo>> = {
  황보미진: { phone: '010-****-2381', product: '원금보장 월 8% 확정형' },
  도경석: { phone: '010-****-7720', product: '원금보장 월 8% 확정형' },
  변하늘: { phone: '010-****-1846', product: '세움 안심채권형' },
  마동현: { phone: '010-****-5093', product: '원금보장 월 8% 확정형' },
}

export const infoOf = (name: string): CustomerInfo =>
  CUSTOMERS[name] ?? { phone: '-', product: '-' }

/**
 * 이 명단 메시지를 받은 때의 고객 원장. 앞선 날 명단의 신규 고객은 플레이어가 담당자로 올린 것으로 친다
 * (대본이 업무를 마친 것으로 치고 넘어가기 때문이다).
 */
export function ledgerAt(
  messages: readonly Message[],
  id: string,
  playerName: string,
): LedgerRow[] {
  const known = new Set(LEDGER_BEFORE.map((row) => row.name))
  const added = [...new Set(earlierNames(messages, id))].filter((name) => !known.has(name))
  return [
    ...LEDGER_BEFORE,
    ...added.map((name) => ({ name, ...infoOf(name), manager: playerName })),
  ]
}

/** 원장에 있으면 기존, 없으면 신규 */
export const kindIn = (ledger: readonly LedgerRow[], name: string): CustomerKind =>
  ledger.some((row) => row.name === name) ? 'known' : 'new'
