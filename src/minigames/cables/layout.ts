// 방의 멀티탭(src/game/world/powerStrip.ts)에 맞춰 줄을 만든다. 방(Props.tsx)과 미니게임(CableGame.tsx)이 같이 쓴다.
// 줄은 일곱 가닥이다: 플러그 여섯 개(PLUG_IDS 차례)의 선과, 맨 끝에 멀티탭에서 벽 콘센트로 가는 선(WALL).
import { PLUG_IDS, type PlugId } from '@/data/plugs'
import {
  CABLE_RADIUS,
  ropeBoxes,
  ROPE_LENGTH,
  ropeEnds,
  STRIP_HOME,
  TANGLE_AREA,
  WALL_LENGTH,
  wallEnds,
  WHITE_CABLES,
  type PropSpots,
} from '@/game/world/powerStrip'
import type { PropSpot } from '@/stores/gameStore'
import {
  PLUG_REST,
  pointsOf,
  ropeOf,
  SEG,
  settle,
  tangle,
  type Rope,
  type Tie,
  type Vec3,
} from './rope'

/** 저장해 두는 줄의 모양. 줄 이름(플러그 이름과 'wall')마다 마디의 자리를 x, y, z 차례로 0.1mm까지 적는다 */
export type SavedCables = Partial<Record<string, number[]>>

/** 멀티탭에서 벽 콘센트로 가는 선의 이름과 차례 */
export const WALL = 'wall'
export const WALL_INDEX = PLUG_IDS.length
const NAMES: string[] = [...PLUG_IDS, WALL]
const LENGTHS = [...PLUG_IDS.map((id) => ROPE_LENGTH[id]), WALL_LENGTH]

/** 선의 굵기. 휴대폰 충전기 선은 다른 선보다 가늘다 */
export const radiusOf = (id: PlugId) =>
  WHITE_CABLES.includes(id) ? CABLE_RADIUS * 0.6 : CABLE_RADIUS
const radii = [...PLUG_IDS.map(radiusOf), CABLE_RADIUS]

/** 뽑힌 플러그가 멀티탭에서 떨어져 놓이는 거리(m). 선이 나오던 자리에서 멀티탭 바깥쪽으로 */
const DROP = 0.07

/** 처음 상태의 구멍: 플러그는 PLUG_IDS 차례대로 꽂혀 있다 */
export const HOME_SOCKETS: Record<string, number> = Object.fromEntries(
  PLUG_IDS.map((id, i) => [id, i]),
)

/** 줄 일곱 가닥의 두 끝 */
function endsOf(
  sockets: Record<string, number>,
  pulled: readonly string[],
  spots: PropSpots,
  strip: PropSpot,
): { start: Vec3 | null; end: Vec3 }[] {
  return [
    ...PLUG_IDS.map((id, i) =>
      ropeEnds(id, pulled.includes(id) ? null : (sockets[id] ?? i), spots, strip),
    ),
    wallEnds(strip),
  ]
}

let firstTangle: Vec3[][] | null = null
/** 처음의 얽힌 모양. 한 번 만들어 가라앉힌 것을 다시 쓴다 */
function homeTangle(): Vec3[][] {
  if (!firstTangle) {
    const ends = endsOf(HOME_SOCKETS, [], {}, STRIP_HOME)
    const lines = tangle(
      ends.map((e) => e.start!),
      ends.map((e) => e.end),
      LENGTHS,
      TANGLE_AREA,
    )
    const ropes = lines.map((line, i) => ropeOf(line, radii[i], ends[i].start, ends[i].end))
    settle(ropes, ropeBoxes(), 900)
    firstTangle = ropes.map(pointsOf)
  }
  return firstTangle
}

/**
 * 지금 상태의 줄 일곱 가닥. 저장된 모양(saved)이 있으면 거기서, 없으면 처음의 얽힌 모양에서 시작해
 * 지금의 끝 자리(꽂힌 구멍, 뽑혔는지, 옮긴 물건과 멀티탭)와 찍찍이(ties)에 맞춰 가라앉힌다
 */
export function buildRopes(
  saved: SavedCables | null,
  sockets: Record<string, number>,
  pulled: readonly string[],
  spots: PropSpots,
  strip: PropSpot = STRIP_HOME,
  ties: readonly Tie[] = [],
): Rope[] {
  const ends = endsOf(sockets, pulled, spots, strip)
  const ropes = NAMES.map((name, i) => {
    const count = Math.round(LENGTHS[i] / SEG) + 1
    const flat = saved?.[name]
    const points: Vec3[] =
      flat && flat.length === count * 3
        ? Array.from({ length: count }, (_, n) => [flat[n * 3], flat[n * 3 + 1], flat[n * 3 + 2]])
        : homeTangle()[i]
    const rope = ropeOf(points, radii[i], ends[i].start, ends[i].end)
    // 방금 뽑힌 플러그(첫 마디가 아직 꽂혀 있던 자리에 있다)는 멀티탭 앞 바닥으로 옮겨 놓는다.
    // 그대로 두면 멀티탭 위로 떨어져 몸통에 박힌다
    const id = PLUG_IDS[i]
    if (id && pulled.includes(id)) {
      const was = ropeEnds(id, sockets[id] ?? i, spots, strip).start!
      if (Math.hypot(rope.p[0] - was[0], rope.p[1] - was[1], rope.p[2] - was[2]) < 0.02) {
        const out = DROP + 0.02 * (i % 2)
        rope.p.set([
          was[0] + out * Math.cos(strip.turn),
          PLUG_REST,
          was[2] - out * Math.sin(strip.turn),
        ])
        rope.q.set(rope.p.subarray(0, 3))
      }
    }
    return rope
  })
  settle(ropes, ropeBoxes(strip), 300, ties)
  return ropes
}

/** 줄의 모양을 저장할 꼴로 */
export function saveOf(ropes: readonly Rope[]): SavedCables {
  return Object.fromEntries(
    NAMES.map((name, i) => [name, Array.from(ropes[i].p, (v) => Math.round(v * 10000) / 10000)]),
  )
}

/** 찍찍이 띠가 놓이는 자리: 묶인 마디들의 가운데, 선이 가는 방향, 다발의 굵기(반지름) */
export function bandOf(
  ropes: readonly Rope[],
  tie: Tie,
): { at: Vec3; along: Vec3; radius: number } {
  const at: Vec3 = [0, 0, 0]
  const along: Vec3 = [0, 0, 0]
  let widest = 0
  for (const [k, i] of tie.members) {
    const { p, n, r } = ropes[k]
    const a = Math.max(0, i - 1) * 3
    const b = Math.min(n - 1, i + 1) * 3
    const dir = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]]
    // 선마다 방향이 반대일 수 있어서 앞선 선들의 방향에 맞춰 더한다
    const flip = dir[0] * along[0] + dir[1] * along[1] + dir[2] * along[2] < 0 ? -1 : 1
    for (let c = 0; c < 3; c++) {
      at[c] += p[i * 3 + c] / tie.members.length
      along[c] += dir[c] * flip
    }
    widest = Math.max(widest, r)
  }
  let far = 0
  for (const [k, i] of tie.members) {
    const { p } = ropes[k]
    far = Math.max(far, Math.hypot(p[i * 3] - at[0], p[i * 3 + 1] - at[1], p[i * 3 + 2] - at[2]))
  }
  const d = Math.hypot(...along) || 1
  return { at, along: [along[0] / d, along[1] / d, along[2] / d], radius: far + widest + 0.0015 }
}
