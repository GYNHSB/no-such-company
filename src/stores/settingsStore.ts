import { create } from 'zustand'

/** 설정을 적어 두는 브라우저 저장소의 이름. 진행 저장(saveGame.ts의 SAVE_KEY)과 따로 둔다 */
export const SETTINGS_KEY = 'sign-game:settings'

interface Settings {
  /** 소리를 껐는지. 효과음과 영상 소리를 모두 끈다(#218) */
  muted: boolean
}

interface SettingsState extends Settings {
  setMuted: (muted: boolean) => void
}

/** 브라우저 저장소. 테스트(node)처럼 없거나 막혀 있으면 null */
function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function load(): Settings {
  try {
    const saved = JSON.parse(storage()?.getItem(SETTINGS_KEY) ?? '{}') as Partial<Settings>
    return { muted: saved.muted === true }
  } catch {
    return { muted: false }
  }
}

function keep(settings: Settings) {
  try {
    storage()?.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // 저장소가 막혀 있으면 이번 방문 동안만 기억한다
  }
}

/**
 * 플레이어의 설정. 진행이 아니라 이 브라우저의 취향이라, 새 게임을 하거나 이어하기를 해도 그대로다.
 * 진행 저장(saveGame.ts)에 넣지 않고 따로 적는다
 */
export const useSettingsStore = create<SettingsState>()((set) => ({
  ...load(),
  setMuted: (muted) => {
    set({ muted })
    keep({ muted })
  },
}))
