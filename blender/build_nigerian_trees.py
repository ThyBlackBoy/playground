"""Bake shade trees and coconut palms into three deterministic game LODs."""

import math
from pathlib import Path
from random import Random
import shutil

import bpy
from mathutils import Vector

MODELS = Path(__file__).resolve().parents[1] / "dist/assets/models"
KITS = MODELS / "kits"


class Mesh:
    def __init__(self):
        self.vertices = []
        self.faces = []
        self.colors = []

    def face(self, vertices, color):
        self.faces.append(tuple(vertices))
        self.colors.append(color)

    def append(self, vertices):
        first = len(self.vertices)
        self.vertices.extend(vertices)
        return first

    def tube(self, points, radii, sides, color, rng):
        offset = len(self.vertices)
        for i, (point, radius) in enumerate(zip(points, radii)):
            tangent = (points[min(i + 1, len(points) - 1)] - points[max(0, i - 1)]).normalized()
            normal = tangent.cross(Vector((0, 1, 0))).normalized()
            other = tangent.cross(normal)
            for k in range(sides):
                a = math.tau * k / sides
                ridge = 1 + 0.12 * math.sin(k * 2.72 + i * 0.16)
                self.vertices.append(point + radius * ridge * (normal * math.cos(a) + other * math.sin(a)))
        for k in range(sides):
            tint = rng.uniform(0.68, 1.25)
            bark = tuple(v * tint for v in color)
            for i in range(len(points) - 1):
                a = offset + i * sides + k
                b = offset + i * sides + (k + 1) % sides
                self.face((a, b, b + sides, a + sides), bark)

    def leaf(self, stem, direction, width, color):
        across = direction.cross(Vector((0, 0, 1))).normalized() * width
        middle = stem + direction * 0.49
        tip = stem + direction
        ridge = middle + Vector((0, 0, width * 0.25))
        i = self.append((stem, middle + across, tip, middle - across, ridge))
        for a, b in ((0, 1), (1, 2), (2, 3), (3, 0)):
            shade = 0.83 if a < 2 else 1.13
            self.face((i + a, i + b, i + 4), tuple(v * shade for v in color))

    def object(self, name, roughness, smooth=False):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.update()
        colors = mesh.color_attributes.new(name="Baked color", type="BYTE_COLOR", domain="CORNER")
        mesh.color_attributes.active_color = colors
        mesh.color_attributes.render_color_index = 0
        for polygon, rgb in zip(mesh.polygons, self.colors):
            polygon.use_smooth = smooth
            for loop in polygon.loop_indices:
                colors.data[loop].color = (*rgb, 1.0)
        material = bpy.data.materials.new(name)
        material.use_nodes = True
        shader = material.node_tree.nodes.get("Principled BSDF")
        layer = material.node_tree.nodes.new("ShaderNodeVertexColor")
        layer.layer_name = colors.name
        material.node_tree.links.new(layer.outputs["Color"], shader.inputs["Base Color"])
        shader.inputs["Roughness"].default_value = roughness
        material.use_backface_culling = False
        mesh.materials.append(material)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)


def shade_tree(tier):
    rng = Random(142)
    bark, leaves = Mesh(), Mesh()
    root = Vector((0, 0, -0.04))
    top = Vector((0.19, -0.08, 4.4))
    bark_color = (0.19, 0.115, 0.071)
    bark.tube([root, Vector((0.05, 0, 0.48)), Vector((-0.12, 0.12, 2.1)), top],
              [0.41, 0.29, 0.22, 0.075], 10 - tier * 2, bark_color, rng)
    clusters = []
    for i in range(9):
        angle = i * 2.39996
        radial = Vector((math.cos(angle), math.sin(angle), 0))
        base = Vector((-0.04, 0.02, 2.5 + (i % 4) * 0.39))
        end = radial * rng.uniform(1.95, 3.1) + Vector((0.14, -0.09, rng.uniform(4.2, 5.9)))
        knee = base.lerp(end, 0.57) - Vector((0, 0, 0.32))
        bark.tube([base, knee, end], [0.13, 0.079, 0.022], 7 - tier, bark_color, rng)
        for turn in (-0.54, 0.48):
            fork = end + Vector((math.cos(angle + turn), math.sin(angle + turn), 0.62)) * 0.9
            bark.tube([knee.lerp(end, 0.61), end.lerp(fork, 0.38), fork],
                      [0.055, 0.031, 0.009], 5, bark_color, rng)
            clusters.append(fork)
    clusters.extend([top + Vector((0.3, -0.25, 1.8)), top + Vector((-0.65, 0.52, 1.4))])
    for center in clusters:
        for _ in range((46, 19, 7)[tier]):
            a = rng.uniform(0, math.tau)
            rad = math.sqrt(rng.random()) * 0.92
            point = center + Vector((math.cos(a) * rad, math.sin(a) * rad, rng.uniform(-0.46, 0.45)))
            angle = a + rng.uniform(-0.8, 0.8)
            length = rng.uniform(0.31, 0.53) * (1 + tier * 0.35)
            direction = Vector((math.cos(angle), math.sin(angle), rng.uniform(-0.54, 0.38))) * length
            tint = rng.uniform(0.65, 1.45)
            leaves.leaf(point, direction, length * 0.29, (0.105 * tint, 0.24 * tint, 0.054 * tint))
    bark.object("Mango bark and branches", 0.94, smooth=True)
    leaves.object("Mango leaf clusters", 0.77)


def coconut_palm(tier):
    rng = Random(660)
    trunk, leaves = Mesh(), Mesh()
    rings = (31, 17, 9)[tier]
    points = []
    radii = []
    for ring in range(rings):
        t = ring / (rings - 1)
        points.append(Vector((0.72 * t * t, -0.37 * t * t, t * 7.55 - 0.025)))
        radii.append(0.215 - t * 0.083 + (0.021 if ring % 2 == 0 else 0))
    trunk.tube(points, radii, 10 - tier * 2, (0.24, 0.166, 0.105), rng)
    origin = points[-1]
    for f in range(12):
        a = f * 2.39996
        radial = Vector((math.cos(a), math.sin(a), 0))
        side = Vector((-radial.y, radial.x, 0))
        length = rng.uniform(3.0, 3.9)
        lift = 1.2 - f * 0.11

        def frond(t):
            return origin + length * t * radial + Vector((0, 0, lift * math.sin(math.pi * t) - t * t * 1.52))

        trunk.tube([frond(t * 0.2) for t in range(6)], [0.054, 0.048, 0.04, 0.035, 0.024, 0.008],
                   5, (0.24, 0.32, 0.099), rng)
        count = (18, 10, 5)[tier]
        for k in range(count):
            t = 0.12 + k / count * 0.86
            droop = math.sin(math.pi * t)
            for sign in (-1, 1):
                direction = side * (sign * droop * 0.95) + radial * (0.45 + t * 0.31)
                direction.z = -0.22 - droop * 0.26
                tint = rng.uniform(0.79, 1.24)
                leaves.leaf(frond(t), direction, (0.091 + tier * 0.049) * max(0.36, droop),
                            (0.11 * tint, 0.265 * tint, 0.055 * tint))
    trunk.object("Ringed coconut trunk and frond stems", 0.94, smooth=True)
    leaves.object("Coconut leaflets", 0.70)


for stem, builder in (("tree", shade_tree), ("palm", coconut_palm)):
    for tier in range(3):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        builder(tier)
        path = KITS / "lod" / f"{stem}_lod{tier}.glb"
        result = bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", export_animations=False)
        assert "FINISHED" in result
        if tier == 0:
            shutil.copyfile(path, KITS / f"{stem}.glb")
            if stem == "palm":
                shutil.copyfile(path, MODELS / "blender/naija_palm.glb")
