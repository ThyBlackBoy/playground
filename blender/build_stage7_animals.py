"""
Stage 7 (§4c-ter) Headless Blender 5.3 Rigged Nigerian Street Animals:
  Builds 4 rigged street/road animals:
    - goat    (West African Dwarf Goat)
    - cow     (White Fulani / Zebu humped cattle with curved horns)
    - dog     (Nigerian street Basenji/mongrel)
    - chicken (Free-range speckled street chicken)
  All 4 share the EXACT same simple consistent skeleton:
    root -> spine -> head, leg_fl, leg_fr, leg_rl, leg_rr
  with embedded Idle and Walk actions, exported as:
    dist/assets/models/kits/lod/animal_{species}_lod{0..2}.glb
"""

import os
import math
import bpy
from mathutils import Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
LOD_DIR = os.path.normpath(os.path.join(SCRIPT_DIR, "..", "dist", "assets", "models", "kits", "lod"))
os.makedirs(LOD_DIR, exist_ok=True)


def make_mat(name, color, roughness=0.78):
    mat = bpy.data.materials.new(name=name)
    mat.diffuse_color = (*color, 1.0)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def create_shared_animal_armature(leg_h, spine_z, body_len, head_z):
    bpy.ops.object.armature_add(enter_editmode=True, location=(0, 0, 0))
    arm = bpy.context.active_object
    arm.name = "AnimalRig"
    eb = arm.data.edit_bones
    for b in list(eb):
        eb.remove(b)

    root = eb.new("root")
    root.head = (0, 0, 0)
    root.tail = (0, 0, spine_z * 0.5)

    spine = eb.new("spine")
    spine.head = (0, body_len * 0.35, spine_z)
    spine.tail = (0, -body_len * 0.35, spine_z)
    spine.parent = root

    head = eb.new("head")
    head.head = (0, -body_len * 0.38, spine_z + 0.05)
    head.tail = (0, -body_len * 0.62, head_z)
    head.parent = spine

    lx = max(0.06, body_len * 0.18)
    ly = max(0.08, body_len * 0.32)
    for bname, bx, by in [
        ("leg_fl", -lx, -ly),
        ("leg_fr", lx, -ly),
        ("leg_rl", -lx, ly),
        ("leg_rr", lx, ly),
    ]:
        lb = eb.new(bname)
        lb.head = (bx, by, leg_h)
        lb.tail = (bx, by, 0.0)
        lb.parent = spine

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def add_weighted_part(parts, prim, name, loc, scale, mat, bone_name, rot=(0, 0, 0)):
    if prim == "cube":
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    elif prim == "cyl":
        bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.5, depth=1.0, location=loc, rotation=rot)
    elif prim == "cone":
        bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=0.5, radius2=0.12, depth=1.0, location=loc, rotation=rot)
    elif prim == "sphere":
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.5, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if prim == "cube":
        mod = obj.modifiers.new(name="Bev", type="BEVEL")
        mod.width = min(scale) * 0.14
        mod.segments = 1
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.materials.append(mat)
    vg = obj.vertex_groups.new(name=bone_name)
    vg.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
    parts.append(obj)
    return obj


def bake_idle_and_walk_actions(arm, is_biped=False):
    arm.animation_data_create()
    scene = bpy.context.scene
    scene.render.fps = 24

    def key_pose(action_name, frames_dict):
        act = bpy.data.actions.new(name=action_name)
        arm.animation_data.action = act
        pb = arm.pose.bones
        for b in pb:
            b.rotation_mode = "QUATERNION"
            b.location = (0, 0, 0)
            b.rotation_quaternion = (1, 0, 0, 0)
        for frame, rots in frames_dict.items():
            scene.frame_set(frame)
            for bname, (rx, ry, rz) in rots.items():
                if bname in pb:
                    pb[bname].rotation_quaternion = Euler((rx, ry, rz), "XYZ").to_quaternion()
                    pb[bname].keyframe_insert(data_path="rotation_quaternion", frame=frame)
        track = arm.animation_data.nla_tracks.new()
        track.name = action_name
        strip = track.strips.new(action_name, 1, act)
        strip.name = action_name
        arm.animation_data.action = None

    # Idle: natural head graze/bob
    key_pose("Idle", {
        1:  {"head": (0.06, 0.0, 0.0), "spine": (0.0, 0.0, 0.0)},
        16: {"head": (-0.18, 0.0, 0.08), "spine": (0.02, 0.0, 0.0)},
        32: {"head": (0.06, 0.0, 0.0), "spine": (0.0, 0.0, 0.0)},
    })

    # Walk: diagonal gait (or alternating biped stride for chicken)
    amp = 0.46 if not is_biped else 0.55
    key_pose("Walk", {
        1:  {"leg_fl": (amp, 0, 0), "leg_rr": (amp, 0, 0), "leg_fr": (-amp, 0, 0), "leg_rl": (-amp, 0, 0), "head": (-0.06, 0, 0)},
        7:  {"leg_fl": (0, 0, 0), "leg_rr": (0, 0, 0), "leg_fr": (0, 0, 0), "leg_rl": (0, 0, 0), "head": (0.06, 0, 0)},
        13: {"leg_fl": (-amp, 0, 0), "leg_rr": (-amp, 0, 0), "leg_fr": (amp, 0, 0), "leg_rl": (amp, 0, 0), "head": (-0.06, 0, 0)},
        19: {"leg_fl": (0, 0, 0), "leg_rr": (0, 0, 0), "leg_fr": (0, 0, 0), "leg_rl": (0, 0, 0), "head": (0.06, 0, 0)},
        25: {"leg_fl": (amp, 0, 0), "leg_rr": (amp, 0, 0), "leg_fr": (-amp, 0, 0), "leg_rl": (-amp, 0, 0), "head": (-0.06, 0, 0)},
    })


def finalize_and_export_animal(species, arm, parts):
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    mesh_obj = bpy.context.active_object
    mesh_obj.name = f"Animal_{species}"
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Keep coat markings in a single vertex-colour material at each LOD.
    mesh = mesh_obj.data
    colors = [mat.diffuse_color[:] for mat in mesh.materials]
    layer = mesh.color_attributes.new(name="Coat", type="BYTE_COLOR", domain="CORNER")
    mesh.color_attributes.active_color = layer
    for face in mesh.polygons:
        for index in face.loop_indices:
            layer.data[index].color = colors[face.material_index]
        face.material_index = 0
        face.use_smooth = True
    coat_material = make_mat("AnimalCoat", (1, 1, 1))
    nodes = coat_material.node_tree.nodes
    vertex_color = nodes.new("ShaderNodeVertexColor")
    vertex_color.layer_name = "Coat"
    coat_material.node_tree.links.new(vertex_color.outputs["Color"], nodes.get("Principled BSDF").inputs["Base Color"])
    mesh.materials.clear()
    mesh.materials.append(coat_material)

    mesh_obj.parent = arm
    mod = mesh_obj.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm

    orig_data = mesh_obj.data.copy()
    for tier, ratio in [(0, 1.0), (1, 0.42), (2, 0.18)]:
        if tier > 0:
            old = mesh_obj.data
            mesh_obj.data = orig_data.copy()
            bpy.data.meshes.remove(old)
            if len(mesh_obj.data.polygons) > 24:
                bpy.context.view_layer.objects.active = mesh_obj
                dec = mesh_obj.modifiers.new(name=f"LOD{tier}", type="DECIMATE")
                dec.ratio = max(ratio, 24 / len(mesh_obj.data.polygons))
                bpy.ops.object.modifier_move_up(modifier=dec.name)
                try:
                    bpy.ops.object.modifier_apply(modifier=dec.name)
                except Exception:
                    mesh_obj.modifiers.remove(dec)

        mesh_obj.data.validate(clean_customdata=False)
        out_path = os.path.join(LOD_DIR, f"animal_{species}_lod{tier}.glb")
        bpy.ops.export_scene.gltf(
            filepath=out_path,
            export_format="GLB",
            export_yup=True,
            export_apply=False,
            export_animations=True,
            export_nla_strips=True,
            export_materials="EXPORT"
        )
    bpy.data.meshes.remove(orig_data)
    print(f"[STAGE7_ANIMAL] Exported animal_{species}_lod0..2.glb")


def build_goat():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    coat = make_mat("GoatCoat", (0.34, 0.24, 0.16))
    patch = make_mat("GoatPatch", (0.86, 0.84, 0.80))
    horn = make_mat("GoatHorn", (0.15, 0.14, 0.13), roughness=0.5)
    arm = create_shared_animal_armature(leg_h=0.34, spine_z=0.46, body_len=0.68, head_z=0.62)
    parts = []
    add_weighted_part(parts, "sphere", "Torso", (0, 0, 0.46), (0.31, 0.73, 0.34), coat, "spine")
    add_weighted_part(parts, "sphere", "BellyPatch", (0, -0.05, 0.44), (0.29, 0.28, 0.22), patch, "spine")
    add_weighted_part(parts, "cyl", "Neck", (0, -0.28, 0.56), (0.12, 0.12, 0.24), coat, "head", rot=(0.35, 0, 0))
    add_weighted_part(parts, "sphere", "Head", (0, -0.40, 0.65), (0.15, 0.24, 0.15), coat, "head")
    add_weighted_part(parts, "cone", "Beard", (0, -0.46, 0.54), (0.05, 0.05, 0.10), horn, "head", rot=(math.pi, 0, 0))
    for sx in (-0.05, 0.05):
        add_weighted_part(parts, "cone", f"Horn_{sx}", (sx, -0.36, 0.77), (0.04, 0.04, 0.16), horn, "head", rot=(-0.45, 0, 0))
    for bname, bx, by in [("leg_fl", -0.10, -0.22), ("leg_fr", 0.10, -0.22), ("leg_rl", -0.10, 0.22), ("leg_rr", 0.10, 0.22)]:
        add_weighted_part(parts, "cyl", bname, (bx, by, 0.17), (0.06, 0.06, 0.34), coat, bname)
        add_weighted_part(parts, "sphere", "UpperLeg", (bx * 0.82, by, 0.365), (0.128, 0.171, 0.193), coat, bname)
    eye = make_mat("GoatEye", (0.065, 0.040, 0.024))
    for sx in (-1, 1):
        add_weighted_part(parts, "sphere", "Ear", (sx * 0.084, -0.363, 0.69), (0.12, 0.045, 0.032), coat, "head", rot=(0, sx * 0.33, 0))
        add_weighted_part(parts, "sphere", "Eye", (sx * 0.066, -0.442, 0.677), (0.023, 0.027, 0.022), eye, "head")
    add_weighted_part(parts, "cone", "UprightTail", (0, 0.335, 0.54), (0.07, 0.08, 0.17), coat, "spine", rot=(-0.55, 0, 0))
    bake_idle_and_walk_actions(arm)
    finalize_and_export_animal("goat", arm, parts)


def build_cow():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    coat = make_mat("ZebuWhite", (0.90, 0.87, 0.82))
    dark = make_mat("ZebuDark", (0.22, 0.18, 0.15))
    horn = make_mat("ZebuHorn", (0.78, 0.74, 0.66), roughness=0.45)
    arm = create_shared_animal_armature(leg_h=0.68, spine_z=1.05, body_len=1.75, head_z=1.28)
    parts = []
    add_weighted_part(parts, "sphere", "Torso", (0, 0.05, 1.05), (0.75, 1.83, 0.75), coat, "spine")
    # Signature Nigerian White Fulani Zebu thoracic hump & dewlap!
    add_weighted_part(parts, "sphere", "ZebuHump", (0, -0.52, 1.44), (0.36, 0.44, 0.34), coat, "spine")
    add_weighted_part(parts, "sphere", "Dewlap", (0, -0.78, 0.86), (0.10, 0.38, 0.32), coat, "head")
    add_weighted_part(parts, "sphere", "Head", (0, -0.98, 1.18), (0.30, 0.48, 0.32), coat, "head", rot=(0.25, 0, 0))
    add_weighted_part(parts, "sphere", "Muzzle", (0, -1.20, 1.08), (0.24, 0.16, 0.18), dark, "head")
    for sx in (-0.16, 0.16):
        add_weighted_part(parts, "cone", f"Horn_{sx}", (sx * 1.6, -0.92, 1.48), (0.08, 0.08, 0.48), horn, "head", rot=(-0.15, sx * 2.2, 0))
    for bname, bx, by in [("leg_fl", -0.24, -0.58), ("leg_fr", 0.24, -0.58), ("leg_rl", -0.24, 0.62), ("leg_rr", 0.24, 0.62)]:
        add_weighted_part(parts, "cyl", bname, (bx, by, 0.34), (0.11, 0.11, 0.68), coat, bname)
        add_weighted_part(parts, "sphere", "UpperLeg", (bx * 0.82, by, 0.76), (0.25, 0.35, 0.51), coat, bname)
        add_weighted_part(parts, "cyl", "Hoof", (bx, by, 0.026), (0.13, 0.145, 0.052), dark, bname)
    for sx in (-1, 1):
        add_weighted_part(parts, "sphere", "Ear", (sx * 0.17, -0.96, 1.29), (0.25, 0.09, 0.075), coat, "head", rot=(0, sx * 0.38, 0))
        add_weighted_part(parts, "sphere", "Eye", (sx * 0.134, -1.08, 1.23), (0.038, 0.046, 0.040), dark, "head")
    add_weighted_part(parts, "cyl", "Tail", (0, 0.89, 0.82), (0.055, 0.055, 0.56), dark, "spine", rot=(-0.22, 0, 0))
    bake_idle_and_walk_actions(arm)
    finalize_and_export_animal("cow", arm, parts)


def build_dog():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    coat = make_mat("DogTan", (0.68, 0.46, 0.22))
    chest = make_mat("DogWhite", (0.92, 0.90, 0.86))
    nose = make_mat("DogNose", (0.10, 0.09, 0.09))
    arm = create_shared_animal_armature(leg_h=0.30, spine_z=0.42, body_len=0.68, head_z=0.58)
    parts = []
    add_weighted_part(parts, "sphere", "Torso", (0, 0, 0.42), (0.29, 0.72, 0.28), coat, "spine")
    add_weighted_part(parts, "sphere", "Chest", (0, -0.22, 0.38), (0.22, 0.22, 0.20), chest, "spine")
    add_weighted_part(parts, "sphere", "Head", (0, -0.38, 0.56), (0.18, 0.24, 0.18), coat, "head")
    add_weighted_part(parts, "sphere", "Snout", (0, -0.52, 0.53), (0.10, 0.14, 0.10), nose, "head")
    for sx in (-0.06, 0.06):
        add_weighted_part(parts, "cone", f"Ear_{sx}", (sx, -0.34, 0.68), (0.06, 0.06, 0.12), coat, "head")
    add_weighted_part(parts, "cyl", "Tail", (0, 0.36, 0.54), (0.04, 0.04, 0.22), coat, "spine", rot=(-0.6, 0, 0))
    for bname, bx, by in [("leg_fl", -0.09, -0.22), ("leg_fr", 0.09, -0.22), ("leg_rl", -0.09, 0.22), ("leg_rr", 0.09, 0.22)]:
        add_weighted_part(parts, "cyl", bname, (bx, by, 0.15), (0.055, 0.055, 0.30), coat, bname)
        add_weighted_part(parts, "sphere", "UpperLeg", (bx * 0.82, by, 0.332), (0.115, 0.163, 0.184), coat, bname)
    for sx in (-1, 1):
        add_weighted_part(parts, "sphere", "Eye", (sx * 0.074, -0.434, 0.582), (0.023, 0.027, 0.024), nose, "head")
    bake_idle_and_walk_actions(arm)
    finalize_and_export_animal("dog", arm, parts)


def build_chicken():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    plumage = make_mat("ChickenRust", (0.72, 0.32, 0.14))
    comb = make_mat("ChickenRed", (0.84, 0.12, 0.14))
    beak = make_mat("ChickenYellow", (0.92, 0.72, 0.12))
    arm = create_shared_animal_armature(leg_h=0.15, spine_z=0.24, body_len=0.28, head_z=0.38)
    parts = []
    add_weighted_part(parts, "sphere", "Body", (0, 0, 0.24), (0.20, 0.28, 0.20), plumage, "spine")
    add_weighted_part(parts, "cone", "TailFeathers", (0, 0.16, 0.30), (0.10, 0.14, 0.16), plumage, "spine", rot=(-0.55, 0, 0))
    add_weighted_part(parts, "sphere", "Head", (0, -0.14, 0.36), (0.10, 0.11, 0.10), plumage, "head")
    add_weighted_part(parts, "cube", "Comb", (0, -0.14, 0.42), (0.02, 0.07, 0.05), comb, "head")
    add_weighted_part(parts, "cone", "Beak", (0, -0.21, 0.35), (0.03, 0.03, 0.06), beak, "head", rot=(math.pi * 0.5, 0, 0))
    add_weighted_part(parts, "cyl", "leg_fl", (-0.045, -0.02, 0.075), (0.02, 0.02, 0.15), beak, "leg_fl")
    add_weighted_part(parts, "cyl", "leg_fr", (0.045, -0.02, 0.075), (0.02, 0.02, 0.15), beak, "leg_fr")
    wing = make_mat("ChickenWing", (0.37, 0.15, 0.061))
    eye = make_mat("ChickenEye", (0.035, 0.027, 0.020))
    for sx in (-1, 1):
        add_weighted_part(parts, "sphere", "FoldedWing", (sx * 0.076, 0.026, 0.248), (0.076, 0.197, 0.11), wing, "spine")
        add_weighted_part(parts, "sphere", "Eye", (sx * 0.043, -0.166, 0.378), (0.018, 0.02, 0.018), eye, "head")
    bake_idle_and_walk_actions(arm, is_biped=True)
    finalize_and_export_animal("chicken", arm, parts)


def build_kob():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    coat = make_mat("KobRufousCoat", (0.55, 0.29, 0.12))
    cream = make_mat("KobCreamBelly", (0.80, 0.67, 0.46))
    dark = make_mat("KobFaceMarking", (0.083, 0.058, 0.037))
    arm = create_shared_animal_armature(leg_h=0.76, spine_z=0.91, body_len=1.05, head_z=1.22)
    parts = []
    add_weighted_part(parts, "sphere", "Ribcage", (0, -0.1, 0.91), (0.39, 1.03, 0.45), coat, "spine")
    add_weighted_part(parts, "sphere", "Haunch", (0, 0.37, 0.89), (0.32, 0.31, 0.39), coat, "spine")
    add_weighted_part(parts, "sphere", "Pale underbelly", (0, 0.02, 0.754), (0.33, 0.73, 0.18), cream, "spine")
    add_weighted_part(parts, "sphere", "Neck", (0, -0.42, 1.04), (0.20, 0.28, 0.49), coat, "head", rot=(-0.40, 0, 0))
    add_weighted_part(parts, "sphere", "Head", (0, -0.62, 1.27), (0.19, 0.28, 0.21), coat, "head")
    add_weighted_part(parts, "sphere", "Pale muzzle", (0, -0.759, 1.228), (0.134, 0.19, 0.112), cream, "head")
    add_weighted_part(parts, "sphere", "Nose", (0, -0.835, 1.239), (0.095, 0.064, 0.064), dark, "head")
    for sign in (-1, 1):
        add_weighted_part(parts, "sphere", "Eye", (sign * 0.08, -0.689, 1.305), (0.033, 0.031, 0.029), dark, "head")
        add_weighted_part(parts, "sphere", "Lined ear", (sign * 0.133, -0.546, 1.377), (0.19, 0.08, 0.057),
                          cream, "head", rot=(0, -sign * 0.40, sign * 0.23))
        add_weighted_part(parts, "cone", "Swept horn base", (sign * 0.077, -0.553, 1.435), (0.054, 0.052, 0.22),
                          dark, "head", rot=(-0.40, sign * 0.23, 0))
        add_weighted_part(parts, "cone", "Curved horn tip", (sign * 0.107, -0.505, 1.565), (0.033, 0.035, 0.14),
                          dark, "head", rot=(0.30, sign * 0.13, 0))
    for bone, x, y in (("leg_fl", -0.126, -0.37), ("leg_fr", 0.126, -0.37),
                       ("leg_rl", -0.129, 0.36), ("leg_rr", 0.129, 0.36)):
        add_weighted_part(parts, "sphere", "Upper leg", (x, y, 0.63), (0.135, 0.20, 0.40), coat, bone)
        add_weighted_part(parts, "cone", "Lower leg", (x, y, 0.315), (0.046, 0.050, 0.55), coat, bone, rot=(math.pi, 0, 0))
        add_weighted_part(parts, "sphere", "Hoof", (x, y - 0.028, 0.041), (0.065, 0.10, 0.082), dark, bone)
    add_weighted_part(parts, "cone", "Tail", (0, 0.53, 0.79), (0.067, 0.062, 0.28), coat, "spine", rot=(-2.57, 0, 0))
    bake_idle_and_walk_actions(arm)
    finalize_and_export_animal("kob", arm, parts)


if __name__ == "__main__":
    build_goat()
    build_cow()
    build_dog()
    build_chicken()
    build_kob()
    print("[STAGE7_ANIMALS_COMPLETE] Exported five rigged Nigerian animals with LOD0/1/2.")
