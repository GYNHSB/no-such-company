import type { DayInfo } from '@/data/types'

/** 화면 시간 표기 "3일차". 입사 주 차(week)는 화면에 쓰지 않고 휴대폰 날짜를 계산할 때만 쓴다(#231) */
export const dayLabel = ({ day }: Pick<DayInfo, 'day'>) => `${day}일차`
