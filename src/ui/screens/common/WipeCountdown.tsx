import { useEffect, useState } from 'react'
import styles from './WipeCountdown.module.css'

interface Props {
  /** 다 지워지는 시각(Date.now()와 같은 ms). 엔진이 지우기로 한 시각이다 */
  endsAt: number
  /** 처음부터 끝까지 걸리는 시간(ms) */
  durationMs: number
  /**
   * 게임이 멈춰 있는지(설정 창, #218). 멈춘 동안은 남은 시간을 그대로 두고, 다시 움직이면 뒤로 밀린 endsAt으로 다시 센다
   */
  paused?: boolean
}

/**
 * 원격 초기화가 진행되는 동안 화면 위 가운데에 늘 떠 있는 남은 시간. 방을 걷든 휴대폰을 보든 보인다.
 * 시간은 엔진의 타이머와 같은 시각으로 세고, 끝났는지는 엔진이 정한다(여기서는 보여 주기만 한다)
 */
export function WipeCountdown({ endsAt, durationMs, paused = false }: Props) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (paused) return
    const timer = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(timer)
  }, [paused])

  const left = Math.max(0, endsAt - now)
  return (
    <div className={styles.box} role="timer" aria-label="원격 초기화 남은 시간">
      <p className={styles.text}>
        <span>노트북이 지워지는 중</span>
        <span className={styles.seconds}>{Math.ceil(left / 1000)}초</span>
      </p>
      <div className={styles.track} aria-hidden="true">
        <div className={styles.fill} style={{ transform: `scaleX(${1 - left / durationMs})` }} />
      </div>
    </div>
  )
}
