import {
  Color,
  Float32BufferAttribute,
  Matrix3,
  Vector3,
  type BufferGeometry,
  type Matrix4,
} from 'three'
import { ROOM_PROBES } from './roomProbes'

/**
 * 방 안의 자리마다 어느 쪽에서 빛이 얼마나 오는지. 방의 조명을 구운 것과 같은 Blender 장면(assets-src/room/room.blend)에서
 * 작은 상자를 격자로 놓고 여섯 면에 닿는 빛을 구웠다(roomProbes.ts, 만든 법은 assets-src/CREDITS.md).
 * 방(room_lightmap.png)에 굽지 않은 물건이 이것으로 놓인 자리와 방향에 맞는 빛을 받는다.
 */

const [X0, DX, NX] = ROOM_PROBES.xs
const [Z0, DZ, NZ] = ROOM_PROBES.zs
const YS = ROOM_PROBES.ys
const DATA = ROOM_PROBES.data

/** 가구 속에 묻힌 상자(여섯 면이 모두 캄캄하다)는 쓰지 않는다 */
const LIT = Array.from({ length: DATA.length / 18 }, (_, i) => {
  let sum = 0
  for (let k = 0; k < 18; k++) sum += DATA[i * 18 + k]
  return sum > 60
})

/** 낮에 전등을 끈 상태로 구운 빛에 곱하는 색. 밤과 천장등을 흉내 낸다(Room과 같이 쓴다) */
const TINT = {
  day: new Color(1, 1, 1),
  dayLit: new Color(1.12, 1.08, 1),
  night: new Color(0.2, 0.22, 0.32),
  nightLit: new Color(0.8, 0.76, 0.68),
}
export const roomTint = (night: boolean, ceilingLight: boolean) =>
  night ? (ceilingLight ? TINT.nightLit : TINT.night) : ceilingLight ? TINT.dayLit : TINT.day

const sum = [0, 0, 0]

/** 그 자리에서 normal 쪽을 보는 면이 받는 빛. 둘레 여덟 상자의 값을 거리에 따라 섞는다 */
export function lightAt(p: Vector3, normal: Vector3, out: Color): Color {
  const fx = Math.min(NX - 1, Math.max(0, (p.x - X0) / DX))
  const fz = Math.min(NZ - 1, Math.max(0, (p.z - Z0) / DZ))
  const ix = Math.min(NX - 2, Math.floor(fx))
  const iz = Math.min(NZ - 2, Math.floor(fz))
  let iy = 0
  while (iy < YS.length - 2 && p.y > YS[iy + 1]) iy++
  const ty = Math.min(1, Math.max(0, (p.y - YS[iy]) / (YS[iy + 1] - YS[iy])))
  const n = [normal.x, normal.y, normal.z]
  let total = 0
  sum[0] = sum[1] = sum[2] = 0
  for (let c = 0; c < 8; c++) {
    const cx = c & 1
    const cy = (c >> 1) & 1
    const cz = c >> 2
    const i = ((iy + cy) * NZ + iz + cz) * NX + ix + cx
    if (!LIT[i]) continue
    const w =
      (cx ? fx - ix : 1 - fx + ix) * (cy ? ty : 1 - ty) * (cz ? fz - iz : 1 - fz + iz) + 1e-4
    total += w
    for (let axis = 0; axis < 3; axis++) {
      // 면 차례는 +x, -x, +y, -y, +z, -z. 값은 제곱근으로 줄여 0~255로 적혀 있다
      const at = (i * 6 + axis * 2 + (n[axis] > 0 ? 0 : 1)) * 3
      const share = w * n[axis] * n[axis]
      for (let k = 0; k < 3; k++) sum[k] += share * (DATA[at + k] / 255) ** 2
    }
  }
  return total > 0
    ? out.setRGB(sum[0] / total, sum[1] / total, sum[2] / total)
    : out.setScalar(0.08)
}

const point = new Vector3()
const facing = new Vector3()
const turn = new Matrix3()
const light = new Color()

/**
 * 물체의 꼭짓점마다 그 자리의 빛을 색으로 적는다. world는 물체가 방에서 놓인 자리다.
 * 물체에 구운 그늘(glb의 꼭짓점 색)이 있으면 처음 한 번 따로 적어 두고 매번 곱한다.
 */
export function relight(geometry: BufferGeometry, world: Matrix4) {
  const { position, normal, color } = geometry.attributes
  if (!geometry.userData.shade) {
    geometry.userData.shade = Float32Array.from({ length: position.count }, (_, i) =>
      color ? color.getX(i) : 1,
    )
    geometry.setAttribute('color', new Float32BufferAttribute(position.count * 3, 3))
  }
  const shade = geometry.userData.shade as Float32Array
  const colors = geometry.attributes.color
  turn.getNormalMatrix(world)
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(world)
    facing.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize()
    lightAt(point, facing, light)
    colors.setXYZ(i, light.r * shade[i], light.g * shade[i], light.b * shade[i])
  }
  colors.needsUpdate = true
}
