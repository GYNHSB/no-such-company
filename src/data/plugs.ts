// 책상 옆 멀티탭에 꽂힌 플러그. 방(src/game/world/powerStrip.ts)이 이 차례대로 그리고, 5일차 대본이 이 이름으로 기다린다.
// 여섯 개 모두 언제든 뽑고 꽂을 수 있다(뽑은 것은 gameStore의 unplugged, 꽂힌 구멍은 plugSockets).
// 전선 정리 미니게임(src/minigames/cables)에서는 다른 구멍으로 옮겨 꽂을 수 있다. 5일차에 노트북이 지워질 때 공유기 것을 뽑으면 대본이 초기화를 멈춘다.
// 멀티탭에서 벽으로 가는 선은 책상 밑 콘센트에 꽂혀 있고 뽑을 수 없다.
// 선이 얽혀 있어서 어느 플러그가 어느 기기 것인지는 선을 따라가 봐야 안다. 화면에는 이름표를 붙이지 않는다.

/** 멀티탭에 꽂힌 차례(창 쪽에서 베란다 쪽으로)와, 잘못 뽑았을 때 혼잣말에 나올 기기 이름 */
export const PLUGS = {
  dryer: '헤어 드라이어',
  lamp: '스탠드',
  router: '공유기',
  fan: '선풍기',
  phone: '휴대폰 충전기',
  laptop: '노트북 충전기',
} as const

export type PlugId = keyof typeof PLUGS

export const PLUG_IDS = Object.keys(PLUGS) as PlugId[]

/** 방에서 그 플러그를 골랐다는 신호이자, 방에 놓인 플러그 물체의 이름 */
export const plugObject = (id: PlugId) => `interact_plug_${id}`

/** 집어서 옮길 수 있는 물건(props.glb의 물체 이름)과 화면에 보일 이름. 놓이는 자리는 src/game/world/powerStrip.ts에 있다 */
export const PROP_LABELS = { prop_fan: '선풍기', prop_dryer: '헤어 드라이어' } as const
export type PropName = keyof typeof PROP_LABELS
export const PROP_NAMES = Object.keys(PROP_LABELS) as PropName[]

/** 멀티탭 앞에 얽혀 있는 전선 뭉치. 쭈그려 앉아 의자를 빼고 누르면 전선 정리 미니게임이 열린다 */
export const CABLES = 'interact_cables'

/** 물건을 든 채로 가리키는 곳의 이름. 커서 옆 글을 정할 때 쓴다. put: 내려놓을 수 있는 곳, far: 전선이 닿지 않는 곳 */
export const CARRY_AIM = { put: 'carry_put', far: 'carry_far' } as const
