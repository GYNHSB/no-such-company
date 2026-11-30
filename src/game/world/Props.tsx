import { useGLTF } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  Matrix4,
  MeshBasicMaterial,
  type MeshStandardMaterial,
  Quaternion,
  Raycaster,
  Shape,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  Mesh,
  type Object3D,
} from 'three'
import { CARRY_AIM, PLUG_IDS, PROP_NAMES, type PlugId, type PropName } from '@/data/plugs'
import { PICK_KEY } from '@/game/input/controls'
import { bandOf, buildRopes, WALL_INDEX } from '@/minigames/cables/layout'
import { pointsOf } from '@/minigames/cables/rope'
import { useGameStore, type PropSpot } from '@/stores/gameStore'
import type { Vec3 } from './anchors'
import { PROPS_URL, ROOM_URL } from './assets'
import { relight, roomTint } from './roomLight'
import {
  CABLE_RADIUS,
  LAPTOP_PORT,
  CABLE_REACH,
  deskRise,
  heldPath,
  placeHits,
  plugPose,
  propPoint,
  PROPS,
  restingOn,
  STRIP_HOME,
  WHITE_CABLES,
} from './powerStrip'

/** 손에 든 물건을 내려놓을 수 있는 거리(m). 눈에서 놓을 자리까지 */
const PUT_REACH = 2.2

/** 꼭짓점에 적은 빛(roomLight.ts)에 제 색을 곱해 그리는 재질. 방처럼 빛을 따로 계산하지 않는다 */
const lit = (color: Color | string) => {
  const material = new MeshBasicMaterial({ color, vertexColors: true })
  material.userData.day = material.color.clone()
  return material
}
const black = lit('#1b1b1e')
const white = lit('#dddbd4')
const NO_TURN = new Matrix4()
const UP_Y = new Vector3(0, 1, 0)
/** 찍찍이 띠 */
const velcro = new MeshBasicMaterial({ color: '#2f3f6e', side: DoubleSide })
const shade = new MeshBasicMaterial({
  color: '#000000',
  transparent: true,
  opacity: 0.2,
  depthWrite: false,
})

let blob: CanvasTexture | null = null
/** 물건 아래에 까는 둥근 그림자. 가운데가 짙고 가장자리로 사라진다 */
function blobMaterial() {
  if (!blob) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const g = canvas.getContext('2d')!
    const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    fade.addColorStop(0, 'rgb(0 0 0 / 0.55)')
    fade.addColorStop(0.6, 'rgb(0 0 0 / 0.28)')
    fade.addColorStop(1, 'rgb(0 0 0 / 0)')
    g.fillStyle = fade
    g.fillRect(0, 0, 64, 64)
    blob = new CanvasTexture(canvas)
  }
  return new MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false })
}

/** 전선 한 가닥. 길이에 맞춰 마디 수를 정한다 */
function cableGeometry(points: Vector3[], thin = false) {
  const curve = new CatmullRomCurve3(points, false, 'centripetal')
  // 휴대폰 충전기 선은 다른 선보다 가늘다
  const radius = thin ? CABLE_RADIUS * 0.6 : CABLE_RADIUS
  const tube = new TubeGeometry(curve, Math.ceil(curve.getLength() * 170), radius, 10)
  relight(tube, NO_TURN)
  return tube
}

/** 전선이 바닥이나 책상에 누운 곳 아래에 까는 납작한 그림자 띠 */
function shadowGeometry(paths: { points: Vector3[]; thin?: boolean }[]) {
  const positions: number[] = []
  const side = new Vector3()
  for (const { points, thin } of paths) {
    // 선보다 조금만 넓게 깐다. 넓으면 선 옆으로 삐져나와 테두리처럼 보인다
    const half = (thin ? CABLE_RADIUS * 0.6 : CABLE_RADIUS) * 1.45
    const curve = new CatmullRomCurve3(points, false, 'centripetal')
    const samples = curve.getSpacedPoints(Math.ceil(curve.getLength() * 60))
    for (let i = 0; i + 1 < samples.length; i++) {
      const a = samples[i]
      const b = samples[i + 1]
      const y = restingOn(a)
      if (y === null || restingOn(b) !== y) continue
      side.set(-(b.z - a.z), 0, b.x - a.x).setLength(half)
      const top = y + 0.0015
      positions.push(
        ...[a.x - side.x, top, a.z - side.z, a.x + side.x, top, a.z + side.z],
        ...[b.x + side.x, top, b.z + side.z, a.x - side.x, top, a.z - side.z],
        ...[b.x + side.x, top, b.z + side.z, b.x - side.x, top, b.z - side.z],
      )
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  return geometry
}

/**
 * glb의 물체를 하나 더 만든다. 꼭짓점에 빛을 따로 적으려고 모양(geometry)도 따로 갖는다.
 * tint를 주면 플러그 몸통(prop_plug 재질)에 그 색을 입힌다
 */
function copyOf(source: Object3D, tint?: string) {
  const copy = source.clone()
  copy.traverse((child) => {
    const mesh = child as Mesh
    if (!mesh.isMesh) return
    const baked = mesh.material as MeshStandardMaterial
    mesh.geometry = mesh.geometry.clone()
    mesh.material = lit(tint && baked.name === 'prop_plug' ? tint : baked.color)
  })
  return copy
}

/**
 * 책상 뒤 벽의 콘센트와 거기 꽂힌 멀티탭의 플러그. room.glb의 콘센트(얇은 판 두 개) 대신 그린다.
 * 전선 정리 미니게임의 무대(cables.glb의 outlets)와 같은 자리, 같은 모양이다: 벽판, 둥근 플러그, 선이 아래로 나가는 목.
 * 멀티탭에서 오는 선(wallEnds의 end)이 이 목에서 끝난다
 */
function wallOutlet() {
  const part = (
    geometry: BufferGeometry,
    color: string,
    at: [number, number, number],
    lying = true,
  ) => {
    const mesh = new Mesh(geometry, lit(color))
    mesh.position.set(...at)
    // 원기둥은 벽에서 방 쪽(+x)으로 눕힌다
    if (lying) mesh.rotation.z = Math.PI / 2
    return mesh
  }
  const outlet = new Group()
  outlet.add(
    part(new BoxGeometry(0.008, 0.086, 0.086), '#f4f2ec', [-1.996, 0.3, 0.5], false),
    part(new CylinderGeometry(0.0235, 0.0235, 0.003, 20), '#ccccc4', [-1.9905, 0.3, 0.5]),
    part(new CylinderGeometry(0.0185, 0.0185, 0.014, 20), '#e6e3db', [-1.982, 0.3, 0.5]),
    part(new CylinderGeometry(0.0195, 0.0215, 0.012, 20), '#e6e3db', [-1.969, 0.3, 0.5]),
    part(new CylinderGeometry(0.006, 0.0085, 0.03, 12), '#b8b5ad', [-1.97, 0.272, 0.5], false),
    // 공유기 옆의 벽: room.glb의 콘센트 판을 감추면 그 뒤에 구워진 어두운 자국이 드러난다.
    // 방의 라이트맵은 고칠 수 없어서, 구멍이 없는 막음판으로 덮는다(자국의 번진 가장자리까지 덮게 조금 크다)
    part(new BoxGeometry(0.008, 0.13, 0.092), '#f4f2ec', [-1.996, 0.3, 2.2], false),
  )
  return outlet
}

/** 충전기 단자의 크기(m, 너비 x 높이 x 길이)와 손잡이 색 */
const PHONE_TIP = {
  grip: [0.0085, 0.0042, 0.013],
  metal: [0.0062, 0.0021, 0.007],
  color: '#e6e4dd',
}
// 노트북 단자는 굵은 선에 맞춰 손잡이가 크고 검다
const LAPTOP_TIP = {
  grip: [0.0105, 0.0068, 0.02],
  metal: [0.0084, 0.0026, 0.007],
  color: '#232326',
}

/**
 * 충전기 선 끝의 단자: 손잡이와 꽂는 쇠 부분.
 * 기기에 꽂혀 있으면 쇠 부분이 기기 속에 들어가 손잡이만 보이고, 휴대폰을 집으면 단자가 통째로 보인다.
 * 선의 마지막 두 점을 받아 선이 가던 방향으로 눕힌다
 */
function chargerTip(before: Vec3, end: Vec3, size = PHONE_TIP) {
  const dx = end[0] - before[0]
  const dz = end[2] - before[2]
  const d = Math.hypot(dx, dz) || 1
  const tip = new Group()
  // 손잡이는 선의 끝을 덮고 끝에서 2mm 앞까지 오며, 쇠 부분은 그 앞으로 나온다(긴 쪽이 z)
  const grip = new Mesh(new BoxGeometry(...(size.grip as Vec3)), lit(size.color))
  grip.position.z = 0.002 - size.grip[2] / 2
  const metal = new Mesh(new BoxGeometry(...(size.metal as Vec3)), lit('#a9abb0'))
  metal.position.z = 0.002 + size.metal[2] / 2
  tip.add(grip, metal)
  tip.position.set(end[0], end[1], end[2])
  tip.rotation.y = Math.atan2(dx / d, dz / d)
  return tip
}

/**
 * 노트북 왼쪽 옆면의 포트 두 개. 뒤쪽 것(LAPTOP_PORT)에 충전기가 꽂혀 있고, 앞쪽 것은 비어 있다.
 * 옆면보다 0.5mm 밖에 붙인 어두운 판이다
 */
function laptopPorts() {
  const ports = new Group()
  const [x, y, z] = LAPTOP_PORT
  for (const dz of [0, 0.018]) {
    const port = new Mesh(new BoxGeometry(0.001, 0.0034, 0.0095), lit('#0c0c0e'))
    port.position.set(x - 0.0005, y, z + dz)
    ports.add(port)
  }
  return ports
}

/**
 * 발바닥 모양(위에서 본 모습). 길이 29cm, 가장 넓은 곳 11.5cm, 앞코가 +y다. side는 오른발 1, 왼발 -1이고 엄지 쪽이 조금 더 나온다.
 * inset만큼 안쪽으로 줄인 모양을 주면 밑창 위의 깔창이 된다
 */
function footShape(side: number, inset = 0) {
  const k = 1 - inset
  // 아래 점들은 길이 27cm 발 모양이다. 넉넉한 실내 슬리퍼가 되게 가로로 1.25배, 세로로 1.07배 늘린다
  const p = (x: number, y: number): [number, number] => [x * side * k * 1.25, y * k * 1.07]
  const shape = new Shape()
  shape.moveTo(...p(0, -0.135))
  shape.quadraticCurveTo(...p(0.04, -0.135), ...p(0.038, -0.095))
  shape.bezierCurveTo(...p(0.036, -0.04), ...p(0.034, -0.005), ...p(0.046, 0.045))
  shape.bezierCurveTo(...p(0.056, 0.09), ...p(0.044, 0.135), ...p(0.006, 0.135))
  shape.bezierCurveTo(...p(-0.034, 0.135), ...p(-0.046, 0.092), ...p(-0.042, 0.045))
  shape.bezierCurveTo(...p(-0.034, -0.005), ...p(-0.036, -0.04), ...p(-0.038, -0.095))
  shape.quadraticCurveTo(...p(-0.04, -0.135), ...p(0, -0.135))
  return shape
}

/** 위로 두껍게 세운 발바닥 판. bottom은 판 바닥의 높이 */
function footPlate(side: number, inset: number, thick: number, bottom: number, color: string) {
  const bevel = 0.0025
  const geometry = new ExtrudeGeometry(footShape(side, inset), {
    depth: thick - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 10,
  })
  // 모양의 y(앞코)가 -z로, 두께가 위(+y)로 가게 눕힌다
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(0, bottom + bevel, 0)
  return new Mesh(geometry, lit(color))
}

/** 갑피의 크기(m): 너비의 반, 깔창 위 높이, 발 가운데에서 앞코까지 */
const UPPER = { rx: 0.049, ry: 0.046, rz: 0.14 }

/**
 * 발등과 앞코를 덮는 갑피. 발 가운데(z 0)에서 시작해 앞코(-z)까지 막혀 있다.
 * 타원 공의 위쪽 반에서 앞쪽 반만 쓴 껍데기이고, 열린 쪽(발 넣는 곳)에 두께가 보이게 테를 두른다
 */
function slipperUpper(color: string) {
  const { rx, ry, rz } = UPPER
  const shell = new SphereGeometry(1, 28, 10, Math.PI, Math.PI, 0, Math.PI / 2)
  shell.scale(rx, ry, rz)
  const material = lit(color)
  // 발 넣는 곳으로 껍데기 안쪽이 보인다
  material.side = DoubleSide
  const t = 0.004
  const ring = new Shape()
  ring.absellipse(0, 0, rx + 0.001, ry + 0.001, 0, Math.PI, false)
  ring.lineTo(-(rx - t), 0)
  ring.absellipse(0, 0, rx - t, ry - t, Math.PI, 0, true)
  ring.closePath()
  const rim = new ExtrudeGeometry(ring, { depth: 0.005, bevelEnabled: false, curveSegments: 20 })
  rim.translate(0, 0, -0.0025)
  const upper = new Group()
  upper.add(new Mesh(shell, material), new Mesh(rim, lit(color)))
  return upper
}

/**
 * 현관 바닥의 슬리퍼 한 켤레. room.glb의 entry에 있던 흰 상자 두 개(Room.tsx가 감춘다) 대신 그 자리에 놓는다.
 * 앞코가 현관문(-z)을 본다. 밑창, 깔창, 앞이 막힌 갑피 세 부분이다
 */
function slippers() {
  const pair = new Group()
  const TILE_TOP = 0.008
  for (const [side, x, z, turn] of [
    [1, 1.188, -2.085, -0.07],
    [-1, 1.052, -2.075, 0.05],
  ]) {
    const foot = new Group()
    const upper = slipperUpper('#1d1d20')
    // 깔창 윗면에 얹혀 발 가운데부터 앞코까지 덮는다
    upper.position.set(0, TILE_TOP + 0.027, 0)
    // 검은 슬리퍼. 밑창, 깔창, 갑피의 밝기를 조금씩 달리해 모양이 뭉개지지 않게 한다
    foot.add(
      footPlate(side, 0, 0.014, TILE_TOP, '#141416'),
      footPlate(side, 0.035, 0.016, TILE_TOP + 0.012, '#2b2b2f'),
      upper,
    )
    foot.position.set(x, 0, z)
    foot.rotation.y = turn
    pair.add(foot)
  }
  return pair
}

/** 물체가 지금 놓인 자리의 빛을 다시 적는다 */
function relightObject(object: Object3D) {
  object.updateWorldMatrix(true, true)
  object.traverse((child) => {
    const mesh = child as Mesh
    if (mesh.isMesh) relight(mesh.geometry, mesh.matrixWorld)
  })
}

/** 밤과 천장등에 맞춰 재질의 색을 바꾼다(방과 같은 색을 곱한다) */
function tintObject(object: Object3D, tint: Color) {
  object.traverse((child) => {
    const material = (child as Mesh).material as MeshBasicMaterial | undefined
    if (material?.userData.day) material.color.copy(material.userData.day).multiply(tint)
  })
}

// 매 프레임 새로 만들지 않도록 재사용한다
const forward = new Vector3()
const held = new Vector3()
const ray = new Raycaster()
const normal = new Vector3()
const from = new Vector3()

interface PropsProps {
  /** 5일차에 공유기 플러그를 뽑아 초기화를 멈췄는지. 그 뒤로는 뽑힌 채로 둔다. 그 밖에 뽑은 것은 gameStore의 unplugged에 있다 */
  routerPulled: boolean
  /** 방을 걸어 다니는 중인지. 그때만 든 물건을 내려놓을 수 있다 */
  active: boolean
  /** 밤인지, 천장등을 켰는지. 방과 같이 어두워지고 밝아진다 */
  night: boolean
  ceilingLight: boolean
}

/**
 * 멀티탭과 플러그, 얽힌 전선, 선풍기와 헤어 드라이어(props.glb).
 * 플러그는 뽑으면 멀티탭 앞에 눕고, 선풍기와 헤어 드라이어는 집어서 다른 데 내려놓을 수 있다. 전선이 따라간다.
 * 방의 조명에 굽지 않은 물건이라, 놓인 자리마다 방에서 구운 빛(roomLight.ts)을 꼭짓점에 적어 그린다.
 * 물체에는 Blender에서 구운 그늘(glb의 꼭짓점 색)도 들어 있다.
 */
export function Props({ routerPulled, active, night, ceilingLight }: PropsProps) {
  const { nodes } = useGLTF(PROPS_URL)
  const { scene: room } = useGLTF(ROOM_URL)
  const camera = useThree((state) => state.camera)
  const canvas = useThree((state) => state.gl.domElement)
  const unplugged = useGameStore((s) => s.unplugged)
  const spots = useGameStore((s) => s.propSpots)
  const carrying = useGameStore((s) => s.carrying) as PropName | null
  const sockets = useGameStore((s) => s.plugSockets)
  const saved = useGameStore((s) => s.cables)
  const stripAt = useGameStore((s) => s.stripSpot) ?? STRIP_HOME
  const ties = useGameStore((s) => s.cableTies)

  const pulled = useMemo(
    () => (routerPulled && !unplugged.includes('router') ? [...unplugged, 'router'] : unplugged),
    [unplugged, routerPulled],
  )
  // 전선은 줄로 계산한다. 미니게임에서 놓아 둔 모양을 지금의 플러그와 물건 자리에 맞춰 가라앉힌 것이다
  const built = useMemo(
    () => buildRopes(saved, sockets, pulled, spots, stripAt, ties),
    [saved, sockets, pulled, spots, stripAt, ties],
  )
  const ropes = useMemo(() => built.map(pointsOf), [built])
  /** 찍찍이로 묶은 곳의 띠 */
  const bands = useMemo(() => ties.map((tie) => bandOf(built, tie)), [built, ties])
  const poses = useMemo(
    () =>
      PLUG_IDS.map((id, i) =>
        plugPose(pulled.includes(id) ? null : sockets[id], ropes[i][0], ropes[i][1], stripAt),
      ),
    [ropes, pulled, sockets, stripAt],
  )
  useEffect(
    () =>
      placeHits(
        poses.map((pose) => pose.position),
        spots,
        stripAt,
      ),
    [poses, spots, stripAt],
  )

  const strip = useMemo(() => copyOf(nodes.prop_strip), [nodes])
  const outlet = useMemo(() => wallOutlet(), [])
  const tip = useMemo(() => {
    const tips = new Group()
    const phone = deskRise('phone')
    const laptop = deskRise('laptop')
    tips.add(
      chargerTip(phone[phone.length - 2], phone[phone.length - 1]),
      chargerTip(laptop[laptop.length - 2], laptop[laptop.length - 1], LAPTOP_TIP),
      laptopPorts(),
    )
    return tips
  }, [])
  const shoes = useMemo(() => slippers(), [])
  const plugs = useMemo(
    () =>
      PLUG_IDS.map((id) =>
        copyOf(nodes.prop_plug, WHITE_CABLES.includes(id) ? '#dddbd4' : '#1b1b1e'),
      ),
    [nodes],
  )
  const movable = useMemo(() => PROP_NAMES.map((name) => copyOf(nodes[name])), [nodes])
  const blobs = useMemo(() => PROP_NAMES.map(() => blobMaterial()), [])
  const stripShade = useMemo(() => blobMaterial(), [])

  // 든 물건의 전선은 매 프레임 따로 만들어서, 나머지 전선만 미리 만들어 둔다
  const cables = useMemo(() => {
    const paths = PLUG_IDS.map((id, i) =>
      carrying !== null && PROPS[carrying].plug === id
        ? null
        : [...ropes[i], ...deskRise(id)].map((p) => new Vector3(...p)),
    )
    const drawn = paths.flatMap((points, i) =>
      points ? [{ points, thin: PLUG_IDS[i] === 'phone' }] : [],
    )
    const wall = ropes[WALL_INDEX].map((p) => new Vector3(...p))
    return {
      tubes: paths.map((path, i) => path && cableGeometry(path, PLUG_IDS[i] === 'phone')),
      wall: cableGeometry(wall),
      shadow: shadowGeometry([...drawn, { points: wall }]),
    }
  }, [ropes, carrying])
  useEffect(
    () => () => {
      for (const tube of cables.tubes) tube?.dispose()
      cables.wall.dispose()
      cables.shadow.dispose()
    },
    [cables],
  )

  // 놓인 자리가 바뀌면 그 자리의 빛을 다시 적는다. 자리(position)가 물체에 들어간 뒤에 해야 해서 effect로 한다
  useEffect(() => {
    for (const object of [strip, outlet, tip, shoes, ...plugs, ...movable]) relightObject(object)
  }, [strip, outlet, tip, shoes, plugs, movable, poses, spots, carrying, stripAt])
  useEffect(() => {
    const tint = roomTint(night, ceilingLight)
    for (const object of [strip, outlet, tip, shoes, ...plugs, ...movable]) tintObject(object, tint)
    for (const material of [black, white]) material.color.copy(material.userData.day).multiply(tint)
  }, [strip, outlet, tip, shoes, plugs, movable, night, ceilingLight])

  const heldCable = useRef<Mesh>(null)
  /** 든 물건의 빛을 마지막으로 적은 자리와 방향 */
  const relit = useRef(new Vector3())
  const relitTurn = useRef(0)
  /** 지금 가리키는 곳에 내려놓으면 놓일 자리. 놓을 수 없으면 null */
  const target = useRef<PropSpot | null>(null)

  useEffect(() => {
    room.updateWorldMatrix(true, true)
  }, [room])

  // 커서가 있는 자리(화면 가운데가 (0, 0), 끝이 ±1). 화면 위 글자에 올라가 있어도 따라간다
  const pointer = useRef(new Vector2())
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      pointer.current.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      )
    }
    window.addEventListener('pointermove', move)
    return () => window.removeEventListener('pointermove', move)
  }, [canvas])

  useFrame(() => {
    if (!carrying) return
    const object = movable[PROP_NAMES.indexOf(carrying)]
    // 든 물건은 눈앞 오른쪽 아래에 든다
    camera.getWorldDirection(forward)
    const turn = Math.atan2(forward.x, forward.z)
    forward.set(Math.sin(turn), 0, Math.cos(turn))
    held
      .copy(camera.position)
      .addScaledVector(forward, 0.5)
      .add(normal.set(-forward.z, 0, forward.x).multiplyScalar(0.24))
    held.y -= PROPS[carrying].hold
    // 벽이나 가구가 가까우면 그 앞까지만 내민다. 물건의 가운데 높이에서 내미는 쪽으로 재 본다
    const half = PROPS[carrying].size[0] / 2
    const middle = held.y + PROPS[carrying].size[1] / 2
    normal.set(held.x - camera.position.x, 0, held.z - camera.position.z)
    const out = normal.length()
    ray.set(from.set(camera.position.x, middle, camera.position.z), normal.normalize())
    ray.far = out + half
    const wall = ray.intersectObject(room, true).find((h) => !h.object.name.startsWith('col_'))
    if (wall) {
      const pull = Math.max(0, wall.distance - half) / out
      held.x = camera.position.x + (held.x - camera.position.x) * pull
      held.z = camera.position.z + (held.z - camera.position.z) * pull
    }
    object.position.copy(held)
    object.rotation.y = turn + Math.PI
    // 빛은 꼭짓점마다 다시 적어야 해서, 눈에 띄게 옮겼을 때만 다시 적는다
    if (relit.current.distanceTo(held) > 0.12 || Math.abs(relitTurn.current - turn) > 0.2) {
      relit.current.copy(held)
      relitTurn.current = turn
      relightObject(object)
    }
    const spot: PropSpot = { at: held.toArray(), turn: turn + Math.PI }
    if (heldCable.current) {
      // 들고 다니는 동안에는 줄을 계산하지 않고 플러그에서 물건까지 늘어뜨려 잇는다. 내려놓으면 줄이 다시 자리를 잡는다
      heldCable.current.geometry.dispose()
      heldCable.current.geometry = cableGeometry(
        heldPath(
          ropes[PLUG_IDS.indexOf(PROPS[carrying].plug)][0],
          propPoint(spot, PROPS[carrying].cable),
        ),
      )
    }

    // 커서가 가리키는 평평한 곳에 내려놓는다
    let aim: string | null = null
    target.current = null
    if (active) {
      ray.setFromCamera(pointer.current, camera)
      ray.far = PUT_REACH
      const hit = ray
        .intersectObject(room, true)
        .find((h) => !h.object.name.startsWith('col_') && h.object.visible)
      if (hit?.face) {
        normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld)
        if (normal.y > 0.7) {
          const [sx, , sz] = useGameStore.getState().stripSpot?.at ?? STRIP_HOME.at
          const far = Math.hypot(hit.point.x - sx, hit.point.z - sz) > CABLE_REACH
          aim = far ? CARRY_AIM.far : CARRY_AIM.put
          if (!far) target.current = { at: hit.point.toArray(), turn: turn + Math.PI }
        }
      }
    }
    if (useGameStore.getState().aim !== aim) useGameStore.getState().aimAt(aim)
  })

  // 든 채로 클릭하거나 고르기 키를 누르면 가리키는 곳에 내려놓는다
  useEffect(() => {
    if (!carrying || !active) return
    // 집을 때 누른 클릭이 곧바로 내려놓지 않게, 다음 프레임이 놓을 자리를 정할 때까지 비워 둔다
    target.current = null
    const put = () => {
      if (!target.current) return
      useGameStore.getState().putDown(target.current)
      useGameStore.getState().aimAt(null)
      target.current = null
    }
    const key = (e: KeyboardEvent) => {
      if (e.code === PICK_KEY.code && !e.repeat) put()
    }
    canvas.addEventListener('click', put)
    window.addEventListener('keydown', key)
    return () => {
      canvas.removeEventListener('click', put)
      window.removeEventListener('keydown', key)
    }
  }, [carrying, active, canvas])

  return (
    <>
      <primitive object={strip} position={stripAt.at} rotation-y={Math.PI + stripAt.turn} />
      <primitive object={outlet} />
      <primitive object={tip} />
      <primitive object={shoes} />
      <group position={stripAt.at} rotation-y={stripAt.turn}>
        <mesh position={[0, 0.002, -0.02]} rotation-x={-Math.PI / 2} material={stripShade}>
          <planeGeometry args={[0.16, 0.84]} />
        </mesh>
      </group>
      {PLUG_IDS.map((id: PlugId, i) => (
        <group key={id} position={poses[i].position} rotation-y={poses[i].yaw}>
          <primitive object={plugs[i]} rotation-x={poses[i].lying ? Math.PI / 2 : 0} />
        </group>
      ))}
      {PLUG_IDS.map((id, i) => {
        const material = WHITE_CABLES.includes(id) ? white : black
        const tube = cables.tubes[i]
        return tube ? (
          <mesh key={id} geometry={tube} material={material} />
        ) : (
          <mesh key={id} ref={heldCable} material={material} />
        )
      })}
      {bands.map((band, i) => (
        <mesh
          key={i}
          position={band.at}
          quaternion={new Quaternion().setFromUnitVectors(UP_Y, new Vector3(...band.along))}
          material={velcro}
        >
          <cylinderGeometry args={[band.radius, band.radius, 0.016, 12, 1, true]} />
        </mesh>
      ))}
      <mesh geometry={cables.wall} material={white} />
      <mesh geometry={cables.shadow} material={shade} />
      {PROP_NAMES.map((name, i) => {
        const { at, turn } = spots[name] ?? PROPS[name].home
        const width = Math.max(PROPS[name].size[0], PROPS[name].size[2]) * 1.25
        return (
          <group key={name}>
            <primitive object={movable[i]} position={at} rotation-y={turn} />
            {carrying !== name && (
              <mesh
                position={[at[0], at[1] + 0.002, at[2]]}
                rotation-x={-Math.PI / 2}
                material={blobs[i]}
              >
                <planeGeometry args={[width, width]} />
              </mesh>
            )}
          </group>
        )
      })}
    </>
  )
}
