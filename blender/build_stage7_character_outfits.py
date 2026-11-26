"""
Stage 7 (§4d) Headless Blender 5.3 Character & 5 Skinned Nigerian Garments:
  - Preserves 100% of Mixamo bone names & hierarchy (Hips, Spine, LeftUpLeg, etc.) so
    dist/char/retarget.mjs and all clips.glb animations stay 100% intact.
  - Backs up original player-female.glb to blender/src/player-female-orig.glb once.
  - Resculpts base body silhouette cleanly and binds 5 separate skinned Nigerian garment
    meshes directly to the Mixamo armature via DataTransfer bone-weight projection:
      1. Outfit_ankara   (Vibrant Ankara peplum blouse + pleated wrapper skirt)
      2. Outfit_aso_oke  (Royal woven Aso-Oke buba + shoulder ipele + wrapper)
      3. Outfit_dashiki  (Geometric embroidered West African Dashiki tunic + trousers)
      4. Outfit_agbada   (Flowing Royal Indigo-Gold Agbada wide-sleeve robe)
      5. Outfit_casual   (Modern Lagos cropped jacket + fitted streetwear joggers)
  - Toggled by mesh `.visible` in dist/char/wardrobe.mjs instead of uniform colour swaps!
"""

import os
import shutil
import math
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
SRC_DIR = os.path.join(SCRIPT_DIR, "src")
os.makedirs(SRC_DIR, exist_ok=True)
FEM_GLB = os.path.normpath(os.path.join(SCRIPT_DIR, "..", "dist", "assets", "models", "player-female.glb"))
BACKUP_GLB = os.path.join(SRC_DIR, "player-female-orig.glb")

if not os.path.exists(BACKUP_GLB):
    shutil.copy2(FEM_GLB, BACKUP_GLB)


def srgb_to_linear(c):
    c = max(0.0, min(1.0, c))
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def make_garment_mat():
    mat = bpy.data.materials.get("NaijaGarmentPBR")
    if mat:
        return mat
    mat = bpy.data.materials.new(name="NaijaGarmentPBR")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = 0.76
    bsdf.inputs["Metallic"].default_value = 0.0
    vcol = nt.nodes.new(type="ShaderNodeVertexColor")
    vcol.layer_name = "Color"
    nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def paint_garment_vcol(obj, pattern_fn):
    mesh = obj.data
    for ca in list(mesh.color_attributes):
        mesh.color_attributes.remove(ca)
    ca = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="CORNER")
    mesh.color_attributes.active_color = ca
    mesh.color_attributes.render_color_index = 0
    mw = obj.matrix_world
    verts = mesh.vertices
    n_loops = len(mesh.loops)
    buf = [1.0] * (n_loops * 4)
    for poly in mesh.polygons:
        shade = 0.90 + 0.12 * max(-0.4, min(1.0, poly.normal.z * 0.5 - poly.normal.y * 0.5))
        for li in poly.loop_indices:
            wc = mw @ verts[mesh.loops[li].vertex_index].co
            r, g, b = pattern_fn(wc.x, wc.y, wc.z)
            o = li * 4
            buf[o] = srgb_to_linear(r * shade)
            buf[o + 1] = srgb_to_linear(g * shade)
            buf[o + 2] = srgb_to_linear(b * shade)
            buf[o + 3] = 1.0
    ca.data.foreach_set("color", buf)
    mesh.materials.clear()
    mesh.materials.append(make_garment_mat())


def add_garment_piece(pieces, prim, loc, scale, rot=(0, 0, 0), subdiv=1):
    if prim == "cone":
        bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=scale[0], radius2=scale[1], depth=scale[2], location=loc, rotation=rot)
        obj = bpy.context.active_object
    elif prim == "cyl":
        bpy.ops.mesh.primitive_cylinder_add(vertices=22, radius=scale[0], depth=scale[2], location=loc, rotation=rot)
        obj = bpy.context.active_object
        obj.scale = (1.0, scale[1] / max(0.01, scale[0]), 1.0)
    elif prim == "torus":
        bpy.ops.mesh.primitive_torus_add(major_radius=scale[0], minor_radius=scale[1], major_segments=22, minor_segments=10, location=loc, rotation=rot)
        obj = bpy.context.active_object
    else:
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
        obj = bpy.context.active_object
        obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if subdiv > 0:
        bpy.context.view_layer.objects.active = obj
        mod = obj.modifiers.new(name="Sub", type="SUBSURF")
        mod.subdivision_type = "SIMPLE"
        mod.levels = subdiv
        mod.render_levels = subdiv
        bpy.ops.object.modifier_apply(modifier=mod.name)
    pieces.append(obj)
    return obj


def bind_garment_to_armature(name, pieces, pattern_fn, body_mesh, arm):
    bpy.ops.object.select_all(action="DESELECT")
    for p in pieces:
        p.select_set(True)
    bpy.context.view_layer.objects.active = pieces[0]
    bpy.ops.object.join()
    garment = bpy.context.active_object
    garment.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    paint_garment_vcol(garment, pattern_fn)

    # Transfer smooth Mixamo skeletal weights directly from Ch03 body mesh!
    for b in arm.data.bones:
        if b.name not in garment.vertex_groups:
            garment.vertex_groups.new(name=b.name)
    bpy.context.view_layer.objects.active = garment
    dt = garment.modifiers.new(name="TransferMixamoWeights", type="DATA_TRANSFER")
    dt.object = body_mesh
    dt.use_vert_data = True
    dt.data_types_verts = {"VGROUP_WEIGHTS"}
    dt.vert_mapping = "POLYINTERP_NEAREST"
    bpy.ops.object.datalayout_transfer(modifier=dt.name)
    bpy.ops.object.modifier_apply(modifier=dt.name)

    garment.parent = arm
    arm_mod = garment.modifiers.new(name="Armature", type="ARMATURE")
    arm_mod.object = arm
    return garment


def build_character_and_garments():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=BACKUP_GLB)

    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    ch = next(o for o in bpy.data.objects if o.type == "MESH")
    ch.name = "Ch03"

    # Subtle clean tailoring on base silhouette so outer garments drape cleanly without poke-through,
    # keeping exact height (1.68 m), UVs, and Mixamo bone names 100% untouched!
    mw = ch.matrix_world
    mw_inv = mw.inverted()
    for v in ch.data.vertices:
        wc = mw @ v.co
        if 0.38 < wc.z < 0.96:
            wc.x *= 0.90
            wc.y *= 0.90
            v.co = mw_inv @ wc
    bpy.ops.object.select_all(action="DESELECT")
    ch.select_set(True)
    bpy.context.view_layer.objects.active = ch
    bpy.ops.object.shade_smooth()

    # 1. Outfit_ankara: Vibrant Ankara Peplum Buba + Flowing Wax-Print Wrapper Skirt
    p1 = []
    add_garment_piece(p1, "cyl", (0, 0.01, 1.18), (0.165, 0.135, 0.34))
    add_garment_piece(p1, "cone", (0, 0.01, 0.96), (0.225, 0.155, 0.16))
    add_garment_piece(p1, "cone", (0, 0.01, 0.64), (0.235, 0.165, 0.58))
    for sx in (-0.21, 0.21):
        add_garment_piece(p1, "sphere" if False else "torus", (sx, 0.0, 1.33), (0.068, 0.032, 0.1), rot=(0, math.pi * 0.5, 0), subdiv=0)
    bind_garment_to_armature(
        "Outfit_ankara", p1,
        lambda x, y, z: (0.88, 0.56, 0.08) if (int(abs(x * 26) + z * 28) % 3 == 0) else ((0.07, 0.50, 0.44) if z > 0.92 else (0.52, 0.14, 0.56)),
        ch, arm
    )

    # 2. Outfit_aso_oke: Royal Burgundy & Woven Gold-Striped Aso-Oke Ensemble + Shoulder Ipele
    p2 = []
    add_garment_piece(p2, "cyl", (0, 0.01, 1.17), (0.172, 0.142, 0.36))
    add_garment_piece(p2, "cone", (0, 0.01, 0.65), (0.245, 0.170, 0.62))
    add_garment_piece(p2, "cube", (-0.16, -0.02, 1.18), (0.12, 0.24, 0.44), rot=(0.08, 0, 0.14))
    bind_garment_to_armature(
        "Outfit_aso_oke", p2,
        lambda x, y, z: (0.94, 0.74, 0.16) if (int(z * 48) % 5 == 0 or x < -0.11 and z > 0.98) else (0.58, 0.10, 0.22),
        ch, arm
    )

    # 3. Outfit_dashiki: Emerald/Gold Geometric Neckline Embroidered Dashiki Tunic + Slate Trousers
    p3 = []
    add_garment_piece(p3, "cone", (0, 0.01, 1.09), (0.215, 0.175, 0.52))
    for sx in (-0.25, 0.25):
        add_garment_piece(p3, "cyl", (sx, 0.01, 1.27), (0.075, 0.075, 0.22), rot=(0, math.pi * 0.42 * (1 if sx > 0 else -1), 0))
    for lx in (-0.095, 0.095):
        add_garment_piece(p3, "cyl", (lx, 0.01, 0.52), (0.082, 0.082, 0.64))
    bind_garment_to_armature(
        "Outfit_dashiki", p3,
        lambda x, y, z: (0.95, 0.72, 0.10) if (z > 1.12 and abs(x) < 0.11) or (abs(z - 0.86) < 0.03) else ((0.06, 0.48, 0.30) if z > 0.83 else (0.16, 0.22, 0.30)),
        ch, arm
    )

    # 4. Outfit_agbada: Flowing Royal Indigo & Gold-Embroidered Agbada Grand Robe
    p4 = []
    add_garment_piece(p4, "cone", (0, 0.01, 0.96), (0.285, 0.215, 0.82))
    add_garment_piece(p4, "cube", (0, 0.01, 1.18), (0.64, 0.25, 0.38))
    for lx in (-0.095, 0.095):
        add_garment_piece(p4, "cyl", (lx, 0.01, 0.38), (0.078, 0.078, 0.44))
    bind_garment_to_armature(
        "Outfit_agbada", p4,
        lambda x, y, z: (0.94, 0.76, 0.16) if (z > 1.02 and abs(x) < 0.085 and y < 0.02) else ((0.12, 0.22, 0.58) if z > 0.56 else (0.90, 0.86, 0.76)),
        ch, arm
    )

    # 5. Outfit_casual: Modern Lagos Cropped Utility Jacket + Tailored Streetwear Joggers
    p5 = []
    add_garment_piece(p5, "cyl", (0, 0.01, 1.20), (0.172, 0.142, 0.32))
    for lx in (-0.095, 0.095):
        add_garment_piece(p5, "cyl", (lx, 0.01, 0.55), (0.084, 0.084, 0.72))
    bind_garment_to_armature(
        "Outfit_casual", p5,
        lambda x, y, z: (0.92, 0.68, 0.14) if z > 1.03 else (0.20, 0.26, 0.32),
        ch, arm
    )

    bpy.ops.export_scene.gltf(
        filepath=FEM_GLB,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_skins=True,
        export_materials="EXPORT"
    )
    bones_exported = [b.name for b in arm.data.bones]
    print(f"[STAGE7_CHAR] Exported {FEM_GLB} ({os.path.getsize(FEM_GLB) // 1024} KB) with {len(bones_exported)} Mixamo bones + 5 Outfit_* skinned garments!")


if __name__ == "__main__":
    build_character_and_garments()
