"""
Blender 5.3 Headless Skeletal Animation Studio for Great Wide Naija.

Uses world-space vector quaternion bone aiming (`aim_bone_world`) on the 65-bone
`mixamorig:` T-pose armature so limbs NEVER suffer Euler gimbal lock or twist behind
the character's back during flight or role animations!

Exports 9 smooth 30 FPS skeletal clips into dist/assets/models/blender/naija_animations.glb:
  - CalmIdle       : Subtle breathing & weight shift
  - HoverFly       : Upright levitating hero hover (arms poised forward/out, knee raised)
  - SupersonicFly  : Horizontal superhero flight (right fist straight ahead, left arm sleek at hip)
  - WingsuitGlide  : Swept delta-wing glide aligned cleanly with wingsuit membrane
  - Skydive        : Belly-to-earth arch with arms cupped in front of head & knees bent
  - AfrobeatsDance : Rhythmic Nigerian Afrobeats groove
  - WaveEmote      : Warm Nigerian street greeting wave
  - TrafficDirect  : Authoritative LASTMA / Traffic Warden road-directing hand signals
  - MarketVendor   : Expressive Nigerian Market Mama / Shopkeeper showcasing wares & beckoning
  - AgberoHail     : Energetic Nigerian Agbero motor-park conductor hailing buses & passengers
"""

import os
import math
import bpy
import mathutils

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
CHAR_GLB = os.path.normpath(os.path.join(SCRIPT_DIR, "..", "dist", "assets", "models", "player-female.glb"))
OUT_GLB = os.path.normpath(os.path.join(SCRIPT_DIR, "..", "dist", "assets", "models", "blender", "naija_animations.glb"))
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)

# Blender world coordinate convention for player-female.glb (upright T-pose):
#   +X = Character Left   |  -X = Character Right
#   -Y = Forward (Chest)  |  +Y = Backward (Back)
#   +Z = Up (Head/Sky)    |  -Z = Down (Feet/Ground)
# Note: In aerial.mjs, `loco.model.rotation.x` pitches the whole character forward (~82°)
# during horizontal flight so +Z points straight ahead along the flight vector and -Y faces ground!


def clear_pose(arm):
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)
    bpy.context.view_layer.update()


def set_torso_euler(arm, bone_name, rx=0.0, ry=0.0, rz=0.0, frame=1):
    pb = arm.pose.bones.get(bone_name)
    if not pb:
        return
    pb.rotation_mode = "QUATERNION"
    q = mathutils.Euler((rx, ry, rz), "XYZ").to_quaternion()
    pb.rotation_quaternion = q
    bpy.context.view_layer.update()
    pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)


def aim_bone_world(arm, bone_name, target_vec, frame=1):
    pb = arm.pose.bones.get(bone_name)
    if not pb:
        return
    tdir = mathutils.Vector(target_vec).normalized()
    cur_dir = (arm.matrix_world @ pb.tail - arm.matrix_world @ pb.head).normalized()
    rot_w = cur_dir.rotation_difference(tdir)
    mw = arm.matrix_world @ pb.matrix
    loc, old_q, sc = mw.decompose()
    new_mw = mathutils.Matrix.LocRotScale(loc, rot_w @ old_q, sc)
    pb.matrix = arm.matrix_world.inverted() @ new_mw
    bpy.context.view_layer.update()
    pb.rotation_mode = "QUATERNION"
    pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)


def smooth_action_fcurves(action):
    fcurves = getattr(action, "fcurves", None)
    if fcurves:
        for fc in fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = "BEZIER"
                kp.handle_left_type = "AUTO_CLAMPED"
                kp.handle_right_type = "AUTO_CLAMPED"


def bake_clip(arm, name, frames, fn):
    clear_pose(arm)
    action = bpy.data.actions.new(name=name)
    if not arm.animation_data:
        arm.animation_data_create()
    arm.animation_data.action = action

    for f in range(1, frames + 1):
        clear_pose(arm)
        t = (f - 1) / float(frames - 1) if frames > 1 else 0.0
        phase = t * math.pi * 2.0
        fn(arm, f, t, phase)

    smooth_action_fcurves(action)
    track = arm.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 1, action)
    strip.action_frame_start = 1
    strip.action_frame_end = frames
    arm.animation_data.action = None
    print(f"[BLENDER_ANIM] Baked {name} ({frames} frames @ 30fps)")


def anim_calm_idle(arm, f, t, p):
    b = math.sin(p)
    s = math.sin(p * 0.5)
    set_torso_euler(arm, "mixamorig:Hips", rx=0.01 * b, ry=0.03 * s, rz=0.015 * s, frame=f)
    set_torso_euler(arm, "mixamorig:Spine", rx=0.02 * b, ry=-0.02 * s, rz=0.0, frame=f)
    set_torso_euler(arm, "mixamorig:Head", rx=-0.02 * b, ry=0.05 * math.sin(p), rz=0.01 * s, frame=f)
    aim_bone_world(arm, "mixamorig:LeftArm", (0.18, 0.02, -0.98), frame=f)
    aim_bone_world(arm, "mixamorig:LeftForeArm", (0.14, -0.18 - 0.02 * b, -0.97), frame=f)
    aim_bone_world(arm, "mixamorig:RightArm", (-0.18, 0.02, -0.98), frame=f)
    aim_bone_world(arm, "mixamorig:RightForeArm", (-0.14, -0.18 - 0.02 * b, -0.97), frame=f)


def anim_hover_fly(arm, f, t, p):
    sw = math.sin(p) * 0.04
    set_torso_euler(arm, "mixamorig:Spine", rx=-0.05, ry=sw, rz=0.0, frame=f)
    set_torso_euler(arm, "mixamorig:Head", rx=-0.08, ry=-sw, rz=0.0, frame=f)
    # Arms gracefully poised out & slightly forward (NEVER behind back!)
    aim_bone_world(arm, "mixamorig:LeftArm", (0.42, -0.16, -0.89 + sw), frame=f)
    aim_bone_world(arm, "mixamorig:LeftForeArm", (0.32, -0.48, -0.82), frame=f)
    aim_bone_world(arm, "mixamorig:RightArm", (-0.42, -0.16, -0.89 - sw), frame=f)
    aim_bone_world(arm, "mixamorig:RightForeArm", (-0.32, -0.48, -0.82), frame=f)
    aim_bone_world(arm, "mixamorig:LeftUpLeg", (0.09, -0.32, -0.94), frame=f)
    aim_bone_world(arm, "mixamorig:LeftLeg", (0.09, 0.28, -0.95), frame=f)
    aim_bone_world(arm, "mixamorig:RightUpLeg", (-0.08, -0.05, -0.99), frame=f)
    aim_bone_world(arm, "mixamorig:RightLeg", (-0.08, 0.12, -0.99), frame=f)


def anim_supersonic(arm, f, t, p):
    # NO Hips X-pitch here because aerial.mjs already pitches loco.model ~82° forward!
    hum = math.sin(p * 2.0) * 0.025
    set_torso_euler(arm, "mixamorig:Spine", rx=-0.08, ry=0.0, rz=0.0, frame=f)
    set_torso_euler(arm, "mixamorig:Head", rx=-0.58, ry=0.0, rz=0.0, frame=f)
    # Right fist thrust cleanly straight overhead (+Z = forward flight vector!), slightly in front (-Y)
    aim_bone_world(arm, "mixamorig:RightArm", (-0.12, -0.18, 0.98), frame=f)
    aim_bone_world(arm, "mixamorig:RightForeArm", (-0.06, -0.12, 0.99), frame=f)
    # Left arm streamlined cleanly beside left hip & slightly forward (-Y), NEVER twisted behind back!
    aim_bone_world(arm, "mixamorig:LeftArm", (0.20, -0.10, -0.97 + hum), frame=f)
    aim_bone_world(arm, "mixamorig:LeftForeArm", (0.16, -0.22, -0.96), frame=f)
    # Heroic trailing legs (left knee slightly bent, right leg extended straight)
    aim_bone_world(arm, "mixamorig:LeftUpLeg", (0.10, -0.28, -0.95), frame=f)
    aim_bone_world(arm, "mixamorig:LeftLeg", (0.10, 0.34, -0.93), frame=f)
    aim_bone_world(arm, "mixamorig:RightUpLeg", (-0.07, -0.02, -0.99), frame=f)
    aim_bone_world(arm, "mixamorig:RightLeg", (-0.07, 0.08, -0.99), frame=f)


def anim_wingsuit(arm, f, t, p):
    fl = math.sin(p) * 0.03
    set_torso_euler(arm, "mixamorig:Spine", rx=-0.10, ry=0.0, rz=0.0, frame=f)
    set_torso_euler(arm, "mixamorig:Head", rx=-0.56, ry=0.0, rz=0.0, frame=f)
    # Swept delta-wing arms aligned cleanly with wingsuit leading edge (zero back-twist!)
    aim_bone_world(arm, "mixamorig:LeftArm", (0.85, -0.10, -0.52 + fl), frame=f)
    aim_bone_world(arm, "mixamorig:LeftForeArm", (0.87, -0.16, -0.47 + fl), frame=f)
    aim_bone_world(arm, "mixamorig:RightArm", (-0.85, -0.10, -0.52 - fl), frame=f)
    aim_bone_world(arm, "mixamorig:RightForeArm", (-0.87, -0.16, -0.47 - fl), frame=f)
    aim_bone_world(arm, "mixamorig:LeftUpLeg", (0.26, -0.04, -0.96), frame=f)
    aim_bone_world(arm, "mixamorig:LeftLeg", (0.26, 0.06, -0.96), frame=f)
    aim_bone_world(arm, "mixamorig:RightUpLeg", (-0.26, -0.04, -0.96), frame=f)
    aim_bone_world(arm, "mixamorig:RightLeg", (-0.26, 0.06, -0.96), frame=f)


def anim_skydive(arm, f, t, p):
    fl = math.sin(p * 2.0) * 0.05
    set_torso_euler(arm, "mixamorig:Spine", rx=-0.18, ry=0.0, rz=0.0, frame=f)
    set_torso_euler(arm, "mixamorig:Head", rx=-0.48, ry=0.0, rz=0.0, frame=f)
    # Classic arched skydiver posture: elbows out, forearms cupped forward/overhead!
    aim_bone_world(arm, "mixamorig:LeftArm", (0.86, -0.28, 0.42 + fl), frame=f)
    aim_bone_world(arm, "mixamorig:LeftForeArm", (0.36, -0.62, 0.70), frame=f)
    aim_bone_world(arm, "mixamorig:RightArm", (-0.86, -0.28, 0.42 - fl), frame=f)
    aim_bone_world(arm, "mixamorig:RightForeArm", (-0.36, -0.62, 0.70), frame=f)
    aim_bone_world(arm, "mixamorig:LeftUpLeg", (0.26, 0.18, -0.95), frame=f)
    aim_bone_world(arm, "mixamorig:LeftLeg", (0.24, 0.78, -0.58), frame=f)
    aim_bone_world(arm, "mixamorig:RightUpLeg", (-0.26, 0.18, -0.95), frame=f)
    aim_bone_world(arm, "mixamorig:RightLeg", (-0.24, 0.78, -0.58), frame=f)


def anim_afrobeats_dance(arm, f, t, p):
    g = math.sin(p)
    b = abs(math.sin(p))
    set_torso_euler(arm, "mixamorig:Hips", rx=0.05 * b, ry=0.20 * g, rz=0.08 * g, frame=f)
    set_torso_euler(arm, "mixamorig:Spine", rx=0.08 * b, ry=-0.15 * g, rz=-0.06 * g, frame=f)
    set_torso_euler(arm, "mixamorig:Head", rx=0.08 * b, ry=-0.10 * g, rz=0.06 * g, frame=f)
    aim_bone_world(arm, "mixamorig:LeftArm", (0.62, -0.45 + 0.25 * g, -0.62 + 0.18 * b), frame=f)
    aim_bone_world(arm, "mixamorig:LeftForeArm", (0.22, -0.82, 0.35 + 0.25 * g), frame=f)
    aim_bone_world(arm, "mixamorig:RightArm", (-0.62, -0.45 - 0.25 * g, -0.62 + 0.18 * b), frame=f)
    aim_bone_world(arm, "mixamorig:RightForeArm", (-0.22, -0.82, 0.35 - 0.25 * g), frame=f)
    aim_bone_world(arm, "mixamorig:LeftUpLeg", (0.12, -0.25 * max(0.0, g), -0.96), frame=f)
    aim_bone_world(arm, "mixamorig:LeftLeg", (0.10, 0.32 * max(0.0, g), -0.94), frame=f)
    aim_bone_world(arm, "mixamorig:RightUpLeg", (-0.12, -0.25 * max(0.0, -g), -0.96), frame=f)
    aim_bone_world(arm, "mixamorig:RightLeg", (-0.10, 0.32 * max(0.0, -g), -0.94), frame=f)


def anim_wave_emote(arm, f, t, p):
    w = math.sin(p * 2.0)
    set_torso_euler(arm, "mixamorig:Spine", rx=-0.02, ry=0.08, rz=-0.03, frame=f)
    set_torso_euler(arm, "mixamorig:Head", rx=-0.04, ry=0.08, rz=0.05 * w, frame=f)
    aim_bone_world(arm, "mixamorig:LeftArm", (0.18, -0.04, -0.98), frame=f)
    aim_bone_world(arm, "mixamorig:LeftForeArm", (0.15, -0.22, -0.96), frame=f)
    aim_bone_world(arm, "mixamorig:RightArm", (-0.72, -0.42, 0.55), frame=f)
    aim_bone_world(arm, "mixamorig:RightForeArm", (-0.35 + 0.32 * w, -0.35, 0.86), frame=f)


def anim_traffic_direct(arm, f, t, p):
    # LASTMA / Nigerian Traffic Warden: left hand raised in crisp STOP signal, right arm sweeping traffic forward!
    sweep = math.sin(p * 2.0)
    look = math.sin(p)
    set_torso_euler(arm, "mixamorig:Spine", rx=-0.03, ry=0.16 * look, rz=0.0, frame=f)
    set_torso_euler(arm, "mixamorig:Head", rx=-0.02, ry=0.28 * look, rz=0.0, frame=f)
    # Left arm extended forward-left with forearm upright ("STOP / HOLD!")
    aim_bone_world(arm, "mixamorig:LeftArm", (0.42, -0.82, 0.38), frame=f)
    aim_bone_world(arm, "mixamorig:LeftForeArm", (0.18, -0.32, 0.93), frame=f)
    # Right arm sweeping cleanly from right-side out across chest ("MOVE ALONG! PASS!")
    aim_bone_world(arm, "mixamorig:RightArm", (-0.82 + 0.25 * sweep, -0.48, 0.18), frame=f)
    aim_bone_world(arm, "mixamorig:RightForeArm", (-0.42 + 0.55 * sweep, -0.72, 0.48), frame=f)


def anim_market_vendor(arm, f, t, p):
    # Nigerian Market Mama / Trader: gesturing over table wares & warmly beckoning customers!
    s = math.sin(p)
    w = math.sin(p * 2.0)
    set_torso_euler(arm, "mixamorig:Spine", rx=0.06 + 0.03 * s, ry=0.14 * s, rz=0.0, frame=f)
    set_torso_euler(arm, "mixamorig:Head", rx=0.05 * w, ry=0.18 * s, rz=0.03 * s, frame=f)
    # Left hand showcasing table wares in front
    aim_bone_world(arm, "mixamorig:LeftArm", (0.34, -0.52, -0.78), frame=f)
    aim_bone_world(arm, "mixamorig:LeftForeArm", (0.22 + 0.15 * w, -0.85, -0.45 + 0.15 * s), frame=f)
    # Right hand gesturing / calling shoppers warmly
    aim_bone_world(arm, "mixamorig:RightArm", (-0.40, -0.58, -0.70 + 0.22 * max(0.0, s)), frame=f)
    aim_bone_world(arm, "mixamorig:RightForeArm", (-0.25, -0.84, 0.15 + 0.38 * max(0.0, s)), frame=f)


def anim_agbero_hail(arm, f, t, p):
    # Iconic Nigerian Agbero: energetic bounce, waving right hand high overhead & pointing left hand at Danfo bus!
    hype = math.sin(p * 2.0)
    b = abs(math.sin(p * 2.0))
    set_torso_euler(arm, "mixamorig:Hips", rx=0.06 * b, ry=0.15 * math.sin(p), rz=0.0, frame=f)
    set_torso_euler(arm, "mixamorig:Spine", rx=0.10, ry=-0.12 * math.sin(p), rz=0.05 * hype, frame=f)
    set_torso_euler(arm, "mixamorig:Head", rx=-0.06, ry=0.22 * math.sin(p), rz=0.06 * hype, frame=f)
    # Right arm raised high waving passengers ("Oshodi! Wuse! Mile 1! Enter with your change o!!")
    aim_bone_world(arm, "mixamorig:RightArm", (-0.52, -0.48, 0.70), frame=f)
    aim_bone_world(arm, "mixamorig:RightForeArm", (-0.22 + 0.36 * hype, -0.42, 0.88), frame=f)
    # Left arm pointing vigorously toward the bus door / street
    aim_bone_world(arm, "mixamorig:LeftArm", (0.68, -0.58, -0.44 + 0.18 * b), frame=f)
    aim_bone_world(arm, "mixamorig:LeftForeArm", (0.52, -0.80, -0.25 + 0.22 * hype), frame=f)
    # Subtle energetic knee bounce
    aim_bone_world(arm, "mixamorig:LeftUpLeg", (0.11, -0.18 * b, -0.98), frame=f)
    aim_bone_world(arm, "mixamorig:LeftLeg", (0.10, 0.22 * b, -0.97), frame=f)
    aim_bone_world(arm, "mixamorig:RightUpLeg", (-0.11, -0.14 * b, -0.98), frame=f)
    aim_bone_world(arm, "mixamorig:RightLeg", (-0.10, 0.18 * b, -0.98), frame=f)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30
    bpy.ops.import_scene.gltf(filepath=CHAR_GLB)

    arm = next((o for o in bpy.data.objects if o.type == "ARMATURE"), None)
    if not arm:
        raise RuntimeError("No armature found in player-female.glb")

    for obj in list(bpy.data.objects):
        if obj.type != "ARMATURE":
            bpy.data.objects.remove(obj, do_unlink=True)

    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode="POSE")

    bake_clip(arm, "CalmIdle", 72, anim_calm_idle)
    bake_clip(arm, "HoverFly", 48, anim_hover_fly)
    bake_clip(arm, "SupersonicFly", 42, anim_supersonic)
    bake_clip(arm, "WingsuitGlide", 42, anim_wingsuit)
    bake_clip(arm, "Skydive", 42, anim_skydive)
    bake_clip(arm, "AfrobeatsDance", 48, anim_afrobeats_dance)
    bake_clip(arm, "WaveEmote", 45, anim_wave_emote)
    bake_clip(arm, "TrafficDirect", 60, anim_traffic_direct)
    bake_clip(arm, "MarketVendor", 60, anim_market_vendor)
    bake_clip(arm, "AgberoHail", 48, anim_agbero_hail)

    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        use_selection=True,
        export_animations=True,
        export_nla_strips=True,
        export_nla_strips_merged_animation_name="",
        export_bake_animation=True
    )
    print(f"[BLENDER_ANIM_EXPORT] {OUT_GLB} ({os.path.getsize(OUT_GLB) // 1024} KB)")


if __name__ == "__main__":
    main()
