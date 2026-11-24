"""
Blender 5.3 Headless Studio NPC Character Pipeline for Great Wide Naija.

Bakes high-detail facial features, eyes, eyebrows, clothing folds, and sculpted Nigerian
cultural garments directly into Linear Vertex Colors (COLOR_0) and joins each character
into ONE single 65-bone SkinnedMesh (1 draw call per NPC, 0 texture swaps, ~140 KB/GLB!).

Exports 8 distinct, fully-rigged Nigerian Citizen .glb archetypes into dist/assets/models/blender/npcs/:
  1. npc_lagos_man.glb       - Bearded Lagos citizen, afro-fade, emerald jacket, dark jeans, white sneakers
  2. npc_yoruba_chief.glb    - Elder/Chief in Royal Gold Fila cap, Indigo/Gold Agbada tunic & cream trousers
  3. npc_lastma_officer.glb  - Clean-shaven Lagos Traffic Officer in black beret, ochre-yellow shirt & dark slacks
  4. npc_abuja_youth.glb     - Streetwear youth with crimson snapback cap, coral tee & khaki chinos
  5. npc_hausa_senator.glb   - Northern/Abuja statesman in embroidered Zanna cap & crisp sky-white Kaftan
  6. npc_ankara_woman.glb    - Elegant Nigerian woman in Royal Gold Gele, teal peplum blouse & purple Ankara skirt
  7. npc_market_mama.glb     - Nigerian trader woman in Coral headtie, marigold Buba blouse & emerald wrapper skirt
  8. npc_lekki_lady.glb      - Chic Lekki/VI young woman with sleek braided bun, rose blouse & indigo Adire skirt
"""

import os
import bpy
import mathutils

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
RPM_GLB = os.path.normpath(os.path.join(SCRIPT_DIR, "src", "rpm.glb"))
FEM_GLB = os.path.normpath(os.path.join(SCRIPT_DIR, "..", "dist", "assets", "models", "player-female.glb"))
OUT_DIR = os.path.normpath(os.path.join(SCRIPT_DIR, "..", "dist", "assets", "models", "blender", "npcs"))
os.makedirs(OUT_DIR, exist_ok=True)


def srgb_to_linear(c):
    c = 0.0 if c < 0.0 else (1.0 if c > 1.0 else c)
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def make_shared_vcol_material():
    mat = bpy.data.materials.get("NaijaNpcVcolPBR")
    if mat:
        return mat
    mat = bpy.data.materials.new(name="NaijaNpcVcolPBR")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = 0.70
    bsdf.inputs["Metallic"].default_value = 0.02
    vcol = nt.nodes.new(type="ShaderNodeVertexColor")
    vcol.layer_name = "Color"
    nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def decimate_obj(obj, ratio, min_verts=320):
    if obj.type != "MESH":
        return
    bpy.context.view_layer.objects.active = obj
    if obj.data.shape_keys:
        obj.shape_key_clear()
    if len(obj.data.vertices) < min_verts:
        return
    mod = obj.modifiers.new(name="NpcOpt", type="DECIMATE")
    mod.ratio = ratio
    while obj.modifiers[0] != mod:
        bpy.ops.object.modifier_move_up(modifier=mod.name)
    try:
        bpy.ops.object.modifier_apply(modifier=mod.name)
    except Exception:
        obj.modifiers.remove(mod)


def reset_color_attr(mesh):
    for ca in list(mesh.color_attributes):
        mesh.color_attributes.remove(ca)
    ca = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="CORNER")
    mesh.color_attributes.active_color = ca
    mesh.color_attributes.render_color_index = 0
    return ca


def bake_solid_part(obj, rgb_srgb, arm, bone_name, shared_mat):
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    vg = obj.vertex_groups.new(name=bone_name)
    vg.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")

    mesh = obj.data
    ca = reset_color_attr(mesh)
    tr, tg, tb = rgb_srgb
    n_loops = len(mesh.loops)
    buf = [1.0] * (n_loops * 4)
    verts = mesh.vertices
    for poly in mesh.polygons:
        shade = 0.88 + 0.14 * max(-0.5, min(1.0, poly.normal.z * 0.7 - poly.normal.y * 0.3))
        lr = srgb_to_linear(tr * shade)
        lg = srgb_to_linear(tg * shade)
        lb = srgb_to_linear(tb * shade)
        for li in poly.loop_indices:
            # Subtle vertical gradient for rich tailored look
            vz = verts[mesh.loops[li].vertex_index].co.z
            g_mod = 1.0 + max(-0.06, min(0.06, vz * 0.12))
            o = li * 4
            buf[o] = lr * g_mod
            buf[o + 1] = lg * g_mod
            buf[o + 2] = lb * g_mod
            buf[o + 3] = 1.0
    ca.data.foreach_set("color", buf)
    mesh.materials.clear()
    mesh.materials.append(shared_mat)


def get_basecolor_image(obj):
    if not obj.data.materials:
        return None
    mat = obj.data.materials[0]
    if not mat or not mat.node_tree:
        return None
    for node in mat.node_tree.nodes:
        if node.type == "TEX_IMAGE" and node.image:
            if any(lk.to_socket.name == "Base Color" for lk in node.outputs[0].links):
                return node.image
    for node in mat.node_tree.nodes:
        if node.type == "TEX_IMAGE" and node.image:
            return node.image
    return None


def bake_rpm_submesh_vcol(obj, img_cache, palette, shared_mat):
    mesh = obj.data
    img = get_basecolor_image(obj)
    ca = reset_color_attr(mesh)
    n_loops = len(mesh.loops)
    buf = [1.0] * (n_loops * 4)

    mname = obj.data.materials[0].name if obj.data.materials else obj.name
    is_eye_or_teeth = ("Eye" in obj.name) or ("Teeth" in obj.name) or ("Eye" in mname) or ("Teeth" in mname)
    is_skin = ("Skin" in mname) or ("Head" in obj.name) or ("Body" in obj.name)
    is_beard = ("Beard" in obj.name) or ("Beard" in mname)
    is_top = "Top" in mname
    is_bot = "Bottom" in mname
    is_shoe = "Footwear" in mname

    if img and mesh.uv_layers.active:
        if img.name not in img_cache:
            img_cache[img.name] = (img.size[0], img.size[1], list(img.pixels))
        w, h, px = img_cache[img.name]
        uv_data = mesh.uv_layers.active.data

        for li in range(n_loops):
            uv = uv_data[li].uv
            u = uv.x % 1.0
            v = uv.y % 1.0
            ix = min(w - 1, max(0, int(u * w)))
            iy = min(h - 1, max(0, int(v * h)))
            p = (iy * w + ix) * 4
            r, g, b = px[p], px[p + 1], px[p + 2]
            lum = 0.299 * r + 0.587 * g + 0.114 * b

            if is_eye_or_teeth:
                sr, sg, sb = r, g, b
            elif is_beard:
                sr, sg, sb = 0.05, 0.04, 0.04
            elif is_skin:
                if lum < 0.13:
                    # Preserve crisp dark eyebrows, eyelashes, nostrils
                    sr, sg, sb = r, g, b
                else:
                    tr, tg, tb = palette["skin"]
                    boost = min(1.32, max(0.28, lum * 1.42))
                    sr = r * 0.14 + (tr * boost) * 0.86
                    sg = g * 0.14 + (tg * boost) * 0.86
                    sb = b * 0.14 + (tb * boost) * 0.86
            elif is_top:
                tr, tg, tb = palette["top"]
                # Optional traditional Nigerian Gold Chest Embroidery on Agbada / Babban Riga Kaftan!
                wc = obj.matrix_world @ mesh.vertices[mesh.loops[li].vertex_index].co
                if palette.get("embroidery") and (1.20 < wc.z < 1.47) and (abs(wc.x) < 0.075) and (wc.y < -0.08):
                    tr, tg, tb = palette["embroidery"]
                boost = min(1.30, max(0.26, lum * 1.40))
                sr = r * 0.12 + (tr * boost) * 0.88
                sg = g * 0.12 + (tg * boost) * 0.88
                sb = b * 0.12 + (tb * boost) * 0.88
            elif is_bot:
                tr, tg, tb = palette["bot"]
                boost = min(1.28, max(0.25, lum * 1.38))
                sr = r * 0.15 + (tr * boost) * 0.85
                sg = g * 0.15 + (tg * boost) * 0.85
                sb = b * 0.15 + (tb * boost) * 0.85
            elif is_shoe:
                tr, tg, tb = palette["shoe"]
                boost = min(1.25, max(0.25, lum * 1.35))
                sr = r * 0.18 + (tr * boost) * 0.82
                sg = g * 0.18 + (tg * boost) * 0.82
                sb = b * 0.18 + (tb * boost) * 0.82
            else:
                sr, sg, sb = r, g, b

            o = li * 4
            buf[o] = srgb_to_linear(sr)
            buf[o + 1] = srgb_to_linear(sg)
            buf[o + 2] = srgb_to_linear(sb)
            buf[o + 3] = 1.0
    else:
        tr, tg, tb = palette["top"]
        lr, lg, lb = srgb_to_linear(tr), srgb_to_linear(tg), srgb_to_linear(tb)
        for li in range(n_loops):
            o = li * 4
            buf[o], buf[o + 1], buf[o + 2], buf[o + 3] = lr, lg, lb, 1.0

    ca.data.foreach_set("color", buf)
    mesh.materials.clear()
    mesh.materials.append(shared_mat)


def bake_female_ch03_vcol(ch, palette, shared_mat):
    mesh = ch.data
    img = get_basecolor_image(ch)
    ca = reset_color_attr(mesh)
    n_loops = len(mesh.loops)
    buf = [1.0] * (n_loops * 4)

    w, h = img.size
    px = list(img.pixels)
    uv_data = mesh.uv_layers.active.data
    verts = mesh.vertices
    mw = ch.matrix_world
    world_co = [mw @ v.co for v in verts]

    skin_r, skin_g, skin_b = palette["skin"]
    top_r, top_g, top_b = palette["top"]
    skirt_r, skirt_g, skirt_b = palette["skirt"]
    shoe_r, shoe_g, shoe_b = palette["shoe"]

    for li in range(n_loops):
        vi = mesh.loops[li].vertex_index
        wc = world_co[vi]
        uv = uv_data[li].uv
        ix = min(w - 1, max(0, int((uv.x % 1.0) * w)))
        iy = min(h - 1, max(0, int((uv.y % 1.0) * h)))
        p = (iy * w + ix) * 4
        r, g, b = px[p], px[p + 1], px[p + 2]
        lum = 0.299 * r + 0.587 * g + 0.114 * b
        chroma = max(r, g, b) - min(r, g, b)

        is_head_or_arm = (wc.z > 1.355) or (abs(wc.x) > 0.34 and wc.z > 1.18)
        if is_head_or_arm:
            if lum < 0.14:
                # Natural dark hair, brows, lashes
                sr, sg, sb = r, g, b
            elif lum > 0.68 and chroma < 0.15:
                # Crisp white eye sclera & teeth
                sr, sg, sb = r, g, b
            else:
                boost = min(1.32, max(0.28, lum * 1.52))
                sr = r * 0.12 + (skin_r * boost) * 0.88
                sg = g * 0.12 + (skin_g * boost) * 0.88
                sb = b * 0.12 + (skin_b * boost) * 0.88
        elif wc.z >= 0.86:
            boost = min(1.30, max(0.28, lum * 1.48))
            sr = top_r * boost
            sg = top_g * boost
            sb = top_b * boost
        elif wc.z >= 0.13:
            boost = min(1.25, max(0.30, lum * 1.22))
            sr = skirt_r * boost
            sg = skirt_g * boost
            sb = skirt_b * boost
        else:
            boost = min(1.20, max(0.25, lum * 1.30))
            sr = shoe_r * boost
            sg = shoe_g * boost
            sb = shoe_b * boost

        o = li * 4
        buf[o] = srgb_to_linear(sr)
        buf[o + 1] = srgb_to_linear(sg)
        buf[o + 2] = srgb_to_linear(sb)
        buf[o + 3] = 1.0

    ca.data.foreach_set("color", buf)
    mesh.materials.clear()
    mesh.materials.append(shared_mat)


def join_and_export_single_skinned_npc(main_mesh, arm, filename):
    # Remove stray Icospheres first
    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and obj.name.startswith("Icosphere"):
            bpy.data.objects.remove(obj, do_unlink=True)

    # Strip all UV maps BEFORE join so every mesh has matching vertex format & tiny GLB output
    for obj in list(bpy.data.objects):
        if obj.type == "MESH":
            for uvl in list(obj.data.uv_layers):
                obj.data.uv_layers.remove(uvl)

    # Join every mesh part cleanly into main_mesh -> ONE single SkinnedMesh!
    bpy.ops.object.select_all(action="DESELECT")
    for obj in bpy.data.objects:
        if obj.type == "MESH":
            obj.select_set(True)
    bpy.context.view_layer.objects.active = main_mesh
    if len([o for o in bpy.data.objects if o.type == "MESH"]) > 1:
        bpy.ops.object.join()

    main_mesh.name = "CitizenMesh"
    # Ensure Color attribute is active for glTF COLOR_0 export
    if "Color" in main_mesh.data.color_attributes:
        main_mesh.data.color_attributes.active_color = main_mesh.data.color_attributes["Color"]
        main_mesh.data.color_attributes.render_color_index = 0

    # Strip any embedded animations
    for obj in bpy.data.objects:
        if obj.animation_data:
            obj.animation_data_clear()
    for act in list(bpy.data.actions):
        bpy.data.actions.remove(act)
    # Purge packed textures so GLB contains 0 image bytes!
    for img in list(bpy.data.images):
        bpy.data.images.remove(img)

    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_animations=False,
        export_skins=True,
        export_attributes=True,
        export_materials="EXPORT"
    )
    n_meshes = len([o for o in bpy.data.objects if o.type == "MESH"])
    n_verts = len(main_mesh.data.vertices)
    print(f"[NPC_EXPORT] {filename}: {n_meshes} SkinnedMesh, {n_verts} verts, {os.path.getsize(out_path) // 1024} KB")


def apply_rpm_true_tpose(arm):
    """Converts RPM's default A-pose (-60° lowered arms) into a true horizontal Mixamo T-Pose so Walk/Run/Idle never twist hands behind the back!"""
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    arm_targets = [
        ("LeftArm", (1.0, 0.0, 0.0)),
        ("LeftForeArm", (1.0, 0.0, 0.0)),
        ("LeftHand", (1.0, 0.0, 0.0)),
        ("RightArm", (-1.0, 0.0, 0.0)),
        ("RightForeArm", (-1.0, 0.0, 0.0)),
        ("RightHand", (-1.0, 0.0, 0.0)),
    ]
    for bn, tvec in arm_targets:
        pb = arm.pose.bones.get(bn)
        if not pb:
            continue
        cur = (arm.matrix_world @ pb.tail - arm.matrix_world @ pb.head).normalized()
        rot_w = cur.rotation_difference(mathutils.Vector(tvec))
        mw = arm.matrix_world @ pb.matrix
        loc, q, sc = mw.decompose()
        pb.matrix = arm.matrix_world.inverted() @ mathutils.Matrix.LocRotScale(loc, rot_w @ q, sc)
        bpy.context.view_layer.update()
    bpy.ops.object.mode_set(mode="OBJECT")

    skinned_meshes = []
    for obj in list(bpy.data.objects):
        if obj.type != "MESH" or obj.name.startswith("Icosphere"):
            continue
        if obj.data.shape_keys:
            bpy.context.view_layer.objects.active = obj
            obj.shape_key_clear()
        arm_mod = next((m for m in obj.modifiers if m.type == "ARMATURE"), None)
        if arm_mod:
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.modifier_apply(modifier=arm_mod.name)
            skinned_meshes.append(obj)

    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.armature_apply(selected=False)
    bpy.ops.object.mode_set(mode="OBJECT")

    for obj in skinned_meshes:
        mod = obj.modifiers.new(name="Armature", type="ARMATURE")
        mod.object = arm


def build_male_variant(filename, skin_rgb, top_rgb, bot_rgb, shoe_rgb, keep_beard=True, headwear="afro", garment=None, garment_rgb=None):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=RPM_GLB)
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    shared_mat = make_shared_vcol_material()

    # Remove western hat before T-pose rebind
    hw = bpy.data.objects.get("Wolf3D_Headwear")
    if hw:
        bpy.data.objects.remove(hw, do_unlink=True)
    if not keep_beard:
        bd = bpy.data.objects.get("Wolf3D_Beard")
        if bd:
            bpy.data.objects.remove(bd, do_unlink=True)

    # Convert A-pose -> true horizontal Mixamo T-pose!
    apply_rpm_true_tpose(arm)

    # Smart decimate: preserve crisp facial topology on Wolf3D_Head (0.62) & Eyes (1.0), optimize outfit (0.38)
    for obj in list(bpy.data.objects):
        if obj.type != "MESH" or obj.name.startswith("Icosphere"):
            continue
        if "Head" in obj.name:
            decimate_obj(obj, 0.62, min_verts=500)
        elif "Eye" in obj.name or "Teeth" in obj.name or "Beard" in obj.name:
            pass
        else:
            decimate_obj(obj, 0.38, min_verts=350)

    palette = {"skin": skin_rgb, "top": top_rgb, "bot": bot_rgb, "shoe": shoe_rgb, "embroidery": garment_rgb if garment in ("agbada", "kaftan") else None}
    img_cache = {}
    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and not obj.name.startswith("Icosphere"):
            bake_rpm_submesh_vcol(obj, img_cache, palette, shared_mat)

    # RPM skull crown is at Z = 1.78..1.83, center Y = -0.025 (nose at Y = -0.147)
    if headwear == "afro":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.106, location=(0, -0.018, 1.775))
        afro = bpy.context.active_object
        afro.scale = (0.96, 1.06, 0.82)
        bake_solid_part(afro, (0.04, 0.035, 0.035), arm, "Head", shared_mat)
    elif headwear == "lowcut":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=8, radius=0.100, location=(0, -0.018, 1.768))
        hair = bpy.context.active_object
        hair.scale = (0.95, 1.04, 0.76)
        bake_solid_part(hair, (0.04, 0.04, 0.04), arm, "Head", shared_mat)
    elif headwear == "fila":
        bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.104, depth=0.105, location=(0.012, -0.020, 1.815), rotation=(0.06, 0.18, 0))
        fila = bpy.context.active_object
        bake_solid_part(fila, (0.88, 0.64, 0.08), arm, "Head", shared_mat)
    elif headwear == "zanna":
        bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.102, depth=0.115, location=(0.0, -0.020, 1.820))
        zanna = bpy.context.active_object
        bake_solid_part(zanna, (0.14, 0.52, 0.56), arm, "Head", shared_mat)
        bpy.ops.mesh.primitive_torus_add(major_radius=0.101, minor_radius=0.014, major_segments=18, minor_segments=6, location=(0.0, -0.020, 1.785))
        band = bpy.context.active_object
        bake_solid_part(band, (0.90, 0.72, 0.18), arm, "Head", shared_mat)
    elif headwear == "beret":
        bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.110, depth=0.052, location=(0.015, -0.020, 1.805), rotation=(0.05, 0.22, 0))
        beret = bpy.context.active_object
        bake_solid_part(beret, (0.07, 0.08, 0.10), arm, "Head", shared_mat)
    elif headwear == "snapback":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=8, radius=0.103, location=(0, -0.020, 1.785))
        dome = bpy.context.active_object
        dome.scale = (0.98, 1.05, 0.62)
        bake_solid_part(dome, (0.78, 0.12, 0.18), arm, "Head", shared_mat)
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, -0.125, 1.772))
        visor = bpy.context.active_object
        visor.scale = (0.15, 0.10, 0.014)
        bake_solid_part(visor, (0.12, 0.12, 0.14), arm, "Head", shared_mat)
    elif headwear == "bucket_hat":
        # Iconic Nigerian Agbero street Bucket Hat (tilted crown + sloped wrap-around brim!)
        bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.098, depth=0.088, location=(0.008, -0.020, 1.812), rotation=(-0.05, 0.12, 0))
        crown = bpy.context.active_object
        bake_solid_part(crown, (0.10, 0.44, 0.24), arm, "Head", shared_mat)
        bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=0.148, radius2=0.102, depth=0.042, location=(0.008, -0.020, 1.770), rotation=(-0.05, 0.12, 0))
        brim = bpy.context.active_object
        bake_solid_part(brim, (0.90, 0.66, 0.08), arm, "Head", shared_mat)

    if garment == "agbero_pouch":
        # Sculpted cross-body leather money/ticket Agbero pouch across chest + strap!
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.04, -0.165, 1.24), rotation=(0.0, 0.52, 0.0))
        pouch = bpy.context.active_object
        pouch.scale = (0.19, 0.065, 0.11)
        bake_solid_part(pouch, (0.09, 0.08, 0.07), arm, "Spine1", shared_mat)
        bpy.ops.mesh.primitive_torus_add(major_radius=0.18, minor_radius=0.016, major_segments=16, minor_segments=6, location=(0.0, -0.02, 1.32), rotation=(0.95, 0.58, 0.0))
        strap = bpy.context.active_object
        strap.scale = (0.95, 0.78, 1.0)
        bake_solid_part(strap, (0.88, 0.62, 0.08), arm, "Spine2", shared_mat)

    main_mesh = bpy.data.objects.get("Wolf3D_Body")
    join_and_export_single_skinned_npc(main_mesh, arm, filename)


def build_female_variant(filename, skin_rgb, top_rgb, skirt_rgb, shoe_rgb, head_rgb, head_style="gele"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=FEM_GLB)
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    ch = bpy.data.objects.get("Ch03")
    shared_mat = make_shared_vcol_material()

    # Reshape skull & baggy trouser pockets FIRST so she NEVER has side afro puffs or hip poke-through!
    mw = ch.matrix_world
    mw_inv = mw.inverted()
    for v in ch.data.vertices:
        wc = mw @ v.co
        if wc.z > 1.36 and abs(wc.x) > 0.075:
            # Tuck outer side hair puffs cleanly inward to the skull contour
            sign = 1.0 if wc.x > 0 else -1.0
            wc.x = sign * (0.075 + (abs(wc.x) - 0.075) * 0.18)
            wc.z = min(wc.z, 1.54)
            v.co = mw_inv @ wc
        elif wc.z > 1.55:
            wc.z = 1.545
            v.co = mw_inv @ wc
        elif 0.34 < wc.z < 0.98:
            # Slim baggy cargo trouser silhouette neatly inside the flowing Nigerian wrapper skirt
            wc.x *= 0.72
            wc.y *= 0.72
            v.co = mw_inv @ wc

    # Moderate decimate (0.28 -> ~4,400 verts) BEFORE color bake so UVs & bone weights stay silky smooth
    decimate_obj(ch, 0.28, min_verts=500)

    palette = {"skin": skin_rgb, "top": top_rgb, "skirt": skirt_rgb, "shoe": shoe_rgb}
    bake_female_ch03_vcol(ch, palette, shared_mat)

    # Sculpt authentic Nigerian headwear at Ch03 crown (Z = 1.53..1.57, Y = 0.01)
    if head_style == "gele":
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.108, minor_radius=0.050, major_segments=18, minor_segments=10,
            location=(0, 0.012, 1.545), rotation=(-0.24, 0.12, 0)
        )
        gele = bpy.context.active_object
        gele.scale = (1.12, 1.05, 1.08)
        bake_solid_part(gele, head_rgb, arm, "mixamorig:Head", shared_mat)
    elif head_style == "wrap":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.122, location=(0, 0.020, 1.535))
        wrap = bpy.context.active_object
        wrap.scale = (1.04, 1.08, 0.76)
        bake_solid_part(wrap, head_rgb, arm, "mixamorig:Head", shared_mat)
    elif head_style == "bun":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.072, location=(0, 0.085, 1.565))
        bun = bpy.context.active_object
        bake_solid_part(bun, head_rgb, arm, "mixamorig:Head", shared_mat)

    # Sculpted Nigerian Buba Peplum Flare at waist (Z = 0.94) + Flowing Ankara Wrapper Skirt (Z = 0.36..0.96)
    bpy.ops.mesh.primitive_cone_add(vertices=18, radius1=0.21, radius2=0.15, depth=0.16, location=(0, 0.01, 0.94))
    peplum = bpy.context.active_object
    peplum.scale = (1.04, 0.82, 1.0)
    bake_solid_part(peplum, top_rgb, arm, "mixamorig:Spine", shared_mat)

    bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=0.23, radius2=0.16, depth=0.60, location=(0, 0.01, 0.65))
    skirt = bpy.context.active_object
    skirt.scale = (1.05, 0.84, 1.0)
    bake_solid_part(skirt, skirt_rgb, arm, "mixamorig:Hips", shared_mat)

    join_and_export_single_skinned_npc(ch, arm, filename)


if __name__ == "__main__":
    # 1. Lagos Gentleman (Bearded, Afro Fade, Emerald Jacket, Dark Jeans, White Sneakers)
    build_male_variant(
        "npc_lagos_man.glb",
        skin_rgb=(0.27, 0.16, 0.10),
        top_rgb=(0.06, 0.46, 0.30),
        bot_rgb=(0.10, 0.15, 0.24),
        shoe_rgb=(0.92, 0.92, 0.94),
        keep_beard=True,
        headwear="afro"
    )
    # 2. Yoruba Chief / Elder (Royal Gold Fila Cap + Royal Indigo Agbada Drape + Cream Sokoto Trousers)
    build_male_variant(
        "npc_yoruba_chief.glb",
        skin_rgb=(0.20, 0.11, 0.07),
        top_rgb=(0.14, 0.25, 0.62),
        bot_rgb=(0.88, 0.84, 0.74),
        shoe_rgb=(0.28, 0.15, 0.08),
        keep_beard=True,
        headwear="fila",
        garment="agbada",
        garment_rgb=(0.94, 0.74, 0.14)
    )
    # 3. Lagos LASTMA / Traffic Officer (Clean-shaven, Black Beret, Bright Ochre-Yellow Shirt, Dark Slacks)
    build_male_variant(
        "npc_lastma_officer.glb",
        skin_rgb=(0.33, 0.20, 0.12),
        top_rgb=(0.94, 0.68, 0.08),
        bot_rgb=(0.09, 0.10, 0.13),
        shoe_rgb=(0.08, 0.08, 0.09),
        keep_beard=False,
        headwear="beret"
    )
    # 4. Abuja / PH Streetwear Youth (Clean-shaven, Crimson Snapback Cap, Coral Top, Khaki Chinos)
    build_male_variant(
        "npc_abuja_youth.glb",
        skin_rgb=(0.39, 0.24, 0.15),
        top_rgb=(0.82, 0.18, 0.24),
        bot_rgb=(0.70, 0.60, 0.45),
        shoe_rgb=(0.14, 0.15, 0.18),
        keep_beard=False,
        headwear="snapback"
    )
    # 5. Northern / Abuja Kaftan Statesman (Embroidered Teal/Gold Zanna Cap + Sky-White Kaftan Tunic)
    build_male_variant(
        "npc_hausa_senator.glb",
        skin_rgb=(0.24, 0.14, 0.09),
        top_rgb=(0.88, 0.93, 0.98),
        bot_rgb=(0.86, 0.91, 0.96),
        shoe_rgb=(0.22, 0.14, 0.09),
        keep_beard=True,
        headwear="zanna",
        garment="kaftan",
        garment_rgb=(0.88, 0.70, 0.18)
    )
    # 6. Elegant Ankara Woman (Royal Gold Pleated Gele + Teal Peplum Blouse + Purple Ankara Skirt)
    build_female_variant(
        "npc_ankara_woman.glb",
        skin_rgb=(0.25, 0.14, 0.09),
        top_rgb=(0.08, 0.52, 0.56),
        skirt_rgb=(0.48, 0.14, 0.58),
        shoe_rgb=(0.20, 0.12, 0.10),
        head_rgb=(0.86, 0.62, 0.10),
        head_style="gele"
    )
    # 7. Vibrant Market Mama / Citizen (Coral Headtie + Marigold Peplum Buba + Emerald Wrapper Skirt)
    build_female_variant(
        "npc_market_mama.glb",
        skin_rgb=(0.33, 0.19, 0.11),
        top_rgb=(0.92, 0.60, 0.10),
        skirt_rgb=(0.08, 0.50, 0.28),
        shoe_rgb=(0.18, 0.12, 0.09),
        head_rgb=(0.86, 0.22, 0.18),
        head_style="wrap"
    )
    # 8. Chic Lekki / VI Lady (Sleek Braided High Bun + Rose-Magenta Peplum Top + Royal Indigo Adire Skirt)
    build_female_variant(
        "npc_lekki_lady.glb",
        skin_rgb=(0.38, 0.23, 0.14),
        top_rgb=(0.84, 0.22, 0.48),
        skirt_rgb=(0.12, 0.24, 0.58),
        shoe_rgb=(0.88, 0.86, 0.84),
        head_rgb=(0.05, 0.04, 0.04),
        head_style="bun"
    )
    # 9. Popular Nigerian Agbero / Motor-Park Conductor (Green/Gold Bucket Hat + Cross-Body Money Pouch + Maroon/Gold Street Vest)
    build_male_variant(
        "npc_agbero.glb",
        skin_rgb=(0.25, 0.15, 0.09),
        top_rgb=(0.68, 0.14, 0.12),
        bot_rgb=(0.15, 0.20, 0.26),
        shoe_rgb=(0.86, 0.64, 0.08),
        keep_beard=True,
        headwear="bucket_hat",
        garment="agbero_pouch",
        garment_rgb=(0.92, 0.68, 0.08)
    )
    print("[BLENDER_NPCS] All 9 single-SkinnedMesh Nigerian Citizen .glb models exported cleanly!")
