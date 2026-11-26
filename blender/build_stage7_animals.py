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
        9:  {"leg_fl": (0, 0, 0), "leg_rr": (0, 0, 0), "leg_fr": (0, 0, 0), "leg_rl": (0, 0, 0), "head": (0.06, 0, 0)},
        17: {"leg_fl": (-amp, 0, 0), "leg_rr": (-amp, 0, 0), "leg_fr": (amp, 0, 0), "leg_rl": (amp, 0, 0), "head": (-0.06, 0, 0)},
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
    add_weighted_part(parts, "cube", "Torso", (0, 0, 0.46), (0.28, 0.66, 0.28), coat, "spine")
    add_weighted_part(parts, "cube", "BellyPatch", (0, -0.05, 0.44), (0.29, 0.28, 0.22), patch, "spine")
    add_weighted_part(parts, "cyl", "Neck", (0, -0.28, 0.56), (0.12, 0.12, 0.24), coat, "head", rot=(0.35, 0, 0))
    add_weighted_part(parts, "cube", "Head", (0, -0.40, 0.65), (0.15, 0.24, 0.15), coat, "head")
    add_weighted_part(parts, "cone", "Beard", (0, -0.46, 0.54), (0.05, 0.05, 0.10), horn, "head", rot=(math.pi, 0, 0))
    for sx in (-0.05, 0.05):
        add_weighted_part(parts, "cone", f"Horn_{sx}", (sx, -0.36, 0.77), (0.04, 0.04, 0.16), horn, "head", rot=(-0.45, 0, 0))
    for bname, bx, by in [("leg_fl", -0.10, -0.22), ("leg_fr", 0.10, -0.22), ("leg_rl", -0.10, 0.22), ("leg_rr", 0.10, 0.22)]:
        add_weighted_part(parts, "cyl", bname, (bx, by, 0.17), (0.06, 0.06, 0.34), coat, bname)
    bake_idle_and_walk_actions(arm)
    finalize_and_export_animal("goat", arm, parts)


def build_cow():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    coat = make_mat("ZebuWhite", (0.90, 0.87, 0.82))
    dark = make_mat("ZebuDark", (0.22, 0.18, 0.15))
    horn = make_mat("ZebuHorn", (0.78, 0.74, 0.66), roughness=0.45)
    arm = create_shared_animal_armature(leg_h=0.68, spine_z=1.05, body_len=1.75, head_z=1.28)
    parts = []
    add_weighted_part(parts, "cube", "Torso", (0, 0.05, 1.05), (0.68, 1.68, 0.68), coat, "spine")
    # Signature Nigerian White Fulani Zebu thoracic hump & dewlap!
    add_weighted_part(parts, "sphere", "ZebuHump", (0, -0.52, 1.44), (0.36, 0.44, 0.34), coat, "spine")
    add_weighted_part(parts, "cube", "Dewlap", (0, -0.78, 0.86), (0.10, 0.38, 0.32), coat, "head")
    add_weighted_part(parts, "cube", "Head", (0, -0.98, 1.18), (0.30, 0.48, 0.32), coat, "head", rot=(0.25, 0, 0))
    add_weighted_part(parts, "cube", "Muzzle", (0, -1.20, 1.08), (0.24, 0.16, 0.18), dark, "head")
    for sx in (-0.16, 0.16):
        add_weighted_part(parts, "cone", f"Horn_{sx}", (sx * 1.6, -0.92, 1.48), (0.08, 0.08, 0.48), horn, "head", rot=(-0.15, sx * 2.2, 0))
    for bname, bx, by in [("leg_fl", -0.24, -0.58), ("leg_fr", 0.24, -0.58), ("leg_rl", -0.24, 0.62), ("leg_rr", 0.24, 0.62)]:
        add_weighted_part(parts, "cyl", bname, (bx, by, 0.34), (0.11, 0.11, 0.68), coat, bname)
    bake_idle_and_walk_actions(arm)
    finalize_and_export_animal("cow", arm, parts)


def build_dog():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    coat = make_mat("DogTan", (0.68, 0.46, 0.22))
    chest = make_mat("DogWhite", (0.92, 0.90, 0.86))
    nose = make_mat("DogNose", (0.10, 0.09, 0.09))
    arm = create_shared_animal_armature(leg_h=0.30, spine_z=0.42, body_len=0.68, head_z=0.58)
    parts = []
    add_weighted_part(parts, "cube", "Torso", (0, 0, 0.42), (0.24, 0.64, 0.24), coat, "spine")
    add_weighted_part(parts, "cube", "Chest", (0, -0.22, 0.38), (0.22, 0.22, 0.20), chest, "spine")
    add_weighted_part(parts, "cube", "Head", (0, -0.38, 0.56), (0.18, 0.24, 0.18), coat, "head")
    add_weighted_part(parts, "cube", "Snout", (0, -0.52, 0.53), (0.10, 0.14, 0.10), nose, "head")
    for sx in (-0.06, 0.06):
        add_weighted_part(parts, "cone", f"Ear_{sx}", (sx, -0.34, 0.68), (0.06, 0.06, 0.12), coat, "head")
    add_weighted_part(parts, "cyl", "Tail", (0, 0.36, 0.54), (0.04, 0.04, 0.22), coat, "spine", rot=(-0.6, 0, 0))
    for bname, bx, by in [("leg_fl", -0.09, -0.22), ("leg_fr", 0.09, -0.22), ("leg_rl", -0.09, 0.22), ("leg_rr", 0.09, 0.22)]:
        add_weighted_part(parts, "cyl", bname, (bx, by, 0.15), (0.055, 0.055, 0.30), coat, bname)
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
    bake_idle_and_walk_actions(arm, is_biped=True)
    finalize_and_export_animal("chicken", arm, parts)


if __name__ == "__main__":
    build_goat()
    build_cow()
    build_dog()
    build_chicken()
    print("[STAGE7_ANIMALS_COMPLETE] All 4 Nigerian street animals exported with LOD0/1/2!")
