# 구운 조명 후처리: 잔 얼룩을 부드럽게, 대비를 조금 올리고, 밝기를 방에 맞춘다. bathroom.blend 안의 이미지도 같이 바꾼다
import bpy, os
import numpy as np
OUT_PNG = os.environ['OUT_PNG']; GAMMA = float(os.environ.get('GAMMA', '1.35')); TARGET = float(os.environ.get('TARGET', '0.7'))
img = bpy.data.images['bathroom_lightmap']
w, h = img.size
px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
rgb = px[..., :3]
def blur(a):
    k = np.array([1, 4, 6, 4, 1], dtype=np.float32); k /= k.sum()
    out = a.copy()
    for axis in (0, 1):
        pad = [(0, 0)] * 3; pad[axis] = (2, 2)
        p = np.pad(out, pad, mode='edge')
        out = sum(k[i] * np.take(p, range(i, i + a.shape[axis]), axis=axis) for i in range(5))
    return out
lum0 = rgb.mean(axis=2)
smooth = blur(rgb)
# 빈 곳(검정)과 맞닿은 가장자리는 흐리지 않는다(번짐 방지)
edge = blur(np.repeat((lum0 < 0.02)[..., None], 3, axis=2).astype(np.float32)) > 0.01
rgb = np.where(edge, rgb, smooth)
rgb = np.clip(rgb, 0, 1)
# 대비는 밝기에만 준다(색마다 주면 구석의 노란 기가 진해져 얼룩처럼 보인다). 노란 기도 절반쯤 덜어 낸다
l = rgb.mean(axis=2, keepdims=True)
rgb = l + (rgb - l) * float(os.environ.get('SAT', '0.5'))
rgb = rgb * (np.maximum(l, 1e-4) ** (GAMMA - 1))
lum = rgb.mean(axis=2)
lit = lum[lum > 0.02]
scale = TARGET / float(np.median(lit))
rgb = np.clip(rgb * scale, 0, 1)
# 8비트로 저장할 때 잔 차이가 줄어들게 1/128 단위로 맞춘다(눈에는 안 보이고 PNG가 작아진다)
rgb = np.round(rgb * 128) / 128
# 저장할 때 Blender가 선형→sRGB로 바꾸므로, 원하는 값(sRGB)을 미리 선형으로 되돌려 둔다
lin = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
px[..., :3] = lin; px[..., 3] = 1
img.pixels.foreach_set(px.ravel())
sc = bpy.context.scene
sc.view_settings.view_transform = 'Standard'
st = sc.render.image_settings
st.file_format = 'PNG'; st.color_mode = 'RGB'; st.color_depth = '8'; st.compression = 100
img.save_render(OUT_PNG, scene=sc)
# blend 안에는 저장한 PNG를 그대로 넣는다
img.filepath = OUT_PNG; img.source = 'FILE'; img.reload(); img.pack()
bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath, compress=True)
print('POST scale', scale, 'median after', float(np.median(rgb.mean(axis=2)[lum > 0.02])))
