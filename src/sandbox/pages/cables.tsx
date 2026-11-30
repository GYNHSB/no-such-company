import { lazy, Suspense, useState } from 'react'
import { PLUG_IDS } from '@/data/plugs'
import { cableGame } from '@/minigames/cables'
import { useGameStore } from '@/stores/gameStore'

const CableGame = lazy(cableGame.load)

/** 전선 정리 미니게임만 방 없이 여는 페이지. "처음으로"는 얽힌 처음 상태로 되돌린다 */
export default function CablesPage() {
  const [round, setRound] = useState(0)
  const [left, setLeft] = useState<string | null>(null)
  const night = useGameStore((s) => s.night)

  const reset = () => {
    useGameStore.setState({
      cables: null,
      stripSpot: null,
      cableTies: [],
      propSpots: {},
      unplugged: [],
      plugSockets: Object.fromEntries(PLUG_IDS.map((id, i) => [id, i])),
    })
    setLeft(null)
    setRound((n) => n + 1)
  }

  return (
    <>
      {left === null && (
        <Suspense fallback={null}>
          <CableGame
            key={round}
            onExit={({ cleared }) => setLeft(cleared ? '다 풀고 나왔어요' : '덜 풀고 나왔어요')}
          />
        </Suspense>
      )}
      {/* 미니게임이 화면을 다 덮으므로 그 위에 올린다 */}
      <p
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          zIndex: 20,
          margin: 0,
          display: 'flex',
          gap: 8,
        }}
      >
        <button type="button" onClick={reset}>
          처음으로
        </button>
        <button type="button" onClick={() => useGameStore.getState().setNight(!night)}>
          {night ? '낮으로' : '밤으로'}
        </button>
        {left && (
          <button type="button" onClick={() => setLeft(null)}>
            {left} · 다시 열기
          </button>
        )}
      </p>
    </>
  )
}
