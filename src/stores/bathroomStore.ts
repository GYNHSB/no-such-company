import { create } from 'zustand'

/** 화장실 물. 샤워기와 세면대는 켜고 끄고, 변기는 내린 순간만 적는다(소리와 물 도는 모습이 이 시각부터 흐른다) */
interface BathroomState {
  shower: boolean
  tap: boolean
  /** 마지막으로 변기 물을 내린 시각(performance.now(), ms). 0이면 아직 없음 */
  flushAt: number
  /** 화장실 천장등 */
  light: boolean
  toggleShower: () => void
  toggleTap: () => void
  flush: () => void
  toggleLight: () => void
}

export const useBathroomStore = create<BathroomState>()((set) => ({
  shower: false,
  tap: false,
  flushAt: 0,
  light: true,
  toggleShower: () => set((s) => ({ shower: !s.shower })),
  toggleTap: () => set((s) => ({ tap: !s.tap })),
  flush: () => set({ flushAt: performance.now() }),
  toggleLight: () => set((s) => ({ light: !s.light })),
}))
