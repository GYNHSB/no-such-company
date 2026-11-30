import { describe, expect, it } from 'vitest'
import { PLUG_IDS } from '@/data/plugs'
import { ropeBoxes, ROPE_LENGTH } from '@/game/world/powerStrip'
import { buildRopes, HOME_SOCKETS, saveOf } from './layout'
import { crossings, reachable, ropeOf, SEG, step, type Rope, type Vec3 } from './rope'

const line = (from: Vec3, to: Vec3, count: number): Vec3[] =>
  Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1)
    return [
      from[0] + (to[0] - from[0]) * t,
      from[1] + (to[1] - from[1]) * t,
      from[2] + (to[2] - from[2]) * t,
    ]
  })

const gaps = (rope: Rope) =>
  Array.from({ length: rope.n - 1 }, (_, i) =>
    Math.hypot(
      rope.p[i * 3 + 3] - rope.p[i * 3],
      rope.p[i * 3 + 4] - rope.p[i * 3 + 1],
      rope.p[i * 3 + 5] - rope.p[i * 3 + 2],
    ),
  )

describe('엇갈림 세기', () => {
  const flat = (from: Vec3, to: Vec3) => ropeOf(line(from, to, 11), 0.004, from, to)

  it('열십자로 겹친 두 줄은 한 번 엇갈린다', () => {
    expect(
      crossings([flat([0, 0, -0.15], [0, 0, 0.15]), flat([-0.143, 0, 0.01], [0.157, 0, 0.01])]),
    ).toBe(1)
  })

  it('나란한 두 줄은 엇갈리지 않는다', () => {
    expect(crossings([flat([0, 0, 0], [0.3, 0, 0]), flat([0, 0, 0.05], [0.3, 0, 0.05])])).toBe(0)
  })
})

describe('찍찍이와 상자', () => {
  const flat = (from: Vec3, to: Vec3) => ropeOf(line(from, to, 21), 0.0045, from, to)

  it('묶인 두 줄은 한쪽을 끌면 같이 간다', () => {
    const ropes = [
      flat([0, 0.0045, 0], [0.6, 0.0045, 0]),
      flat([0, 0.0045, 0.02], [0.6, 0.0045, 0.02]),
    ]
    const ties = [
      {
        members: [
          [0, 10],
          [1, 10],
        ] as [number, number][],
      },
    ]
    // 느슨하게 만든 뒤(끝을 당겨 놓고) 첫 줄의 묶인 자리 옆을 옆으로 끈다
    for (const rope of ropes) rope.end = [0.5, rope.end[1], rope.end[2]]
    const at: Vec3 = [0.25, 0.05, 0.12]
    for (let i = 0; i < 240; i++) step(ropes, [], 1 / 120, { rope: 0, node: 10, at }, ties)
    const apart = Math.hypot(
      ropes[0].p[30] - ropes[1].p[30],
      ropes[0].p[31] - ropes[1].p[31],
      ropes[0].p[32] - ropes[1].p[32],
    )
    expect(apart).toBeLessThan(0.025)
    expect(ropes[1].p[32]).toBeGreaterThan(0.08)
  })

  it('묶은 곳 둘레의 겹침은 엇갈림으로 세지 않는다', () => {
    const ropes = [flat([0, 0, -0.15], [0, 0, 0.15]), flat([-0.143, 0, 0.01], [0.157, 0, 0.01])]
    expect(
      crossings(ropes, [
        {
          members: [
            [0, 10],
            [1, 10],
          ],
        },
      ]),
    ).toBe(0)
  })

  it('돌아간 상자 안으로 들어가지 못한다', () => {
    // 45도 돌아간 길쭉한 상자 한가운데 위에서 줄을 떨어뜨린다
    const rope = flat([-0.3, 0.2, 0], [0.3, 0.2, 0])
    rope.end = [0.25, 0.0045, 0]
    rope.start = [-0.25, 0.0045, 0]
    const box = {
      min: [-0.03, 0, -0.35] as Vec3,
      max: [0.03, 0.04, 0.35] as Vec3,
      turn: Math.PI / 4,
    }
    for (let i = 0; i < 300; i++) step([rope], [box], 1 / 120)
    for (let n = 1; n < rope.n - 1; n++) {
      const [x, y, z] = [rope.p[n * 3], rope.p[n * 3 + 1], rope.p[n * 3 + 2]]
      const lx = x * Math.SQRT1_2 - z * Math.SQRT1_2
      const lz = x * Math.SQRT1_2 + z * Math.SQRT1_2
      const inside = Math.abs(lx) < 0.03 && Math.abs(lz) < 0.35 && y < 0.04
      expect(inside).toBe(false)
    }
  })
})

describe('방의 전선 여섯 가닥', () => {
  const ropes = buildRopes(null, HOME_SOCKETS, [], {})

  it('처음에는 서로 얽혀 있다', () => {
    expect(crossings(ropes)).toBeGreaterThanOrEqual(4)
  })

  it('가라앉은 뒤에도 길이가 그대로고, 바닥을 뚫지 않고, 값이 터지지 않는다', () => {
    expect(ropes).toHaveLength(PLUG_IDS.length + 1)
    ropes.forEach((rope, i) => {
      if (PLUG_IDS[i]) expect(rope.n).toBe(Math.round(ROPE_LENGTH[PLUG_IDS[i]] / SEG) + 1)
      for (const gap of gaps(rope)) {
        expect(gap).toBeGreaterThan(SEG * 0.9)
        expect(gap).toBeLessThan(SEG * 1.1)
      }
      for (let n = 0; n < rope.n; n++) {
        expect(Number.isFinite(rope.p[n * 3])).toBe(true)
        expect(rope.p[n * 3 + 1]).toBeGreaterThan(rope.r - 0.002)
        // 서쪽 벽 안으로 들어가지 않는다
        expect(rope.p[n * 3]).toBeGreaterThan(-1.99)
      }
    })
  })

  it('저장한 모양에서 다시 만들면 거의 같은 자리에 있다', () => {
    const again = buildRopes(saveOf(ropes), HOME_SOCKETS, [], {})
    again.forEach((rope, i) => {
      for (let j = 0; j < rope.n * 3; j++) expect(rope.p[j]).toBeCloseTo(ropes[i].p[j], 1)
    })
  })

  it('플러그를 뽑으면 첫 마디가 바닥으로 떨어진다', () => {
    const pulled = buildRopes(saveOf(ropes), HOME_SOCKETS, ['router'], {})
    const router = pulled[PLUG_IDS.indexOf('router')]
    expect(router.start).toBeNull()
    expect(router.p[1]).toBeLessThan(0.03)
  })

  it('방에서 뽑은 플러그와 그 선은 멀티탭 위에 걸쳐 있지 않다', () => {
    const pulled = buildRopes(saveOf(ropes), HOME_SOCKETS, ['router', 'fan'], {})
    const [strip] = ropeBoxes().filter((box) => box.slippery)
    for (const id of ['router', 'fan'] as const) {
      const rope = pulled[PLUG_IDS.indexOf(id)]
      for (let n = 0; n < rope.n; n++) {
        const over =
          rope.p[n * 3] > strip.min[0] &&
          rope.p[n * 3] < strip.max[0] &&
          rope.p[n * 3 + 2] > strip.min[2] &&
          rope.p[n * 3 + 2] < strip.max[2]
        expect(over).toBe(false)
      }
    }
  })

  it('한 마디를 잡아 들어 올리면 그 마디가 손을 따라오고 줄은 늘어나지 않는다', () => {
    const lifted = buildRopes(saveOf(ropes), HOME_SOCKETS, [], {})
    const k = PLUG_IDS.indexOf('fan')
    const node = Math.floor(lifted[k].n / 2)
    const want: Vec3 = [lifted[k].p[node * 3], 0.2, lifted[k].p[node * 3 + 2]]
    const at = reachable(lifted[k], node, want)
    for (let i = 0; i < 120; i++) step(lifted, ropeBoxes(), 1 / 60, { rope: k, node, at })
    expect(lifted[k].p[node * 3 + 1]).toBeCloseTo(at[1], 3)
    for (const gap of gaps(lifted[k])) expect(gap).toBeLessThan(SEG * 1.15)
  })
})
