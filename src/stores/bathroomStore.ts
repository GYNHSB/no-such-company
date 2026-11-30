import { create } from 'zustand'

/** 화면이 어두워지는 데 걸리는 시간(ms). 다 어두워지면 자리를 옮기고 다시 밝힌다 */
export const FADE_MS = 350

/** 화장실 물과 불, 그리고 플레이어가 화장실 안에 있는지. 변기는 내린 순간만 적는다(소리와 물 도는 모습이 이 시각부터 흐른다) */
interface BathroomState {
  shower: boolean
  tap: boolean
  /** 마지막으로 변기 물을 내린 시각(performance.now(), ms). 0이면 아직 없음 */
  flushAt: number
  /** 화장실 천장등 */
  light: boolean
  /** 플레이어가 화장실 안에 있는지. 바뀌면 BathroomTrip이 그 자리로 옮긴다 */
  inside: boolean
  /** 자리를 옮기는 동안 화면을 어둡게 가린다 */
  fading: boolean
  /** 변기에 앉아 있는지. 바뀌면 BathroomTrip이 눈을 변기 자리로 옮긴다 */
  seated: boolean
  toggleShower: () => void
  toggleTap: () => void
  flush: () => void
  toggleLight: () => void
  sit: (seated: boolean) => void
  /** 화면을 어둡게 했다가 화장실 안(true)이나 방(false)으로 옮긴다 */
  goInside: (inside: boolean) => void
}

export const useBathroomStore = create<BathroomState>()((set, get) => ({
  shower: false,
  tap: false,
  flushAt: 0,
  light: true,
  inside: false,
  fading: false,
  seated: false,
  toggleShower: () => set((s) => ({ shower: !s.shower })),
  toggleTap: () => set((s) => ({ tap: !s.tap })),
  flush: () => set({ flushAt: performance.now() }),
  toggleLight: () => set((s) => ({ light: !s.light })),
  sit: (seated) => set({ seated }),
  goInside: (inside) => {
    if (get().fading || get().inside === inside) return
    set({ fading: true, seated: false })
    window.setTimeout(() => {
      set({ inside })
      window.setTimeout(() => set({ fading: false }), 80)
    }, FADE_MS)
  },
}))
