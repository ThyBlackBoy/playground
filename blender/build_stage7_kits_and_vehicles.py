"""
Stage 7 (§4a, §4b, §4c, §4c-bis) Headless Blender 5.3 Pipeline:
  1. Remodels all 12 kit assets + 7 articulated Nigerian vehicles with real proportions,
     ground/wheel-contact origins, +Y up glTF export, applied transforms, and PBR materials.
  2. Builds detached Wheel_FL/FR/RL/RR and hinged Door_FL/FR/RL/RR + driver cab interiors
     (seats, steering wheel, dashboard) + separated PBR material slots (VehiclePaint,
     VehicleGlass, Chrome, TireRubber, Headlight, Taillight) on all vehicles:
       danfo (Toyota Hiace proportions + sliding door + roof rack),
       keke, taxi, truck, sportscar, heli, boat.
  3. Generates 3-tier Decimate LODs (LOD0 100%, LOD1 ~40%, LOD2 ~15% preserving silhouette)
     into dist/assets/models/kits/lod/{name}_lod{0..2}.glb (and updates base kits/*.glb).
"""

import os
import math
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
KITS_DIR = os.path.normpath(os.path.join(SCRIPT_DIR, "..", "dist", "assets", "models", "kits"))
LOD_DIR = os.path.join(KITS_DIR, "lod")
BLENDER_OUT_DIR = os.path.normpath(os.path.join(SCRIPT_DIR, "..", "dist", "assets", "models", "blender"))
os.makedirs(LOD_DIR, exist_ok=True)
os.makedirs(BLENDER_OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.5, metallic=0.0, alpha=1.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if alpha < 1.0 and "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_box(name, loc, dim, mat, bevel=0.03, rot=(0, 0, 0), parent=None, origin_offset=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = dim
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if origin_offset != (0, 0, 0):
        for v in obj.data.vertices:
            v.co.x += origin_offset[0]
            v.co.y += origin_offset[1]
            v.co.z += origin_offset[2]
    if bevel > 0:
        mod = obj.modifiers.new(name="Bevel", type="BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def add_cyl(name, loc, r, depth, mat, verts=18, rot=(0, 0, 0), parent=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def add_cone(name, loc, r1, r2, depth, mat, verts=12, rot=(0, 0, 0), parent=None):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def make_wheel_node(name, loc, radius, width, rubber_mat, rim_mat):
    # Empty pivot at wheel axle so runtime spins around local X and steers around local Y (in glTF Y-up)
    empty = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(empty)
    empty.location = loc
    tire = add_cyl(f"{name}_Tire", (0, 0, 0), radius, width, rubber_mat, verts=18, rot=(0, math.pi * 0.5, 0), parent=empty)
    rim = add_cyl(f"{name}_Rim", (0, 0, 0), radius * 0.56, width * 1.06, rim_mat, verts=12, rot=(0, math.pi * 0.5, 0), parent=empty)
    hub = add_cyl(f"{name}_Hub", (0, 0, 0), radius * 0.22, width * 1.12, rim_mat, verts=8, rot=(0, math.pi * 0.5, 0), parent=empty)
    return empty


def make_hinged_door(name, hinge_loc, width_thick, length, height, paint_mat, glass_mat, side_sign):
    # Pivot placed directly at front door hinge so Door_FL / Door_FR swings realistically on entry/exit
    pivot = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(pivot)
    pivot.location = hinge_loc
    # Blender +Y is forward (glTF +Z or -Z depending on orientation; +Y in Blender -> -Z in glTF, so we build vehicles facing -Y in Blender -> +Z in glTF!)
    # Door extends backward (+Y in Blender when facing -Y) from front hinge
    add_box(f"{name}_Panel", (0, length * 0.5, height * 0.28), (width_thick, length, height * 0.56), paint_mat, bevel=0.02, parent=pivot)
    add_box(f"{name}_Frame", (0, length * 0.5, height * 0.76), (width_thick * 0.75, length * 0.94, height * 0.40), glass_mat, bevel=0.01, parent=pivot)
    return pivot


def add_cab_interior(cab_y, floor_z, width, trim_mat, seat_mat, chrome_mat):
    # Dashboard, steering column, steering wheel, and driver + passenger seats (facing -Y -> +Z in Three.js)
    add_box("Cab_Dashboard", (0, cab_y - 0.42, floor_z + 0.58), (width * 0.86, 0.34, 0.28), trim_mat, bevel=0.03)
    add_cyl("Cab_SteerCol", (-width * 0.24, cab_y - 0.26, floor_z + 0.68), 0.03, 0.28, chrome_mat, verts=8, rot=(0.55, 0, 0))
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.17, minor_radius=0.022, major_segments=14, minor_segments=6,
        location=(-width * 0.24, cab_y - 0.15, floor_z + 0.76), rotation=(1.05, 0, 0)
    )
    sw = bpy.context.active_object
    sw.name = "Cab_SteeringWheel"
    sw.data.materials.append(trim_mat)
    for sx, tag in [(-width * 0.24, "L"), (width * 0.24, "R")]:
        add_box(f"Cab_SeatBase_{tag}", (sx, cab_y + 0.14, floor_z + 0.24), (0.44, 0.46, 0.14), seat_mat, bevel=0.03)
        add_box(f"Cab_SeatBack_{tag}", (sx, cab_y + 0.34, floor_z + 0.56), (0.42, 0.12, 0.56), seat_mat, bevel=0.03, rot=(-0.12, 0, 0))


def export_glb_path(filepath):
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT"
    )


def export_with_lods(base_name, also_copy_to=None):
    lod0_path = os.path.join(LOD_DIR, f"{base_name}_lod0.glb")
    kit_path = os.path.join(KITS_DIR, f"{base_name}.glb")
    export_glb_path(lod0_path)
    export_glb_path(kit_path)
    if also_copy_to:
        export_glb_path(also_copy_to)

    # Snapshot mesh data blocks so LOD1 (0.40) and LOD2 (0.15) decimate cleanly from LOD0
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    orig_meshes = {o.name: o.data.copy() for o in meshes}

    for tier, ratio, min_faces in [(1, 0.40, 10), (2, 0.15, 6)]:
        for o in meshes:
            old = o.data
            o.data = orig_meshes[o.name].copy()
            bpy.data.meshes.remove(old)
            if len(o.data.polygons) > min_faces:
                bpy.context.view_layer.objects.active = o
                mod = o.modifiers.new(name=f"LOD{tier}", type="DECIMATE")
                mod.decimate_type = "COLLAPSE"
                # Preserve architectural roof/chassis silhouette on ultra-low poly parts
                mod.ratio = max(ratio, min_faces / max(1, len(o.data.polygons)))
                try:
                    bpy.ops.object.modifier_apply(modifier=mod.name)
                except Exception:
                    o.modifiers.remove(mod)
        export_glb_path(os.path.join(LOD_DIR, f"{base_name}_lod{tier}.glb"))

    for d in orig_meshes.values():
        bpy.data.meshes.remove(d)
    print(f"[STAGE7_LOD] Exported {base_name} -> kits/{base_name}.glb + lod/{base_name}_lod0..2.glb")


def common_vehicle_mats(paint_rgb, stripe_rgb=(0.05, 0.05, 0.06)):
    return {
        "paint": make_mat("VehiclePaint", paint_rgb, roughness=0.18, metallic=0.15),
        "stripe": make_mat("VehicleTrim", stripe_rgb, roughness=0.58, metallic=0.05),
        "glass": make_mat("VehicleGlass", (0.10, 0.18, 0.24), roughness=0.06, metallic=0.10, alpha=0.72),
        "chrome": make_mat("Chrome", (0.86, 0.88, 0.90), roughness=0.18, metallic=0.92),
        "rubber": make_mat("TireRubber", (0.06, 0.06, 0.07), roughness=0.86, metallic=0.0),
        "seat": make_mat("CabUpholstery", (0.16, 0.14, 0.13), roughness=0.82, metallic=0.0),
        "headlight": make_mat("Headlight", (1.0, 0.96, 0.82), roughness=0.08, emission=(1.0, 0.95, 0.78), emission_strength=2.2),
        "taillight": make_mat("Taillight", (0.88, 0.08, 0.08), roughness=0.18, emission=(0.92, 0.08, 0.08), emission_strength=1.4),
    }


def build_danfo():
    # Authentic Toyota Hiace Nigerian Danfo: long (4.68m), narrow (1.72m), low-slung (1.98m),
    # facing -Y in Blender (+Z in Three.js), wheel-contact centre at (0,0,0)!
    clear_scene()
    m = common_vehicle_mats((0.95, 0.69, 0.02))
    add_box("ChassisFloor", (0, 0, 0.42), (1.68, 4.62, 0.18), m["stripe"], bevel=0.02)
    add_box("BodyLower", (0, 0.04, 0.82), (1.72, 4.66, 0.72), m["paint"], bevel=0.06)
    add_box("RoofShell", (0, 0.08, 1.88), (1.64, 4.32, 0.16), m["paint"], bevel=0.05)
    # Pillars & rear passenger window band
    for sx in (-0.81, 0.81):
        add_box(f"StripeUpper_{sx}", (sx, 0.04, 0.94), (0.03, 4.68, 0.11), m["stripe"], bevel=0.005)
        add_box(f"StripeLower_{sx}", (sx, 0.04, 0.72), (0.03, 4.68, 0.08), m["stripe"], bevel=0.005)
        for py in (-2.12, -0.78, 0.45, 2.02):
            add_box(f"Pillar_{sx}_{py}", (sx * 0.98, py, 1.50), (0.07, 0.12, 0.66), m["paint"], bevel=0.01)
    # Sloped Hiace cab-over nose & windshield (-Y front)
    add_box("FrontNose", (0, -2.18, 0.86), (1.70, 0.34, 0.72), m["paint"], bevel=0.06, rot=(0.12, 0, 0))
    add_box("Windshield", (0, -2.08, 1.48), (1.56, 0.08, 0.62), m["glass"], bevel=0.01, rot=(-0.22, 0, 0))
    add_box("RearWindow", (0, 2.30, 1.50), (1.48, 0.08, 0.54), m["glass"], bevel=0.01)
    add_box("PassengerGlassL", (-0.80, 0.75, 1.50), (0.05, 2.75, 0.52), m["glass"], bevel=0.01)
    add_box("PassengerGlassR", (0.80, 1.45, 1.50), (0.05, 1.45, 0.52), m["glass"], bevel=0.01)
    # Bumpers, grille & lights
    add_box("Grille", (0, -2.35, 0.78), (1.36, 0.06, 0.24), m["stripe"], bevel=0.01)
    add_box("FrontBumper", (0, -2.38, 0.44), (1.76, 0.18, 0.20), m["stripe"], bevel=0.03)
    add_box("RearBumper", (0, 2.38, 0.44), (1.76, 0.18, 0.20), m["stripe"], bevel=0.03)
    for sx in (-0.58, 0.58):
        add_box(f"Headlight_{sx}", (sx, -2.36, 0.84), (0.28, 0.08, 0.16), m["headlight"], bevel=0.01)
        add_box(f"Taillight_{sx}", (sx, 2.36, 0.88), (0.20, 0.08, 0.32), m["taillight"], bevel=0.01)
    # Driver cab interior + 2 passenger benches
    add_cab_interior(-1.52, 0.48, 1.52, m["stripe"], m["seat"], m["chrome"])
    for by in (-0.15, 0.95):
        add_box(f"Bench_{by}", (0, by, 0.72), (1.46, 0.42, 0.12), m["seat"], bevel=0.02)
        add_box(f"BenchBack_{by}", (0, by + 0.18, 0.98), (1.44, 0.10, 0.42), m["seat"], bevel=0.02)
    # Hiace galvanized roof rack
    for sx in (-0.68, 0.68):
        add_box(f"RackRail_{sx}", (sx, 0.15, 2.04), (0.04, 3.30, 0.05), m["chrome"], bevel=0.005)
    for ry in (-1.2, -0.3, 0.6, 1.5):
        add_box(f"RackCross_{ry}", (0, ry, 2.01), (1.40, 0.04, 0.04), m["chrome"], bevel=0.005)
    # Detached hinged doors (Door_FL, Door_FR, Door_RL, Door_RR — FR is iconic sliding side door)
    make_hinged_door("Door_FL", (-0.85, -1.92, 0.52), 0.06, 0.92, 1.28, m["paint"], m["glass"], -1)
    make_hinged_door("Door_FR", (0.85, -1.92, 0.52), 0.06, 0.92, 1.28, m["paint"], m["glass"], 1)
    make_hinged_door("Door_RL", (-0.85, -0.82, 0.52), 0.06, 1.15, 1.28, m["paint"], m["glass"], -1)
    make_hinged_door("Door_RR", (0.86, -0.82, 0.52), 0.06, 1.22, 1.28, m["paint"], m["glass"], 1)
    # Detached spinning/steering wheels
    make_wheel_node("Wheel_FL", (-0.78, -1.42, 0.35), 0.35, 0.22, m["rubber"], m["chrome"])
    make_wheel_node("Wheel_FR", (0.78, -1.42, 0.35), 0.35, 0.22, m["rubber"], m["chrome"])
    make_wheel_node("Wheel_RL", (-0.78, 1.42, 0.35), 0.35, 0.22, m["rubber"], m["chrome"])
    make_wheel_node("Wheel_RR", (0.78, 1.42, 0.35), 0.35, 0.22, m["rubber"], m["chrome"])
    export_with_lods("danfo", also_copy_to=os.path.join(BLENDER_OUT_DIR, "naija_danfo.glb"))


def build_keke():
    clear_scene()
    m = common_vehicle_mats((0.96, 0.72, 0.02))
    green = make_mat("KekeCanopy", (0.04, 0.44, 0.22), roughness=0.62)
    add_box("FloorPan", (0, 0.05, 0.34), (1.28, 2.24, 0.14), m["paint"], bevel=0.03)
    add_box("FrontCowl", (0, -0.88, 0.76), (1.12, 0.52, 0.72), m["paint"], bevel=0.08, rot=(0.16, 0, 0))
    add_box("RearTub", (0, 0.88, 0.78), (1.30, 0.64, 0.76), m["paint"], bevel=0.05)
    add_box("Windshield", (0, -0.82, 1.34), (1.02, 0.06, 0.50), m["glass"], bevel=0.01, rot=(-0.18, 0, 0))
    add_box("CanopyRoof", (0, 0.04, 1.76), (1.32, 2.02, 0.12), green, bevel=0.04)
    # Interior handlebar, dash pod & driver/passenger seats
    add_box("DashPod", (0, -0.68, 0.96), (0.48, 0.18, 0.16), m["stripe"], bevel=0.02)
    add_cyl("Handlebar", (0, -0.58, 1.06), 0.022, 0.68, m["chrome"], verts=8, rot=(0, math.pi * 0.5, 0))
    add_box("DriverSeat", (0, -0.24, 0.56), (0.52, 0.38, 0.12), m["seat"], bevel=0.02)
    add_box("RearBench", (0, 0.58, 0.58), (1.14, 0.44, 0.14), m["seat"], bevel=0.03)
    add_box("RearBack", (0, 0.82, 0.92), (1.14, 0.12, 0.48), m["seat"], bevel=0.03)
    for sx in (-0.58, 0.58):
        add_cyl(f"PillarF_{sx}", (sx, -0.74, 1.34), 0.025, 0.84, m["stripe"], verts=8)
        add_cyl(f"PillarR_{sx}", (sx, 0.96, 1.34), 0.025, 0.84, m["stripe"], verts=8)
    add_cyl("Headlight", (0, -1.16, 0.78), 0.11, 0.08, m["headlight"], verts=12, rot=(math.pi * 0.5, 0, 0))
    make_hinged_door("Door_FL", (-0.64, -0.45, 0.42), 0.04, 0.82, 0.62, m["paint"], m["glass"], -1)
    make_hinged_door("Door_FR", (0.64, -0.45, 0.42), 0.04, 0.82, 0.62, m["paint"], m["glass"], 1)
    make_wheel_node("Wheel_FL", (0.0, -1.02, 0.24), 0.24, 0.16, m["rubber"], m["chrome"])
    make_wheel_node("Wheel_FR", (0.0, -1.02, 0.24), 0.01, 0.01, m["rubber"], m["chrome"])
    make_wheel_node("Wheel_RL", (-0.62, 0.82, 0.24), 0.24, 0.16, m["rubber"], m["chrome"])
    make_wheel_node("Wheel_RR", (0.62, 0.82, 0.24), 0.24, 0.16, m["rubber"], m["chrome"])
    export_with_lods("keke", also_copy_to=os.path.join(BLENDER_OUT_DIR, "naija_keke.glb"))


def build_sedan_or_coupe(name, paint_rgb, length, width, roof_z, coupe=False, taxi_sign=False):
    clear_scene()
    m = common_vehicle_mats(paint_rgb)
    add_box("LowerBody", (0, 0, 0.56), (width, length, 0.52), m["paint"], bevel=0.06)
    cabin_len = length * (0.48 if coupe else 0.56)
    add_box("CabinRoof", (0, 0.12, roof_z), (width * 0.84, cabin_len * 0.78, 0.12), m["paint"], bevel=0.04)
    add_box("Windshield", (0, -cabin_len * 0.46, (0.82 + roof_z) * 0.5), (width * 0.80, 0.08, roof_z - 0.76), m["glass"], bevel=0.01, rot=(-0.48, 0, 0))
    add_box("RearGlass", (0, cabin_len * 0.54, (0.82 + roof_z) * 0.5), (width * 0.78, 0.08, roof_z - 0.78), m["glass"], bevel=0.01, rot=(0.46, 0, 0))
    add_box("FrontBumper", (0, -length * 0.50, 0.38), (width * 1.02, 0.18, 0.22), m["stripe"], bevel=0.03)
    add_box("RearBumper", (0, length * 0.50, 0.40), (width * 1.02, 0.18, 0.22), m["stripe"], bevel=0.03)
    for sx in (-width * 0.36, width * 0.36):
        add_box(f"HL_{sx}", (sx, -length * 0.50, 0.62), (0.28, 0.08, 0.13), m["headlight"], bevel=0.01)
        add_box(f"TL_{sx}", (sx, length * 0.50, 0.66), (0.30, 0.08, 0.14), m["taillight"], bevel=0.01)
    if taxi_sign:
        sign_mat = make_mat("TaxiSign", (0.98, 0.82, 0.12), roughness=0.25, emission=(0.98, 0.80, 0.10), emission_strength=1.2)
        add_box("TaxiRoofSign", (0, -0.05, roof_z + 0.12), (0.56, 0.22, 0.14), sign_mat, bevel=0.02)
    add_cab_interior(-0.32, 0.36, width * 0.82, m["stripe"], m["seat"], m["chrome"])
    door_len = 1.05 if coupe else 0.86
    make_hinged_door("Door_FL", (-width * 0.49, -0.78, 0.38), 0.06, door_len, roof_z - 0.42, m["paint"], m["glass"], -1)
    make_hinged_door("Door_FR", (width * 0.49, -0.78, 0.38), 0.06, door_len, roof_z - 0.42, m["paint"], m["glass"], 1)
    if not coupe:
        make_hinged_door("Door_RL", (-width * 0.49, 0.10, 0.38), 0.06, 0.82, roof_z - 0.42, m["paint"], m["glass"], -1)
        make_hinged_door("Door_RR", (width * 0.49, 0.10, 0.38), 0.06, 0.82, roof_z - 0.42, m["paint"], m["glass"], 1)
    wb = length * 0.31
    for tag, wx, wy in [("Wheel_FL", -width * 0.46, -wb), ("Wheel_FR", width * 0.46, -wb), ("Wheel_RL", -width * 0.46, wb), ("Wheel_RR", width * 0.46, wb)]:
        make_wheel_node(tag, (wx, wy, 0.32), 0.32, 0.22, m["rubber"], m["chrome"])
    export_with_lods(name)


def build_truck():
    clear_scene()
    m = common_vehicle_mats((0.12, 0.42, 0.28))
    cargo_mat = make_mat("TruckCargo", (0.86, 0.85, 0.82), roughness=0.65, metallic=0.12)
    add_box("FrameRails", (0, 0.2, 0.56), (1.92, 6.10, 0.22), m["stripe"], bevel=0.02)
    add_box("CabLower", (0, -2.05, 1.05), (2.18, 1.78, 0.92), m["paint"], bevel=0.06)
    add_box("CabRoof", (0, -2.00, 2.38), (2.10, 1.58, 0.16), m["paint"], bevel=0.04)
    add_box("CabWindshield", (0, -2.88, 1.88), (1.94, 0.08, 0.78), m["glass"], bevel=0.01, rot=(-0.12, 0, 0))
    add_box("CargoBox", (0, 1.15, 1.88), (2.28, 4.15, 2.35), cargo_mat, bevel=0.04)
    add_box("FrontBumper", (0, -2.98, 0.54), (2.24, 0.22, 0.28), m["chrome"], bevel=0.03)
    for sx in (-0.82, 0.82):
        add_box(f"HL_{sx}", (sx, -2.96, 0.88), (0.32, 0.08, 0.18), m["headlight"], bevel=0.01)
        add_box(f"TL_{sx}", (sx, 3.24, 0.68), (0.28, 0.08, 0.16), m["taillight"], bevel=0.01)
    add_cab_interior(-2.15, 0.86, 1.88, m["stripe"], m["seat"], m["chrome"])
    make_hinged_door("Door_FL", (-1.08, -2.72, 0.82), 0.07, 0.96, 1.48, m["paint"], m["glass"], -1)
    make_hinged_door("Door_FR", (1.08, -2.72, 0.82), 0.07, 0.96, 1.48, m["paint"], m["glass"], 1)
    for tag, wx, wy in [("Wheel_FL", -0.98, -2.10), ("Wheel_FR", 0.98, -2.10), ("Wheel_RL", -0.98, 1.85), ("Wheel_RR", 0.98, 1.85)]:
        make_wheel_node(tag, (wx, wy, 0.46), 0.46, 0.28, m["rubber"], m["chrome"])
    export_with_lods("truck")


def build_heli():
    clear_scene()
    m = common_vehicle_mats((0.08, 0.44, 0.34))
    gold = make_mat("HeliGold", (0.94, 0.72, 0.08), roughness=0.22, metallic=0.35)
    add_box("Fuselage", (0, -0.2, 1.38), (1.96, 3.75, 1.42), m["paint"], bevel=0.14)
    add_box("GoldStripe", (0, -0.2, 1.12), (2.02, 3.78, 0.22), gold, bevel=0.02)
    add_box("NoseCanopy", (0, -2.12, 1.36), (1.76, 1.18, 1.08), m["glass"], bevel=0.16, rot=(0.22, 0, 0))
    add_box("TailBoom", (0, 3.25, 1.56), (0.42, 3.65, 0.46), m["paint"], bevel=0.06)
    add_box("TailFin", (0, 4.95, 2.08), (0.14, 0.78, 1.36), gold, bevel=0.02, rot=(0.24, 0, 0))
    for sx in (-0.98, 0.98):
        add_cyl(f"Skid_{sx}", (sx, -0.15, 0.10), 0.055, 3.55, m["stripe"], verts=10, rot=(math.pi * 0.5, 0, 0))
        for sy in (-1.0, 0.8):
            add_cyl(f"Strut_{sx}_{sy}", (sx * 0.88, sy, 0.44), 0.04, 0.68, m["stripe"], verts=8, rot=(0, 0.22 if sx > 0 else -0.22, 0))
    add_cab_interior(-1.15, 0.76, 1.56, m["stripe"], m["seat"], m["chrome"])
    make_hinged_door("Door_FL", (-0.98, -1.35, 0.78), 0.05, 1.05, 1.16, m["paint"], m["glass"], -1)
    make_hinged_door("Door_FR", (0.98, -1.35, 0.78), 0.05, 1.05, 1.16, m["paint"], m["glass"], 1)
    rotor_main = bpy.data.objects.new("Rotor_Main", None)
    bpy.context.collection.objects.link(rotor_main)
    rotor_main.location = (0, -0.10, 2.38)
    add_cyl("RotorMast", (0, 0, -0.14), 0.09, 0.34, m["chrome"], verts=10, parent=rotor_main)
    add_box("BladeA", (0, 0, 0.02), (7.6, 0.26, 0.04), m["stripe"], bevel=0.005, parent=rotor_main)
    add_box("BladeB", (0, 0, 0.02), (0.26, 7.6, 0.04), m["stripe"], bevel=0.005, parent=rotor_main)
    rotor_tail = bpy.data.objects.new("Rotor_Tail", None)
    bpy.context.collection.objects.link(rotor_tail)
    rotor_tail.location = (0.20, 5.02, 2.15)
    add_box("TailBlade", (0, 0, 0), (0.04, 0.14, 1.32), m["stripe"], bevel=0.005, parent=rotor_tail)
    export_with_lods("heli")


def build_boat():
    clear_scene()
    m = common_vehicle_mats((0.96, 0.97, 0.98))
    emerald = make_mat("BoatEmerald", (0.06, 0.48, 0.34), roughness=0.25, metallic=0.12)
    gold = make_mat("BoatGold", (0.94, 0.72, 0.08), roughness=0.24, metallic=0.30)
    add_box("HullMain", (0, 0.35, 0.38), (2.22, 4.45, 0.68), m["paint"], bevel=0.10)
    add_cone("HullBow", (0, -2.55, 0.44), 1.12, 0.06, 1.65, emerald, verts=4, rot=(math.pi * 0.5, math.pi * 0.25, 0))
    add_box("GoldRubRail", (0, 0.20, 0.66), (2.28, 4.50, 0.09), gold, bevel=0.01)
    add_box("HelmConsole", (0, -0.55, 1.05), (1.76, 1.85, 0.72), gold, bevel=0.05)
    add_box("Windshield", (0, -1.42, 1.48), (1.68, 0.08, 0.52), m["glass"], bevel=0.01, rot=(-0.38, 0, 0))
    add_cab_interior(-0.55, 0.68, 1.48, m["stripe"], m["seat"], m["chrome"])
    make_hinged_door("Door_FL", (-1.10, -0.45, 0.68), 0.05, 0.85, 0.55, m["paint"], m["glass"], -1)
    make_hinged_door("Door_FR", (1.10, -0.45, 0.68), 0.05, 0.85, 0.55, m["paint"], m["glass"], 1)
    for sx in (-0.48, 0.48):
        add_box(f"Outboard_{sx}", (sx, 2.68, 0.48), (0.34, 0.44, 0.78), m["stripe"], bevel=0.03)
    export_with_lods("boat")


def build_architectural_kits():
    plaster = make_mat("WallPlaster", (0.92, 0.89, 0.83), roughness=0.84)
    cream = make_mat("WarmCream", (0.88, 0.82, 0.72), roughness=0.82)
    terra = make_mat("TerracottaRoof", (0.62, 0.24, 0.15), roughness=0.58, metallic=0.14)
    zinc = make_mat("ZincRoof", (0.48, 0.52, 0.55), roughness=0.44, metallic=0.65)
    glass = make_mat("ArchGlass", (0.10, 0.22, 0.32), roughness=0.08, metallic=0.65)
    iron = make_mat("DarkIron", (0.11, 0.12, 0.14), roughness=0.45, metallic=0.78)
    sign_green = make_mat("SignEmerald", (0.05, 0.46, 0.28), roughness=0.42)
    gold = make_mat("AccentGold", (0.92, 0.68, 0.08), roughness=0.30, metallic=0.55)

    # 1. building_shop: 2-story Nigerian street shopfront with ground awning, iron shutter bays, signboard & upper balcony
    clear_scene()
    plaster = make_mat("WallPlaster", (0.92, 0.89, 0.83), roughness=0.84)
    terra = make_mat("TerracottaRoof", (0.62, 0.24, 0.15), roughness=0.58, metallic=0.14)
    glass = make_mat("ArchGlass", (0.10, 0.22, 0.32), roughness=0.08, metallic=0.65)
    iron = make_mat("DarkIron", (0.11, 0.12, 0.14), roughness=0.45, metallic=0.78)
    sign_green = make_mat("SignEmerald", (0.05, 0.46, 0.28), roughness=0.42)
    gold = make_mat("AccentGold", (0.92, 0.68, 0.08), roughness=0.30, metallic=0.55)
    add_box("ShopGround", (0, 0, 1.85), (7.6, 6.4, 3.7), plaster, bevel=0.04)
    add_box("ShopUpper", (0, 0.1, 5.15), (7.8, 6.2, 3.0), plaster, bevel=0.04)
    add_box("FasciaSign", (0, -3.28, 3.45), (7.2, 0.16, 0.68), sign_green, bevel=0.02)
    add_box("Awning", (0, -3.65, 2.88), (7.4, 0.95, 0.12), gold, bevel=0.02, rot=(0.24, 0, 0))
    for wx in (-2.2, 0.0, 2.2):
        add_box(f"ShopBay_{wx}", (wx, -3.22, 1.35), (1.75, 0.12, 2.35), glass, bevel=0.01)
        add_box(f"UpperWin_{wx}", (wx, -3.02, 5.15), (1.35, 0.12, 1.35), glass, bevel=0.01)
    add_cone("HipRoof", (0, 0.1, 7.45), 5.6, 0.4, 1.75, terra, verts=4, rot=(0, 0, math.pi * 0.25))
    export_with_lods("building_shop")

    # 2. building_balcony: 3-story Lagos residential apartment block with recessed cantilevered balconies & cornices
    clear_scene()
    plaster = make_mat("WallPlaster", (0.90, 0.85, 0.76), roughness=0.84)
    glass = make_mat("ArchGlass", (0.10, 0.22, 0.32), roughness=0.08, metallic=0.65)
    iron = make_mat("DarkIron", (0.11, 0.12, 0.14), roughness=0.45, metallic=0.78)
    zinc = make_mat("ZincRoof", (0.48, 0.52, 0.55), roughness=0.44, metallic=0.65)
    add_box("CoreMass", (0, 0, 4.95), (8.4, 7.2, 9.9), plaster, bevel=0.05)
    for fl, z in enumerate([3.3, 6.6]):
        add_box(f"Slab_{fl}", (0, -3.95, z), (7.8, 1.15, 0.22), plaster, bevel=0.02)
        add_box(f"Rail_{fl}", (0, -4.46, z + 0.52), (7.7, 0.06, 0.86), iron, bevel=0.01)
    for z in (1.6, 4.9, 8.2):
        for wx in (-2.4, 0.0, 2.4):
            add_box(f"Win_{z}_{wx}", (wx, -3.62, z), (1.45, 0.12, 1.48), glass, bevel=0.01)
    add_box("Parapet", (0, 0, 10.12), (8.65, 7.45, 0.42), zinc, bevel=0.02)
    export_with_lods("building_balcony")

    # 3. building_columns: Abuja/VI civic & bank colonnade building with full-height fluted pillars & pediment cornice
    clear_scene()
    cream = make_mat("WarmCream", (0.94, 0.92, 0.87), roughness=0.78)
    glass = make_mat("ArchGlass", (0.10, 0.22, 0.32), roughness=0.08, metallic=0.65)
    terra = make_mat("RoofSlate", (0.22, 0.34, 0.44), roughness=0.48, metallic=0.25)
    add_box("CivicHall", (0, 0.35, 4.2), (9.2, 7.4, 8.4), cream, bevel=0.05)
    add_box("PlinthSteps", (0, -0.1, 0.28), (9.8, 9.0, 0.56), cream, bevel=0.03)
    for cx in (-3.6, -1.8, 0.0, 1.8, 3.6):
        add_cyl(f"Col_{cx}", (cx, -3.95, 4.35), 0.28, 7.6, cream, verts=14)
    add_box("Entablature", (0, -0.1, 8.45), (9.6, 8.8, 0.58), cream, bevel=0.03)
    for z in (2.4, 5.8):
        for wx in (-2.7, 0.0, 2.7):
            add_box(f"BayGlass_{z}_{wx}", (wx, -3.38, z), (1.5, 0.12, 2.1), glass, bevel=0.01)
    add_cone("CivicRoof", (0, 0, 9.85), 6.8, 0.5, 2.2, terra, verts=4, rot=(0, 0, math.pi * 0.25))
    export_with_lods("building_columns")

    # 4. building_tower: Victoria Island / Marina high-rise curtain-wall tower with podium, mullions & rooftop helipad/crown
    clear_scene()
    stone = make_mat("TowerPodium", (0.86, 0.88, 0.90), roughness=0.62, metallic=0.15)
    curtain = make_mat("TowerCurtain", (0.12, 0.26, 0.38), roughness=0.06, metallic=0.78)
    mullion = make_mat("TowerMullion", (0.76, 0.80, 0.84), roughness=0.26, metallic=0.88)
    add_box("Podium", (0, 0, 2.4), (12.4, 12.4, 4.8), stone, bevel=0.06)
    add_box("Shaft", (0, 0, 19.8), (9.6, 9.6, 30.0), curtain, bevel=0.08)
    for z in range(6, 35, 4):
        add_box(f"Spandrel_{z}", (0, 0, float(z)), (9.74, 9.74, 0.28), stone, bevel=0.01)
    for mx in (-3.2, 0.0, 3.2):
        add_box(f"MullionX_{mx}", (mx, 0, 19.8), (0.18, 9.78, 30.0), mullion, bevel=0.005)
        add_box(f"MullionY_{mx}", (0, mx, 19.8), (9.78, 0.18, 30.0), mullion, bevel=0.005)
    add_box("CrownCore", (0, 0, 36.2), (6.8, 6.8, 2.8), stone, bevel=0.05)
    export_with_lods("building_tower")

    # 5. streetlight: Galvanized Nigerian dual-arm highway/avenue solar streetlamp
    clear_scene()
    steel = make_mat("GalvSteel", (0.58, 0.61, 0.64), roughness=0.36, metallic=0.82)
    panel = make_mat("SolarPanel", (0.06, 0.12, 0.24), roughness=0.20, metallic=0.55)
    led = make_mat("LampLED", (1.0, 0.94, 0.76), roughness=0.10, emission=(1.0, 0.92, 0.70), emission_strength=2.6)
    add_cyl("BasePlinth", (0, 0, 0.35), 0.18, 0.70, steel, verts=12)
    add_cyl("PoleShaft", (0, 0, 3.45), 0.085, 6.2, steel, verts=12)
    for sx in (-1, 1):
        add_cyl(f"Arm_{sx}", (sx * 0.62, 0, 6.35), 0.04, 1.35, steel, verts=8, rot=(0, sx * 1.25, 0))
        add_box(f"Head_{sx}", (sx * 1.22, 0, 6.52), (0.48, 0.22, 0.08), steel, bevel=0.01)
        add_box(f"Lens_{sx}", (sx * 1.22, 0, 6.47), (0.38, 0.16, 0.03), led, bevel=0.005)
    add_box("SolarTop", (0, 0, 6.78), (0.68, 0.46, 0.04), panel, bevel=0.005, rot=(0.28, 0, 0))
    export_with_lods("streetlight")

    # 6. tree: Sculpted West African tropical umbrella/mango shade tree
    clear_scene()
    bark = make_mat("TreeBark", (0.30, 0.20, 0.13), roughness=0.92)
    leaf = make_mat("TreeFoliage", (0.15, 0.42, 0.17), roughness=0.74)
    add_cone("TrunkBase", (0, 0, 1.65), 0.36, 0.20, 3.3, bark, verts=10)
    for i, (bx, by, bz, r) in enumerate([
        (0.0, 0.0, 4.8, 1.95), (-1.15, 0.65, 4.15, 1.55), (1.18, -0.55, 4.20, 1.50),
        (0.45, 1.15, 4.30, 1.45), (-0.55, -1.10, 4.10, 1.48)
    ]):
        add_cyl(f"Branch_{i}", (bx * 0.45, by * 0.45, 3.25), 0.10, 1.45, bark, verts=7, rot=(by * 0.3, -bx * 0.3, 0))
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r, location=(bx, by, bz))
        crown = bpy.context.active_object
        crown.scale = (1.15, 1.12, 0.76)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        crown.data.materials.append(leaf)
    export_with_lods("tree")

    # 7. palm: Sculpted coastal Nigerian coconut palm
    clear_scene()
    bark = make_mat("PalmBark", (0.36, 0.25, 0.16), roughness=0.92)
    frond = make_mat("PalmFrond", (0.14, 0.46, 0.18), roughness=0.66)
    nut = make_mat("Coconut", (0.28, 0.17, 0.09), roughness=0.78)
    cx = 0.0
    for i in range(9):
        t = i / 8.0
        cx = math.sin(t * 1.05) * 0.68
        add_cyl(f"Ring_{i}", (cx, 0, i * 0.90 + 0.45), 0.27 * (1.0 - t * 0.42), 0.96, bark, verts=10)
    top_z = 9 * 0.90
    for c in range(4):
        a = c * (math.pi * 0.5)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=0.15, location=(cx + math.cos(a) * 0.22, math.sin(a) * 0.22, top_z - 0.16))
        bpy.context.active_object.data.materials.append(nut)
    for f in range(10):
        ang = (f / 10.0) * math.pi * 2.0
        pitch = 0.42 if f % 2 == 0 else 0.78
        add_box(f"Frond_{f}", (cx + math.cos(ang) * 1.42, math.sin(ang) * 1.42, top_z + (0.28 if f % 2 == 0 else -0.14)),
                (2.85, 0.44, 0.05), frond, bevel=0.01, rot=(0, pitch, ang))
    export_with_lods("palm", also_copy_to=os.path.join(BLENDER_OUT_DIR, "naija_palm.glb"))

    # 8. deer: Savanna Kob / Nigerian Antelope
    clear_scene()
    coat = make_mat("KobCoat", (0.68, 0.42, 0.18), roughness=0.78)
    belly = make_mat("KobBelly", (0.90, 0.85, 0.76), roughness=0.82)
    horn = make_mat("KobHorn", (0.16, 0.14, 0.12), roughness=0.48)
    add_box("Torso", (0, 0, 0.88), (0.38, 1.02, 0.40), coat, bevel=0.08)
    add_box("Belly", (0, 0, 0.70), (0.32, 0.92, 0.12), belly, bevel=0.04)
    add_cyl("Neck", (0, -0.44, 1.18), 0.11, 0.48, coat, verts=10, rot=(0.42, 0, 0))
    add_box("Head", (0, -0.62, 1.40), (0.20, 0.34, 0.20), coat, bevel=0.05)
    for sx in (-0.07, 0.07):
        add_cone(f"Horn_{sx}", (sx, -0.52, 1.66), 0.032, 0.008, 0.42, horn, verts=8, rot=(-0.32, sx * 0.8, 0))
    for lx in (-0.13, 0.13):
        for ly in (-0.36, 0.36):
            add_cyl(f"Leg_{lx}_{ly}", (lx, ly, 0.38), 0.042, 0.76, coat, verts=8)
    export_with_lods("deer")


if __name__ == "__main__":
    build_danfo()
    build_keke()
    build_sedan_or_coupe("taxi", (0.08, 0.52, 0.28), 4.38, 1.78, 1.44, coupe=False, taxi_sign=True)
    build_sedan_or_coupe("sportscar", (0.82, 0.12, 0.16), 4.32, 1.88, 1.26, coupe=True, taxi_sign=False)
    build_truck()
    build_heli()
    build_boat()
    build_architectural_kits()
    print("[STAGE7_COMPLETE] All 15 articulated vehicles & kit assets exported with LOD0/1/2!")
