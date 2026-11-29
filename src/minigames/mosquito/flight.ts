// 모기가 화면 위를 나는 길. 화면 크기에 상관없이 0~1 비율 좌표로 움직인다(왼쪽 위가 0, 오른쪽 아래가 1).

export interface Mosquito {
  x: number
  y: number
  vx: number
  vy: number
  /** 공중에 멈춰 있는 남은 시간(초). 0보다 크면 멈춰 있다. 멈췄을 때가 잡을 기회다 */
  pause: number
  /** 방향을 꺾기까지 남은 시간(초) */
  turnIn: number
  /** 다음에 멈추기까지 남은 시간(초) */
  pauseIn: number
}

/** 모기가 날 수 있는 칸. 화면 끝에 붙으면 손이 닿기 어려워서 조금 안쪽까지만 난다 */
const AREA = { minX: 0.06, maxX: 0.94, minY: 0.1, maxY: 0.8 }
/** 나는 빠르기(화면 너비 비율/초) */
const SPEED = { min: 0.25, max: 0.45 }

const between = (random: () => number, min: number, max: number) => min + random() * (max - min)

/** 창문 쪽(화면 왼쪽)에서 들어오는 모기 */
export function spawn(random = Math.random): Mosquito {
  return {
    x: AREA.minX,
    y: between(random, 0.25, 0.5),
    vx: SPEED.min,
    vy: 0,
    pause: 0,
    turnIn: between(random, 0.25, 0.6),
    pauseIn: between(random, 1.8, 3.5),
  }
}

/** dt초만큼 날린다. 지그재그로 꺾으며 날다가 가끔 멈춘다 */
export function fly(m: Mosquito, dt: number, random = Math.random): Mosquito {
  const next = { ...m }
  if (next.pause > 0) {
    next.pause -= dt
    return next
  }
  next.pauseIn -= dt
  if (next.pauseIn <= 0) {
    next.pause = between(random, 0.7, 1.3)
    next.pauseIn = between(random, 1.8, 3.5)
    return next
  }
  next.turnIn -= dt
  if (next.turnIn <= 0) {
    // 지금 방향에서 60~150도 꺾는다(왼쪽이나 오른쪽으로)
    const angle =
      Math.atan2(next.vy, next.vx) +
      (random() < 0.5 ? -1 : 1) * between(random, Math.PI / 3, (Math.PI * 5) / 6)
    const speed = between(random, SPEED.min, SPEED.max)
    next.vx = Math.cos(angle) * speed
    next.vy = Math.sin(angle) * speed
    next.turnIn = between(random, 0.25, 0.6)
  }
  next.x += next.vx * dt
  next.y += next.vy * dt
  // 칸 끝에 닿으면 튕겨 나온다
  if (next.x < AREA.minX || next.x > AREA.maxX) {
    next.vx = -next.vx
    next.x = Math.min(AREA.maxX, Math.max(AREA.minX, next.x))
  }
  if (next.y < AREA.minY || next.y > AREA.maxY) {
    next.vy = -next.vy
    next.y = Math.min(AREA.maxY, Math.max(AREA.minY, next.y))
  }
  return next
}

/** 손바닥이 맞닿은 순간 모기가 그 자리에 있었는지. 멈춰 있으면 더 너그럽게 본다(px) */
export function caught(
  hit: { x: number; y: number },
  m: Mosquito,
  screen: { width: number; height: number },
): boolean {
  // 처음엔 30·46이었는데 너무 어렵다는 의견으로 넓혔다
  const reach = m.pause > 0 ? 72 : 48
  return Math.hypot(hit.x - m.x * screen.width, hit.y - m.y * screen.height) <= reach
}

/** 귀 옆(화면 왼쪽·오른쪽 끝)에 얼마나 가까운지(0~1). 1이면 바로 귀 옆이다 */
export function nearEar(m: Mosquito): number {
  const edge = Math.min(m.x - AREA.minX, AREA.maxX - m.x)
  return Math.max(0, 1 - edge / 0.12)
}
