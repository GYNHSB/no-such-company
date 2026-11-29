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
    'chrome': material('color_cfd2d6', 'cfd2d6'),
    'metal': material('color_a7abb1', 'a7abb1'),
    'dark': material('color_55585e', '55585e'),
    'door': material('color_e9e3d8', 'e9e3d8'),
    'frame': material('color_efebe1', 'efebe1'),
    'trim': material('color_e9e6df', 'e9e6df'),
    'glass': material('glass_dff1ff', 'dff1ff', alpha=0.18),
    'water': material('water_c5d8dc', 'c5d8dc'),
    'towel': material('color_8b959c', '8b959c'),
    'bottle_a': material('color_6d7a6a', '6d7a6a'),
    'bottle_b': material('color_e9e5dc', 'e9e5dc'),
    'slipper': material('color_6f7880', '6f7880'),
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

# ---------- 문 안쪽 ----------
door = join('bath_door', [
    box('door_leaf', (X0, 0.665, 0.0), (X0 + 0.035, 1.415, 2.03), M['door']),
    box('door_frame_l', (X0, DY0, 0), (X0 + 0.025, 0.665, DH + 0.01), M['frame']),
    box('door_frame_r', (X0, 1.415, 0), (X0 + 0.025, DY1, DH + 0.01), M['frame']),
    box('door_frame_t', (X0, DY0, 2.03), (X0 + 0.025, DY1, DH + 0.01), M['frame']),
    cylinder('door_rose', (X0 + 0.04, 0.73, 1.0), 0.03, 0.01, M['metal'], axis='X'),
    cylinder('door_lever', (X0 + 0.055, 0.78, 1.0), 0.01, 0.11, M['metal'], axis='Y'),
    box('threshold', (X0, DY0, 0), (X0 + 0.15, DY1, 0.012), M['trim']),
], (X0 + 0.02, 1.04, 1.0))

# ---------- 변기 (문을 열면 정면, 동쪽 벽 북쪽) ----------
TY = 1.05
bowl = cylinder('bowl', (3.37, TY, 0.20), 0.15, 0.40, M['ceramic'], r2=0.19, segs=40, scale=(1.3, 1, 1))
cut(bowl, sphere('bowl_cut', (3.37, TY, 0.42), 0.17, M['ceramic'], scale=(1.25, 1.0, 1.1)))
toilet = join('interact_toilet', [
    bowl,
    box('tank', (3.60, TY - 0.21, 0.38), (X1, TY + 0.21, 0.80), M['ceramic']),
    box('tank_lid', (3.585, TY - 0.225, 0.80), (X1, TY + 0.225, 0.83), M['ceramic']),
    cylinder('flush_button', (3.70, TY, 0.836), 0.024, 0.012, M['chrome']),
    torus('seat', (3.37, TY, 0.415), 0.165, 0.022, M['ceramic'], scale=(1.28, 1, 0.8)),
    # 올려 둔 뚜껑: 물탱크 앞에 비스듬히 기대 있다
    cylinder('lid', (3.565, TY, 0.62), 0.185, 0.02, M['ceramic'], axis='X', scale=(1, 1, 1.25),
             rot=Matrix.Rotation(math.radians(-8), 4, 'Y')),
], (3.45, TY, 0.40))
toilet_water = cylinder('toilet_water', (3.36, TY, 0.29), 0.09, 0.004, M['water'], segs=32, scale=(1.2, 1, 1))

# ---------- 세면대와 거울 (동쪽 벽 남쪽) ----------
SY = 0.0
basin = box('basin', (3.36, SY - 0.26, 0.70), (X1, SY + 0.26, 0.85), M['ceramic'])
cut(basin, sphere('basin_cut', (3.56, SY, 0.85), 0.16, M['ceramic'], scale=(1.0, 1.3, 0.8)))
washbasin = join('interact_washbasin', [
    basin,
    cylinder('drain_plug', (3.56, SY, 0.725), 0.02, 0.004, M['chrome']),
    cylinder('trap', (3.62, SY, 0.57), 0.02, 0.26, M['chrome']),
    cylinder('trap_wall', (3.71, SY, 0.45), 0.02, 0.18, M['chrome'], axis='X'),
    cylinder('faucet_base', (3.72, SY, 0.90), 0.022, 0.10, M['chrome']),
    cylinder('faucet_spout', (3.665, SY, 0.94), 0.012, 0.12, M['chrome'], axis='X'),
    cylinder('faucet_lever', (3.74, SY, 0.965), 0.008, 0.07, M['chrome'], axis='X',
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

# ---------- 샤워 (남서쪽, 유리 칸막이 안) ----------
SX = 2.55
shower = join('interact_shower', [
    box('mixer', (SX - 0.08, Y0, 0.97), (SX + 0.08, Y0 + 0.06, 1.05), M['chrome']),
    cylinder('mixer_lever', (SX + 0.05, Y0 + 0.08, 1.01), 0.009, 0.07, M['chrome'], axis='Y'),
    cylinder('riser', (SX, Y0 + 0.03, 1.50), 0.013, 0.90, M['chrome']),
    cylinder('arm', (SX, Y0 + 0.14, 1.95), 0.012, 0.23, M['chrome'], axis='Y'),
    cylinder('head', (SX, -0.30, 1.935), 0.10, 0.025, M['chrome'], segs=32),
    cylinder('hand_shower', (SX - 0.12, Y0 + 0.05, 1.25), 0.022, 0.22, M['chrome']),
], (SX, Y0 + 0.1, 1.4))
glass = join('shower_glass', [
    box('glass_panel', (X0, 0.295, 0.02), (2.88, 0.305, 1.95), M['glass']),
], (2.49, 0.30, 1.0))
glass_trim = join('shower_glass_trim', [
    box('glass_top', (X0, 0.29, 1.95), (2.88, 0.31, 1.965), M['chrome']),
    box('glass_wall', (X0, 0.288, 0.0), (X0 + 0.015, 0.312, 1.965), M['chrome']),
], (2.49, 0.30, 1.0))
props = join('bath_props', [
    box('corner_shelf', (X0, Y0, 1.20), (X0 + 0.18, Y0 + 0.15, 1.22), M['ceramic']),
    cylinder('shampoo', (X0 + 0.06, Y0 + 0.05, 1.31), 0.03, 0.18, M['bottle_a']),
    cylinder('soap', (X0 + 0.13, Y0 + 0.07, 1.295), 0.028, 0.15, M['bottle_b']),
    box('floor_drain', (2.55, -0.20, 0.0), (2.67, -0.08, 0.003), M['dark']),
    # 북쪽 벽: 수건걸이와 수건, 휴지걸이
    cylinder('towel_bar', (2.575, Y1 - 0.06, 1.55), 0.01, 0.56, M['chrome'], axis='X'),
    box('towel', (2.36, Y1 - 0.085, 1.06), (2.80, Y1 - 0.04, 1.57), M['towel']),
    box('paper_holder', (3.28, Y1 - 0.13, 0.765), (3.42, Y1, 0.78), M['chrome']),
    cylinder('paper_roll', (3.35, Y1 - 0.07, 0.70), 0.055, 0.10, M['ceramic'], axis='X'),
    # 문 앞 욕실 슬리퍼 한 켤레
    box('slipper_l', (2.30, 1.05, 0.0), (2.56, 1.15, 0.03), M['slipper']),
    box('slipper_r', (2.30, 1.18, 0.0), (2.56, 1.28, 0.03), M['slipper']),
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
    box('col_bath_washbasin', (3.36, SY - 0.26, 0), (X1, SY + 0.26, 0.85), COL),
    box('col_bath_glass', (X0, 0.29, 0), (2.88, 0.31, 1.97), COL),
]

# ---------- 표시점 ----------
empty('marker_shower_head', (SX, -0.30, 1.92))
empty('marker_tap', (3.605, SY, 0.928))
empty('marker_toilet_water', (3.36, TY, 0.29))
empty('spawn_bathroom', (2.45, 1.04, 0.0))
empty('zone_bathroom', (2.95, 0.52, 1.0))

# ---------- 조명 굽기 ----------
bake_meshes = [o for o in scene.objects if o.type == 'MESH' and not o.name.startswith('col_')]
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
print('DONE')
