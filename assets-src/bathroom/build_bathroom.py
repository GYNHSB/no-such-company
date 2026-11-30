# 화장실(bathroom.blend / bathroom.glb / bathroom_lightmap.png)을 처음부터 만든다.
# 좌표는 room.blend와 같은 월드 좌표(Blender, Z 위, 미터). 방 동쪽 벽(x=2.0~2.1)의 화장실 문 뒤에 붙는다.
# 실행: blender -b --python build_bathroom.py  (환경 변수 ROOM_BLEND, OUT_DIR, PREVIEW_DIR)
import bpy, bmesh, math, os
import numpy as np
from mathutils import Vector, Matrix

ROOM_BLEND = os.environ['ROOM_BLEND']
OUT_DIR = os.environ['OUT_DIR']          # 결과(blend, glb, lightmap)를 둘 곳
PREVIEW_DIR = os.environ['PREVIEW_DIR']  # 확인용 렌더
SAMPLES = int(os.environ.get('SAMPLES', '256'))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'

# ---------- 치수 ----------
X0, X1 = 2.10, 3.80   # 서쪽(방과 맞닿은 벽) 안쪽 면, 동쪽 벽 안쪽 면
Y0, Y1 = -0.55, 1.60  # 남쪽, 북쪽 벽 안쪽 면
H = 2.30              # 천장 높이(방은 2.4, 화장실은 천장재를 대서 조금 낮다)
DY0, DY1, DH = 0.63, 1.45, 2.06  # 문 구멍(방 쪽 bathroom_door와 같은 자리)

# ---------- 방의 타일 무늬를 가져온다 ----------
with bpy.data.libraries.load(ROOM_BLEND) as (src, dst):
    dst.images = ['tex_tiles_ffffff', 'tex_tiles_c9c7c2']
TILE_WALL, TILE_FLOOR = dst.images

def lin(hexstr):
    c = [int(hexstr[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]

def material(name, color=None, image=None, rough=0.85, metal=0.0, alpha=1.0, emission=None):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    nt = m.node_tree
    b = nt.nodes.get('Principled BSDF')
    if color:
        b.inputs['Base Color'].default_value = (*lin(color), 1)
    if image:
        tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = image
        uv = nt.nodes.new('ShaderNodeUVMap'); uv.uv_map = 'UVMap'
        nt.links.new(uv.outputs['UV'], tex.inputs['Vector'])
        nt.links.new(tex.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        try:
            m.surface_render_method = 'BLENDED'
        except Exception:
            m.blend_method = 'BLEND'
    if emission:
        b.inputs['Base Color'].default_value = (0, 0, 0, 1)
        b.inputs['Emission Color'].default_value = (*lin(emission), 1)
        b.inputs['Emission Strength'].default_value = 1.0
    return m

# 방과 같은 이름 규칙(color_색, tiles_색, glow_색). 색은 방에서 쓰는 것 위주로 고른다
M = {
    'wall': material('tiles_ffffff', image=TILE_WALL),
    'floor': material('tiles_c9c7c2', image=TILE_FLOOR),
    'ceiling': material('color_f8f6f0', 'f8f6f0'),
    'ceramic': material('color_f7f5ef', 'f7f5ef'),
    'ceramic_in': material('color_c9c6be', 'c9c6be'),
    'chrome': material('color_cfd2d6', 'cfd2d6'),
    'metal': material('color_a7abb1', 'a7abb1'),
    'dark': material('color_55585e', '55585e'),
    'frame': material('color_efebe1', 'efebe1'),
    'trim': material('color_e9e6df', 'e9e6df'),
    'water': material('water_c5d8dc', 'c5d8dc'),
    'towel': material('color_f1efea', 'f1efea'),
    'tag': material('color_b8c3cf', 'b8c3cf'),
    # 굽지 않는 물건(문짝, 방 쪽 스위치)은 구운 빛 없이 이 색 그대로 보인다. 방의 구운 밝기에 맞춰 어둡게 둔다
    # 문짝은 화장실 쪽 면(밝다)과 방 쪽 면(어둡다)의 색을 따로 둔다
    'leaf': material('color_a8a398', 'a8a398'),
    'leaf_room': material('color_857f76', '857f76'),
    'leaf_metal': material('color_7d8187', '7d8187'),
    'frame_flat': material('color_9d988e', '9d988e'),
    'switch': material('color_8e8c87', '8e8c87'),
    'bottle_a': material('color_6d7a6a', '6d7a6a'),
    'bottle_b': material('color_e9e5dc', 'e9e5dc'),
    'lamp': material('glow_fffaf0', emission='fffaf0'),
}

# 김이 서린 거울: 옅은 회청색 위에 얼룩과 물방울이 흘러내린 자국. 아무것도 비치지 않는다
def fog_image(size=256):
    rng = np.random.default_rng(7)
    y, x = np.mgrid[0:size, 0:size] / size
    base = 0.80 + 0.03 * np.sin(x * 9 + y * 4) * np.cos(y * 7)
    blot = np.zeros((size, size))
    for _ in range(40):
        cx, cy, r = rng.random(), rng.random(), 0.04 + rng.random() * 0.12
        blot += np.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (r * r)) * rng.uniform(-0.04, 0.05)
    base += blot
    # 물방울 자국: 위에서 아래로 흘러내린 가는 줄(조금 더 맑아서 어둡게 보인다)
    for _ in range(26):
        cx = rng.random(); top = rng.uniform(0.2, 0.95); length = rng.uniform(0.1, 0.5)
        w = rng.uniform(0.003, 0.008)
        line = np.exp(-((x - cx) ** 2) / (w * w)) * ((y < top) & (y > top - length))
        base -= line * rng.uniform(0.08, 0.16)
        base -= np.exp(-((x - cx) ** 2 + (y - (top - length)) ** 2) / (2.2 * w) ** 2) * 0.15
    base = np.clip(base, 0.55, 0.92)
    rgba = np.stack([base * 0.97, base, base * 1.02, np.ones_like(base)], axis=-1).astype(np.float32)
    img = bpy.data.images.new('tex_mirror_fog', size, size)
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    return img

M['mirror'] = material('mirror_fog', image=fog_image(), rough=0.9)

# ---------- 메시 만들기 도우미 ----------
def to_object(name, bm, mats, location=(0, 0, 0)):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    for m in mats:
        me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    o.location = location
    return o

def box(name, mn, mx, mat):
    mn, mx = Vector(mn), Vector(mx)
    size, center = mx - mn, (mn + mx) / 2
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size.x, v.co.y * size.y, v.co.z * size.z))
    return to_object(name, bm, [mat], center)

def cylinder(name, center, r, depth, mat, axis='Z', r2=None, segs=24, scale=(1, 1, 1), rot=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r if r2 is None else r2, depth=depth)
    S = Matrix.Diagonal((*scale, 1))
    R = {'Z': Matrix.Identity(4), 'X': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'Y': Matrix.Rotation(math.pi / 2, 4, 'X')}[axis]
    if rot:
        R = rot @ R
    bmesh.ops.transform(bm, matrix=R @ S, verts=bm.verts)
    return to_object(name, bm, [mat], center)

def sphere(name, center, r, mat, scale=(1, 1, 1)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=16, radius=r)
    bmesh.ops.transform(bm, matrix=Matrix.Diagonal((*scale, 1)), verts=bm.verts)
    return to_object(name, bm, [mat], center)

def torus(name, center, major, minor, mat, scale=(1, 1, 1), seg=40, ring=12):
    bm = bmesh.new()
    rings = []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        loop = []
        for j in range(ring):
            b = 2 * math.pi * j / ring
            p = Vector(((major + minor * math.cos(b)) * math.cos(a), (major + minor * math.cos(b)) * math.sin(a), minor * math.sin(b)))
            loop.append(bm.verts.new(Vector((p.x * scale[0], p.y * scale[1], p.z * scale[2]))))
        rings.append(loop)
    for i in range(seg):
        for j in range(ring):
            a, b = rings[i], rings[(i + 1) % seg]
            bm.faces.new((a[j], b[j], b[(j + 1) % ring], a[(j + 1) % ring]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return to_object(name, bm, [mat], center)

def quads(name, faces, mat, uv_scale=None):
    """faces: [(네 꼭짓점, 안쪽을 보는 방향)] 한 면짜리 판. 화장실 안에서만 보이도록 법선을 안쪽으로 둔다"""
    bm = bmesh.new()
    for corners, inward in faces:
        f = bm.faces.new([bm.verts.new(Vector(c)) for c in corners])
        f.normal_update()
        if f.normal.dot(Vector(inward)) < 0:
            f.normal_flip()
    return to_object(name, bm, [mat])

def cut(target, cutter):
    mod = target.modifiers.new('cut', 'BOOLEAN')
    mod.operation = 'DIFFERENCE'; mod.object = cutter; mod.solver = 'EXACT'
    with bpy.context.temp_override(object=target, active_object=target):
        bpy.ops.object.modifier_apply(modifier='cut')
    bpy.data.objects.remove(cutter)

def join(name, parts, origin):
    if len(parts) > 1:
        _join(parts)
    o = parts[0]
    o.name = name; o.data.name = name
    shift = Vector(origin) - o.location
    o.data.transform(Matrix.Translation(-shift))
    o.location = Vector(origin)
    return o

def _join(parts):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    with bpy.context.temp_override(active_object=parts[0], selected_editable_objects=parts, selected_objects=parts):
        bpy.ops.object.join()

def box_uv(o, per_meter):
    """월드 크기에 맞춘 상자 투영 UV. 타일이 물체 크기와 상관없이 같은 크기로 보인다"""
    me = o.data
    uv = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        n = p.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            co = o.matrix_world @ me.vertices[me.loops[li].vertex_index].co
            u, v = {0: (co.y, co.z), 1: (co.x, co.z), 2: (co.x, co.y)}[ax]
            uv.data[li].uv = (u * per_meter, v * per_meter)

def bevel(o, width, segs=4):
    """모서리를 둥글게 깎는다"""
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=width, segments=segs, affect='EDGES', profile=0.5)
    bm.to_mesh(o.data); bm.free()

def cloth(name, profile, x0, x1, mat, thick=0.008, nx=24):
    """profile: 위에서 본 단면이 아니라 옆(y-z)에서 본 천의 선. x0~x1로 늘이고, 아래로 갈수록 잔주름이 진다"""
    bm = bmesh.new()
    top = max(z for _, z, _ in profile)
    rows = []
    for i in range(nx + 1):
        x = x0 + (x1 - x0) * i / nx
        t = i / nx
        row = []
        for y, z, side in profile:
            drop = (top - z) / 0.5  # 봉에서 내려온 정도(0~1)
            wave = 0.005 * math.sin(t * math.pi * 5 + 0.7) * drop + 0.003 * math.sin(t * math.pi * 11) * drop
            row.append(bm.verts.new(Vector((x, y + side * wave, z - 0.006 * drop * math.sin(t * math.pi)))))
        rows.append(row)
    for i in range(nx):
        for j in range(len(profile) - 1):
            bm.faces.new((rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]))
    o = to_object(name, bm, [mat])
    mod = o.modifiers.new('thick', 'SOLIDIFY'); mod.thickness = thick; mod.offset = 0
    with bpy.context.temp_override(object=o, active_object=o):
        bpy.ops.object.modifier_apply(modifier='thick')
    return o

def empty(name, loc):
    e = bpy.data.objects.new(name, None)
    e.location = loc; e.empty_display_size = 0.05
    scene.collection.objects.link(e)
    return e

# ---------- 벽, 바닥, 천장 ----------
walls = quads('bath_walls', [
    # 서쪽(방 쪽) 벽: 문 구멍을 남기고 세 장
    ([(X0, Y0, 0), (X0, DY0, 0), (X0, DY0, H), (X0, Y0, H)], (1, 0, 0)),
    ([(X0, DY1, 0), (X0, Y1, 0), (X0, Y1, H), (X0, DY1, H)], (1, 0, 0)),
    ([(X0, DY0, DH), (X0, DY1, DH), (X0, DY1, H), (X0, DY0, H)], (1, 0, 0)),
    ([(X1, Y0, 0), (X1, Y1, 0), (X1, Y1, H), (X1, Y0, H)], (-1, 0, 0)),
    ([(X0, Y0, 0), (X1, Y0, 0), (X1, Y0, H), (X0, Y0, H)], (0, 1, 0)),
    ([(X0, Y1, 0), (X1, Y1, 0), (X1, Y1, H), (X0, Y1, H)], (0, -1, 0)),
], M['wall'])
box_uv(walls, 1 / 1.2)  # 무늬 한 장(타일 4줄)이 1.2m → 타일 한 장 30cm
floor = quads('bath_floor', [([(X0, Y0, 0), (X1, Y0, 0), (X1, Y1, 0), (X0, Y1, 0)], (0, 0, 1))], M['floor'])
box_uv(floor, 2.5)  # 방 현관과 같은 비율(타일 10cm)
ceiling = quads('bath_ceiling', [([(X0, Y0, H), (X1, Y0, H), (X1, Y1, H), (X0, Y1, H)], (0, 0, -1))], M['ceiling'])

# ---------- 문 ----------
# 방 쪽 문틀(bathroom_door의 테두리) 안쪽이 지나다니는 구멍이다. 그 사이 벽 두께(x 2.0~2.1)를 문틀로 감싼다
HY0, HY1 = 0.69, 1.39  # 지나다니는 구멍(방 쪽 문틀 안쪽)
# 문틀과 문짝은 방과 화장실 양쪽에서 보이므로 조명을 굽지 않는다(구우면 방 쪽 면이 화장실 불빛만 받아 까매진다)
# 방 쪽 문틀의 안쪽 면(어둡게 구워져 검은 줄로 보인다)을 1mm 앞에서 덮도록 x 1.952부터, 구멍 쪽으로 1mm 내민다
door_frame = join('bath_door_frame', [
    box('jamb_l', (1.952, DY0, 0), (X0 + 0.025, HY0 + 0.001, DH), M['frame_flat']),
    box('jamb_r', (1.952, HY1 - 0.001, 0), (X0 + 0.025, DY1, DH), M['frame_flat']),
    box('jamb_t', (1.952, DY0, 1.999), (X0 + 0.025, DY1, DH), M['frame_flat']),
    box('threshold', (2.0, HY0, 0), (X0 + 0.15, HY1, 0.012), M['frame_flat']),
], (X0, 1.04, 1.0))
# 문짝: 지금 게임은 열지 않고, 누르면 화면이 어두워졌다가 방으로 옮겨진다.
# 원점을 경첩(북쪽 끝, 화장실 쪽 면)에 둬서 나중에 열게 하려면 Z축으로 돌리면 된다(+90도가 화장실 안쪽으로 활짝)
leaf_box = box('leaf', (2.062, HY0 + 0.003, 0.012), (X0, HY1 - 0.003, 1.997), M['leaf'])
leaf_box.data.materials.append(M['leaf_room'])
for p in leaf_box.data.polygons:
    if p.normal.x < -0.5:
        p.material_index = 1
door_leaf = join('interact_bath_door', [
    leaf_box,
    cylinder('rose_in', (X0 + 0.005, 0.76, 1.0), 0.028, 0.01, M['leaf_metal'], axis='X'),
    cylinder('lever_in', (X0 + 0.02, 0.81, 1.0), 0.009, 0.11, M['leaf_metal'], axis='Y'),
    cylinder('rose_out', (2.057, 0.76, 1.0), 0.028, 0.01, M['leaf_metal'], axis='X'),
    cylinder('lever_out', (2.042, 0.81, 1.0), 0.009, 0.11, M['leaf_metal'], axis='Y'),
], (X0, HY1, 0.0))
# 화장실 불 스위치: 방 쪽 벽, 문 옆(남쪽). 방 쪽이라 굽지 않는다
light_switch = join('bath_light_switch', [
    box('switch_plate', (1.988, 0.45, 1.14), (2.0, 0.53, 1.26), M['switch']),
    box('switch_key', (1.982, 0.465, 1.17), (1.988, 0.515, 1.23), M['switch']),
], (1.99, 0.49, 1.2))
NO_BAKE = {'bath_door_frame', 'interact_bath_door', 'bath_light_switch'}

# ---------- 변기 (문을 열면 정면, 동쪽 벽 북쪽) ----------
TY = 1.05
bowl = cylinder('bowl', (3.37, TY, 0.20), 0.15, 0.40, M['ceramic'], r2=0.19, segs=40, scale=(1.3, 1, 1))
cut(bowl, sphere('bowl_cut', (3.37, TY, 0.42), 0.17, M['ceramic'], scale=(1.25, 1.0, 1.1)))
# 아래쪽(변기, 시트, 뚜껑)을 누르면 앉고, 위쪽 물탱크와 물 내리는 단추를 누르면 물을 내린다
toilet = join('interact_toilet', [
    bowl,
    torus('seat', (3.37, TY, 0.415), 0.165, 0.022, M['ceramic'], scale=(1.28, 1, 0.8)),
    # 올려 둔 뚜껑: 물탱크 앞에 비스듬히 기대 있다
    cylinder('lid', (3.565, TY, 0.62), 0.185, 0.02, M['ceramic'], axis='X', scale=(1, 1, 1.25),
             rot=Matrix.Rotation(math.radians(-8), 4, 'Y')),
], (3.45, TY, 0.40))
toilet_tank = join('interact_toilet_flush', [
    box('tank', (3.60, TY - 0.21, 0.38), (X1, TY + 0.21, 0.80), M['ceramic']),
    box('tank_lid', (3.585, TY - 0.225, 0.80), (X1, TY + 0.225, 0.83), M['ceramic']),
    cylinder('flush_button', (3.70, TY, 0.836), 0.024, 0.012, M['chrome']),
], (3.70, TY, 0.60))
toilet_water = cylinder('toilet_water', (3.36, TY, 0.29), 0.09, 0.004, M['water'], segs=32, scale=(1.2, 1, 1))

# ---------- 세면대와 거울 (동쪽 벽 남쪽) ----------
SY = 0.0
# 모서리를 둥글린 도기 상판에 타원 모양 물받이를 깊게 판다(테두리 4~5cm만 남긴다)
basin = box('basin', (3.34, SY - 0.27, 0.70), (X1, SY + 0.27, 0.86), M['ceramic'])
bevel(basin, 0.025)
cut(basin, sphere('basin_cut', (3.555, SY, 0.865), 0.16, M['ceramic'], scale=(1.0, 1.4, 0.9)))
# 게임은 구운 빛만 보여서(그림자 계산 없음) 위에서 고르게 비추면 물받이가 평평해 보인다. 안쪽 면만 조금 어둡게 칠한다
basin.data.materials.append(M['ceramic_in'])
for p in basin.data.polygons:
    c = basin.matrix_world @ p.center
    if c.z < 0.855 and ((c.x - 3.555) / 0.16) ** 2 + (c.y / 0.224) ** 2 < 1.05:
        p.material_index = 1
washbasin = join('interact_washbasin', [
    basin,
    cylinder('drain_plug', (3.555, SY, 0.722), 0.024, 0.004, M['metal']),
    cylinder('trap', (3.62, SY, 0.57), 0.02, 0.26, M['chrome']),
    cylinder('trap_wall', (3.71, SY, 0.45), 0.02, 0.18, M['chrome'], axis='X'),
    cylinder('faucet_base', (3.755, SY, 0.91), 0.022, 0.10, M['chrome']),
    cylinder('faucet_spout', (3.69, SY, 0.945), 0.012, 0.14, M['chrome'], axis='X'),
    cylinder('faucet_lever', (3.775, SY, 0.97), 0.008, 0.07, M['chrome'], axis='X',
             rot=Matrix.Rotation(math.radians(20), 4, 'Y')),
], (3.58, SY, 0.80))
mirror_frame = box('mirror_frame', (X1 - 0.015, SY - 0.30, 1.02), (X1, SY + 0.30, 1.78), M['trim'])
mirror = quads('mirror_fog', [([(X1 - 0.016, SY - 0.28, 1.04), (X1 - 0.016, SY + 0.28, 1.04),
                               (X1 - 0.016, SY + 0.28, 1.76), (X1 - 0.016, SY - 0.28, 1.76)], (-1, 0, 0))], M['mirror'])
uv = mirror.data.uv_layers.new(name='UVMap')
for p in mirror.data.polygons:
    for li in p.loop_indices:
        co = mirror.data.vertices[mirror.data.loops[li].vertex_index].co
        uv.data[li].uv = ((co.y - (SY - 0.28)) / 0.56, (co.z - 1.04) / 0.72)
shelf = join('bath_shelf', [
    box('shelf', (X1 - 0.12, SY - 0.25, 0.98), (X1, SY + 0.25, 1.0), M['ceramic']),
    cylinder('cup', (X1 - 0.07, SY + 0.16, 1.045), 0.03, 0.09, M['chrome']),
    box('toothbrush', (X1 - 0.075, SY + 0.155, 1.0), (X1 - 0.065, SY + 0.165, 1.16), M['bottle_a']),
], (X1 - 0.06, SY, 1.0))

# ---------- 샤워 (남서쪽, 칸막이 없음) ----------
SX = 2.55
shower = join('interact_shower', [
    box('mixer', (SX - 0.08, Y0, 0.97), (SX + 0.08, Y0 + 0.06, 1.05), M['chrome']),
    cylinder('mixer_lever', (SX + 0.05, Y0 + 0.08, 1.01), 0.009, 0.07, M['chrome'], axis='Y'),
    cylinder('riser', (SX, Y0 + 0.03, 1.50), 0.013, 0.90, M['chrome']),
    cylinder('arm', (SX, Y0 + 0.14, 1.95), 0.012, 0.23, M['chrome'], axis='Y'),
    cylinder('head', (SX, -0.30, 1.935), 0.10, 0.025, M['chrome'], segs=32),
    cylinder('hand_shower', (SX - 0.12, Y0 + 0.05, 1.25), 0.022, 0.22, M['chrome']),
], (SX, Y0 + 0.1, 1.4))
# 수건: 얇은 크롬 봉에 흰 수건을 반 접어 건 모양(참고 사진처럼). 변기 옆 북쪽 벽, 아래에 휴지걸이
TX, TZ, TW = 3.12, 1.56, 0.44
BAR_Y = Y1 - 0.055
R = 0.016  # 봉을 감싼 천의 반지름
towel_profile = (
    [(BAR_Y + R, TZ - 0.34 + 0.34 * k / 5, 1) for k in range(6)]
    + [(BAR_Y + R * math.cos(math.pi * k / 8), TZ + R * math.sin(math.pi * k / 8), 0) for k in range(1, 8)]
    + [(BAR_Y - R, TZ - 0.48 * k / 10, -1) for k in range(11)]
)
towel = cloth('towel', towel_profile, TX - TW / 2, TX + TW / 2, M['towel'])
props = join('bath_props', [
    towel,
    # 앞자락 아래 오른쪽의 작은 상표
    box('towel_tag', (TX + 0.12, BAR_Y - R - 0.012, TZ - 0.47), (TX + 0.16, BAR_Y - R - 0.006, TZ - 0.44), M['tag']),
    box('corner_shelf', (X0, Y0, 1.20), (X0 + 0.18, Y0 + 0.15, 1.22), M['ceramic']),
    cylinder('shampoo', (X0 + 0.06, Y0 + 0.05, 1.31), 0.03, 0.18, M['bottle_a']),
    cylinder('soap', (X0 + 0.13, Y0 + 0.07, 1.295), 0.028, 0.15, M['bottle_b']),
    box('floor_drain', (2.55, -0.20, 0.0), (2.67, -0.08, 0.003), M['dark']),
    # 북쪽 벽: 수건걸이(봉과 양쪽 받침), 휴지걸이
    cylinder('towel_bar', (TX, BAR_Y, TZ), 0.009, 0.58, M['chrome'], axis='X'),
    box('towel_bracket_l', (TX - 0.30, BAR_Y - 0.012, TZ - 0.012), (TX - 0.28, Y1, TZ + 0.012), M['chrome']),
    box('towel_bracket_r', (TX + 0.28, BAR_Y - 0.012, TZ - 0.012), (TX + 0.30, Y1, TZ + 0.012), M['chrome']),
    box('paper_holder', (TX - 0.07, Y1 - 0.13, 0.765), (TX + 0.07, Y1, 0.78), M['chrome']),
    cylinder('paper_roll', (TX, Y1 - 0.07, 0.70), 0.055, 0.10, M['ceramic'], axis='X'),
    # 천장 환풍구
    box('vent', (3.25, -0.30, H - 0.01), (3.45, -0.10, H), M['trim']),
], (2.9, 0.5, 1.0))
lamp = cylinder('bath_ceiling_lamp', (2.95, 0.52, H - 0.015), 0.16, 0.03, M['lamp'], segs=40)

# ---------- 충돌 상자(col_*, 화면에는 안 보인다) ----------
COL = material('col', 'ff00ff')
colliders = [
    box('col_bath_floor', (X0, Y0, -0.1), (X1, Y1, 0.0), COL),
    box('col_bath_ceiling', (X0, Y0, H), (X1, Y1, H + 0.1), COL),
    box('col_bath_wall_east', (X1, Y0 - 0.1, 0), (X1 + 0.1, Y1 + 0.1, H), COL),
    box('col_bath_wall_south', (X0 - 0.1, Y0 - 0.1, 0), (X1 + 0.1, Y0, H), COL),
    box('col_bath_wall_north', (X0 - 0.1, Y1, 0), (X1 + 0.1, Y1 + 0.1, H), COL),
    box('col_bath_toilet', (3.15, TY - 0.21, 0), (X1, TY + 0.21, 0.80), COL),
    box('col_bath_washbasin', (3.34, SY - 0.27, 0), (X1, SY + 0.27, 0.86), COL),
]

# ---------- 표시점 ----------
empty('marker_shower_head', (SX, -0.30, 1.92))
empty('marker_tap', (3.625, SY, 0.933))
empty('marker_toilet_water', (3.36, TY, 0.29))
empty('spawn_bathroom', (2.45, 1.04, 0.0))
empty('zone_bathroom', (2.95, 0.52, 1.0))

# ---------- 조명 굽기 ----------
bake_meshes = [o for o in scene.objects
               if o.type == 'MESH' and not o.name.startswith('col_') and o.name not in NO_BAKE]
for o in bake_meshes:
    me = o.data
    if 'UVMap' not in me.uv_layers:
        me.uv_layers.new(name='UVMap')
    lm = me.uv_layers.get('Lightmap') or me.uv_layers.new(name='Lightmap')
    me.uv_layers.active = lm

for o in scene.objects:
    o.select_set(o in bake_meshes)
bpy.context.view_layer.objects.active = bake_meshes[0]
with bpy.context.temp_override(active_object=bake_meshes[0], selected_objects=bake_meshes, selected_editable_objects=bake_meshes):
    bpy.ops.uv.lightmap_pack(PREF_CONTEXT='ALL_FACES', PREF_PACK_IN_ONE=True, PREF_NEW_UVLAYER=False,
                             PREF_BOX_DIV=12, PREF_MARGIN_DIV=0.35)

# 천장등 하나(따뜻한 흰빛)와 아주 어두운 바깥
light_data = bpy.data.lights.new('bake_ceiling', 'AREA')
light_data.energy = 55; light_data.size = 0.45; light_data.color = (1.0, 0.95, 0.88)
light = bpy.data.objects.new('bake_ceiling', light_data)
light.location = (2.95, 0.52, H - 0.04)
scene.collection.objects.link(light)
world = bpy.data.worlds.new('World'); scene.world = world
try:
    world.use_nodes = True
except Exception:
    pass
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.045, 0.055, 0.075, 1)

lightmap = bpy.data.images.new('bathroom_lightmap', 1024, 1024, float_buffer=True)
for m in {s.material for o in bake_meshes for s in o.material_slots if s.material}:
    nt = m.node_tree
    node = nt.nodes.new('ShaderNodeTexImage'); node.image = lightmap; node.name = 'lightmap'
    uvn = nt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'Lightmap'
    nt.links.new(uvn.outputs['UV'], node.inputs['Vector'])
    nt.nodes.active = node

scene.render.engine = 'CYCLES'
# 충돌 상자는 보이지 않는 물체라 빛을 가리거나 반사하지 않게 굽기에서 뺀다
for c in colliders:
    c.hide_render = True
scene.cycles.device = 'CPU'
scene.cycles.samples = SAMPLES
scene.render.bake.margin = 6
with bpy.context.temp_override(active_object=bake_meshes[0], selected_objects=bake_meshes, selected_editable_objects=bake_meshes):
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=6, use_clear=True)
# 굽기는 선택된 UV(Lightmap)에 적힌다. 끝나면 타일용 UV를 다시 첫째로 둔다(내보낼 때 TEXCOORD_0)
for o in bake_meshes:
    o.data.uv_layers.active = o.data.uv_layers['UVMap']
    o.data.uv_layers['UVMap'].active_render = True

# 노출 맞추기: 방의 구운 빛처럼 벽 대부분이 0.8 안팎이 되게 한다(빛이 닿은 곳의 가운데값 기준)
px = np.array(lightmap.pixels[:], dtype=np.float32).reshape(-1, 4)
mask = px[:, 3] > 0.5
lum = px[mask, :3].mean(axis=1)
lit = lum[lum > 0.02]
p98 = float(np.percentile(lit, 50)) if lit.size else 1.0
scale = 0.8 / max(p98, 1e-4)
px[:, :3] = np.clip(px[:, :3] * scale, 0, 1)
px[:, 3] = 1.0
lightmap.pixels.foreach_set(px.ravel())
print('LIGHTMAP median', p98, 'scale', scale, 'mean after', float(px[mask, :3].mean()))
lightmap.filepath_raw = os.path.join(OUT_DIR, 'bathroom_lightmap.png')
lightmap.file_format = 'PNG'
lightmap.save()
lightmap.pack()

# ---------- 내보내기 ----------
export = [o for o in scene.objects if o.type in ('MESH', 'EMPTY')]
for o in scene.objects:
    o.select_set(o in export)
bpy.ops.export_scene.gltf(
    filepath=os.path.join(OUT_DIR, 'bathroom.glb'), export_format='GLB', use_selection=True,
    export_draco_mesh_compression_enable=True, export_apply=True, export_cameras=False,
    export_lights=False, export_texcoords=True, export_normals=True,
)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT_DIR, 'bathroom.blend'), compress=True)

# ---------- 확인용 렌더 ----------
if os.environ.get('NO_PREVIEW'):
    print('DONE')
    raise SystemExit(0)
scene.cycles.samples = 48
scene.render.resolution_x, scene.render.resolution_y = 960, 540
for o in colliders:
    o.hide_render = True
def shot(name, loc, target, lens=18, ortho=None):
    cam_data = bpy.data.cameras.new(name)
    cam_data.lens = lens
    if ortho:
        cam_data.type = 'ORTHO'; cam_data.ortho_scale = ortho
    cam = bpy.data.objects.new(name, cam_data)
    cam.location = loc
    cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.filepath = os.path.join(PREVIEW_DIR, name + '.png')
    bpy.ops.render.render(write_still=True)
ceiling.hide_render = True
lamp.hide_render = True
shot('bath_top', (2.95, 0.52, 6.0), (2.95, 0.52, 0.0), ortho=2.6)
ceiling.hide_render = False
lamp.hide_render = False
shot('bath_door_view', (2.25, 1.15, 1.55), (3.6, 0.35, 0.9))
shot('bath_sink_view', (2.6, 1.3, 1.6), (3.7, -0.1, 1.1))
shot('bath_shower_view', (3.2, 1.2, 1.6), (2.4, -0.4, 1.0))
shot('bath_towel_view', (2.95, 0.6, 1.35), (3.12, 1.6, 1.2), lens=24)
print('DONE')
