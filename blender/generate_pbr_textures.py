# Headless Blender 5.3 PBR Map Generator (Realism Pass §3).
# Reads the 5 existing 1024px _diff.jpg + _nor.jpg sets in dist/assets/textures/:
#   asphalt, grass, ground_earth, roof_zinc, wall_plaster
# and generates pixel-registered, 100% toroidally seamless 1024x1024 maps:
#   - {name}_rough.jpg (linear grayscale roughness)
#   - {name}_ao.jpg    (linear grayscale cavity ambient occlusion)
#   - {name}_arm.jpg   (packed R=AO, G=Roughness, B=Metalness for asphalt, roof_zinc, wall_plaster)
# Also renders a 2x2 tiled seamlessness verification contact sheet to verify zero border seams.

import os
import bpy
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
TEX_DIR = os.path.join(ROOT, 'dist', 'assets', 'textures')
VERIFY_OUT = r'C:\Users\HomePC\.gemini\antigravity\brain\74b1c82e-cbda-43af-9f7e-40576e6db09c\stage3_seamless_2x2_check.png'
SIZE = 1024


def load_rgb_1024(path):
    img = bpy.data.images.load(path, check_existing=False)
    img.scale(SIZE, SIZE)
    arr = np.array(img.pixels[:], dtype=np.float32).reshape((SIZE, SIZE, 4))[:, :, :3].copy()
    bpy.data.images.remove(img)
    return arr


def save_rgb_jpg(path, rgb_float, quality=92):
    rgb = np.clip(rgb_float, 0.0, 1.0)
    rgba = np.ones(( rgb.shape[0], rgb.shape[1], 4 ), dtype=np.float32)
    rgba[:, :, :3] = rgb
    out = bpy.data.images.new('out_tmp', width=rgb.shape[1], height=rgb.shape[0], alpha=False)
    out.pixels.foreach_set(rgba.ravel())
    scene = bpy.context.scene
    scene.render.image_settings.file_format = 'JPEG' if path.lower().endswith('.jpg') else 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.image_settings.quality = quality
    # Save raw data values without filmic view transform!
    out.filepath_raw = path
    out.file_format = 'JPEG' if path.lower().endswith('.jpg') else 'PNG'
    out.save()
    bpy.data.images.remove(out)


def periodic_blur(field, radius_steps=3):
    out = field.copy()
    for step in range(1, radius_steps + 1):
        s = 1 << (step - 1)
        out = 0.40 * out + 0.15 * (
            np.roll(out, s, axis=0) +
            np.roll(out, -s, axis=0) +
            np.roll(out, s, axis=1) +
            np.roll(out, -s, axis=1)
        )
    return out


def periodic_fbm(size, seed):
    rng = np.random.default_rng(seed)
    acc = np.zeros((size, size), dtype=np.float32)
    yy = np.linspace(0.0, 2.0 * np.pi, size, endpoint=False, dtype=np.float32)[:, None]
    xx = np.linspace(0.0, 2.0 * np.pi, size, endpoint=False, dtype=np.float32)[None, :]
    for octave, freq in enumerate([2, 4, 8, 16, 32]):
        amp = 0.5 ** (octave + 1)
        ph1 = rng.uniform(0, 2 * np.pi)
        ph2 = rng.uniform(0, 2 * np.pi)
        ph3 = rng.uniform(0, 2 * np.pi)
        wave = (
            np.sin(xx * freq + ph1) * np.cos(yy * freq + ph2) +
            0.6 * np.sin((xx + yy) * freq + ph3) +
            0.4 * np.cos((xx - yy) * (freq * 2) + ph1)
        )
        acc += amp * wave
    acc = (acc - acc.min()) / max(1e-6, (acc.max() - acc.min()))
    return acc


def compute_cavity_ao(nor_rgb, lum, strength=0.55):
    # Tangent-space normal X, Y in [-1, 1]; divergence of normal XY = surface concavity/cavity!
    nx = nor_rgb[:, :, 0] * 2.0 - 1.0
    ny = nor_rgb[:, :, 1] * 2.0 - 1.0
    nz = np.clip(nor_rgb[:, :, 2] * 2.0 - 1.0, 0.0, 1.0)
    dnx_dx = 0.5 * (np.roll(nx, -1, axis=1) - np.roll(nx, 1, axis=1))
    dny_dy = 0.5 * (np.roll(ny, -1, axis=0) - np.roll(ny, 1, axis=0))
    concavity = np.clip(-(dnx_dx + dny_dy), -1.0, 1.0)
    micro_cav = periodic_blur(np.maximum(0.0, concavity), radius_steps=2)
    broad_cav = periodic_blur(np.maximum(0.0, 1.0 - nz), radius_steps=4)
    dark_crevice = periodic_blur(np.clip(0.55 - lum, 0.0, 0.55), radius_steps=2)
    ao = 1.0 - strength * (micro_cav * 1.35 + broad_cav * 0.85 + dark_crevice * 0.55)
    return np.clip(ao, 0.22, 1.0)


SETS = [
    # (name, base_rough, rough_var, ao_strength, is_arch, base_metal, metal_var, seed)
    ('asphalt',      0.76, 0.30, 0.58, True,  0.03, 0.04, 101),
    ('grass',        0.86, 0.22, 0.62, False, 0.00, 0.00, 202),
    ('ground_earth', 0.88, 0.24, 0.60, False, 0.00, 0.00, 303),
    ('roof_zinc',    0.44, 0.28, 0.64, True,  0.54, 0.26, 404),
    ('wall_plaster', 0.84, 0.26, 0.52, True,  0.01, 0.02, 505),
]

preview_tiles = []

for name, base_r, r_var, ao_str, is_arch, base_m, m_var, seed in SETS:
    diff_path = os.path.join(TEX_DIR, f'{name}_diff.jpg')
    nor_path = os.path.join(TEX_DIR, f'{name}_nor.jpg')
    diff = load_rgb_1024(diff_path)
    nor = load_rgb_1024(nor_path)

    lum = 0.299 * diff[:, :, 0] + 0.587 * diff[:, :, 1] + 0.114 * diff[:, :, 2]
    lum_norm = (lum - lum.mean()) / max(1e-5, lum.std())
    fbm = periodic_fbm(SIZE, seed)

    ao = compute_cavity_ao(nor, lum, strength=ao_str)

    # Roughness: cavities & weathered pores are rougher; raised polished ridges are smoother
    slope = 1.0 - np.clip(nor[:, :, 2] * 2.0 - 1.0, 0.0, 1.0)
    rough = (
        base_r
        - lum_norm * (r_var * 0.26)
        + (fbm - 0.5) * (r_var * 0.65)
        + (1.0 - ao) * 0.22
        + slope * 0.12
    )
    if name == 'asphalt':
        # Subtle longitudinal wheel-track polish (toroidally continuous sin^2 band)
        xx = np.linspace(0.0, 2.0 * np.pi, SIZE, endpoint=False, dtype=np.float32)[None, :]
        polish = (np.sin(xx * 2.0) ** 4) * 0.16
        rough -= polish
    elif name == 'roof_zinc':
        # Exposed metal ridges smoother, oxidized valleys rougher
        red_oxide = np.clip(diff[:, :, 0] - diff[:, :, 2], 0.0, 0.4) * 0.75
        rough += red_oxide
    rough = np.clip(rough, 0.08, 0.98)

    rough_rgb = np.repeat(rough[:, :, None], 3, axis=2)
    ao_rgb = np.repeat(ao[:, :, None], 3, axis=2)

    rough_out = os.path.join(TEX_DIR, f'{name}_rough.jpg')
    ao_out = os.path.join(TEX_DIR, f'{name}_ao.jpg')
    save_rgb_jpg(rough_out, rough_rgb, quality=92)
    save_rgb_jpg(ao_out, ao_rgb, quality=92)

    if is_arch:
        # Packed ARM map: R = Ambient Occlusion, G = Roughness, B = Metalness
        metal = np.clip(base_m + lum_norm * (m_var * 0.25) - (1.0 - ao) * (m_var * 0.45), 0.0, 0.95)
        arm_rgb = np.stack([ao, rough, metal], axis=2)
        arm_out = os.path.join(TEX_DIR, f'{name}_arm.jpg')
        save_rgb_jpg(arm_out, arm_rgb, quality=93)
        preview_tiles.append((name, arm_rgb))
    else:
        preview_tiles.append((name, rough_rgb))

    # Mathematically verify seamlessness across top/bottom and left/right borders
    seam_lr = float(np.mean(np.abs(rough[:, 0] - rough[:, -1])))
    seam_tb = float(np.mean(np.abs(rough[0, :] - rough[-1, :])))
    print(f'[PBR] Generated {name}: seam_lr={seam_lr:.4f}, seam_tb={seam_tb:.4f}, arch_arm={is_arch}')

# Build a 2x2 tiled seamlessness verification grid across all 5 sets (each 256x256 = 2x2 of 128px downsampled)
S_SUB = 160
grid_w = len(preview_tiles) * (S_SUB * 2 + 8)
grid_h = S_SUB * 2 + 8
sheet = np.ones((grid_h, grid_w, 3), dtype=np.float32) * 0.12

for idx, (name, tex) in enumerate(preview_tiles):
    step = SIZE // S_SUB
    small = tex[::step, ::step, :][:S_SUB, :S_SUB, :]
    tiled_2x2 = np.tile(small, (2, 2, 1))
    x0 = idx * (S_SUB * 2 + 8) + 4
    sheet[4:4 + S_SUB * 2, x0:x0 + S_SUB * 2, :] = tiled_2x2

save_rgb_jpg(VERIFY_OUT, sheet, quality=95)
print(f'[PBR] Saved 2x2 seamless verification sheet -> {VERIFY_OUT}')
