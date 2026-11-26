"""
Blender 5.3 Headless Skeletal Animation Studio for Great Wide Naija.

Uses world-space vector quaternion bone aiming (`aim_bone_world`) on the 65-bone
`mixamorig:` T-pose armature so limbs NEVER suffer Euler gimbal lock or twist behind
the character's back during flight or role animations!

World convention for player-female.glb (upright T-pose, armature scaled 0.01):
    +X = Character Left   |  -X = Character Right
    -Y = Forward (Chest)  |  +Y = Backward (Back)
    +Z = Up (Head/Sky)    |  -Z = Down (Feet/Ground)

In aerial.mjs, `loco.model.rotation.x` pitches the whole character forward (~82 deg)
during horizontal flight so +Z points straight ahead along the flight vector and -Y
faces the ground!

Exports 10 smooth 30 FPS skeletal clips into dist/assets/models/blender/naija_animations.glb:
  - CalmIdle        : Subtle breathing & weight shift
  - HoverFly        : Upright levitating hero hover (arms poised forward/out, knee raised)
  - SupersonicFly   : Horizontal superhero flight (right fist ahead, left arm sleek at hip)
  - WingsuitGlide   : Swept delta-wing glide aligned with the wingsuit membrane
  - Skydive         : Belly-to-earth arch, arms cupped in front of head, knees bent
  - AfrobeatsDance  : Rhythmic Nigerian Afrobeats groove
  - WaveEmote       : Warm Nigerian street greeting wave
  - TrafficDirect   : LASTMA warden - raised STOP plus a full-body weighted sweep
  - MarketVendor    : Market Mama - hip-out stance leaning over the wares, beckoning
  - AgberoHail      : Agbero - bouncing hype, overhead wave, jab toward the bus door

NOTE: the three role clips key the FULL body (pelvis, both legs, feet, toes) via
`plant_legs()`. Earlier revisions only keyed the arms, which left the warden and the
market vendor frozen from the hips down - the single most obvious stiffness tell on
street NPCs viewed up close.

NOTE: any animation the source GLB already carries (SambaDance, TPose) is stripped
before baking. Left in, `export_nla_strips` shipped them too, which more than doubled
the asset (1133 KB -> 530 KB) for clips the game never plays.
"""

import os
import math
import bpy
import mathutils

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
CHAR_GLB = os.path.normpath(os.path.join(SCRIPT_DIR, "..", "dist", "assets", "models", "player-female.glb"))
OUT_GLB = os.path.normpath(os.path.join(SCRIPT_DIR, "..", "dist", "assets", "models", "blender", "naija_animations.glb"))
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)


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
    pb.rotation_quaternion = mathutils.Euler((rx, ry, rz), "XYZ").to_quaternion()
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
    pb.matrix = arm.matrix_world.inverted() @ mathutils.Matrix.LocRotScale(loc, rot_w @ old_q, sc)
    bpy.context.view_layer.update()
    pb.rotation_mode = "QUATERNION"
    pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)


def plant_legs(arm, f, shift=0.0, bounce=0.0, toe=0.0):
    """Grounded lower body for standing street roles.

    shift  : -1..1 lateral weight. The loaded leg straightens, the unloaded knee flexes
             and its thigh swings forward so the foot stays near its mark.
    bounce : per-frame knee flex for energetic loops (agbero).
    toe    : toe-down lift for the ball of the foot.
    Feet and toes are aimed at constant world directions, so soles stay flat no matter
    what the legs above them do.
    """
    knee_l = 0.10 + 0.26 * max(0.0, -shift) + 1.7 * bounce
    knee_r = 0.10 + 0.26 * max(0.0, shift) + 1.7 * bounce
    thigh_l = 0.05 + 0.20 * max(0.0, -shift) + 0.9 * bounce
    thigh_r = 0.05 + 0.20 * max(0.0, shift) + 0.9 * bounce
    aim_bone_world(arm, "mixamorig:LeftUpLeg", (0.10, -thigh_l, -0.99), frame=f)
    aim_bone_world(arm, "mixamorig:LeftLeg", (0.05, knee_l, -0.99), frame=f)
    aim_bone_world(arm, "mixamorig:RightUpLeg", (-0.10, -thigh_r, -0.99), frame=f)
    aim_bone_world(arm, "mixamorig:RightLeg", (-0.05, knee_r, -0.99), frame=f)
    aim_bone_world(arm, "mixamorig:LeftFoot", (0.03, -0.80, -0.60 + toe), frame=f)
    aim_bone_world(arm, "mixamorig:RightFoot", (-0.03, -0.80, -0.60 + toe), frame=f)
    aim_bone_world(arm, "mixamorig:LeftToeBase", (0.00, -1.0, -0.02), frame=f)
    aim_bone_world(arm, "mixamorig:RightToeBase", (0.00, -1.0, -0.02), frame=f)


def anim_calm_idle(arm, f, t, p):
    # Player/NPC idle. Grounded feet, a slow breath and a gentle weight transfer.
    # Every oscillator runs an integer number of cycles over the loop, so frame 1 and
    # the last frame match exactly and the clip does not hitch on repeat.
    breathe = math.sin(p)
    sway = math.sin(p)
    lag = math.sin(p - 0.5)
    set_torso_euler(arm, "mixamorig:Hips", rx=0.008 * breathe, ry=0.030 * sway, rz=0.045 * sway, frame=f)
    set_torso_euler(arm, "mixamorig:Spine", rx=0.010 + 0.018 * breathe, ry=-0.020 * sway, rz=-0.022 * sway, frame=f)
    set_torso_euler(arm, "mixamorig:Spine1", rx=0.012 * breathe, ry=-0.010 * sway, rz=-0.010 * sway, frame=f)
    set_torso_euler(arm, "mixamorig:Head", rx=-0.015 * breathe, ry=0.060 * lag, rz=0.015 * sway, frame=f)
    set_torso_euler(arm, "mixamorig:LeftShoulder", rz=0.020 * breathe, frame=f)
    set_torso_euler(arm, "mixamorig:RightShoulder", rz=-0.020 * breathe, frame=f)
    aim_bone_world(arm, "mixamorig:LeftArm", (0.19, 0.01, -0.98), frame=f)
    aim_bone_world(arm, "mixamorig:LeftForeArm", (0.15, -0.16 - 0.03 * breathe, -0.97), frame=f)
    aim_bone_world(arm, "mixamorig:LeftHand", (0.13, -0.22, -0.96), frame=f)
    aim_bone_world(arm, "mixamorig:RightArm", (-0.19, 0.01, -0.98), frame=f)
    aim_bone_world(arm, "mixamorig:RightForeArm", (-0.15, -0.16 - 0.03 * breathe, -0.97), frame=f)
    aim_bone_world(arm, "mixamorig:RightHand", (-0.13, -0.22, -0.96), frame=f)
    plant_legs(arm, f, shift=0.45 * sway)



def anim_hover_fly(arm, f, t, p):
    sw = math.sin(p) * 0.04
    set_torso_euler(arm, "mixamorig:Spine", rx=-0.05, ry=sw, rz=0.0, frame=f)
    set_torso_euler(arm, "mixamorig:Head", rx=-0.08, ry=-sw, rz=0.0, frame=f)
    aim_bone_world(arm, "mixamorig:LeftArm", (0.42, -0.16, -0.89 + sw), frame=f)
    aim_bone_world(arm, "mixamorig:LeftForeArm", (0.32, -0.48, -0.82), frame=f)
    aim_bone_world(arm, "mixamorig:RightArm", (-0.42, -0.16, -0.89 - sw), frame=f)
    aim_bone_world(arm, "mixamorig:RightForeArm", (-0.32, -0.48, -0.82), frame=f)
    aim_bone_world(arm, "mixamorig:LeftUpLeg", (0.09, -0.32, -0.94), frame=f)
    aim_bone_world(arm, "mixamorig:LeftLeg", (0.09, 0.28, -0.95), frame=f)
    aim_bone_world(arm, "mixamorig:RightUpLeg", (-0.08, -0.05, -0.99), frame=f)
    aim_bone_world(arm, "mixamorig:RightLeg", (-0.08, 0.12, -0.99), frame=f)
    aim_bone_world(arm, "mixamorig:LeftFoot", (0.09, 0.22, -0.97), frame=f)
    aim_bone_world(arm, "mixamorig:RightFoot", (-0.08, 0.06, -0.99), frame=f)



def anim_supersonic(arm, f, t, p):
    # No Hips X-pitch: aerial.mjs already pitches loco.model ~82 deg forward.
    hum = math.sin(p * 2.0) * 0.025
    roll = math.sin(p * 2.0 + 0.80) * 0.04
    set_torso_euler(arm, "mixamorig:Spine", rx=-0.08, ry=0.0, rz=roll, frame=f)
    set_torso_euler(arm, "mixamorig:Head", rx=-0.58, ry=0.0, rz=-roll * 0.5, frame=f)
    aim_bone_world(arm, "mixamorig:RightArm", (-0.12, -0.18, 0.98), frame=f)
    aim_bone_world(arm, "mixamorig:RightForeArm", (-0.06, -0.12, 0.99), frame=f)
    aim_bone_world(arm, "mixamorig:LeftArm", (0.20, -0.10, -0.97 + hum), frame=f)
    aim_bone_world(arm, "mixamorig:LeftForeArm", (0.16, -0.22, -0.96), frame=f)
    aim_bone_world(arm, "mixamorig:LeftUpLeg", (0.10, -0.28, -0.95), frame=f)
    aim_bone_world(arm, "mixamorig:LeftLeg", (0.10, 0.34, -0.93), frame=f)
    aim_bone_world(arm, "mixamorig:RightUpLeg", (-0.07, -0.02, -0.99), frame=f)
    aim_bone_world(arm, "mixamorig:RightLeg", (-0.07, 0.08, -0.99), frame=f)
    aim_bone_world(arm, "mixamorig:LeftFoot", (0.10, 0.30, -0.95), frame=f)
    aim_bone_world(arm, "mixamorig:RightFoot", (-0.07, 0.06, -0.99), frame=f)



def anim_wingsuit(arm, f, t, p):
    fl = math.sin(p) * 0.03
    set_torso_euler(arm, "mixamorig:Spine", rx=-0.10, ry=0.0, rz=0.0, frame=f)
    set_torso_euler(arm, "mixamorig:Head", rx=-0.56, ry=0.0, rz=0.0, frame=f)
    aim_bone_world(arm, "mixamorig:LeftArm", (0.85, -0.10, -0.52 + fl), frame=f)
    aim_bone_world(arm, "mixamorig:LeftForeArm", (0.87, -0.16, -0.47 + fl), frame=f)
    aim_bone_world(arm, "mixamorig:RightArm", (-0.85, -0.10, -0.52 - fl), frame=f)
    aim_bone_world(arm, "mixamorig:RightForeArm", (-0.87, -0.16, -0.47 - fl), frame=f)
    aim_bone_world(arm, "mixamorig:LeftUpLeg", (0.26, -0.04, -0.96), frame=f)
    aim_bone_world(arm, "mixamorig:LeftLeg", (0.26, 0.06, -0.96), frame=f)
    aim_bone_world(arm, "mixamorig:RightUpLeg", (-0.26, -0.04, -0.96), frame=f)
    aim_bone_world(arm, "mixamorig:RightLeg", (-0.26, 0.06, -0.96), frame=f)
    aim_bone_world(arm, "mixamorig:LeftFoot", (0.26, 0.10, -0.96), frame=f)
    aim_bone_world(arm, "mixamorig:RightFoot", (-0.26, 0.10, -0.96), frame=f)



def anim_skydive(arm, f, t, p):
    fl = math.sin(p * 2.0) * 0.05
    set_torso_euler(arm, "mixamorig:Spine", rx=-0.18, ry=0.0, rz=0.0, frame=f)
    set_torso_euler(arm, "mixamorig:Head", rx=-0.48, ry=0.0, rz=0.0, frame=f)
    aim_bone_world(arm, "mixamorig:LeftArm", (0.86, -0.28, 0.42 + fl), frame=f)
    aim_bone_world(arm, "mixamorig:LeftForeArm", (0.36, -0.62, 0.70), frame=f)
    aim_bone_world(arm, "mixamorig:RightArm", (-0.86, -0.28, 0.42 - fl), frame=f)
    aim_bone_world(arm, "mixamorig:RightForeArm", (-0.36, -0.62, 0.70), frame=f)
    aim_bone_world(arm, "mixamorig:LeftUpLeg", (0.26, 0.18, -0.95), frame=f)
    aim_bone_world(arm, "mixamorig:LeftLeg", (0.24, 0.78, -0.58), frame=f)
    aim_bone_world(arm, "mixamorig:RightUpLeg", (-0.26, 0.18, -0.95), frame=f)
    aim_bone_world(arm, "mixamorig:RightLeg", (-0.24, 0.78, -0.58), frame=f)
    aim_bone_world(arm, "mixamorig:LeftFoot", (0.22, 0.90, -0.38), frame=f)
    aim_bone_world(arm, "mixamorig:RightFoot", (-0.22, 0.90, -0.38), frame=f)



def anim_afrobeats_dance(arm, f, t, p):
    # Afrobeats groove: feet planted, hips driving one way while the ribcage
    # counter-rotates, arms pushing on alternate beats.
    beat = math.sin(p * 2.0)
    beat_lag = math.sin(p * 2.0 + 1.20)
    iso = math.sin(p)
    sh = math.sin(p * 2.0 - 0.60)
    punch = abs(beat)
    set_torso_euler(arm, "mixamorig:Hips", rx=0.050 * punch, ry=0.220 * beat, rz=0.100 * iso, frame=f)
    set_torso_euler(arm, "mixamorig:Spine", rx=0.050 * punch, ry=-0.180 * beat, rz=-0.080 * iso, frame=f)
    set_torso_euler(arm, "mixamorig:Spine1", ry=-0.100 * beat, rz=-0.040 * iso, frame=f)
    set_torso_euler(arm, "mixamorig:Head", rx=0.060 * abs(beat_lag), ry=-0.100 * beat, rz=0.070 * sh, frame=f)
    aim_bone_world(arm, "mixamorig:LeftArm", (0.55, -0.40 + 0.28 * beat, -0.55 + 0.22 * punch), frame=f)
    aim_bone_world(arm, "mixamorig:LeftForeArm", (0.20, -0.78 + 0.12 * beat_lag, 0.40 + 0.30 * beat), frame=f)
    aim_bone_world(arm, "mixamorig:LeftHand", (0.16, -0.80, 0.44 + 0.26 * beat), frame=f)
    aim_bone_world(arm, "mixamorig:RightArm", (-0.55, -0.40 - 0.28 * beat, -0.55 + 0.22 * punch), frame=f)
    aim_bone_world(arm, "mixamorig:RightForeArm", (-0.20, -0.78 - 0.12 * beat_lag, 0.40 - 0.30 * beat), frame=f)
    aim_bone_world(arm, "mixamorig:RightHand", (-0.16, -0.80, 0.44 - 0.26 * beat), frame=f)
    plant_legs(arm, f, shift=0.85 * beat, bounce=0.05 * punch)



def anim_wave_emote(arm, f, t, p):
    # Turns toward whoever is being greeted, weight rocks across the loop,
    # and the wrist leads the forearm so the wave has follow-through.
    greet = math.sin(p * 2.0 - 0.50)
    wrist = math.sin(p * 2.0 - 1.05)
    turn = math.sin(p)
    set_torso_euler(arm, "mixamorig:Hips", ry=0.060 * turn, rz=0.050 * turn, frame=f)
    set_torso_euler(arm, "mixamorig:Spine", rx=-0.020, ry=0.120 + 0.040 * turn, rz=-0.025 * turn, frame=f)
    set_torso_euler(arm, "mixamorig:Spine1", ry=0.050 + 0.020 * turn, rz=-0.012 * turn, frame=f)
    set_torso_euler(arm, "mixamorig:Head", rx=-0.030, ry=0.100 + 0.050 * turn, rz=0.040 * greet, frame=f)
    aim_bone_world(arm, "mixamorig:RightArm", (-0.70, -0.40, 0.58), frame=f)
    aim_bone_world(arm, "mixamorig:RightForeArm", (-0.34 + 0.30 * greet, -0.34, 0.88), frame=f)
    aim_bone_world(arm, "mixamorig:RightHand", (-0.30 + 0.45 * wrist, -0.30, 0.86), frame=f)
    aim_bone_world(arm, "mixamorig:LeftArm", (0.18, -0.02, -0.98), frame=f)
    aim_bone_world(arm, "mixamorig:LeftForeArm", (0.15, -0.18, -0.97), frame=f)
    plant_legs(arm, f, shift=0.55 * turn)



def anim_traffic_direct(arm, f, t, p):
    # LASTMA warden: left hand a crisp raised STOP, right arm sweeping traffic on.
    # The head leads the sweep and the forearm drags behind the elbow, so the gesture
    # arcs instead of snapping rigidly between two poses.
    breathe = math.sin(p)
    sweep = math.sin(p * 2.0 - 0.55)
    lag = math.sin(p * 2.0 - 1.05)
    look = math.sin(p + 0.18)
    shift = math.sin(p)
    set_torso_euler(arm, "mixamorig:Hips", rx=0.015 * breathe, ry=0.090 * look, rz=0.085 * shift, frame=f)
    set_torso_euler(arm, "mixamorig:Spine", rx=-0.060 - 0.025 * breathe, ry=0.150 * look, rz=-0.050 * shift, frame=f)
    set_torso_euler(arm, "mixamorig:Spine1", rx=-0.030 - 0.018 * breathe, ry=0.070 * look, rz=-0.025 * shift, frame=f)
    set_torso_euler(arm, "mixamorig:Head", rx=-0.025 + 0.020 * breathe, ry=0.260 * look, rz=0.030 * shift, frame=f)
    aim_bone_world(arm, "mixamorig:LeftArm", (0.42, -0.70, 0.36 + 0.03 * breathe), frame=f)
    aim_bone_world(arm, "mixamorig:LeftForeArm", (0.10, -0.16, 0.98 + 0.03 * breathe), frame=f)
    aim_bone_world(arm, "mixamorig:LeftHand", (0.08, -0.26, 0.96), frame=f)
    aim_bone_world(arm, "mixamorig:RightArm", (-0.74 + 0.34 * sweep, -0.54 - 0.09 * sweep, 0.28), frame=f)
    aim_bone_world(arm, "mixamorig:RightForeArm", (-0.40 + 0.68 * lag, -0.70, 0.46 + 0.14 * sweep), frame=f)
    aim_bone_world(arm, "mixamorig:RightHand", (-0.32 + 0.60 * lag, -0.76, 0.40), frame=f)
    plant_legs(arm, f, shift=shift)


def anim_market_vendor(arm, f, t, p):
    # Market Mama: hip cocked onto the right leg, torso leaning over the wares,
    # left hand presenting, right hand beckoning shoppers in, head ranging the crowd.
    # `scan` keeps a whole-number cycle so the loop closes cleanly on itself.
    breathe = math.sin(p)
    offer = math.sin(p * 2.0)
    beckon = math.sin(p * 2.0 - 0.80)
    scan = math.sin(p + 0.40)
    nod = math.sin(p * 2.0 + 0.20)
    set_torso_euler(arm, "mixamorig:Hips", rx=0.025, ry=-0.090 * scan, rz=0.115, frame=f)
    set_torso_euler(arm, "mixamorig:Spine", rx=0.095 + 0.026 * breathe, ry=0.140 * scan, rz=-0.070, frame=f)
    set_torso_euler(arm, "mixamorig:Spine1", rx=0.058 + 0.018 * breathe, ry=0.070 * scan, rz=-0.034, frame=f)
    set_torso_euler(arm, "mixamorig:Head", rx=0.060 + 0.070 * nod, ry=0.280 * scan, rz=0.040 * nod, frame=f)
    aim_bone_world(arm, "mixamorig:LeftArm", (0.38, -0.60, -0.70), frame=f)
    aim_bone_world(arm, "mixamorig:LeftForeArm", (0.26 + 0.18 * offer, -0.86, -0.38 + 0.22 * offer), frame=f)
    aim_bone_world(arm, "mixamorig:LeftHand", (0.20 + 0.20 * offer, -0.92, -0.28), frame=f)
    aim_bone_world(arm, "mixamorig:RightArm", (-0.44, -0.64, -0.58 + 0.26 * max(0.0, beckon)), frame=f)
    aim_bone_world(arm, "mixamorig:RightForeArm", (-0.20, -0.82, 0.14 + 0.56 * max(0.0, beckon)), frame=f)
    aim_bone_world(arm, "mixamorig:RightHand", (-0.16, -0.92, 0.06 + 0.38 * max(0.0, beckon)), frame=f)
    plant_legs(arm, f, shift=-0.75)



def anim_agbero_hail(arm, f, t, p):
    # Agbero: bounces on the beat, right arm waving high overhead, left hand jabbing
    # toward the bus door. "Oshodi! Wuse! Mile 1! Enter with your change o!"
    bounce = abs(math.sin(p * 2.0))
    sway = math.sin(p)
    hype = math.sin(p * 2.0)
    drag = math.sin(p * 2.0 - 0.70)
    snap = math.sin(p * 2.0 + 0.30)
    jab = max(0.0, math.sin(p * 2.0 - 0.25))
    set_torso_euler(arm, "mixamorig:Hips", rx=0.045 * bounce, ry=0.140 * sway, rz=0.075 * sway, frame=f)
    set_torso_euler(arm, "mixamorig:Spine", rx=0.100 + 0.030 * bounce, ry=-0.130 * sway, rz=0.065 * hype, frame=f)
    set_torso_euler(arm, "mixamorig:Spine1", rx=0.060 + 0.022 * bounce, ry=-0.070 * sway, rz=0.030 * hype, frame=f)
    set_torso_euler(arm, "mixamorig:Head", rx=-0.060, ry=0.320 * sway, rz=0.090 * snap, frame=f)
    aim_bone_world(arm, "mixamorig:RightArm", (-0.44, -0.26, 0.86), frame=f)
    aim_bone_world(arm, "mixamorig:RightForeArm", (-0.16 + 0.46 * drag, -0.22, 0.96), frame=f)
    aim_bone_world(arm, "mixamorig:RightHand", (-0.10 + 0.42 * drag, -0.18, 0.98), frame=f)
    aim_bone_world(arm, "mixamorig:LeftArm", (0.60, -0.68, -0.42 + 0.16 * jab), frame=f)
    aim_bone_world(arm, "mixamorig:LeftForeArm", (0.42, -0.84, -0.16 + 0.24 * jab), frame=f)
    aim_bone_world(arm, "mixamorig:LeftHand", (0.38, -0.90, -0.10), frame=f)
    plant_legs(arm, f, bounce=0.13 * bounce, toe=0.10 * bounce)


def smooth_action_fcurves(action):
    fc_list = getattr(action, "fcurves", None)
    if fc_list:
        for fc in fc_list:
            for kp in fc.keyframe_points:
                kp.interpolation = "BEZIER"
                kp.handle_left_type = "AUTO_CLAMPED"
                kp.handle_right_type = "AUTO_CLAMPED"


def bake_clip(arm, name, frames):
    clear_pose(arm)
    action = bpy.data.actions.new(name=name)
    if not arm.animation_data:
        arm.animation_data_create()
    arm.animation_data.action = action

    for f in range(1, frames + 1):
        clear_pose(arm)
        t = (f - 1) / float(frames - 1) if frames > 1 else 0.0
        p = t * math.pi * 2.0
        if name == "CalmIdle":
            anim_calm_idle(arm, f, t, p)
        elif name == "HoverFly":
            anim_hover_fly(arm, f, t, p)
        elif name == "SupersonicFly":
            anim_supersonic(arm, f, t, p)
        elif name == "WingsuitGlide":
            anim_wingsuit(arm, f, t, p)
        elif name == "Skydive":
            anim_skydive(arm, f, t, p)
        elif name == "AfrobeatsDance":
            anim_afrobeats_dance(arm, f, t, p)
        elif name == "WaveEmote":
            anim_wave_emote(arm, f, t, p)
        elif name == "TrafficDirect":
            anim_traffic_direct(arm, f, t, p)
        elif name == "MarketVendor":
            anim_market_vendor(arm, f, t, p)
        elif name == "AgberoHail":
            anim_agbero_hail(arm, f, t, p)
        else:
            raise ValueError("unknown clip: %s" % name)

    smooth_action_fcurves(action)
    track = arm.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 1, action)
    strip.action_frame_start = 1
    strip.action_frame_end = frames
    arm.animation_data.action = None
    print("[BLENDER_ANIM] Baked %s (%d frames @ 30fps)" % (name, frames))


CLIP_SPEC = [
    ("CalmIdle", 72),
    ("HoverFly", 48),
    ("SupersonicFly", 42),
    ("WingsuitGlide", 42),
    ("Skydive", 42),
    ("AfrobeatsDance", 48),
    ("WaveEmote", 45),
    ("TrafficDirect", 60),
    ("MarketVendor", 60),
    ("AgberoHail", 48),
]


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30
    bpy.ops.import_scene.gltf(filepath=CHAR_GLB)

    arm = next((o for o in bpy.data.objects if o.type == "ARMATURE"), None)
    if not arm:
        raise RuntimeError("No armature found in player-female.glb")

    # Strip the source GLB's own clips (SambaDance, TPose) - left in, export_nla_strips
    # ships them too and more than doubles the asset for clips the game never plays.
    if arm.animation_data:
        for tr in list(arm.animation_data.nla_tracks):
            arm.animation_data.nla_tracks.remove(tr)
        arm.animation_data.action = None
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)

    for obj in list(bpy.data.objects):
        if obj.type != "ARMATURE":
            bpy.data.objects.remove(obj, do_unlink=True)

    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode="POSE")

    for name, frames in CLIP_SPEC:
        bake_clip(arm, name, frames)

    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.select_all(action="SELECT")
    for tr in arm.animation_data.nla_tracks:
        tr.mute = False
        tr.is_solo = False
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        use_selection=True,
        export_animations=True,
        export_nla_strips=True,
        export_nla_strips_merged_animation_name="",
        export_bake_animation=True
    )
    print("[BLENDER_ANIM_EXPORT] %s (%d KB)" % (OUT_GLB, os.path.getsize(OUT_GLB) // 1024))


if __name__ == "__main__":
    main()
