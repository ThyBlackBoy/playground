"""Build the Lagos open-air market asset in Blender and export a batched GLB."""
from pathlib import Path
import math
import random

import bpy

ROOT = Path(__file__).resolve().parents[1]
rng = random.Random(216)
parts = []
material = bpy.data.materials.new('Market painted surfaces')
material.diffuse_color = (0.42, 0.32, 0.21, 1)
material.use_nodes = True
nodes = material.node_tree.nodes
surface = nodes.get('Principled BSDF')
surface.inputs['Roughness'].default_value = 0.82
vertex_color = nodes.new('ShaderNodeVertexColor')
vertex_color.layer_name = 'Color'
material.node_tree.links.new(vertex_color.outputs['Color'], surface.inputs['Base Color'])


def finish(obj, scale, rgb, angle=0):
    obj.scale = scale
    obj.rotation_euler.z = angle
    obj.data.materials.append(material)
    layer = obj.data.color_attributes.new(name='Color', type='BYTE_COLOR', domain='CORNER')
    obj.data.color_attributes.active_color = layer
    for corner in layer.data:
        corner.color_srgb = (*rgb, 1)
    parts.append(obj)
    return obj


def box(name, pos, size, color, angle=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=pos)
    obj = bpy.context.object
    obj.name = name
    return finish(obj, size, color, angle)


def round_part(name, pos, scale, rgb, angle=0, subdivisions=1):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdivisions, radius=1, location=pos)
    obj = bpy.context.object
    obj.name = name
    return finish(obj, scale, rgb, angle)


def cylinder(name, pos, radius, height, rgb, vertices=12):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=height, location=pos)
    obj = bpy.context.object
    obj.name = name
    return finish(obj, (1, 1, 1), rgb)


def canopy(x, base, index):
    # Uneven stitched tarpaulin strips, hanging over the shopper side.
    row_depths = (-1.23, -0.87, 0, 0.78, 1.19)
    heights = (2.24, 2.49, 2.60, 2.72, 2.52)
    for strip in range(12):
        vertices = []
        for depth, height in zip(row_depths, heights):
            for column in (strip, strip + 1):
                sag = 0.042 * math.sin(math.pi * column / 12)
                crease = 0.012 * math.sin(column * 2.16 + index)
                vertices.append((x + (column - 6) * 0.30, depth, height - sag + crease))
        faces = [(2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2) for j in range(4)]
        mesh = bpy.data.meshes.new('Stitched canopy strip')
        mesh.from_pydata(vertices, [], faces)
        mesh.update()
        obj = bpy.data.objects.new('Awning', mesh)
        bpy.context.collection.objects.link(obj)
        shade = (0.75 if strip in (0, 11) else 0.94 + 0.06 * (strip % 2))
        finish(obj, (1, 1, 1), tuple(v * shade for v in base))


def stall(index, x, tarp):
    timber = (0.42, 0.27, 0.16)
    brace = (0.22, 0.22, 0.19)
    for dx in (-1.55, 1.55):
        for y in (-0.56, 0.65):
            box('Uneven timber leg', (x + dx, y, 0.44), (0.105, 0.11, 0.88), timber)
        for y, height in [(-0.96, 2.48), (0.96, 2.71)]:
            cylinder('Painted steel awning post', (x + dx, y, height / 2), 0.035, height, brace, 8)
        box('Under-counter support', (x + dx, 0.05, 0.38), (0.1, 1.38, 0.10), timber)
    for j in range(7):
        shade = rng.uniform(0.87, 1.12)
        box('Counter plank', (x, (j - 3) * 0.193, 0.88 + rng.uniform(-0.009, 0.009)),
            (3.21, 0.188, 0.078), tuple(v * shade for v in timber))
    canopy(x, tarp, index)

    groups = [
        ((0.78, 0.18, 0.08), (0.47, 0.62, 0.20), (0.64, 0.33, 0.09)),
        ((0.81, 0.67, 0.18), (0.52, 0.62, 0.16), (0.32, 0.41, 0.10)),
        ((0.36, 0.22, 0.11), (0.53, 0.37, 0.22), (0.68, 0.48, 0.28)),
    ]
    for basket_index in range(3):
        bx = x + (basket_index - 1) * 0.95
        if index == 3:
            for roll in range(4):
                base = (0.18 + roll * 0.12, 0.35, 0.59 - basket_index * 0.1)
                cloth = cylinder('Wax-print fabric bolt', (bx + roll * 0.16 - 0.24, 0.02, 1.02),
                                 0.082, 0.53, base, 12)
                cloth.rotation_euler.x = math.pi / 2
                for offset in (-0.16, 0.0, 0.16):
                    band = cylinder('Fabric pattern band', (cloth.location.x, offset, 1.02),
                                    0.084, 0.035, tarp, 12)
                    band.rotation_euler.x = math.pi / 2
            continue
        weave = (0.57, 0.39, 0.21)
        cylinder('Woven produce tray', (bx, 0, 0.975), 0.355, 0.14, weave)
        for stripe in range(3):
            cylinder('Basket weave band', (bx, 0, 0.94 + 0.034 * stripe), 0.36, 0.014,
                     (0.34 + 0.06 * stripe, 0.24 + 0.04 * stripe, 0.14))
        for i in range(13):
            angle = i * 2.39996
            radius = 0.29 * math.sqrt(i / 13)
            color = rng.choice(groups[index])
            produce_scale = [(0.075, 0.072, 0.065), (0.145, 0.048, 0.051),
                             (0.119, 0.068, 0.059)][index]
            round_part('Individual produce', (bx + math.cos(angle) * radius, math.sin(angle) * radius,
                       1.065 + (0.29 - radius) * 0.29), produce_scale, color, rng.uniform(-math.pi, math.pi), 2 if i < 4 else 1)
    for j in range(2):
        sx = x + 1.21 + j * 0.35
        pos = (sx, -0.91, 0.32)
        round_part('Filled woven grain sack', pos, (0.24, 0.28, 0.35), (0.76, 0.71, 0.55), subdivisions=2)
        cylinder('Tied sack neck', (sx, -0.91, 0.65), 0.077, 0.09, (0.68, 0.64, 0.5), 8)


bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
for idx, tarp in enumerate(((0.29, 0.47, 0.39), (0.73, 0.51, 0.19), (0.29, 0.44, 0.58), (0.60, 0.25, 0.21))):
    stall(idx, (idx - 1.5) * 4.4, tarp)

bpy.ops.object.select_all(action='DESELECT')
for part in parts:
    part.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
market = bpy.context.object
market.name = 'Lagos market row'
market.data.calc_loop_triangles()
assert len(market.data.loop_triangles) <= 12000, 'Market exceeds triangle budget'
bpy.ops.export_scene.gltf(
    filepath=str(ROOT / 'dist/assets/models/blender/lagos_market.glb'),
    export_format='GLB', use_selection=True,
)
print(f'Market triangles: {len(market.data.loop_triangles)}')
