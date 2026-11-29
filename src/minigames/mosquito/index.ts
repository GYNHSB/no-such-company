import type { MiniGameModule } from '@/minigames/contract'

/** 모기 잡기(밤에 창문을 열면 시작). 방 화면 위에 겹치는 2D 미니게임이다 */
export const mosquitoHunt: MiniGameModule = {
  id: 'mosquito',
  dimension: '2d',
  load: () => import('./MosquitoHunt'),
}
