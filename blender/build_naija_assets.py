"""
Headless Blender Python (bpy) Studio Asset Generator for Great Wide Naija.

Run headless:
  blender --background --python blender/build_naija_assets.py

Generates & exports 4 beveled, PBR-shaded, authentic Nigerian .glb hero assets into
dist/assets/models/blender/:
  1. naija_danfo.glb  - Iconic Lagos Yellow Danfo VW T3 Bus with black stripes, roof rack & wheels
  2. naija_keke.glb   - Iconic Nigerian Keke Napep Tricycle with curved nose, canopy & 3 wheels
  3. naija_duplex.glb - Modern Lagos/Lekki Duplex with balcony, pitched terracotta roof, compound gate & blue GeePee water tank
  4. naija_palm.glb   - Sculpted Coastal Coconut Palm with curved trunk, coconuts & arched fronds
"""

import os
import math
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.normpath(os.path.join(SCRIPT_DIR, "..", "dist", "assets", "models", "blender"))
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_mat(name, color, roughness=0.5, metallic=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_box(name, loc, scale, mat, bevel=0.0, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0:
        mod = obj.modifiers.new(name="Bevel", type="BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.materials.append(mat)
    return obj


def add_cyl(name, loc, radius, depth, mat, verts=16, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def add_cone(name, loc, r1, r2, depth, mat, verts=8, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def export_glb(filename):
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_materials="EXPORT"
    )
    print(f"[BLENDER_EXPORT] {path} ({os.path.getsize(path) // 1024} KB)")


def build_naija_danfo():
    clear_scene()
    yellow = make_pbr_mat("DanfoYellow", (0.95, 0.68, 0.02), roughness=0.28, metallic=0.18)
    black = make_pbr_mat("DanfoStripe", (0.04, 0.04, 0.05), roughness=0.55)
    glass = make_pbr_mat("Glass", (0.06, 0.11, 0.16), roughness=0.08, metallic=0.75)
    rubber = make_pbr_mat("Tire", (0.06, 0.06, 0.07), roughness=0.88)
    rim = make_pbr_mat("Rim", (0.78, 0.80, 0.83), roughness=0.25, metallic=0.85)
    chrome = make_pbr_mat("Chrome", (0.85, 0.86, 0.88), roughness=0.20, metallic=0.90)
    headlight = make_pbr_mat("Headlight", (1.0, 0.95, 0.75), roughness=0.1, emission=(1.0, 0.94, 0.72), emission_strength=2.5)
    taillight = make_pbr_mat("Taillight", (0.85, 0.08, 0.08), roughness=0.2, emission=(0.9, 0.1, 0.1), emission_strength=1.5)

    # Lower & upper VW T3 body (Blender Z-up; Three.js exports Y-up automatically!)
    add_box("BodyLower", (0, 0, 0.92), (1.92, 4.55, 0.95), yellow, bevel=0.06)
    add_box("BodyUpper", (0, -0.05, 1.72), (1.84, 4.35, 0.76), yellow, bevel=0.07)
    # Iconic Dual Black Lagos Stripes
    add_box("Stripe1", (0, 0, 0.98), (1.96, 4.58, 0.14), black)
    add_box("Stripe2", (0, 0, 0.74), (1.96, 4.58, 0.10), black)
    # Recessed Windshield & Side Windows
    add_box("Windshield", (0, 2.12, 1.68), (1.66, 0.12, 0.56), glass, rot=(0.14, 0, 0))
    add_box("SideGlass", (0, -0.15, 1.72), (1.88, 3.65, 0.50), glass)
    add_box("RearGlass", (0, -2.20, 1.72), (1.52, 0.10, 0.48), glass)
    # Front Grille, Bumpers, Headlights & Taillights
    add_box("Grille", (0, 2.28, 1.12), (1.42, 0.08, 0.24), black)
    add_box("FrontBumper", (0, 2.34, 0.52), (1.98, 0.18, 0.22), black, bevel=0.03)
    add_box("RearBumper", (0, -2.34, 0.52), (1.98, 0.18, 0.22), black, bevel=0.03)
    for sx in (-0.64, 0.64):
        add_cyl(f"HL_{sx}", (sx, 2.29, 1.12), 0.12, 0.08, headlight, verts=12, rot=(math.pi * 0.5, 0, 0))
        add_box(f"TL_{sx}", (sx, -2.29, 0.96), (0.34, 0.08, 0.16), taillight)
    # Roof Luggage Rack
    add_box("RackRailL", (-0.76, -0.2, 2.22), (0.06, 2.8, 0.06), chrome)
    add_box("RackRailR", (0.76, -0.2, 2.22), (0.06, 2.8, 0.06), chrome)
    for ry in (-1.4, -0.6, 0.2, 1.0):
        add_box(f"RackBar_{ry}", (0, ry, 2.18), (1.56, 0.06, 0.05), chrome)
    # 4 Sculpted Wheels + Alloy Rims
    for wx in (-0.94, 0.94):
        for wy in (-1.38, 1.42):
            add_cyl(f"Tire_{wx}_{wy}", (wx, wy, 0.36), 0.36, 0.24, rubber, verts=16, rot=(0, math.pi * 0.5, 0))
            add_cyl(f"Rim_{wx}_{wy}", (wx, wy, 0.36), 0.20, 0.26, rim, verts=12, rot=(0, math.pi * 0.5, 0))

    export_glb("naija_danfo.glb")


def build_naija_keke():
    clear_scene()
    yellow = make_pbr_mat("KekeYellow", (0.96, 0.72, 0.02), roughness=0.30, metallic=0.15)
    green = make_pbr_mat("KekeGreen", (0.03, 0.48, 0.24), roughness=0.45)
    black = make_pbr_mat("KekeTrim", (0.07, 0.07, 0.08), roughness=0.75)
    glass = make_pbr_mat("Glass", (0.08, 0.14, 0.18), roughness=0.1, metallic=0.7)
    rim = make_pbr_mat("Rim", (0.75, 0.78, 0.80), roughness=0.25, metallic=0.8)
    lamp = make_pbr_mat("Lamp", (1.0, 0.96, 0.8), roughness=0.1, emission=(1.0, 0.95, 0.75), emission_strength=2.4)

    add_box("Chassis", (0, -0.1, 0.48), (1.28, 2.35, 0.36), yellow, bevel=0.05)
    add_box("FrontNose", (0, 0.95, 0.82), (1.12, 0.55, 0.78), yellow, bevel=0.10)
    add_box("Windshield", (0, 0.85, 1.38), (1.08, 0.08, 0.48), glass, rot=(0.2, 0, 0))
    add_box("RearCowling", (0, -1.05, 0.88), (1.26, 0.55, 0.72), yellow, bevel=0.06)
    add_box("CanopyTop", (0, -0.12, 1.72), (1.32, 2.08, 0.18), green, bevel=0.06)
    add_box("SeatBack", (0, -0.78, 0.95), (1.14, 0.18, 0.55), black, bevel=0.04)
    add_box("SeatPad", (0, -0.52, 0.68), (1.14, 0.52, 0.14), black, bevel=0.03)
    for sx in (-0.56, 0.56):
        add_cyl(f"PillarF_{sx}", (sx, 0.76, 1.38), 0.03, 0.65, black, verts=8)
        add_cyl(f"PillarR_{sx}", (sx, -1.05, 1.42), 0.03, 0.62, black, verts=8)
    add_cyl("Headlight", (0, 1.24, 0.84), 0.13, 0.08, lamp, verts=12, rot=(math.pi * 0.5, 0, 0))
    # 3 Wheels (1 front + 2 rear)
    for wx, wy in [(0, 1.05), (-0.64, -0.92), (0.64, -0.92)]:
        add_cyl(f"Wheel_{wx}_{wy}", (wx, wy, 0.24), 0.24, 0.18, black, verts=14, rot=(0, math.pi * 0.5, 0))
        add_cyl(f"Hub_{wx}_{wy}", (wx, wy, 0.24), 0.12, 0.20, rim, verts=10, rot=(0, math.pi * 0.5, 0))

    export_glb("naija_keke.glb")


def build_naija_duplex():
    clear_scene()
    stucco = make_pbr_mat("CreamStucco", (0.93, 0.90, 0.84), roughness=0.82)
    accent = make_pbr_mat("WarmStone", (0.76, 0.71, 0.64), roughness=0.80)
    roof = make_pbr_mat("TerracottaRoof", (0.62, 0.22, 0.14), roughness=0.52, metallic=0.18)
    glass = make_pbr_mat("BalconyGlass", (0.08, 0.16, 0.24), roughness=0.08, metallic=0.82)
    iron = make_pbr_mat("GateIron", (0.09, 0.10, 0.12), roughness=0.40, metallic=0.75)
    gold = make_pbr_mat("GateGold", (0.88, 0.68, 0.12), roughness=0.30, metallic=0.85)
    tank_blue = make_pbr_mat("GeePeeBlue", (0.06, 0.34, 0.78), roughness=0.38)

    # Main 2-Story Nigerian Duplex Body
    add_box("GroundFloor", (0, 0, 1.75), (8.2, 7.2, 3.5), stucco, bevel=0.06)
    add_box("UpperFloor", (0, -0.35, 5.15), (8.4, 6.6, 3.3), stucco, bevel=0.06)
    # Recessed Porch & Upper Balcony Slab + Pillars
    add_box("BalconySlab", (0, 3.35, 3.52), (4.6, 1.35, 0.24), accent)
    add_box("BalconyRail", (0, 3.96, 4.05), (4.5, 0.08, 0.85), iron)
    for px in (-2.1, 2.1):
        add_box(f"Pillar_{px}", (px, 3.75, 1.75), (0.38, 0.38, 3.5), accent)
    # Recessed Modern Windows
    for wx in (-2.5, 0, 2.5):
        add_box(f"WinUp_{wx}", (wx, 2.98, 5.15), (1.45, 0.14, 1.45), glass)
    add_box("FrontDoor", (0, 3.62, 1.25), (1.35, 0.14, 2.45), iron)
    # Pitched Terracotta Roof (4-sided pyramid hip roof!)
    add_cone("HipRoof", (0, -0.25, 7.95), 6.25, 0.35, 2.45, roof, verts=4, rot=(0, 0, math.pi * 0.25))
    # Compound Perimeter Wall + Black/Gold Lagos Gate
    add_box("WallL", (-5.4, 0.8, 1.15), (0.32, 10.6, 2.3), stucco)
    add_box("WallR", (5.4, 0.8, 1.15), (0.32, 10.6, 2.3), stucco)
    add_box("WallFrontL", (-3.7, 6.0, 1.15), (3.5, 0.32, 2.3), stucco)
    add_box("WallFrontR", (3.7, 6.0, 1.15), (3.5, 0.32, 2.3), stucco)
    add_box("GateLeaf", (0, 6.0, 1.15), (3.8, 0.14, 2.2), iron)
    add_box("GateAccent", (0, 6.08, 1.45), (3.6, 0.06, 0.16), gold)
    # Iconic Blue GeePee Overhead Water Tank on Steel Scaffold
    add_box("TankStand", (-4.4, -3.2, 2.2), (1.25, 1.25, 4.4), iron)
    add_cyl("GeePeeTank", (-4.4, -3.2, 5.15), 0.72, 1.55, tank_blue, verts=16)

    export_glb("naija_duplex.glb")


def build_naija_palm():
    clear_scene()
    bark = make_pbr_mat("PalmBark", (0.36, 0.25, 0.16), roughness=0.92)
    frond = make_pbr_mat("PalmFrond", (0.14, 0.44, 0.18), roughness=0.68)
    coconut = make_pbr_mat("Coconut", (0.28, 0.17, 0.09), roughness=0.78)

    # Gently curved segmented trunk
    cx, cz = 0.0, 0.0
    for i in range(9):
        t = i / 8.0
        r = 0.28 * (1.0 - t * 0.42)
        cx = math.sin(t * 1.1) * 0.75
        cz = i * 0.92 + 0.46
        add_cyl(f"Trunk_{i}", (cx, 0, cz), r, 0.98, bark, verts=8, rot=(0, -0.11 * (1 - t * 0.4), 0))
    top_x, top_z = cx, 9 * 0.92
    # Cluster of coconuts
    for c in range(4):
        a = c * (math.pi * 0.5)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=0.16, location=(top_x + math.cos(a) * 0.24, math.sin(a) * 0.24, top_z - 0.18))
        bpy.context.active_object.data.materials.append(coconut)
    # 10 Arched Tropical Palm Fronds
    for f in range(10):
        ang = (f / 10.0) * math.pi * 2.0
        pitch = 0.42 if f % 2 == 0 else 0.78
        fx = top_x + math.cos(ang) * 1.45
        fy = math.sin(ang) * 1.45
        fz = top_z + (0.35 if f % 2 == 0 else -0.15)
        add_box(f"Frond_{f}", (fx, fy, fz), (2.95, 0.48, 0.06), frond, rot=(0, pitch, ang))

    export_glb("naija_palm.glb")


if __name__ == "__main__":
    build_naija_danfo()
    build_naija_keke()
    build_naija_duplex()
    build_naija_palm()
    print("[BLENDER_STUDIO] All 4 custom Nigerian PBR .glb assets exported cleanly!")
