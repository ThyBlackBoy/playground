"""
Blender 5.3 Headless Skeletal Animation Studio for Great Wide Naija.

Imports the exact 65-bone mixamorig: armature from dist/assets/models/player-female.glb,
authors 6 silky-smooth, biomechanically grounded, Bezier-interpolated full-body animations
at 30 FPS, pushes each to an NLA track, and exports them cleanly to:
  dist/assets/models/blender/naija_animations.glb

Clips baked:
  - CalmIdle       : Subtle breathing chest rise, calm weight-shift & relaxed shoulders
  - Skydive        : Arched belly-to-earth freefall with natural wind sway
  - WingsuitGlide  : Aerodynamic swept delta-wing glide posture
  - SupersonicFly  : Superhero horizontal flight (right fist forward, trailing knee bent)
  - AfrobeatsDance : Authentic rhythmic Nigerian Afrobeats groove (shoulders, hips, knees)
  - WaveEmote      : Warm friendly Nigerian street wave with torso lean & head nod
"""

import os
import math
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
CHAR_GLB = os.path.normpath(os.path.join(SCRIPT_DIR, "..", "dist", "assets", "models", "player-female.glb"))
OUT_GLB = os.path.normpath(os.path.join(SCRIPT_DIR, "..", "dist", "assets", "models", "blender", "naija_animations.glb"))
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)


def set_pose(arm, bone_name, rx=0.0, ry=0.0, rz=0.0, frame=1):
    pb = arm.pose.bones.get(bone_name)
    if not pb:
        return
    pb.rotation_mode = "XYZ"
    pb.rotation_euler = (rx, ry, rz)
    pb.keyframe_insert(data_path="rotation_euler", frame=frame)


def clear_pose(arm):
    for pb in arm.pose.bones:
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)


def smooth_action_fcurves(action):
    # Blender 5.x layered actions or legacy fcurves: apply smooth AUTO_CLAMPED Bezier handles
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
    # Calm natural breathing + subtle weight shift (zero stiffness!)
    breath = math.sin(p)
    sway = math.sin(p * 0.5)
    set_pose(arm, "mixamorig:Hips", rx=0.01 * breath, ry=0.03 * sway, rz=0.015 * sway, frame=f)
    set_pose(arm, "mixamorig:Spine", rx=0.025 * breath, ry=-0.015 * sway, rz=0.0, frame=f)
    set_pose(arm, "mixamorig:Spine2", rx=-0.02 * breath, ry=0.01 * sway, rz=0.0, frame=f)
    set_pose(arm, "mixamorig:Neck", rx=0.015 * breath, ry=0.04 * math.sin(p), rz=0.0, frame=f)
    set_pose(arm, "mixamorig:Head", rx=-0.02 * breath, ry=0.05 * math.sin(p), rz=0.015 * sway, frame=f)
    set_pose(arm, "mixamorig:LeftArm", rx=0.06, ry=0.0, rz=0.14 + 0.02 * breath, frame=f)
    set_pose(arm, "mixamorig:RightArm", rx=0.06, ry=0.0, rz=-0.14 - 0.02 * breath, frame=f)
    set_pose(arm, "mixamorig:LeftForeArm", rx=0.18 + 0.02 * breath, ry=0.0, rz=0.0, frame=f)
    set_pose(arm, "mixamorig:RightForeArm", rx=0.18 + 0.02 * breath, ry=0.0, rz=0.0, frame=f)


def anim_skydive(arm, f, t, p):
    flutter = math.sin(p * 2.0) * 0.06
    set_pose(arm, "mixamorig:Hips", rx=1.18, ry=0.0, rz=math.sin(p) * 0.04, frame=f)
    set_pose(arm, "mixamorig:Spine", rx=-0.22, ry=0.0, rz=0.0, frame=f)
    set_pose(arm, "mixamorig:Spine2", rx=-0.18, ry=0.0, rz=0.0, frame=f)
    set_pose(arm, "mixamorig:Head", rx=-0.52, ry=0.0, rz=0.0, frame=f)
    set_pose(arm, "mixamorig:LeftArm", rx=-0.25 + flutter, ry=0.35, rz=0.85, frame=f)
    set_pose(arm, "mixamorig:RightArm", rx=-0.25 - flutter, ry=-0.35, rz=-0.85, frame=f)
    set_pose(arm, "mixamorig:LeftForeArm", rx=0.65, ry=0.0, rz=0.25, frame=f)
    set_pose(arm, "mixamorig:RightForeArm", rx=0.65, ry=0.0, rz=-0.25, frame=f)
    set_pose(arm, "mixamorig:LeftUpLeg", rx=-0.35 + flutter, ry=0.0, rz=0.28, frame=f)
    set_pose(arm, "mixamorig:RightUpLeg", rx=-0.35 - flutter, ry=0.0, rz=-0.28, frame=f)
    set_pose(arm, "mixamorig:LeftLeg", rx=0.88, ry=0.0, rz=0.0, frame=f)
    set_pose(arm, "mixamorig:RightLeg", rx=0.88, ry=0.0, rz=0.0, frame=f)


def anim_wingsuit(arm, f, t, p):
    glide = math.sin(p) * 0.03
    set_pose(arm, "mixamorig:Hips", rx=1.32, ry=0.0, rz=glide, frame=f)
    set_pose(arm, "mixamorig:Spine", rx=-0.10, ry=0.0, rz=0.0, frame=f)
    set_pose(arm, "mixamorig:Head", rx=-0.62, ry=0.0, rz=0.0, frame=f)
    set_pose(arm, "mixamorig:LeftArm", rx=0.05, ry=0.10, rz=1.18 + glide, frame=f)
    set_pose(arm, "mixamorig:RightArm", rx=0.05, ry=-0.10, rz=-1.18 - glide, frame=f)
    set_pose(arm, "mixamorig:LeftForeArm", rx=0.08, ry=0.0, rz=0.0, frame=f)
    set_pose(arm, "mixamorig:RightForeArm", rx=0.08, ry=0.0, rz=0.0, frame=f)
    set_pose(arm, "mixamorig:LeftUpLeg", rx=-0.06, ry=0.0, rz=0.24, frame=f)
    set_pose(arm, "mixamorig:RightUpLeg", rx=-0.06, ry=0.0, rz=-0.24, frame=f)
    set_pose(arm, "mixamorig:LeftLeg", rx=0.14, ry=0.0, rz=0.0, frame=f)
    set_pose(arm, "mixamorig:RightLeg", rx=0.14, ry=0.0, rz=0.0, frame=f)


def anim_supersonic(arm, f, t, p):
    hum = math.sin(p * 2.0) * 0.025
    set_pose(arm, "mixamorig:Hips", rx=1.38, ry=0.0, rz=hum, frame=f)
    set_pose(arm, "mixamorig:Spine", rx=-0.12, ry=0.0, rz=0.0, frame=f)
    set_pose(arm, "mixamorig:Head", rx=-0.68, ry=0.0, rz=0.0, frame=f)
    # Right fist punched forward heroically, left arm swept back along body!
    set_pose(arm, "mixamorig:RightArm", rx=-1.52, ry=0.0, rz=-0.12, frame=f)
    set_pose(arm, "mixamorig:RightForeArm", rx=0.12, ry=0.0, rz=0.0, frame=f)
    set_pose(arm, "mixamorig:LeftArm", rx=0.35, ry=0.0, rz=0.18, frame=f)
    set_pose(arm, "mixamorig:LeftForeArm", rx=0.45, ry=0.0, rz=0.0, frame=f)
    set_pose(arm, "mixamorig:LeftUpLeg", rx=0.18, ry=0.0, rz=0.05, frame=f)
    set_pose(arm, "mixamorig:LeftLeg", rx=0.52, ry=0.0, rz=0.0, frame=f)
    set_pose(arm, "mixamorig:RightUpLeg", rx=-0.08, ry=0.0, rz=-0.04, frame=f)
    set_pose(arm, "mixamorig:RightLeg", rx=0.16, ry=0.0, rz=0.0, frame=f)


def anim_afrobeats_dance(arm, f, t, p):
    # Authentic rhythmic Lagos Afrobeats / Zanku shoulder & hip groove!
    groove = math.sin(p)
    bounce = abs(math.sin(p))
    set_pose(arm, "mixamorig:Hips", rx=0.06 * bounce, ry=0.22 * groove, rz=0.10 * groove, frame=f)
    set_pose(arm, "mixamorig:Spine", rx=0.08 * bounce, ry=-0.16 * groove, rz=-0.08 * groove, frame=f)
    set_pose(arm, "mixamorig:Spine2", rx=-0.06 * bounce, ry=0.18 * groove, rz=0.06 * groove, frame=f)
    set_pose(arm, "mixamorig:Head", rx=0.10 * bounce, ry=-0.12 * groove, rz=0.08 * groove, frame=f)
    set_pose(arm, "mixamorig:LeftArm", rx=-0.45 + 0.35 * groove, ry=0.25, rz=0.55 + 0.20 * groove, frame=f)
    set_pose(arm, "mixamorig:RightArm", rx=-0.45 - 0.35 * groove, ry=-0.25, rz=-0.55 + 0.20 * groove, frame=f)
    set_pose(arm, "mixamorig:LeftForeArm", rx=0.95 + 0.25 * bounce, ry=0.0, rz=0.25, frame=f)
    set_pose(arm, "mixamorig:RightForeArm", rx=0.95 + 0.25 * bounce, ry=0.0, rz=-0.25, frame=f)
    set_pose(arm, "mixamorig:LeftUpLeg", rx=-0.28 * max(0.0, groove), ry=0.0, rz=0.08, frame=f)
    set_pose(arm, "mixamorig:LeftLeg", rx=0.45 * max(0.0, groove) + 0.12, ry=0.0, rz=0.0, frame=f)
    set_pose(arm, "mixamorig:RightUpLeg", rx=-0.28 * max(0.0, -groove), ry=0.0, rz=-0.08, frame=f)
    set_pose(arm, "mixamorig:RightLeg", rx=0.45 * max(0.0, -groove) + 0.12, ry=0.0, rz=0.0, frame=f)


def anim_wave_emote(arm, f, t, p):
    w = math.sin(p * 2.0)
    set_pose(arm, "mixamorig:Spine", rx=-0.04, ry=0.08, rz=-0.05, frame=f)
    set_pose(arm, "mixamorig:Head", rx=-0.05 + 0.04 * math.sin(p), ry=0.10, rz=0.06, frame=f)
    set_pose(arm, "mixamorig:RightArm", rx=-1.15, ry=0.15, rz=-0.75 + 0.15 * w, frame=f)
    set_pose(arm, "mixamorig:RightForeArm", rx=0.85, ry=0.0, rz=-0.42 * w, frame=f)
    set_pose(arm, "mixamorig:LeftArm", rx=0.08, ry=0.0, rz=0.16, frame=f)
    set_pose(arm, "mixamorig:LeftForeArm", rx=0.22, ry=0.0, rz=0.0, frame=f)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30
    bpy.ops.import_scene.gltf(filepath=CHAR_GLB)

    arm = next((o for o in bpy.data.objects if o.type == "ARMATURE"), None)
    if not arm:
        raise RuntimeError("No armature found in player-female.glb")

    # Strip mesh objects so the exported clip library is ultra-lightweight (< 120 KB!)
    for obj in list(bpy.data.objects):
        if obj.type != "ARMATURE":
            bpy.data.objects.remove(obj, do_unlink=True)

    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)

    bake_clip(arm, "CalmIdle", 90, anim_calm_idle)
    bake_clip(arm, "Skydive", 48, anim_skydive)
    bake_clip(arm, "WingsuitGlide", 48, anim_wingsuit)
    bake_clip(arm, "SupersonicFly", 48, anim_supersonic)
    bake_clip(arm, "AfrobeatsDance", 48, anim_afrobeats_dance)
    bake_clip(arm, "WaveEmote", 45, anim_wave_emote)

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
