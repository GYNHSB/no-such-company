// 전선(줄)의 계산. 화면 코드가 없다(three, React를 쓰지 않는다).
// 줄은 마디가 일정한 간격으로 이어진 것이고, 마디의 지금 자리와 앞 단계의 자리로 움직임을 잇는다(속도를 따로 두지 않는다).
// 한 단계마다 중력을 준 뒤 "길이 유지, 꺾임 버티기, 선끼리 부딪힘, 바닥과 상자"를 여러 번 되풀이해 맞춘다.

export type Vec3 = [number, number, number]

/** 마디 사이 간격(m) */
export const SEG = 0.03
/** 뽑힌 플러그가 바닥에 누웠을 때 선이 나오는 높이(m). 플러그 몸통의 반지름이다 */
export const PLUG_REST = 0.0195

export interface Rope {
  /** 마디의 자리. x, y, z 차례로 n개 */
  p: Float32Array
  /** 앞 단계의 자리 */
  q: Float32Array
  n: number
  /** 굵기(반지름, m) */
  r: number
  /** 첫 마디(플러그 쪽)가 묶인 자리. null이면 풀려 있다(뽑힌 플러그) */
  start: Vec3 | null
  /** 끝 마디(기기 쪽)가 묶인 자리 */
  end: Vec3
  /** 마디가 방금 바닥이나 상자, 다른 선에 닿았는지(1이면 닿음). 닿은 마디는 미끄러지지 않고 멈춘다 */
  touch: Uint8Array
}

/** 줄이 들어가지 못하는 상자(벽, 멀티탭). turn을 주면 가운데를 축으로 그만큼(y축, 라디안) 돌아가 있다 */
export interface Box {
  min: Vec3
  max: Vec3
  turn?: number
  /** 윗면에 얹힌 선이 가까운 옆으로 미끄러져 내려오는지. 멀티탭처럼 선이 걸쳐 있으면 어색한 것에 쓴다 */
  slippery?: boolean
}

/** 찍찍이로 묶은 곳. 묶인 마디들([줄, 마디])은 한데 붙어 같이 움직인다 */
export interface Tie {
  members: [number, number][]
}

/** 묶인 마디들이 가운데에서 떨어질 수 있는 거리(m). 가닥이 많을수록 다발이 굵다 */
export const tieRadius = (count: number) => 0.004 + 0.002 * count

/** 손으로 잡은 마디와 끌어다 놓으려는 자리 */
export interface Grab {
  rope: number
  node: number
  at: Vec3
}

const GRAVITY = 9.8
/** 한 단계마다 남기는 속도의 비율. 공중에 떠 있을 때와 어딘가에 닿아 있을 때 */
const AIR = 0.985
const FLOOR_GRIP = 0.55
const ITERATIONS = 8
/** 한 칸 건너 마디가 이만큼(간격의 배수)보다 가까워지면 벌린다. 선이 뾰족하게 접히지 않게 한다 */
const BEND = 1.9
/** 미끄러운 상자 위의 마디가 한 번의 되풀이에 옆으로 밀리는 거리(m) */
const SLIDE = 0.0006
const BEND_PUSH = 0.5

const length = (points: readonly Vec3[]) =>
  points
    .slice(1)
    .reduce(
      (sum, b, i) =>
        sum + Math.hypot(b[0] - points[i][0], b[1] - points[i][1], b[2] - points[i][2]),
      0,
    )

/** 꺾은선을 따라 같은 간격으로 count개의 점을 찍는다 */
export function resample(points: readonly Vec3[], count: number): Vec3[] {
  const total = length(points)
  const out: Vec3[] = []
  let leg = 0
  let walked = 0
  for (let i = 0; i < count; i++) {
    const want = (total * i) / (count - 1)
    for (;;) {
      const a = points[leg]
      const b = points[leg + 1]
      const span = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      if (want <= walked + span || leg === points.length - 2) {
        const t = span > 0 ? Math.min(1, (want - walked) / span) : 0
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t])
        break
      }
      walked += span
      leg++
    }
  }
  return out
}

/** 꺾은선의 모서리를 둥글게 깎는다(양 끝은 그대로 둔다). 선이 철사처럼 꺾여 보이지 않게 한다 */
function rounded(points: readonly Vec3[], passes = 3): Vec3[] {
  let line = [...points]
  for (let pass = 0; pass < passes; pass++) {
    const next: Vec3[] = [line[0]]
    for (let i = 0; i + 1 < line.length; i++) {
      const a = line[i]
      const b = line[i + 1]
      next.push(
        [a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25, a[2] * 0.75 + b[2] * 0.25],
        [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75, a[2] * 0.25 + b[2] * 0.75],
      )
    }
    next.push(line[line.length - 1])
    line = next
  }
  return line
}

/** 점들로 줄을 만든다. 점은 이미 SEG 간격이어야 한다 */
export function ropeOf(points: readonly Vec3[], r: number, start: Vec3 | null, end: Vec3): Rope {
  const p = new Float32Array(points.flat())
  return { p, q: p.slice(), n: points.length, r, start, end, touch: new Uint8Array(points.length) }
}

/** 줄의 마디를 점의 배열로 */
export function pointsOf(rope: Rope): Vec3[] {
  const out: Vec3[] = []
  for (let i = 0; i < rope.n; i++) out.push([rope.p[i * 3], rope.p[i * 3 + 1], rope.p[i * 3 + 2]])
  return out
}

/**
 * 처음의 얽힌 모양. 플러그에서 기기까지 남는 길이를 좌우로 구불구불 늘어뜨리고, 줄마다 방향을 바꿔 서로 넘나들게 한다.
 * 줄마다 높이를 다르게 띄워 두어서, 가라앉히면(settle) 위아래로 겹친 채 눕는다. 늘 같은 결과가 나온다.
 * area는 늘어뜨릴 수 있는 바닥의 범위(x와 z의 최소, 최대)다
 */
export function tangle(
  starts: readonly Vec3[],
  ends: readonly Vec3[],
  lengths: readonly number[],
  area: { minX: number; maxX: number; minZ: number; maxZ: number },
): Vec3[][] {
  return starts.map((start, k) => {
    const end = ends[k]
    const out: Vec3 = [start[0] + 0.06, start[1], start[2]]
    const dx = end[0] - out[0]
    const dz = end[2] - out[2]
    const span = Math.hypot(dx, dz) || 1
    // 가는 방향의 옆(오른쪽)
    const side: [number, number] = [-dz / span, dx / span]
    const flip = k % 2 === 0 ? 1 : -1
    const lift = 0.012 * (k + 1)
    const shape = (amp: number): Vec3[] => {
      const mid: Vec3[] = [0.2, 0.4, 0.6, 0.8].map((t, i) => {
        const swing = amp * flip * (i % 2 === 0 ? 1 : -1)
        const x = out[0] + dx * t + side[0] * swing + amp * 0.5
        const z = out[2] + dz * t + side[1] * swing
        return [
          Math.min(area.maxX, Math.max(area.minX, x)),
          lift,
          Math.min(area.maxZ, Math.max(area.minZ, z)),
        ]
      })
      return [start, out, ...mid, end]
    }
    // 길이가 맞을 때까지 구불거리는 폭을 좁혀 간다
    let low = 0
    let high = 2
    for (let i = 0; i < 30; i++) {
      const amp = (low + high) / 2
      if (length(rounded(shape(amp))) < lengths[k]) low = amp
      else high = amp
    }
    return resample(rounded(shape(low)), Math.round(lengths[k] / SEG) + 1)
  })
}

// ── 한 단계 ──

/** 구간 a0-a1과 b0-b1에서 서로 가장 가까운 점의 자리(0~1). 결과는 out에 [s, t]로 적는다 */
function closest(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
  dx: number,
  dy: number,
  dz: number,
  out: [number, number],
) {
  const ux = bx - ax
  const uy = by - ay
  const uz = bz - az
  const vx = dx - cx
  const vy = dy - cy
  const vz = dz - cz
  const wx = ax - cx
  const wy = ay - cy
  const wz = az - cz
  const a = ux * ux + uy * uy + uz * uz
  const e = vx * vx + vy * vy + vz * vz
  const f = vx * wx + vy * wy + vz * wz
  const c = ux * wx + uy * wy + uz * wz
  const b = ux * vx + uy * vy + uz * vz
  const denom = a * e - b * b
  let s = denom > 1e-12 ? Math.min(1, Math.max(0, (b * f - c * e) / denom)) : 0
  let t = e > 1e-12 ? (b * s + f) / e : 0
  if (t < 0) {
    t = 0
    s = a > 1e-12 ? Math.min(1, Math.max(0, -c / a)) : 0
  } else if (t > 1) {
    t = 1
    s = a > 1e-12 ? Math.min(1, Math.max(0, (b - c) / a)) : 0
  }
  out[0] = s
  out[1] = t
}

const st: [number, number] = [0, 0]

/** 마디가 묶여 있어 움직이지 않는지 */
const fixed = (rope: Rope, index: number, held: number) =>
  index === rope.n - 1 || (index === 0 && rope.start !== null) || index === held

/** 가까이 있어서 부딪힐 수 있는 구간의 짝을 찾는다. [줄, 마디, 줄, 마디]가 이어진 배열 */
function nearPairs(ropes: readonly Rope[]): number[] {
  const cell = SEG * 2
  const grid = new Map<number, number[]>()
  const pairs: number[] = []
  ropes.forEach((rope, k) => {
    for (let i = 0; i + 1 < rope.n; i++) {
      const cx = Math.floor((rope.p[i * 3] + rope.p[i * 3 + 3]) / 2 / cell)
      const cz = Math.floor((rope.p[i * 3 + 2] + rope.p[i * 3 + 5]) / 2 / cell)
      for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
          const found = grid.get((cx + ox) * 4096 + cz + oz)
          if (!found) continue
          for (let m = 0; m < found.length; m += 2) {
            // 같은 줄의 바로 옆 구간은 늘 닿아 있다
            if (found[m] === k && i - found[m + 1] < 3) continue
            pairs.push(found[m], found[m + 1], k, i)
          }
        }
      }
      const key = cx * 4096 + cz
      const here = grid.get(key)
      if (here) here.push(k, i)
      else grid.set(key, [k, i])
    }
  })
  return pairs
}

/**
 * 줄을 한 단계(dt초) 움직인다. grab이 있으면 그 마디는 손에 잡혀 그 자리에 있다.
 * 돌려주는 값은 가장 많이 움직인 마디가 움직인 거리(m)다. 가라앉았는지 볼 때 쓴다
 */
export function step(
  ropes: readonly Rope[],
  boxes: readonly Box[],
  dt: number,
  grab: Grab | null = null,
  ties: readonly Tie[] = [],
): number {
  ropes.forEach((rope, k) => {
    const held = grab?.rope === k ? grab.node : -1
    const { p, q } = rope
    for (let i = 0; i < rope.n; i++) {
      if (fixed(rope, i, held)) continue
      const j = i * 3
      const keep = rope.touch[i] ? FLOOR_GRIP : AIR
      rope.touch[i] = 0
      for (let a = 0; a < 3; a++) {
        const now = p[j + a]
        p[j + a] = now + (now - q[j + a]) * (a === 1 ? AIR : keep)
        q[j + a] = now
      }
      p[j + 1] -= GRAVITY * dt * dt
    }
  })

  const pairs = nearPairs(ropes)
  for (let round = 0; round < ITERATIONS; round++) {
    ropes.forEach((rope, k) => {
      const held = grab?.rope === k ? grab.node : -1
      const { p, n } = rope
      // 묶인 마디와 잡힌 마디를 제자리에
      if (rope.start) p.set(rope.start, 0)
      p.set(rope.end, (n - 1) * 3)
      if (grab && held >= 0) p.set(grab.at, held * 3)

      // 길이 유지와 꺾임 버티기. gap이 1이면 이웃, 2이면 한 칸 건너
      for (let gap = 1; gap <= 2; gap++) {
        for (let i = 0; i + gap < n; i++) {
          const a = i * 3
          const b = (i + gap) * 3
          const x = p[b] - p[a]
          const y = p[b + 1] - p[a + 1]
          const z = p[b + 2] - p[a + 2]
          const d = Math.hypot(x, y, z) || 1e-9
          let move = d - SEG
          if (gap === 2) {
            if (d >= SEG * BEND) continue
            move = (d - SEG * BEND) * BEND_PUSH
          }
          const wa = fixed(rope, i, held) ? 0 : 1
          const wb = fixed(rope, i + gap, held) ? 0 : 1
          if (wa + wb === 0) continue
          const scale = move / d / (wa + wb)
          p[a] += x * scale * wa
          p[a + 1] += y * scale * wa
          p[a + 2] += z * scale * wa
          p[b] -= x * scale * wb
          p[b + 1] -= y * scale * wb
          p[b + 2] -= z * scale * wb
        }
      }
    })

    // 찍찍이: 묶인 마디를 가운데로 모은다
    for (const tie of ties) {
      let cx = 0
      let cy = 0
      let cz = 0
      for (const [k, i] of tie.members) {
        cx += ropes[k].p[i * 3]
        cy += ropes[k].p[i * 3 + 1]
        cz += ropes[k].p[i * 3 + 2]
      }
      const count = tie.members.length
      cx /= count
      cy /= count
      cz /= count
      const reach = tieRadius(count)
      for (const [k, i] of tie.members) {
        const rope = ropes[k]
        if (fixed(rope, i, grab?.rope === k ? grab.node : -1)) continue
        const x = rope.p[i * 3] - cx
        const y = rope.p[i * 3 + 1] - cy
        const z = rope.p[i * 3 + 2] - cz
        const d = Math.hypot(x, y, z)
        if (d <= reach) continue
        const pull = (d - reach) / d
        rope.p[i * 3] -= x * pull
        rope.p[i * 3 + 1] -= y * pull
        rope.p[i * 3 + 2] -= z * pull
      }
    }

    // 선끼리 부딪힘
    for (let m = 0; m < pairs.length; m += 4) {
      const one = ropes[pairs[m]]
      const two = ropes[pairs[m + 2]]
      const i = pairs[m + 1]
      const j = pairs[m + 3]
      const a = one.p
      const b = two.p
      const ia = i * 3
      const ib = j * 3
      // prettier-ignore
      closest(a[ia], a[ia + 1], a[ia + 2], a[ia + 3], a[ia + 4], a[ia + 5], b[ib], b[ib + 1], b[ib + 2], b[ib + 3], b[ib + 4], b[ib + 5], st)
      const [s, t] = st
      let x = a[ia] + (a[ia + 3] - a[ia]) * s - (b[ib] + (b[ib + 3] - b[ib]) * t)
      let y = a[ia + 1] + (a[ia + 4] - a[ia + 1]) * s - (b[ib + 1] + (b[ib + 4] - b[ib + 1]) * t)
      let z = a[ia + 2] + (a[ia + 5] - a[ia + 2]) * s - (b[ib + 2] + (b[ib + 5] - b[ib + 2]) * t)
      let d = Math.hypot(x, y, z)
      const reach = one.r + two.r
      if (d >= reach) continue
      // 꼭 겹쳤으면 위아래로 벌린다
      if (d < 1e-7) {
        x = 0
        y = -1
        z = 0
        d = 1
      }
      const heldA = grab?.rope === pairs[m] ? grab.node : -1
      const heldB = grab?.rope === pairs[m + 2] ? grab.node : -1
      const w0 = fixed(one, i, heldA) ? 0 : 1 - s
      const w1 = fixed(one, i + 1, heldA) ? 0 : s
      const w2 = fixed(two, j, heldB) ? 0 : 1 - t
      const w3 = fixed(two, j + 1, heldB) ? 0 : t
      const sum = w0 * (1 - s) + w1 * s + w2 * (1 - t) + w3 * t
      if (sum < 1e-9) continue
      const push = (reach - d) / d / sum
      one.touch[i] = one.touch[i + 1] = two.touch[j] = two.touch[j + 1] = 1
      for (let c = 0; c < 3; c++) {
        const dir = (c === 0 ? x : c === 1 ? y : z) * push
        a[ia + c] += dir * w0
        a[ia + 3 + c] += dir * w1
        b[ib + c] -= dir * w2
        b[ib + 3 + c] -= dir * w3
      }
    }

    // 바닥과 상자
    ropes.forEach((rope, k) => {
      const held = grab?.rope === k ? grab.node : -1
      const { p, r } = rope
      for (let i = 0; i < rope.n; i++) {
        if (fixed(rope, i, held)) continue
        const j = i * 3
        const low = i === 0 ? PLUG_REST : r
        if (p[j + 1] < low) {
          p[j + 1] = low
          rope.touch[i] = 1
        }
        for (const box of boxes) {
          // 상자의 가운데에서 본 자리. 돌아간 상자면 상자와 같이 돌려서 본다
          const mx = (box.min[0] + box.max[0]) / 2
          const mz = (box.min[2] + box.max[2]) / 2
          const cos = Math.cos(box.turn ?? 0)
          const sin = Math.sin(box.turn ?? 0)
          const dx = p[j] - mx
          const dz = p[j + 2] - mz
          const lx = dx * cos - dz * sin
          const lz = dx * sin + dz * cos
          const hx = (box.max[0] - box.min[0]) / 2 + r
          const hz = (box.max[2] - box.min[2]) / 2 + r
          const top = box.max[1] + r - p[j + 1]
          if (Math.abs(lx) >= hx || Math.abs(lz) >= hz || top <= 0 || p[j + 1] < box.min[1] - r)
            continue
          const outX = hx - Math.abs(lx)
          const outZ = hz - Math.abs(lz)
          rope.touch[i] = 1
          if (top <= outX && top <= outZ) {
            p[j + 1] += top
            if (box.slippery) {
              // 긴 쪽 가장자리 가운데 가까운 데로 조금씩 민다. 몇 단계 뒤에는 옆으로 떨어진다
              const slide = (lx < 0 ? -1 : 1) * SLIDE
              p[j] += slide * cos
              p[j + 2] -= slide * sin
            }
            continue
          }
          const nx = outX <= outZ ? Math.sign(lx || 1) * hx : lx
          const nz = outX <= outZ ? lz : Math.sign(lz || 1) * hz
          p[j] = mx + nx * cos + nz * sin
          p[j + 2] = mz - nx * sin + nz * cos
        }
      }
    })
  }

  let most = 0
  for (const rope of ropes) {
    for (let j = 0; j < rope.n * 3; j += 3) {
      const moved = Math.hypot(
        rope.p[j] - rope.q[j],
        rope.p[j + 1] - rope.q[j + 1],
        rope.p[j + 2] - rope.q[j + 2],
      )
      if (moved > most) most = moved
    }
  }
  return most
}

/** 화면 없이 줄을 가라앉힌다. 거의 움직이지 않게 되면 멈춘다. 돈 단계의 수를 돌려준다 */
export function settle(
  ropes: readonly Rope[],
  boxes: readonly Box[],
  maxSteps = 600,
  ties: readonly Tie[] = [],
): number {
  let calm = 0
  for (let i = 0; i < maxSteps; i++) {
    calm = step(ropes, boxes, 1 / 60, null, ties) < 0.0003 ? calm + 1 : 0
    if (calm >= 12) return i + 1
  }
  return maxSteps
}

/**
 * 잡은 마디를 끌어다 놓을 수 있는 자리로 줄인다. 묶인 끝에서 줄의 길이보다 멀리는 못 간다.
 * 줄이 팽팽해지면 거기서 멈춘다(늘어나지 않는다)
 */
export function reachable(rope: Rope, node: number, want: Vec3): Vec3 {
  const at: Vec3 = [...want]
  const ties: [Vec3 | null, number][] = [
    [node === 0 ? null : rope.start, node * SEG],
    [rope.end, (rope.n - 1 - node) * SEG],
  ]
  for (let pass = 0; pass < 2; pass++) {
    for (const [tie, slack] of ties) {
      if (!tie) continue
      const d = Math.hypot(at[0] - tie[0], at[1] - tie[1], at[2] - tie[2])
      const most = slack * 0.985
      if (d <= most) continue
      for (let c = 0; c < 3; c++) at[c] = tie[c] + ((at[c] - tie[c]) * most) / d
    }
  }
  return at
}

// ── 정리됐는지 ──

/** 묶은 곳에서 이만큼(마디 수) 안의 겹침은 엇갈림으로 세지 않는다 */
const TIED_NEAR = 8

const turn = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number) =>
  (bx - ax) * (cz - az) - (bz - az) * (cx - ax)

/**
 * 위에서 내려다봤을 때 선끼리 엇갈린 곳의 수. 한 줄이 제 몸과 꼬인 것도 센다.
 * 0이면 가지런하다: 어느 선이 어디로 가는지 겹치는 데 없이 보인다
 */
export function crossings(ropes: readonly Rope[], ties: readonly Tie[] = []): number {
  // 찍찍이로 묶은 곳 둘레에서는 선이 붙어 다녀서 겹쳐 보인다. 거기는 세지 않는다
  const bound = (k: number, i: number, m: number, j: number) =>
    ties.some(
      (tie) =>
        tie.members.some(([rope, node]) => rope === k && Math.abs(node - i) < TIED_NEAR) &&
        tie.members.some(([rope, node]) => rope === m && Math.abs(node - j) < TIED_NEAR),
    )
  let count = 0
  for (let k = 0; k < ropes.length; k++) {
    const a = ropes[k].p
    for (let i = 0; i + 1 < ropes[k].n; i++) {
      const ax = a[i * 3]
      const az = a[i * 3 + 2]
      const bx = a[i * 3 + 3]
      const bz = a[i * 3 + 5]
      for (let m = k; m < ropes.length; m++) {
        const b = ropes[m].p
        for (let j = m === k ? i + 3 : 0; j + 1 < ropes[m].n; j++) {
          const cx = b[j * 3]
          const cz = b[j * 3 + 2]
          const dx = b[j * 3 + 3]
          const dz = b[j * 3 + 5]
          if (
            turn(ax, az, bx, bz, cx, cz) * turn(ax, az, bx, bz, dx, dz) < 0 &&
            turn(cx, cz, dx, dz, ax, az) * turn(cx, cz, dx, dz, bx, bz) < 0 &&
            !bound(k, i, m, j)
          )
            count++
        }
      }
    }
  }
  return count
}
