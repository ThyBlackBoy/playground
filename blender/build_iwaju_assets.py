"""
Blender 5.3 Headless Studio Asset Pipeline — Iwájú (Disney × Kugali Inspired) Afrofuturist Pack.

Sculpts & exports 4 single-mesh, vertex-colored PBR .glb models into dist/assets/models/blender/iwaju/:
  1. iwaju_hover_danfo.glb  - Futuristic Lagos Hover-Danfo with 4 angled anti-grav thruster pods,
                              panoramic visor glass, yellow/black stripes & rooftop holo-fin
  2. iwaju_aero_keke.glb    - Micro-helicopter Flying Keke with twin roof ducted rotors, bubble
                              canopy, emerald/gold trim & landing skids
  3. iwaju_cyber_agama.glb  - Otin-inspired Cybernetic Robotic Agama Lizard companion with orange
                              cyber-crest, silver chassis, glowing cyan visor eyes & segmented tail
  4. iwaju_hawker_drone.glb - Lagos Sky-Traffic Street-Hawker Quad-Drone carrying a Nigerian
                              snack/drink cooler basket beneath 4 rotor shrouds
"""

import os
import math
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.normpath(os.path.join(SCRIPT_DIR, "..", "dist", "assets", "models", "blender", "iwaju"))
os.makedirs(OUT_DIR, exist_ok=True)


def srgb_to_linear(c):
    c = 0.0 if c < 0.0 else (1.0 if c > 1.0 else c)
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def get_vcol_mat():
    mat = bpy.data.materials.get("IwajuVcolPBR")
    if mat:
        return mat
    mat = bpy.data.materials.new(name="IwajuVcolPBR")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = 0.36
    bsdf.inputs["Metallic"].default_value = 0.28
    vcol = nt.nodes.new(type="ShaderNodeVertexColor")
    vcol.layer_name = "Color"
    nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def add_part(prim_fn, rgb_srgb, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), bevel=0.0, **kwargs):
    prim_fn(location=loc, rotation=rot, **kwargs)
    obj = bpy.context.active_object
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bevel > 0:
        mod = obj.modifiers.new(name="Bev", type="BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)

    mesh = obj.data
    for uvl in list(mesh.uv_layers):
        mesh.uv_layers.remove(uvl)
    for ca in list(mesh.color_attributes):
        mesh.color_attributes.remove(ca)
    ca = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="CORNER")
    mesh.color_attributes.active_color = ca

    tr, tg, tb = rgb_srgb
    buf = [1.0] * (len(mesh.loops) * 4)
    for poly in mesh.polygons:
        shade = 0.88 + 0.14 * max(-0.4, min(1.0, poly.normal.z * 0.75 - poly.normal.y * 0.25))
        lr = srgb_to_linear(min(1.0, tr * shade))
        lg = srgb_to_linear(min(1.0, tg * shade))
        lb = srgb_to_linear(min(1.0, tb * shade))
        for li in poly.loop_indices:
            o = li * 4
            buf[o], buf[o + 1], buf[o + 2], buf[o + 3] = lr, lg, lb, 1.0
    ca.data.foreach_set("color", buf)
    mesh.materials.clear()
    mesh.materials.append(get_vcol_mat())
    return obj


def export_joined_glb(filename):
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    main = bpy.context.view_layer.objects.active
    main.name = filename.replace(".glb", "")
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")

    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_animations=False,
        export_attributes=True,
        export_materials="EXPORT"
    )
    print(f"[IWAJU_EXPORT] {filename}: {len(main.data.vertices)} verts, {os.path.getsize(out_path) // 1024} KB")


def build_hover_danfo():
    # Blender -Y = glTF +Z (forward), +Z = glTF +Y (up)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.cursor.location = (0, 0, 0)

    YELLOW = (0.96, 0.72, 0.04)
    INK = (0.08, 0.09, 0.12)
    GLASS = (0.10, 0.22, 0.34)
    CYAN = (0.08, 0.92, 0.98)
    CHROME = (0.82, 0.86, 0.92)

    # Aerodynamic main Hover-Danfo hull
    add_part(bpy.ops.mesh.primitive_cube_add, YELLOW, loc=(0, 0, 1.15), scale=(1.02, 2.25, 0.72), bevel=0.14, size=2.0)
    # Iconic double black Lagos Danfo waist stripes
    add_part(bpy.ops.mesh.primitive_cube_add, INK, loc=(0, 0, 0.92), scale=(1.045, 2.27, 0.10), size=2.0)
    add_part(bpy.ops.mesh.primitive_cube_add, INK, loc=(0, 0, 0.72), scale=(1.04, 2.24, 0.06), size=2.0)
    # Panoramic wrap-around dark cyber glass cabin
    add_part(bpy.ops.mesh.primitive_cube_add, GLASS, loc=(0, -0.12, 1.44), scale=(1.035, 1.92, 0.30), bevel=0.06, size=2.0)
    # Glowing cyan LED headlight visor bar (front -Y) & crimson rear plasma bar (+Y)
    add_part(bpy.ops.mesh.primitive_cube_add, CYAN, loc=(0, -2.26, 0.92), scale=(0.86, 0.04, 0.07), size=2.0)
    add_part(bpy.ops.mesh.primitive_cube_add, (0.96, 0.16, 0.22), loc=(0, 2.26, 0.98), scale=(0.86, 0.04, 0.07), size=2.0)
    # Rooftop Afrofuturist holographic route fin & solar rack
    add_part(bpy.ops.mesh.primitive_cube_add, CHROME, loc=(0, 0.15, 1.92), scale=(0.78, 1.45, 0.05), bevel=0.03, size=2.0)
    add_part(bpy.ops.mesh.primitive_cube_add, CYAN, loc=(0, -0.85, 2.06), scale=(0.52, 0.03, 0.14), size=2.0)

    # 4 Angled Anti-Gravity Quad Hover-Thruster Pods with glowing cyan plasma cores!
    for sx in (-1.08, 1.08):
        for sy in (-1.42, 1.42):
            tilt = -0.22 if sx < 0 else 0.22
            add_part(bpy.ops.mesh.primitive_cylinder_add, INK, loc=(sx, sy, 0.48), rot=(0, tilt, 0), scale=(1.0, 1.25, 1.0), radius=0.34, depth=0.22, vertices=16)
            add_part(bpy.ops.mesh.primitive_cylinder_add, CYAN, loc=(sx, sy, 0.36), rot=(0, tilt, 0), scale=(1.0, 1.25, 1.0), radius=0.26, depth=0.08, vertices=16)

    export_joined_glb("iwaju_hover_danfo.glb")


def build_aero_keke():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.cursor.location = (0, 0, 0)

    YELLOW = (0.96, 0.74, 0.05)
    GREEN = (0.04, 0.58, 0.34)
    INK = (0.09, 0.11, 0.14)
    GLASS = (0.12, 0.26, 0.38)
    CYAN = (0.10, 0.92, 0.98)

    # Tapered futuristic Keke fuselage + emerald canopy roof
    add_part(bpy.ops.mesh.primitive_cube_add, YELLOW, loc=(0, 0.10, 0.82), scale=(0.76, 1.32, 0.46), bevel=0.12, size=2.0)
    add_part(bpy.ops.mesh.primitive_cone_add, YELLOW, loc=(0, -1.35, 0.78), rot=(math.pi * 0.5, 0, 0), scale=(0.72, 0.44, 0.65), radius1=0.95, radius2=0.35, depth=0.95, vertices=14)
    add_part(bpy.ops.mesh.primitive_uv_sphere_add, GLASS, loc=(0, -0.58, 1.22), scale=(0.68, 0.82, 0.46), segments=14, ring_count=10, radius=1.0)
    add_part(bpy.ops.mesh.primitive_cube_add, GREEN, loc=(0, 0.05, 1.68), scale=(0.78, 1.28, 0.08), bevel=0.04, size=2.0)

    # Twin Ducted Micro-Helicopter Rotor Shrouds on roof (Iwájú flying Keke signature!)
    for sx in (-0.92, 0.92):
        add_part(bpy.ops.mesh.primitive_torus_add, INK, loc=(sx, 0.05, 1.82), major_radius=0.46, minor_radius=0.065, major_segments=18, minor_segments=8)
        add_part(bpy.ops.mesh.primitive_cylinder_add, CYAN, loc=(sx, 0.05, 1.82), radius=0.38, depth=0.03, vertices=16)
        add_part(bpy.ops.mesh.primitive_cube_add, INK, loc=(sx * 0.55, 0.05, 1.74), scale=(0.28, 0.08, 0.04), size=2.0)

    # Sleek Helicopter Landing Skids + Glowing Front Cyclops Lamp
    for sx in (-0.68, 0.68):
        add_part(bpy.ops.mesh.primitive_cylinder_add, INK, loc=(sx, 0.0, 0.14), rot=(math.pi * 0.5, 0, 0), radius=0.045, depth=2.5, vertices=10)
        add_part(bpy.ops.mesh.primitive_cylinder_add, INK, loc=(sx, -0.65, 0.32), radius=0.04, depth=0.38, vertices=8)
        add_part(bpy.ops.mesh.primitive_cylinder_add, INK, loc=(sx, 0.65, 0.32), radius=0.04, depth=0.38, vertices=8)
    add_part(bpy.ops.mesh.primitive_uv_sphere_add, CYAN, loc=(0, -1.66, 0.76), radius=0.15, segments=12, ring_count=8)

    export_joined_glb("iwaju_aero_keke.glb")


def build_cyber_agama():
    # Otin-inspired Nigerian Red-Headed Robotic Agama Lizard Companion (~0.65m long)!
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.cursor.location = (0, 0, 0)

    ORANGE_HEAD = (0.96, 0.34, 0.06)   # Iconic male Nigerian Agama bright orange-red head!
    SILVER_BODY = (0.76, 0.82, 0.88)   # Brushed cybernetic titanium chassis
    INDIGO_TAIL = (0.14, 0.28, 0.68)   # Agama indigo/cobalt dorsal armor
    CYAN_GLOW = (0.06, 0.95, 1.00)     # Cybernetic "Ija Mode" visor & core seams

    # Sleek armored torso + glowing dorsal cyber-core strip
    add_part(bpy.ops.mesh.primitive_uv_sphere_add, SILVER_BODY, loc=(0, 0.0, 0.16), scale=(0.11, 0.22, 0.085), segments=14, ring_count=10, radius=1.0)
    add_part(bpy.ops.mesh.primitive_cube_add, INDIGO_TAIL, loc=(0, 0.02, 0.23), scale=(0.055, 0.16, 0.025), bevel=0.01, size=2.0)
    add_part(bpy.ops.mesh.primitive_cube_add, CYAN_GLOW, loc=(0, 0.0, 0.255), scale=(0.018, 0.14, 0.012), size=2.0)

    # Raised alert Nigerian Agama Head (-Y forward) + Cyan Cyber Visor Eyes!
    add_part(bpy.ops.mesh.primitive_cone_add, ORANGE_HEAD, loc=(0, -0.25, 0.27), rot=(-1.15, 0, 0), scale=(0.95, 0.78, 1.0), radius1=0.088, radius2=0.032, depth=0.18, vertices=12)
    add_part(bpy.ops.mesh.primitive_cube_add, CYAN_GLOW, loc=(0, -0.28, 0.29), scale=(0.072, 0.028, 0.018), size=2.0)
    add_part(bpy.ops.mesh.primitive_cube_add, ORANGE_HEAD, loc=(0, -0.21, 0.34), scale=(0.014, 0.055, 0.032), size=2.0)

    # Long segmented robotic Agama tail (+Y rear) with orange/cyan tip
    add_part(bpy.ops.mesh.primitive_cone_add, INDIGO_TAIL, loc=(0, 0.36, 0.15), rot=(1.48, 0, 0), radius1=0.062, radius2=0.012, depth=0.38, vertices=10)
    add_part(bpy.ops.mesh.primitive_uv_sphere_add, CYAN_GLOW, loc=(0, 0.55, 0.18), radius=0.024, segments=8, ring_count=6)

    # 4 Articulated Cyber-Limbs
    for sx in (-0.11, 0.11):
        for sy in (-0.12, 0.12):
            add_part(bpy.ops.mesh.primitive_cylinder_add, SILVER_BODY, loc=(sx, sy, 0.09), rot=(0, 0.35 if sx > 0 else -0.35, 0), radius=0.024, depth=0.16, vertices=8)
            add_part(bpy.ops.mesh.primitive_cube_add, ORANGE_HEAD, loc=(sx * 1.25, sy - 0.02, 0.02), scale=(0.032, 0.045, 0.014), size=2.0)

    export_joined_glb("iwaju_cyber_agama.glb")


def build_hawker_drone():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.cursor.location = (0, 0, 0)

    WHITE = (0.94, 0.96, 0.98)
    YELLOW = (0.96, 0.72, 0.05)
    GREEN = (0.05, 0.62, 0.36)
    CYAN = (0.08, 0.92, 0.98)
    INK = (0.10, 0.12, 0.15)

    # Drone hub + suspended Nigerian Gala / Cold-Drinks Cooler Basket!
    add_part(bpy.ops.mesh.primitive_cylinder_add, WHITE, loc=(0, 0, 0.58), radius=0.28, depth=0.14, vertices=14)
    add_part(bpy.ops.mesh.primitive_cube_add, YELLOW, loc=(0, 0, 0.24), scale=(0.32, 0.26, 0.20), bevel=0.04, size=2.0)
    add_part(bpy.ops.mesh.primitive_cube_add, GREEN, loc=(0, 0, 0.42), scale=(0.34, 0.28, 0.04), size=2.0)
    add_part(bpy.ops.mesh.primitive_uv_sphere_add, CYAN, loc=(0, -0.28, 0.58), radius=0.075, segments=10, ring_count=8)

    # 4 Quad-Rotor Shrouds
    for sx in (-0.48, 0.48):
        for sy in (-0.48, 0.48):
            add_part(bpy.ops.mesh.primitive_torus_add, INK, loc=(sx, sy, 0.62), major_radius=0.22, minor_radius=0.032, major_segments=14, minor_segments=6)
            add_part(bpy.ops.mesh.primitive_cylinder_add, CYAN, loc=(sx, sy, 0.62), radius=0.18, depth=0.02, vertices=12)

    export_joined_glb("iwaju_hawker_drone.glb")


if __name__ == "__main__":
    build_hover_danfo()
    build_aero_keke()
    build_cyber_agama()
    build_hawker_drone()
    print("[IWAJU_ASSETS] All 4 Iwájú Afrofuturist .glb models exported cleanly!")
