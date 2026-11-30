import { type CSSProperties, useEffect, useState } from 'react'
import { PhoneNav } from '@/ui/kit/phone/PhoneNav'
import { PhoneScreen } from '@/ui/kit/phone/PhoneScreen'
import {
  drop,
  fallMs,
  type Game,
  hardDrop,
  move,
  newGame,
  rotate,
  shapeOf,
  withPiece,
} from './blocks'
import styles from './BlocksApp.module.css'

interface Props {
  /** 지금 시각 "20:14". 상태 표시줄에 쓴다 */
  time: string
  /** 왼쪽 위 "홈"이나 아래 막대를 눌렀을 때. 홈 화면으로 돌아간다 */
  onHome?: () => void
}

/** 키보드 조작. 키를 누르고 있으면 계속 움직인다 */
const KEYS: Record<string, (game: Game) => Game> = {
  ArrowLeft: (game) => move(game, -1),
  ArrowRight: (game) => move(game, 1),
  ArrowUp: rotate,
  ArrowDown: (game) => drop(game),
  Space: (game) => hardDrop(game),
}

/** 화면 아래 단추. 키보드와 같은 일을 한다 */
const BUTTONS = [
  { label: '왼쪽으로', glyph: '◀', key: 'ArrowLeft' },
  { label: '돌리기', glyph: '↻', key: 'ArrowUp' },
  { label: '오른쪽으로', glyph: '▶', key: 'ArrowRight' },
  { label: '한 칸 내리기', glyph: '▼', key: 'ArrowDown' },
  { label: '바닥까지 내리기', glyph: '⤓', key: 'Space' },
]

/**
 * 휴대폰 미니게임 「블럭쌓기」. 줄거리와 상관없는 놀이라 엔진에 알리지 않는다.
 * 휴대폰을 닫으면 판이 사라지고, 다시 열면 새 판으로 시작한다.
 */
export function BlocksApp({ time, onHome }: Props) {
  const [game, setGame] = useState(() => newGame())

  // 블럭이 저절로 내려온다. 줄을 지울수록 빨라진다
  useEffect(() => {
    if (game.over) return
    const id = setInterval(() => setGame((g) => drop(g)), fallMs(game.lines))
    return () => clearInterval(id)
  }, [game.over, game.lines])

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const act = KEYS[e.code]
      if (!act) return
      // 방향키와 스페이스가 화면을 굴리거나 눌린 단추를 다시 누르지 않게 막는다
      e.preventDefault()
      setGame(act)
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])

  const cells = withPiece(game.board, game.piece)
  const next = shapeOf(game.next)

  return (
    <PhoneScreen time={time} onHome={onHome}>
      <div className={styles.app}>
        <PhoneNav backLabel="홈" onBack={onHome}>
          <span className={styles.name}>블럭쌓기</span>
        </PhoneNav>

        <div className={styles.stats}>
          <p>
            <span className={styles.statLabel}>점수</span>
            <span className={styles.statValue}>{game.score.toLocaleString()}</span>
          </p>
          <p>
            <span className={styles.statLabel}>지운 줄</span>
            <span className={styles.statValue}>{game.lines.toLocaleString()}</span>
          </p>
          <div
            className={styles.next}
            aria-label="다음 블럭"
            style={{ '--size': next.length } as CSSProperties}
          >
            {next.flatMap((row, y) =>
              row.map((filled, x) => (
                <i
                  key={`${y}-${x}`}
                  className={styles.cell}
                  data-kind={filled ? game.next : undefined}
                />
              )),
            )}
          </div>
        </div>

        <div className={styles.board} role="img" aria-label={`블럭쌓기 판, 점수 ${game.score}`}>
          {cells.flatMap((row, y) =>
            row.map((kind, x) => (
              <i key={`${y}-${x}`} className={styles.cell} data-kind={kind ?? undefined} />
            )),
          )}
          {game.over && (
            <div className={styles.over}>
              <p className={styles.overTitle}>더 쌓을 자리가 없어요</p>
              <p className={styles.overScore}>점수 {game.score.toLocaleString()}</p>
              <button type="button" className={styles.again} onClick={() => setGame(newGame())}>
                다시 하기
              </button>
            </div>
          )}
        </div>

        <div className={styles.controls}>
          {BUTTONS.map((button) => (
            <button
              key={button.key}
              type="button"
              className={styles.control}
              aria-label={button.label}
              // 단추가 포커스를 가져가지 않게 한다. 그래야 스페이스가 단추를 다시 누르지 않는다
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setGame(KEYS[button.key])}
              disabled={game.over}
            >
              {button.glyph}
            </button>
          ))}
        </div>
      </div>
    </PhoneScreen>
  )
}
