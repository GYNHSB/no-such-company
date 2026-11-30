import { useEffect } from 'react'
import { useBathroomStore } from '@/stores/bathroomStore'
import { useGameStore } from '@/stores/gameStore'
import { isTextEntry } from '@/ui/screens/common/textEntry'
import { PHONE_KEY } from './controls'

/**
 * 보는 것을 바꾸는 키. 방에서는(서 있든 앉아 있든 침대에 누워 있든) 휴대폰 꺼내기 키로 집어 둔 휴대폰을 열고,
 * 노트북을 보는 중에도 연다(#248). 다만 노트북의 검색창이나 입력칸에 커서가 있으면 그 키는 글자로 들어가므로 열지 않는다.
 * 다른 것을 보는 중에는 Esc로 닫는다. 앉아서 보던 것을 닫으면 앉은 자리로, 그 밖에는 방으로 돌아온다.
 * 노트북을 보는 중에는 노트북 화면 밖(뒤에 보이는 방)을 클릭해도 Esc처럼 닫힌다.
 * 휴대폰의 뒤 배경을 클릭해 닫는 것은 휴대폰 화면(PhoneView)이 맡는다.
 */
export function useViewKeys() {
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.repeat) return
      const { view, hasPhone, openView, closeView } = useGameStore.getState()
      // 서 있거나 의자에 앉았거나 침대에 누운 채로, 또 노트북을 보다가도 휴대폰을 꺼낸다
      const around = view === 'room' || view === 'seat' || view === 'bed'
      const atLaptop = view === 'laptop' && !isTextEntry(e.target)
      if ((around || atLaptop) && hasPhone && e.code === PHONE_KEY.code) openView('phone')
      else if (view !== 'room' && e.code === 'Escape') closeView()
      // 화장실 변기에 앉아 방(화장실)을 보고 있으면 Esc로 일어난다
      else if (e.code === 'Escape' && useBathroomStore.getState().seated)
        useBathroomStore.getState().sit(false)
    }
    // 노트북 화면은 3D 화면 위에 따로 얹혀 있어서, 3D 화면이 클릭을 받았다면 노트북 화면 밖을 누른 것이다.
    // 노트북을 여는 그 클릭으로 바로 닫히지 않게, 누르기 시작할 때 이미 노트북을 보고 있었는지 적어 둔다.
    let downInLaptop = false
    const onCanvas = (e: Event) =>
      e.target instanceof HTMLCanvasElement && e.target.closest('.game-canvas') !== null
    const down = (e: PointerEvent) => {
      downInLaptop = onCanvas(e) && useGameStore.getState().view === 'laptop'
    }
    const click = (e: MouseEvent) => {
      const { view, closeView } = useGameStore.getState()
      if (downInLaptop && onCanvas(e) && view === 'laptop') closeView()
      downInLaptop = false
    }
    window.addEventListener('keydown', press)
    document.addEventListener('pointerdown', down)
    document.addEventListener('click', click)
    return () => {
      window.removeEventListener('keydown', press)
      document.removeEventListener('pointerdown', down)
      document.removeEventListener('click', click)
    }
  }, [])
}
