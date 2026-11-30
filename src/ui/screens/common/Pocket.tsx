import { useEffect, useRef, type ReactNode } from 'react'
import styles from './Pocket.module.css'

export interface PocketItem {
  id: string
  /** 소리 내어 읽을 이름과 마우스를 올렸을 때 보이는 이름 ("휴대폰") */
  label: string
  /** 칸 오른쪽 아래 자판 모양으로 보여 줄 단축키 ("Q"). 지금 그 키가 먹히지 않으면 비워 둔다 */
  keyLabel?: string
  icon: ReactNode
  onOpen: () => void
  /** 칸 오른쪽 위에 빨간 점을 보인다(휴대폰이면 안 읽은 메시지가 있을 때) */
  badge?: boolean
  /** 이 값이 바뀌면 물건이 한 번 흔들린다(휴대폰이면 메시지가 올 때). 칸이 처음 나타날 때는 흔들지 않는다 */
  nudge?: number
}

/** 휴대폰이 진동하듯 좌우로 짧게 흔들린다 */
const SHAKE: Keyframe[] = [
  { transform: 'rotate(0deg)' },
  { transform: 'rotate(-12deg)' },
  { transform: 'rotate(10deg)' },
  { transform: 'rotate(-8deg)' },
  { transform: 'rotate(6deg)' },
  { transform: 'rotate(0deg)' },
]
const SHAKE_MS = 500

/**
 * 화면 오른쪽 아래의 소지품 칸. 집은 물건이 칸에 하나씩 들어가고, 누르거나 단축키로 꺼낸다.
 * 물건이 하나도 없으면 보이지 않는다.
 */
export function Pocket({ items }: { items: PocketItem[] }) {
  if (items.length === 0) return null
  return (
    <nav className={styles.pocket} aria-label="소지품">
      {items.map((item) => (
        <Slot key={item.id} item={item} />
      ))}
    </nav>
  )
}

function Slot({ item }: { item: PocketItem }) {
  const icon = useRef<HTMLSpanElement>(null)
  // 칸이 나타날 때의 값은 이미 지난 일이라 흔들지 않는다. 그 뒤로 값이 바뀔 때만 흔든다
  const shaken = useRef(item.nudge)
  useEffect(() => {
    if (item.nudge === shaken.current) return
    shaken.current = item.nudge
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    icon.current?.animate(SHAKE, { duration: SHAKE_MS, easing: 'ease-in-out' })
  }, [item.nudge])

  const label = item.badge ? `${item.label}, 새 알림` : item.label
  return (
    <button
      type="button"
      className={styles.slot}
      onClick={item.onOpen}
      title={item.keyLabel ? `${label} (${item.keyLabel})` : label}
      aria-label={label}
      aria-keyshortcuts={item.keyLabel}
    >
      <span ref={icon} className={styles.icon}>
        {item.icon}
      </span>
      {item.badge && <span className={styles.badge} aria-hidden="true" />}
      {item.keyLabel && (
        <kbd className={styles.key} aria-hidden="true">
          {item.keyLabel}
        </kbd>
      )}
    </button>
  )
}

/** 소지품 칸에 넣는 휴대폰 그림. 글자색을 따라간다. */
export function PhoneIcon() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <rect x="6.5" y="2.75" width="11" height="18.5" rx="2.5" />
      <path d="M10.5 18h3" />
    </svg>
  )
}
