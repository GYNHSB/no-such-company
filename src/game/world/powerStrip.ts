import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three'
import { CABLES, PLUG_IDS, plugObject, PROP_NAMES, type PlugId, type PropName } from '@/data/plugs'
import type { PropSpot } from '@/stores/gameStore'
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
export const CABLE_RADIUS = 0.0045
/** 바닥과 책상 윗면에 누운 전선의 가운데 높이 */
const FLOOR_Y = CABLE_RADIUS + 0.001
const DESK_Y = 0.745 + CABLE_RADIUS
/** 멀티탭에서 이만큼(m)보다 멀리는 물건을 옮겨 놓을 수 없다. 전선의 길이다 */
export const CABLE_REACH = 3.2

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
  laptop: [
    [-1.84, 0.25],
    [-1.6, 0.24],
    [-1.52, 0.36],
    [-1.468, 0.46],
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
    [-0.862, 0.64],
  ],
}
const DESK_IDS = Object.keys(ON_DESK)

export const WHITE_CABLES: readonly PlugId[] = ['phone']

/** 선마다 남는 길이가 옆으로 늘어진 정도(m). 차례대로 방향을 바꿔 서로 넘나든다 */
const SLACK = [0.2, -0.16, 0.24, -0.2, 0.14, -0.22]

const UP = new Vector3(0, 1, 0)

/** 구멍의 z 자리. index는 꽂힌 차례 */
const socketZ = (index: number) => STRIP[2] + (index - (PLUG_IDS.length - 1) / 2) * GAP

/** 플러그가 놓인 자리. 꽂혀 있으면 구멍 위에 서 있고, 뽑으면 멀티탭 앞 바닥에 옆으로 눕는다 */
export function plugPose(id: PlugId, pulled: boolean): { position: Vec3; rotation: Vec3 } {
  const index = PLUG_IDS.indexOf(id)
  return pulled
    ? {
        position: [STRIP[0] + 0.11 + 0.02 * (index % 2), 0.0195, socketZ(index) + 0.015],
        rotation: [Math.PI / 2, 0, 0],
      }
    : { position: [STRIP[0], SOCKET_Y, socketZ(index)], rotation: [0, 0, 0] }
}

/** 물건 안의 한 점이 방에서 어디인지 */
export function propPoint(spot: PropSpot, local: Vec3): Vec3 {
  return new Vector3(...local)
    .applyAxisAngle(UP, spot.turn)
    .add(new Vector3(...spot.at))
    .toArray()
}

/**
 * 플러그에서 기기까지 전선이 지나는 점들. 바닥에 누워 한 번 늘어졌다가 기기로 간다.
 * 구멍 차례와 기기 자리가 어긋나 있어서 저절로 엇갈린다. 겹칠 때 파묻히지 않게 선마다 높이를 조금씩 다르게 둔다.
 * spots는 옮겨 놓은 물건의 자리다(없으면 처음 자리). tidy면 풀어서 가지런히 놓은 선이라 늘어지지 않고 곧게 간다
 */
export function cablePath(id: PlugId, pulled: boolean, spots: PropSpots, tidy = false): Vector3[] {
  const index = PLUG_IDS.indexOf(id)
  const slack = tidy ? 0 : SLACK[index]
  const { position } = plugPose(id, pulled)
  // 플러그 옆으로 선이 나오는 곳
  const start: Vec3 = pulled
    ? [position[0] + 0.045, position[1], position[2] + 0.011]
    : [position[0] + 0.045, position[1] + 0.011, position[2]]
  const h = FLOOR_Y + 0.003 * index
  const z = start[2]
  const points: Vec3[] = [start]
  if (!pulled) points.push([start[0] + 0.08, h, z])
  points.push([-1.58, h, z + slack])

  const desk = ON_DESK[id]
  if (desk) {
    const gap = -1.948 + 0.013 * DESK_IDS.indexOf(id)
    points.push(
      [-1.4, h, (z + 1.25) / 2 - slack],
      [-1.7, h, 1.12 - 0.03 * DESK_IDS.indexOf(id)],
      [gap + 0.02, FLOOR_Y, 0.92],
      [gap, FLOOR_Y, 0.55],
      [gap, FLOOR_Y, 0.3],
      [gap, 0.35, 0.265],
      [gap, 0.69, 0.262],
      [-1.9, DESK_Y + 0.006, desk[0][1]],
      ...desk.map(([x, dz]): Vec3 => [x, DESK_Y, dz]),
    )
  } else {
    const prop = PROP_OF[id]
    const spot = prop && (spots[prop] ?? PROPS[prop].home)
    const end = spot ? propPoint(spot, PROPS[prop].cable) : (FIXED_END[id] ?? start)
    const turn: Vec3 = [-1.4, h, (z + end[2]) / 2 - slack]
    // 기기 바로 앞에서는 놓인 면에 누웠다가 들어간다
    const back = new Vector3(turn[0] - end[0], 0, turn[2] - end[2]).normalize().multiplyScalar(0.16)
    const rest = (spot?.at[1] ?? 0) + FLOOR_Y
    points.push(turn)
    // 높은 데 올려놓았으면 그 아래 바닥까지 갔다가 올라간다
    if (rest > 0.2) points.push([end[0] + back.x * 2, h, end[2] + back.z * 2])
    points.push([end[0] + back.x, rest, end[2] + back.z], end)
  }
  return points.map((p) => new Vector3(...p))
}

/**
 * 멀티탭에서 벽의 콘센트로 가는 선. 벽을 따라 책상 밑으로 들어가 책상 뒤 콘센트(room.glb의 outlets)에 꽂혀 있다.
 * 손이 닿지 않는 데 있어서 뽑을 수 없다. 이것만 뽑으면 다 꺼지니 쉽게 닿으면 안 된다
 */
export const WALL_CABLE = (
  [
    [STRIP[0], 0.018, STRIP[2] - 0.37],
    [STRIP[0] - 0.02, FLOOR_Y, STRIP[2] - 0.47],
    [-1.968, FLOOR_Y, 1.05],
    [-1.974, FLOOR_Y, 0.62],
    [-1.978, 0.12, 0.51],
    [-1.986, 0.29, 0.5],
  ] satisfies Vec3[]
).map((p) => new Vector3(...p))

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
cablesBox.position.set(-1.47, 0.0125, STRIP[2])

export const PROP_HITS = new Group()
PROP_HITS.name = 'prop_hits'
PROP_HITS.add(...plugBoxes, ...propBoxes, cablesBox)

/** 상자를 물건이 지금 놓인 자리로 옮긴다 */
export function placeHits(pulled: readonly string[], spots: PropSpots) {
  PLUG_IDS.forEach((id, i) => {
    const [x, y, z] = plugPose(id, pulled.includes(id)).position
    plugBoxes[i].position.set(x, pulled.includes(id) ? y : y + 0.015, z)
  })
  PROP_NAMES.forEach((name, i) => {
    const { at } = spots[name] ?? PROPS[name].home
    propBoxes[i].position.set(at[0], at[1] + PROPS[name].size[1] / 2, at[2])
  })
}
placeHits([], {})
