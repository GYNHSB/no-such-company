import { OrbitControls, useGLTF, useTexture } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { type ComponentRef, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import {
  DoubleSide,
  type Group,
  type Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  MOUSE,
  type Object3D,
  Plane,
  Quaternion,
  Raycaster,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three'
import { PLUG_IDS, plugObject, PROP_NAMES, type PlugId, type PropName } from '@/data/plugs'
import { CABLES_LIGHTMAP_URL, CABLES_URL, PROPS_URL } from '@/game/world/assets'
import {
  deskRise,
  plugPose,
  PROPS,
  ropeBoxes,
  ropeEnds,
  socketAt,
  STRIP_HOME,
  wallEnds,
  WHITE_CABLES,
} from '@/game/world/powerStrip'
import { roomTint } from '@/game/world/roomLight'
import { useGameStore, type PropSpot } from '@/stores/gameStore'
import { useMonologueStore } from '@/stores/monologueStore'
import { useStoryStore } from '@/stores/storyStore'
import type { MiniGameProps } from '../contract'
import styles from './CableGame.module.css'
import { bandOf, buildRopes, radiusOf, saveOf, WALL_INDEX } from './layout'
import { crossings, reachable, SEG, step, type Grab, type Rope, type Tie, type Vec3 } from './rope'
import { draw, fixedTube, ribbonOf, tubeOf } from './tubes'

/** 한 프레임에 줄을 계산하는 횟수와 한 번의 길이(초). 60프레임에서 실제 시간과 같다 */
const SUBSTEPS = 2
const STEP = 1 / 120
/** 잡은 선을 처음 들어 올리는 높이(m)와 휠로 바꿀 수 있는 범위 */
const LIFT = 0.08
const LIFT_RANGE = [0.012, 0.35]
/** 커서에서 이만큼(m) 안에 있는 선과 플러그를 잡는다 */
const PICK_ROPE = 0.03
const PICK_PLUG = 0.05
/** 플러그를 구멍에서 이만큼(m) 안에 놓으면 꽂힌다 */
const SNAP = 0.05
/** 잡은 마디가 한 번의 계산에 손을 따라가는 가장 먼 거리(m). 빨리 끌어도 다른 선을 뚫지 않게 한다 */
const FOLLOW = 0.012
/** 선과 물건을 끌 수 있는 바닥의 범위. 무대(cables.glb) 안이다 */
const AREA = { minX: -1.93, maxX: -0.35, minZ: 0.15, maxZ: 2.95 }
/** 구운 조명에 곱하는 값 */
const STAGE_LIGHT = 1.5
/** 찍찍이의 수 */
export const STRAPS = 6
/** 찍찍이로 묶을 때 커서에서 이만큼(m) 안에 있는 선을 한데 묶는다 */
const STRAP_REACH = 0.028
/** 한 선을 접어 제 몸에 묶으려면 두 자리가 이만큼(마디 수)은 떨어져 있어야 한다 */
const SELF_APART = 10
const TIDY_LINE = '다 풀었다. 이제 어느 선이 어디로 가는지 한눈에 보인다.'
/** 옮길 수 있는 것: 멀티탭과 선풍기, 헤어 드라이어 */
type Movable = 'strip' | PropName

const BLACK = '#1b1b1e'
const WHITE = '#dddbd4'
const cableMaterial = (color: string) => new MeshStandardMaterial({ color, roughness: 0.62 })
const shadowMaterial = new MeshBasicMaterial({
  color: '#000000',
  transparent: true,
  opacity: 0.22,
  depthWrite: false,
})
const velcro = new MeshStandardMaterial({ color: '#2f3f6e', roughness: 0.95, side: DoubleSide })
const UP = new Vector3(0, 1, 0)

/** 개발 서버에서 E2E와 사람이 줄의 자리를 읽을 수 있게 창에 걸어 둔다 */
interface Peek {
  ropes: Rope[]
  ties: Tie[]
  /** 방의 한 점이 화면의 어디인지(픽셀) */
  toScreen: (p: Vec3) => [number, number]
}

interface StageProps {
  /** 찍찍이를 손에 들고 있는지. 들고 있으면 누른 곳의 선들을 묶는다 */
  strapInHand: boolean
  onCount: (count: number) => void
  /** 묶인 곳의 수가 바뀌었을 때. placed는 방금 묶었는지(묶었으면 손의 찍찍이를 내려놓는다) */
  onTies: (count: number, placed: boolean) => void
}

function Stage({ strapInHand, onCount, onTies }: StageProps) {
  const { scene } = useGLTF(CABLES_URL)
  const propModels = useGLTF(PROPS_URL).nodes
  const loaded = useTexture(CABLES_LIGHTMAP_URL)
  const camera = useThree((state) => state.camera)
  const canvas = useThree((state) => state.gl.domElement)
  const night = useGameStore((s) => s.night)
  const ceilingLight = useGameStore((s) => s.ceilingLight)
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)

  // 열 때의 상태에서 줄을 만든다. 그 뒤로는 여기서 계산한 것이 원본이고, 바뀔 때마다 스토어에 적는다
  const game = useMemo(() => {
    const { cables, plugSockets, unplugged, propSpots, stripSpot, cableTies } =
      useGameStore.getState()
    const story = useStoryStore.getState().story
    // 5일차에 초기화를 멈춘 공유기 플러그는 뽑힌 채로 둔다(방과 같다)
    const pulled =
      story.fired.includes('d5_wipe_stopped') && !unplugged.includes('router')
        ? [...unplugged, 'router']
        : unplugged
    const strip = stripSpot ?? STRIP_HOME
    const ropes = buildRopes(cables, plugSockets, pulled, propSpots, strip, cableTies)
    return {
      ropes,
      strip: { at: [...strip.at], turn: strip.turn } as PropSpot,
      spots: Object.fromEntries(
        PROP_NAMES.map((name) => [name, propSpots[name] ?? PROPS[name].home]),
      ) as Record<PropName, PropSpot>,
      sockets: PLUG_IDS.map((id) => (pulled.includes(id) ? null : plugSockets[id])),
      ties: cableTies.map((tie) => ({ members: [...tie.members] })) as Tie[],
      boxes: ropeBoxes(strip),
      tubes: ropes.map((rope) => tubeOf(rope.n)),
      ribbons: ropes.map((rope) => ribbonOf(rope.n)),
    }
  }, [])

  const stage = useMemo(() => {
    const lightmap = loaded.clone()
    lightmap.flipY = false
    lightmap.colorSpace = SRGBColorSpace
    lightmap.channel = 1
    lightmap.needsUpdate = true
    const copy = scene.clone()
    copy.traverse((child) => {
      if (child.name.startsWith('plug_') || child.name.startsWith('marker_')) child.visible = false
      const mesh = child as Mesh
      if (!mesh.isMesh || !mesh.geometry.attributes.uv1) return
      const baked = mesh.material as MeshStandardMaterial
      mesh.material = new MeshBasicMaterial({
        map: baked.map,
        color: baked.color,
        lightMap: lightmap,
        // 무대는 방의 한쪽만 잘라 와 구워서(되비치는 벽과 천장이 없다) 방보다 어둡게 나온다. 방의 밝기에 맞춰 올린다
        lightMapIntensity: STAGE_LIGHT,
      })
      mesh.material.userData.day = baked.color.clone()
    })
    return copy
  }, [scene, loaded])
  const stripModel = useMemo(() => stage.getObjectByName('prop_strip')!, [stage])

  // 플러그 여섯 개. 충전기 두 개는 어댑터가 달린 모양이고, 몸통은 선과 같은 색이다
  const plugs = useMemo(
    () =>
      PLUG_IDS.map((id) => {
        const adapter = id === 'phone' || id === 'laptop'
        const copy = scene.getObjectByName(adapter ? 'plug_adapter' : 'plug_basic')!.clone()
        copy.visible = true
        copy.position.set(0, 0, 0)
        const white = WHITE_CABLES.includes(id)
        copy.traverse((child) => {
          const mesh = child as Mesh
          if (!mesh.isMesh) return
          const material = (mesh.material as MeshStandardMaterial).clone()
          if (material.name === 'plug_body') material.color.set(white ? WHITE : BLACK)
          if (material.name === 'plug_boot') material.color.set(white ? '#c9c7c0' : '#2a2a2e')
          mesh.material = material
        })
        return copy
      }),
    [scene],
  )
  // 줄의 재질. 벽 콘센트로 가는 선은 하얗다
  const materials = useMemo(
    () => [
      ...PLUG_IDS.map((id) => cableMaterial(WHITE_CABLES.includes(id) ? WHITE : BLACK)),
      cableMaterial(WHITE),
    ],
    [],
  )
  const rises = useMemo(
    () =>
      PLUG_IDS.map((id, i) => {
        const rise = deskRise(id)
        return rise.length ? fixedTube([game.ropes[i].end, ...rise], radiusOf(id)) : null
      }),
    [game],
  )
  const props = useMemo(
    () =>
      PROP_NAMES.map((name) => {
        const copy = propModels[name].clone()
        copy.traverse((child) => {
          const mesh = child as Mesh
          if (!mesh.isMesh) return
          const material = (mesh.material as MeshStandardMaterial).clone()
          material.vertexColors = true
          mesh.material = material
        })
        return copy
      }),
    [propModels],
  )

  // 카메라는 Blender에서 정한 자리에서 시작한다. 그 뒤로는 돌리고, 옮기고, 당겨 볼 수 있다
  useEffect(() => {
    const at = scene.getObjectByName('marker_camera')!.position
    const target = scene.getObjectByName('marker_target')!.position
    camera.position.copy(at)
    camera.lookAt(target)
    controls.current?.target.copy(target)
    controls.current?.update()
  }, [scene, camera])

  // 밤과 천장등에 맞춰 방과 같은 색을 곱한다
  const tint = roomTint(night, ceilingLight)
  useEffect(() => {
    stage.traverse((child) => {
      const material = (child as Mesh).material as MeshBasicMaterial | undefined
      if (material?.userData.day) material.color.copy(material.userData.day).multiply(tint)
    })
  }, [stage, tint])

  // 프레임마다 자리를 옮기는 모델(멀티탭, 선풍기, 헤어 드라이어)
  const models = useRef<{ strip: Object3D; props: Object3D[] } | null>(null)
  useEffect(() => {
    models.current = { strip: stripModel, props }
  }, [stripModel, props])
  const plugRefs = useRef<(Group | null)[]>([])
  const rings = useRef<(Mesh | null)[]>([])
  const bands = useRef<(Mesh | null)[]>([])
  const strapCursor = useRef<Mesh>(null)
  /** 손에 잡은 것: 선의 마디, 또는 옮기는 물건 */
  const grab = useRef<(Grab & { want: Vec3; height: number }) | null>(null)
  const moving = useRef<{ name: Movable; offset: [number, number] } | null>(null)
  const pointer = useRef(new Vector2())
  const awake = useRef(true)
  const calm = useRef(0)
  const lastCount = useRef(-1)
  const strapRef = useRef(strapInHand)
  useEffect(() => {
    strapRef.current = strapInHand
  }, [strapInHand])
  const onTiesRef = useRef(onTies)
  useEffect(() => {
    onTiesRef.current = onTies
  }, [onTies])
  const followRef = useRef<() => void>(() => {})

  /** 줄이 멈췄을 때: 모양을 스토어에 적고, 엇갈린 곳을 센다 */
  const rest = () => {
    useGameStore.getState().setCables(saveOf(game.ropes))
    const count = crossings(game.ropes, game.ties)
    if (count === 0 && lastCount.current > 0) useMonologueStore.getState().say(TIDY_LINE)
    lastCount.current = count
    onCount(count)
  }

  useEffect(() => {
    const ray = new Raycaster()
    const plane = new Plane(UP, 0)
    const hit = new Vector3()
    const node = new Vector3()
    const free = (socket: number) => !game.sockets.includes(socket)
    const spotOf = (name: Movable) => (name === 'strip' ? game.strip : game.spots[name])
    const wake = () => {
      awake.current = true
      calm.current = 0
    }

    /** 줄의 두 끝을 지금의 멀티탭과 물건 자리에 맞춘다 */
    const pin = () => {
      PLUG_IDS.forEach((id, i) => {
        const { start, end } = ropeEnds(id, game.sockets[i], game.spots, game.strip)
        game.ropes[i].start = start
        game.ropes[i].end = end
      })
      const wall = wallEnds(game.strip)
      game.ropes[WALL_INDEX].start = wall.start
      game.ropes[WALL_INDEX].end = wall.end
      game.boxes = ropeBoxes(game.strip)
    }
    /** 어느 선도 길이보다 멀리 당겨지지 않는지 */
    const slack = () =>
      game.ropes.every(
        ({ start, end, n }) =>
          !start ||
          Math.hypot(start[0] - end[0], start[1] - end[1], start[2] - end[2]) <
            (n - 1) * SEG * 0.97,
      )
    /** 물건을 그 자리로 옮긴다. 선이 닿지 않으면 옮기지 않는다 */
    const place = (name: Movable, at: Vec3, turn: number) => {
      const spot = spotOf(name)
      const before = { at: spot.at, turn: spot.turn }
      spot.at = at
      spot.turn = turn
      pin()
      if (slack()) return wake()
      spot.at = before.at
      spot.turn = before.turn
      pin()
    }

    const aim = (e: PointerEvent | WheelEvent | MouseEvent) => {
      const rect = canvas.getBoundingClientRect()
      pointer.current.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      )
      ray.setFromCamera(pointer.current, camera)
    }
    /** 커서가 가리키는, 그 높이의 자리 */
    const spotAt = (height: number): Vec3 | null => {
      plane.constant = -height
      if (!ray.ray.intersectPlane(plane, hit)) return null
      return [
        Math.min(AREA.maxX, Math.max(AREA.minX, hit.x)),
        height,
        Math.min(AREA.maxZ, Math.max(AREA.minZ, hit.z)),
      ]
    }
    /** 커서의 시선에서 가장 가까운 마디. 플러그(첫 마디)는 크니까 조금 멀어도 잡힌다 */
    const nearest = () => {
      let best: { rope: number; node: number; score: number } | null = null
      game.ropes.forEach((rope, k) => {
        for (let i = 0; i < rope.n - 1; i++) {
          // 벽 콘센트로 가는 선의 첫 마디는 멀티탭에 붙어 있다(플러그가 아니다)
          if (i === 0 && k === WALL_INDEX) continue
          node.set(rope.p[i * 3], rope.p[i * 3 + 1], rope.p[i * 3 + 2])
          const score = ray.ray.distanceToPoint(node) / (i === 0 ? PICK_PLUG : PICK_ROPE)
          if (score < 1 && (!best || score < best.score)) best = { rope: k, node: i, score }
        }
      })
      return best as { rope: number; node: number } | null
    }

    /** 찍찍이로 커서 둘레의 선들을 묶는다. 두 가닥(한 선을 접은 두 자리도 된다)이 안 되면 묶지 않는다 */
    const strap = () => {
      const found: { rope: number; node: number; d: number }[] = []
      game.ropes.forEach((rope, k) => {
        for (let i = 2; i < rope.n - 2; i++) {
          node.set(rope.p[i * 3], rope.p[i * 3 + 1], rope.p[i * 3 + 2])
          const d = ray.ray.distanceToPoint(node)
          if (d < STRAP_REACH) found.push({ rope: k, node: i, d })
        }
      })
      found.sort((a, b) => a.d - b.d)
      const members: [number, number][] = []
      for (const one of found) {
        // 같은 선에서는 멀리 떨어진 자리만 따로 묶는다
        if (members.some(([k, i]) => k === one.rope && Math.abs(i - one.node) < SELF_APART))
          continue
        // 화면에서는 겹쳐 보여도 실제로는 떨어져 있는 선은 빼 둔다
        const [k0, i0] = members[0] ?? [one.rope, one.node]
        const a = game.ropes[k0].p
        const b = game.ropes[one.rope].p
        const apart = Math.hypot(
          a[i0 * 3] - b[one.node * 3],
          a[i0 * 3 + 1] - b[one.node * 3 + 1],
          a[i0 * 3 + 2] - b[one.node * 3 + 2],
        )
        if (apart < 0.06) members.push([one.rope, one.node])
      }
      if (members.length < 2 || game.ties.length >= STRAPS) return
      game.ties.push({ members })
      useGameStore.setState({ cableTies: game.ties.map((tie) => ({ members: [...tie.members] })) })
      onTiesRef.current(game.ties.length, true)
      wake()
    }

    const down = (e: PointerEvent) => {
      if (e.button !== 0) return
      aim(e)
      if (strapRef.current) return strap()
      const best = nearest()
      if (best) {
        const { rope: k, node: i } = best
        const rope = game.ropes[k]
        // 플러그를 잡으면 뽑힌다. 방에서 뽑은 것과 같이 엔진에 알린다(5일차에 공유기 것이면 초기화가 멈춘다)
        if (i === 0 && rope.start) {
          rope.start = null
          game.sockets[k] = null
          useGameStore.getState().unplug(PLUG_IDS[k])
          useStoryStore.getState().inspect(plugObject(PLUG_IDS[k]))
        }
        const at: Vec3 = [rope.p[i * 3], rope.p[i * 3 + 1], rope.p[i * 3 + 2]]
        grab.current = { rope: k, node: i, at, want: at, height: Math.max(LIFT, at[1]) }
      } else {
        // 선이 아니면 멀티탭이나 물건을 잡아 바닥에서 끈다
        const models: [Movable, Object3D][] = [
          ['strip', stripModel],
          ...PROP_NAMES.map((name, i): [Movable, Object3D] => [name, props[i]]),
        ]
        const found = models.find(([, model]) => ray.intersectObject(model, true).length > 0)
        const on = found && spotAt(0)
        if (!found || !on) return
        const spot = spotOf(found[0])
        // 바닥에 놓인 것만 끈다(책상이나 침대에 올려 둔 것은 방에서 옮긴다)
        if (spot.at[1] > 0.05) return
        moving.current = { name: found[0], offset: [spot.at[0] - on[0], spot.at[2] - on[2]] }
      }
      wake()
      canvas.setPointerCapture(e.pointerId)
      canvas.style.cursor = 'grabbing'
    }
    const move = (e: PointerEvent) => aim(e)
    const release = (e: PointerEvent) => {
      const held = grab.current
      const moved = moving.current
      if (!held && !moved) return
      grab.current = null
      moving.current = null
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
      canvas.style.cursor = ''
      wake()
      if (moved) {
        // 옮긴 자리를 스토어에 적는다. 방이 같은 자리에 그린다
        if (moved.name === 'strip')
          useGameStore.setState({ stripSpot: { at: [...game.strip.at], turn: game.strip.turn } })
        else {
          const spot = game.spots[moved.name]
          useGameStore.setState((state) => ({
            propSpots: { ...state.propSpots, [moved.name]: { at: [...spot.at], turn: spot.turn } },
          }))
        }
        return
      }
      if (!held || held.node !== 0) return
      // 플러그를 빈 구멍 가까이에서 놓으면 거기 꽂힌다.
      // 플러그 몸통이 구멍 위에 있거나, 선이 나오는 자리가 꽂혔을 때의 자리에 있으면 가깝다고 본다
      const rope = game.ropes[held.rope]
      const id = PLUG_IDS[held.rope]
      const p = rope.p
      const body = plugPose(null, [p[0], p[1], p[2]], [p[3], p[4], p[5]])
      let near = -1
      let closest = SNAP
      for (let socket = 0; socket < PLUG_IDS.length; socket++) {
        if (!free(socket)) continue
        const [sx, , sz] = socketAt(socket, game.strip)
        const exit = ropeEnds(id, socket, game.spots, game.strip).start!
        const d = Math.min(
          Math.hypot(body.position[0] - sx, body.position[2] - sz),
          Math.hypot(p[0] - exit[0], p[2] - exit[2]),
        )
        if (d < closest) {
          closest = d
          near = socket
        }
      }
      if (near < 0) return
      const { start } = ropeEnds(id, near, game.spots, game.strip)
      // 줄이 거기까지 닿을 때만 꽂는다
      const far = Math.hypot(
        start![0] - rope.end[0],
        start![1] - rope.end[1],
        start![2] - rope.end[2],
      )
      if (far > (rope.n - 1) * SEG) return
      rope.start = start
      game.sockets[held.rope] = near
      useGameStore.getState().plugInto(id, near)
    }
    const wheel = (e: WheelEvent) => {
      // 선을 든 동안에는 높이를, 물건을 든 동안에는 방향을 바꾼다. 아무것도 안 들었으면 시점을 당기고 민다(OrbitControls)
      if (grab.current) {
        e.preventDefault()
        grab.current.height = Math.min(
          LIFT_RANGE[1],
          Math.max(LIFT_RANGE[0], grab.current.height - e.deltaY * 0.0003),
        )
      } else if (moving.current) {
        e.preventDefault()
        const spot = spotOf(moving.current.name)
        place(moving.current.name, spot.at, spot.turn + e.deltaY * 0.0015)
      }
    }
    /** 찍찍이 띠를 두 번 누르면 푼다 */
    const untie = (e: MouseEvent) => {
      aim(e)
      const index = game.ties.findIndex((tie) => {
        node.set(...bandOf(game.ropes, tie).at)
        return ray.ray.distanceToPoint(node) < 0.03
      })
      if (index < 0) return
      game.ties.splice(index, 1)
      useGameStore.setState({ cableTies: game.ties.map((tie) => ({ members: [...tie.members] })) })
      onTiesRef.current(game.ties.length, false)
      wake()
    }
    /** 매 프레임: 손이 가려는 자리를 다시 잡는다 */
    followRef.current = () => {
      ray.setFromCamera(pointer.current, camera)
      const held = grab.current
      if (held) {
        const want = spotAt(held.height)
        if (want) held.want = reachable(game.ropes[held.rope], held.node, want)
      }
      const moved = moving.current
      const on = moved && spotAt(0)
      if (moved && on)
        place(
          moved.name,
          [
            Math.min(AREA.maxX, Math.max(AREA.minX, on[0] + moved.offset[0])),
            0,
            Math.min(AREA.maxZ, Math.max(AREA.minZ, on[2] + moved.offset[1])),
          ],
          spotOf(moved.name).turn,
        )
      if (strapCursor.current) {
        const at = strapRef.current ? spotAt(0.012) : null
        strapCursor.current.visible = at !== null
        if (at) strapCursor.current.position.set(...at)
      }
    }
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', release)
    canvas.addEventListener('pointercancel', release)
    canvas.addEventListener('wheel', wheel, { passive: false, capture: true })
    canvas.addEventListener('dblclick', untie)
    return () => {
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', release)
      canvas.removeEventListener('pointercancel', release)
      canvas.removeEventListener('wheel', wheel, { capture: true })
      canvas.removeEventListener('dblclick', untie)
    }
  }, [canvas, camera, game, stripModel, props])

  // 개발 서버에서만: 줄의 자리와 화면 좌표를 창에 걸어 둔다(E2E가 선을 끌 자리를 찾는다)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const point = new Vector3()
    const peek: Peek = {
      ropes: game.ropes,
      ties: game.ties,
      toScreen: (p: Vec3) => {
        const rect = canvas.getBoundingClientRect()
        point.set(...p).project(camera)
        return [
          rect.left + ((point.x + 1) / 2) * rect.width,
          rect.top + ((1 - point.y) / 2) * rect.height,
        ]
      },
    }
    const holder = globalThis as unknown as { __cables?: Peek }
    holder.__cables = peek
    return () => {
      delete holder.__cables
    }
  }, [game, canvas, camera])

  const quaternion = useMemo(() => new Quaternion(), [])
  const along = useMemo(() => new Vector3(), [])
  useFrame(() => {
    const view = controls.current
    if (view) {
      // 선이나 물건을 든 동안의 휠은 높이와 방향이다. 시점은 그대로 둔다
      view.enableZoom = !grab.current && !moving.current
      // 보는 곳이 무대 밖으로 나가지 않게 한다
      view.target.x = Math.min(AREA.maxX, Math.max(AREA.minX, view.target.x))
      view.target.z = Math.min(AREA.maxZ, Math.max(AREA.minZ, view.target.z))
      view.target.y = Math.min(0.4, Math.max(0, view.target.y))
    }
    if (awake.current) {
      followRef.current()
      const held = grab.current
      let moved = 0
      for (let i = 0; i < SUBSTEPS; i++) {
        if (held) {
          // 손을 한 번에 따라가지 않고 조금씩 간다
          const d = Math.hypot(
            held.want[0] - held.at[0],
            held.want[1] - held.at[1],
            held.want[2] - held.at[2],
          )
          const t = d > FOLLOW ? FOLLOW / d : 1
          held.at = [
            held.at[0] + (held.want[0] - held.at[0]) * t,
            held.at[1] + (held.want[1] - held.at[1]) * t,
            held.at[2] + (held.want[2] - held.at[2]) * t,
          ]
        }
        moved = step(game.ropes, game.boxes, STEP, held, game.ties)
      }
      // 손을 놓고 줄이 가라앉으면 계산을 멈춘다
      calm.current = !held && !moving.current && moved < 0.00012 ? calm.current + 1 : 0
      if (calm.current > 40) {
        awake.current = false
        rest()
      }
      game.ropes.forEach((rope, i) => draw(rope.p, rope.n, rope.r, game.tubes[i], game.ribbons[i]))
    } else {
      followRef.current()
    }

    if (models.current) {
      models.current.strip.position.set(...game.strip.at)
      // glb에서 온 방향은 다른 축으로 적혀 있을 수 있어서 세 축을 다 적는다
      models.current.strip.rotation.set(0, Math.PI + game.strip.turn, 0)
      PROP_NAMES.forEach((name, i) => {
        models.current!.props[i].position.set(...game.spots[name].at)
        models.current!.props[i].rotation.y = game.spots[name].turn
      })
    }
    PLUG_IDS.forEach((_, i) => {
      const group = plugRefs.current[i]
      if (!group) return
      const p = game.ropes[i].p
      const pose = plugPose(game.sockets[i], [p[0], p[1], p[2]], [p[3], p[4], p[5]], game.strip)
      group.position.set(...pose.position)
      group.rotation.y = pose.yaw
      group.children[0].rotation.x = pose.lying ? Math.PI / 2 : 0
    })
    // 플러그를 들고 있으면 빈 구멍을 보여 준다
    const holdingPlug = grab.current?.node === 0
    rings.current.forEach((ring, socket) => {
      if (!ring) return
      ring.visible = holdingPlug && !game.sockets.includes(socket)
      const [x, y, z] = socketAt(socket, game.strip)
      ring.position.set(x, y + 0.004, z)
    })
    bands.current.forEach((band, i) => {
      if (!band) return
      const tie = game.ties[i]
      band.visible = tie !== undefined
      if (!tie) return
      const at = bandOf(game.ropes, tie)
      band.position.set(...at.at)
      band.quaternion.copy(quaternion.setFromUnitVectors(UP, along.set(...at.along)))
      band.scale.set(at.radius, 1, at.radius)
    })
  })

  const light = (tint.r + tint.g + tint.b) / 3
  return (
    <>
      <ambientLight intensity={1.5 * light} />
      <directionalLight position={[-1.4, 2.2, 0.4]} intensity={1.6 * light} color="#dfeaff" />
      {/* 왼쪽 단추는 선과 물건을 잡는 데 쓴다. 오른쪽 드래그로 돌리고, 가운데 드래그(또는 Shift + 오른쪽 드래그)로 옮긴다 */}
      <OrbitControls
        ref={controls}
        mouseButtons={{ MIDDLE: MOUSE.PAN, RIGHT: MOUSE.ROTATE }}
        enableDamping={false}
        minDistance={0.35}
        maxDistance={3.2}
        minPolarAngle={0.05}
        maxPolarAngle={1.45}
      />
      <primitive object={stage} />
      {props.map((prop, i) => (
        <primitive key={PROP_NAMES[i]} object={prop} />
      ))}
      {game.ropes.map((_, i) => (
        <group key={i}>
          <mesh geometry={game.tubes[i]} material={materials[i]} frustumCulled={false} />
          <mesh geometry={game.ribbons[i]} material={shadowMaterial} frustumCulled={false} />
        </group>
      ))}
      {PLUG_IDS.map((id: PlugId, i) => (
        <group key={id}>
          {rises[i] && <mesh geometry={rises[i]!} material={materials[i]} />}
          <group
            ref={(group) => {
              plugRefs.current[i] = group
            }}
          >
            <primitive object={plugs[i]} />
          </group>
          <mesh
            ref={(ring) => {
              rings.current[i] = ring
            }}
            rotation-x={-Math.PI / 2}
            visible={false}
          >
            <ringGeometry args={[0.02, 0.027, 24]} />
            <meshBasicMaterial color="#ffd46b" transparent opacity={0.9} depthTest={false} />
          </mesh>
        </group>
      ))}
      {Array.from({ length: STRAPS }, (_, i) => (
        <mesh
          key={i}
          ref={(band) => {
            bands.current[i] = band
          }}
          material={velcro}
          visible={false}
        >
          <cylinderGeometry args={[1, 1, 0.018, 14, 1, true]} />
        </mesh>
      ))}
      {/* 손에 든 찍찍이. 커서를 따라 바닥 위에 떠 있다 */}
      <mesh ref={strapCursor} rotation-x={-Math.PI / 2} material={velcro} visible={false}>
        <ringGeometry args={[0.014, 0.024, 20]} />
      </mesh>
    </>
  )
}

/**
 * 전선 정리 미니게임. 멀티탭 둘레의 바닥에서 얽힌 전선을 손으로 잡아 들고, 풀고, 옮겨 놓고, 찍찍이로 묶는다.
 * - 선의 아무 데나 누르면 그 자리를 잡아 들어 올리고, 끌면 따라온다. 휠로 높이를 바꾸고 놓으면 떨어진다. 든 선은 다른 선 위로 넘길 수 있다.
 * - 플러그를 잡으면 뽑히고, 빈 구멍 위에서 놓으면 꽂힌다.
 * - 멀티탭, 선풍기, 헤어 드라이어를 잡으면 바닥에서 끌 수 있고, 든 채 휠을 굴리면 돈다. 선이 닿는 데까지만 간다.
 * - 찍찍이를 집어 선이 모인 곳을 누르면 그 선들이 묶여 같이 움직인다. 띠를 두 번 누르면 풀린다.
 * - 오른쪽 드래그로 시점을 돌리고, 가운데 드래그(Shift + 오른쪽 드래그)로 옮기고, 휠로 당기고 민다.
 * 무대(cables.glb)는 방의 멀티탭 둘레를 Blender에서 가져와 조명을 구운 것이고 방과 같은 좌표를 쓴다.
 * 줄의 모양, 꽂힌 구멍, 옮긴 자리, 묶은 곳은 gameStore에 있어서 방(Props.tsx)이 같은 모양을 그린다.
 * 정리됐는지(엇갈린 곳이 없는지)는 화면에 알리지 않는다. 다 풀었을 때 혼잣말 한 줄만 나온다.
 */
export default function CableGame({ onExit }: MiniGameProps) {
  const root = useRef<HTMLDivElement>(null)
  const count = useRef(-1)
  const [strapInHand, setStrapInHand] = useState(false)
  const [tied, setTied] = useState(() => useGameStore.getState().cableTies.length)
  const left = STRAPS - tied

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && !e.repeat) onExit({ cleared: count.current === 0 })
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onExit])

  return (
    <div
      ref={root}
      className={styles.game}
      data-crossings={-1}
      // 오른쪽 드래그는 시점을 돌리는 데 쓴다
      onContextMenu={(e) => e.preventDefault()}
    >
      <Canvas flat dpr={[1, 1.5]} camera={{ fov: 44, near: 0.05, far: 20 }}>
        <Suspense fallback={null}>
          <Stage
            strapInHand={strapInHand}
            onCount={(n) => {
              count.current = n
              root.current?.setAttribute('data-crossings', String(n))
            }}
            onTies={(n, placed) => {
              setTied(n)
              if (placed) setStrapInHand(false)
            }}
          />
        </Suspense>
      </Canvas>
      <p className={styles.help}>
        {strapInHand ? (
          '선이 두 가닥 넘게 모인 곳을 누르면 묶여요'
        ) : (
          <>
            왼쪽 단추: 선, 플러그, 물건 잡기 · 휠: 든 선의 높이, 든 물건 돌리기
            <br />
            오른쪽 드래그: 시점 돌리기 · 가운데 드래그: 시점 옮기기 · 띠를 두 번 누르면 풀려요
          </>
        )}
      </p>
      <button
        type="button"
        className={styles.strap}
        aria-pressed={strapInHand}
        disabled={left === 0}
        onClick={() => setStrapInHand((on) => !on)}
      >
        찍찍이 {left}개
      </button>
      <button
        type="button"
        className={styles.leave}
        onClick={() => onExit({ cleared: count.current === 0 })}
      >
        일어나기
        <kbd aria-hidden="true">Esc</kbd>
      </button>
    </div>
  )
}

useGLTF.preload(CABLES_URL)
