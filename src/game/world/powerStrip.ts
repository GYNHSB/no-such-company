import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three'
import { CABLES, PLUG_IDS, plugObject, PROP_NAMES, type PlugId, type PropName } from '@/data/plugs'
import type { PropSpot } from '@/stores/gameStore'
import type { Box } from '@/minigames/cables/rope'
import type { Vec3 } from './anchors'

/**
 * 책상 옆 바닥의 멀티탭과, 거기 꽂힌 플러그 여섯 개, 기기까지 얽혀 이어진 전선의 자리.
 * 모양은 props.glb(멀티탭, 플러그, 선풍기, 헤어 드라이어)와 코드로 만든 전선이고 Props.tsx가 그린다.
 * 여기에는 어디에 놓이는지와 전선이 지나는 길, 그리고 고르는 판정에 쓰는 보이지 않는 상자만 있다.
 * shortcut: 선풍기와 헤어 드라이어는 부딪히지 않는다(지나갈 수 있다). 걸리적거리면 충돌을 넣는다.
 */

/** 멀티탭 바닥면의 가운데. 서쪽 벽 아래, 책상과 공유기 사이. 긴 쪽이 z다 */
export const STRIP: Vec3 = [-1.82, 0, 1.75]
/** 구멍 사이 간격과 구멍 윗면의 높이(props.glb의 prop_strip) */
const GAP = 0.1
const SOCKET_Y = 0.037
/** 전선의 굵기(반지름) */
// 지름 6mm. 실제 전원선쯤의 굵기다(휴대폰 충전기 선은 이것의 0.6배)
export const CABLE_RADIUS = 0.003
/** 바닥과 책상 윗면에 누운 전선의 가운데 높이 */
const FLOOR_Y = CABLE_RADIUS + 0.001
const DESK_Y = 0.745 + CABLE_RADIUS
/** 멀티탭에서 이만큼(m)보다 멀리는 물건을 옮겨 놓을 수 없다. 전선의 길이(ROPE_LENGTH)가 닿는 데까지다 */
export const CABLE_REACH = 1.4

export type PropSpots = Partial<Record<string, PropSpot>>

/** 물건마다: 꽂힌 플러그, 처음 놓인 자리, 물건 안에서 전선이 들어가는 곳, 고르는 상자의 크기, 손에 들었을 때 눈에서 내려오는 높이 */
export const PROPS: Record<
  PropName,
  { plug: PlugId; home: PropSpot; cable: Vec3; size: Vec3; hold: number }
> = {
  prop_fan: {
    plug: 'fan',
    home: { at: [-0.75, 0, 2.5], turn: 2.2 },
    cable: [0, 0.012, -0.14],
    size: [0.36, 0.78, 0.36],
    hold: 0.95,
  },
  prop_dryer: {
    plug: 'dryer',
    home: { at: [-1.15, 0, 2.35], turn: -2.4 },
    cable: [-0.041, 0.023, 0.212],
    size: [0.26, 0.09, 0.26],
    hold: 0.42,
  },
}
const PROP_OF = Object.fromEntries(PROP_NAMES.map((name) => [PROPS[name].plug, name])) as Partial<
  Record<PlugId, PropName>
>

/** 움직이지 않는 기기에서 전선이 닿는 곳 */
const FIXED_END: Partial<Record<PlugId, Vec3>> = { router: [-1.78, 0.05, 2.47] }

/**
 * 책상 위 기기로 가는 선. 벽과 책상 사이 틈으로 올라와 책상 뒤쪽 가장자리를 따라간다.
 * 값은 책상 윗면에서 지나는 곳(x, z)이고 마지막이 기기다. 적힌 차례대로 벽 틈에서 겹치지 않게 벌린다
 */
const ON_DESK: Partial<Record<PlugId, [number, number][]>> = {
  // 노트북 왼쪽 옆면 뒤쪽의 충전 포트(LAPTOP_PORT)로 옆에서 똑바로 들어간다. 마지막 점은 단자 손잡이의 끝이다
  laptop: [
    [-1.84, 0.25],
    [-1.63, 0.26],
    [-1.575, 0.36],
    [-1.545, 0.42],
    [-1.505, 0.43],
    [-1.4725, 0.43],
  ],
  lamp: [
    [-1.84, 0.228],
    [-1.3, 0.222],
    [-1.02, 0.215],
    [-0.88, 0.24],
  ],
  phone: [
    [-1.84, 0.21],
    [-1.3, 0.207],
    [-0.8, 0.207],
    [-0.735, 0.3],
    [-0.735, 0.55],
    [-0.76, 0.7],
    [-0.83, 0.775],
    // 휴대폰(DeskPhone, 가운데 (-0.92, 0.64), 17도 돌아가 있음)의 아래쪽 끝으로 길이 방향을 따라 들어간다
    [-0.883, 0.76],
    [-0.898, 0.714],
  ],
}
const DESK_IDS = Object.keys(ON_DESK)

export const WHITE_CABLES: readonly PlugId[] = ['phone']

/**
 * 노트북 충전 포트의 가운데. laptop.glb의 laptop_base(노트북이 LAPTOP_AT에 놓였을 때 x -1.47 ~ -1.13,
 * 윗면 0.7545)의 왼쪽 옆면, 뒤쪽이다. 전선이 누운 높이(DESK_Y)와 같다
 */
export const LAPTOP_PORT: Vec3 = [-1.47, DESK_Y, 0.43]

const UP = new Vector3(0, 1, 0)

/** 멀티탭이 처음 놓인 자리. 전선 정리 미니게임에서 옮기고 돌릴 수 있다(gameStore의 stripSpot) */
export const STRIP_HOME: PropSpot = { at: STRIP, turn: 0 }

/** 물건 안의 한 점이 방에서 어디인지 */
export function propPoint(spot: PropSpot, local: Vec3): Vec3 {
  return new Vector3(...local)
    .applyAxisAngle(UP, spot.turn)
    .add(new Vector3(...spot.at))
    .toArray()
}

/** 멀티탭 안에서 구멍의 자리(긴 쪽이 z). index는 구멍의 차례 */
const socketZ = (index: number) => (index - (PLUG_IDS.length - 1) / 2) * GAP

/** 구멍 윗면의 가운데. 꽂힌 플러그가 서는 자리다 */
export const socketAt = (index: number, strip: PropSpot = STRIP_HOME): Vec3 =>
  propPoint(strip, [0, SOCKET_Y, socketZ(index)])

/** 꽂힌 플러그에서 선이 옆으로 나오는 곳 */
const exitOf = (socket: number, strip: PropSpot): Vec3 =>
  propPoint(strip, [0.045, SOCKET_Y + 0.011, socketZ(socket)])

// ── 줄(src/minigames/cables/rope.ts)로 계산하는 부분: 플러그에서 기기(또는 책상 뒤 벽 틈)까지, 멀티탭에서 벽 콘센트까지 ──

/** 전선의 길이(m). 옮길 수 있는 물건의 선은 CABLE_REACH까지 닿게 길다 */
export const ROPE_LENGTH: Record<PlugId, number> = {
  dryer: 2,
  lamp: 1.3,
  router: 1.2,
  fan: 2,
  phone: 1.3,
  laptop: 1.3,
}
/** 멀티탭에서 벽 콘센트로 가는 선의 길이(m). 멀티탭은 이 선이 닿는 데까지만 옮길 수 있다 */
export const WALL_LENGTH = 1.7

/** 줄이 들어가지 못하는 곳: 서쪽 벽(걸레받이 앞까지)과 멀티탭 몸통 */
export const ropeBoxes = (strip: PropSpot = STRIP_HOME): Box[] => {
  const [x, , z] = propPoint(strip, [0, 0, -0.02])
  return [
    { min: [-3, -1, -9], max: [-1.986, 3, 9] },
    {
      min: [x - 0.031, 0, z - 0.35],
      max: [x + 0.031, 0.04, z + 0.35],
      turn: strip.turn,
      // 선이 멀티탭 위에 걸쳐 구멍을 가리지 않게 옆으로 미끄러져 내려온다
      slippery: true,
    },
  ]
}

/** 처음에 선이 얽혀 늘어져 있는 바닥의 범위. 멀티탭 앞이다 */
export const TANGLE_AREA = { minX: -1.72, maxX: -0.75, minZ: 1.0, maxZ: 2.75 }

/** 책상 위 기기로 가는 선이 벽과 책상 사이 틈으로 들어가는 x 자리 */
const gapX = (id: PlugId) => -1.948 + 0.013 * DESK_IDS.indexOf(id)

/**
 * 줄의 두 끝이 묶이는 자리. socket은 꽂힌 구멍의 차례이고, 뽑혀 있으면 null이다(그때 start는 null).
 * 책상 위 기기의 선은 책상 뒤 벽 틈 앞 바닥까지가 줄이고, 그 위로는 움직이지 않는다(deskRise)
 */
export function ropeEnds(
  id: PlugId,
  socket: number | null,
  spots: PropSpots,
  strip: PropSpot = STRIP_HOME,
): { start: Vec3 | null; end: Vec3 } {
  const start = socket === null ? null : exitOf(socket, strip)
  if (ON_DESK[id]) return { start, end: [gapX(id) + 0.02, FLOOR_Y, 0.92] }
  const prop = PROP_OF[id]
  if (prop) return { start, end: propPoint(spots[prop] ?? PROPS[prop].home, PROPS[prop].cable) }
  return { start, end: FIXED_END[id]! }
}

/**
 * 멀티탭에서 벽의 콘센트로 가는 선의 두 끝. 멀티탭의 꼬리에서 나와 책상 뒤 콘센트(room.glb의 outlets)에 꽂혀 있다.
 * 손이 닿지 않는 데 꽂혀 있어서 뽑을 수 없다. 이것만 뽑으면 다 꺼지니 쉽게 닿으면 안 된다
 */
export const wallEnds = (strip: PropSpot = STRIP_HOME): { start: Vec3; end: Vec3 } => ({
  start: propPoint(strip, [0, 0.018, -0.37]),
  // 벽 콘센트에 꽂힌 플러그에서 선이 아래로 나오는 자리(cables.glb의 outlets)
  end: [-1.97, 0.257, 0.5],
})

/** 책상 위 기기의 선이 벽 틈으로 올라가 기기까지 가는 길. 줄의 끝(ropeEnds의 end)에서 이어진다. 그런 선이 아니면 빈 배열 */
export function deskRise(id: PlugId): Vec3[] {
  const desk = ON_DESK[id]
  if (!desk) return []
  const gap = gapX(id)
  return [
    [gap, FLOOR_Y, 0.55],
    [gap, FLOOR_Y, 0.3],
    [gap, 0.35, 0.265],
    [gap, 0.69, 0.262],
    [-1.9, DESK_Y + 0.006, desk[0][1]],
    ...desk.map(([x, dz]): Vec3 => [x, DESK_Y, dz]),
  ]
}

/**
 * 플러그가 놓인 자리와 방향. 꽂혀 있으면(socket) 구멍 위에 서 있고,
 * 뽑혀 있으면 줄의 첫 마디(first)에서 둘째 마디(second) 쪽을 보고 바닥에 옆으로 눕는다
 */
export function plugPose(
  socket: number | null,
  first: Vec3,
  second: Vec3,
  strip: PropSpot = STRIP_HOME,
): { position: Vec3; yaw: number; lying: boolean } {
  if (socket !== null) return { position: socketAt(socket, strip), yaw: strip.turn, lying: false }
  const dx = second[0] - first[0]
  const dz = second[2] - first[2]
  const d = Math.hypot(dx, dz) || 1
  return {
    position: [first[0] - (dx / d) * 0.045, first[1], first[2] - (dz / d) * 0.045],
    yaw: Math.atan2(-dz, dx),
    lying: true,
  }
}

/** 손에 든 물건의 선. 들고 다니는 동안에는 줄을 계산하지 않고 플러그에서 물건까지 바닥에 늘어뜨려 잇는다 */
export function heldPath(from: Vec3, to: Vec3): Vector3[] {
  const points: Vec3[] = [
    from,
    [from[0] + 0.1, FLOOR_Y, from[2]],
    [(from[0] + to[0]) / 2 + 0.1, FLOOR_Y, (from[2] + to[2]) / 2],
    [to[0], Math.max(FLOOR_Y, to[1] - 0.3), to[2]],
    to,
  ]
  return points.map((p) => new Vector3(...p))
}

/** 전선이 누운 면의 높이. 바닥이나 책상 위에 누운 곳에만 그림자를 깐다. 떠 있는 곳은 null */
export function restingOn(p: Vector3): number | null {
  if (p.y < 0.035) return 0
  if (p.y > 0.74 && p.y < 0.765 && p.x > -1.9 && p.x < -0.7 && p.z > 0.2 && p.z < 0.8) return 0.745
  return null
}

// ── 고르는 판정에 쓰는 보이지 않는 상자. 화면(GameCanvas)과 가리키기 판정(InteractionRay)이 같은 물체를 쓴다 ──

const unseen = new MeshBasicMaterial({ visible: false })
const plugBoxes = PLUG_IDS.map((id) => {
  const box = new Mesh(new BoxGeometry(0.05, 0.05, 0.05), unseen)
  box.name = plugObject(id)
  return box
})
const propBoxes = PROP_NAMES.map((name) => {
  const box = new Mesh(new BoxGeometry(...PROPS[name].size), unseen)
  box.name = name
  return box
})

/** 얽힌 전선 뭉치를 고르는 납작한 상자. 멀티탭 앞 바닥에 전선이 늘어진 자리다 */
const cablesBox = new Mesh(new BoxGeometry(0.34, 0.025, 0.9), unseen)
cablesBox.name = CABLES

export const PROP_HITS = new Group()
PROP_HITS.name = 'prop_hits'
PROP_HITS.add(...plugBoxes, ...propBoxes, cablesBox)

/** 상자를 플러그와 물건, 멀티탭이 지금 놓인 자리로 옮긴다. plugs는 PLUG_IDS 차례의 플러그 자리다 */
export function placeHits(plugs: readonly Vec3[], spots: PropSpots, strip: PropSpot = STRIP_HOME) {
  plugs.forEach(([x, y, z], i) => plugBoxes[i].position.set(x, y + 0.012, z))
  PROP_NAMES.forEach((name, i) => {
    const { at } = spots[name] ?? PROPS[name].home
    propBoxes[i].position.set(at[0], at[1] + PROPS[name].size[1] / 2, at[2])
  })
  cablesBox.position.set(...propPoint(strip, [0.35, 0.0125, 0]))
  cablesBox.rotation.y = strip.turn
}
placeHits(
  PLUG_IDS.map((_, i) => socketAt(i)),
  {},
)
