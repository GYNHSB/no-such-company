// 줄을 그리는 관과 그림자 띠. 마디 수가 정해져 있어서 모양을 새로 만들지 않고 꼭짓점의 자리만 고쳐 적는다.
import { BufferAttribute, BufferGeometry, Vector3 } from 'three'
import { resample, type Vec3 } from './rope'

/** 관의 둘레를 나누는 수 */
const RING = 7

const up = new Vector3(0, 1, 0)
const tangent = new Vector3()
const side = new Vector3()
const over = new Vector3()

/** 마디 수가 정해진 관. 모양을 새로 만들지 않고 꼭짓점의 자리만 고쳐 적는다 */
export function tubeOf(count: number) {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * RING * 3), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(count * RING * 3), 3))
  const index: number[] = []
  for (let i = 0; i + 1 < count; i++) {
    for (let j = 0; j < RING; j++) {
      const a = i * RING + j
      const b = i * RING + ((j + 1) % RING)
      index.push(a, a + RING, b, b, a + RING, b + RING)
    }
  }
  geometry.setIndex(index)
  return geometry
}

/** 바닥에 까는 그림자 띠. 마디마다 양옆에 꼭짓점 둘 */
export function ribbonOf(count: number) {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 2 * 3), 3))
  const index: number[] = []
  for (let i = 0; i + 1 < count; i++)
    index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3)
  geometry.setIndex(index)
  return geometry
}

/** 마디의 자리(p)를 따라 관과 그림자 띠를 다시 적는다 */
export function draw(
  p: ArrayLike<number>,
  count: number,
  r: number,
  tube: BufferGeometry,
  ribbon?: BufferGeometry,
) {
  const position = tube.attributes.position.array as Float32Array
  const normal = tube.attributes.normal.array as Float32Array
  const flat = ribbon && (ribbon.attributes.position.array as Float32Array)
  for (let i = 0; i < count; i++) {
    const before = Math.max(0, i - 1) * 3
    const after = Math.min(count - 1, i + 1) * 3
    tangent.set(p[after] - p[before], p[after + 1] - p[before + 1], p[after + 2] - p[before + 2])
    if (tangent.lengthSq() < 1e-12) tangent.set(1, 0, 0)
    tangent.normalize()
    side.crossVectors(up, tangent)
    if (side.lengthSq() < 1e-6) side.set(0, 0, 1)
    side.normalize()
    over.crossVectors(tangent, side)
    const x = p[i * 3]
    const y = p[i * 3 + 1]
    const z = p[i * 3 + 2]
    for (let j = 0; j < RING; j++) {
      const angle = (j / RING) * Math.PI * 2
      const c = Math.cos(angle)
      const s = Math.sin(angle)
      const at = (i * RING + j) * 3
      const nx = side.x * c + over.x * s
      const ny = side.y * c + over.y * s
      const nz = side.z * c + over.z * s
      normal[at] = nx
      normal[at + 1] = ny
      normal[at + 2] = nz
      position[at] = x + nx * r
      position[at + 1] = y + ny * r
      position[at + 2] = z + nz * r
    }
    if (flat) {
      // 높이 든 선일수록 그림자가 넓고, 책상 위로 올라간 선에는 그림자를 깔지 않는다
      const half = y > 0.5 ? 0 : r * (1.5 + y * 14)
      flat.set([x - side.x * half, 0.0016, z - side.z * half], i * 6)
      flat.set([x + side.x * half, 0.0016, z + side.z * half], i * 6 + 3)
    }
  }
  tube.attributes.position.needsUpdate = true
  tube.attributes.normal.needsUpdate = true
  if (ribbon) ribbon.attributes.position.needsUpdate = true
}

/** 움직이지 않는 선(책상 위로 올라가는 부분, 벽 콘센트로 가는 선)을 한 번 그린다 */
export function fixedTube(points: Vec3[], r: number) {
  const even = resample(points, Math.max(2, Math.round(points.length * 6)))
  const tube = tubeOf(even.length)
  draw(even.flat(), even.length, r, tube)
  return tube
}
