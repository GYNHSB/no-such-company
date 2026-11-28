// 우편물의 겉봉. 메시지 양식(Message)에 겉봉을 적을 칸이 없어서, 우편 메시지(channel: 'post')의 id로 짝지어 따로 둔다.
// 겉봉이 있는 우편물은 집어 들면 겉봉부터 보이고, "열어 보기"를 눌러야 속 서류가 보인다. 없으면 바로 서류가 보인다.
// 보낸 곳과 주소는 팀원의 화면 견본(src/sandbox/pages/hyeopseong.tsx)에서 가져온 가상 이름이다.

export interface MailEnvelope {
  /** 보낸 곳 */
  from: string
  /** 받는 곳 주소. 플레이어의 원룸 주소이고, 서류에 적힌 회사 주소와 같다 */
  address: string
  /** 13자리 등기번호. 있으면 "등기" 표시와 바코드가 붙는다 */
  trackingNo?: string
}

/** 주인공의 원룸 주소. 2일차 등기 우편의 본점 주소와 같아서 "주소가 여기다"라는 혼잣말이 나온다 */
export const ROOM_ADDRESS = '서울특별시 은하구 솔빛로14길 23, 302호'

/** 우편 메시지 id → 겉봉 */
export const ENVELOPES: Record<string, MailEnvelope> = {
  'd2-post-registry': {
    from: '한빛지방법원 등기국',
    address: ROOM_ADDRESS,
    trackingNo: '1873204561729',
  },
  'd5-post-summons': {
    from: '경찰서 수사과',
    address: ROOM_ADDRESS,
    trackingNo: '1873209930415',
  },
}
