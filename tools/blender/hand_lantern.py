"""Models the player's hand lantern: an old tubular oil lantern, 26 cm tall, after the Feuerhand Baby Special.

blender --background --factory-startup --python-exit-code 1 --python tools/blender/hand_lantern.py

Writes public/winter/hand-lantern.glb, in metres, standing on y = 0, with the meshes Metal, Brass and Glass.
The flame burns at FLAME above its foot: keep the last number of HAND_LANTERN in src/graphics/winter-place.ts the same.
"""
import math
import os

import bmesh
import bpy
from mathutils import Matrix, Vector

OUT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "winter", "hand-lantern.glb"))
FLAME = .104
bpy.ops.wm.read_factory_settings(use_empty=True)


def add(name, verts, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    return o


def lathe(name, outline, sides=40, caps=True):
    """Turns [radius, height] points around the upright axis."""
    verts = [(r * math.cos(k / sides * math.tau), r * math.sin(k / sides * math.tau), z) for r, z in outline for k in range(sides)]
    faces = [[i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k]
             for i in range(len(outline) - 1) for k in range(sides)]
    if caps:
        faces += [list(reversed(range(sides))), [(len(outline) - 1) * sides + k for k in range(sides)]]
    return add(name, verts, faces)


def smooth(points, steps=7):
    """A soft line through the points."""
    p = [Vector(v) for v in points]
    p = [2 * p[0] - p[1], *p, 2 * p[-1] - p[-2]]
    line = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        for k in range(steps):
            t = k / steps
            line.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return [*line, p[-2]]


def tube(line, radius, sides=10):
    """A round pipe along a line."""
    verts, faces, side = [], [], None
    for i, at in enumerate(line):
        along = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized()
        side = (side - along * side.dot(along)).normalized() if side else along.orthogonal().normalized()
        up = along.cross(side)
        verts += [at + (side * math.cos(k / sides * math.tau) + up * math.sin(k / sides * math.tau)) * radius for k in range(sides)]
    for i in range(len(line) - 1):
        faces += [[i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k] for k in range(sides)]
    faces += [list(reversed(range(sides))), [(len(line) - 1) * sides + k for k in range(sides)]]
    return add("tube", verts, faces)


def moved(o, matrix):
    o.data.transform(matrix)
    return o


def join(name, parts, angle):
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(o.data)
        bm.free()
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = name
    o.data.materials.clear()
    o.data.materials.append(bpy.data.materials.new(name))
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
    return o


metal = [
    # The oil tank, on a rolled foot.
    lathe("tank", [(.050, 0), (.056, .001), (.058, .004), (.056, .008), (.0535, .010), (.0535, .034), (.0555, .036), (.0555, .039), (.052, .043), (.040, .049), (.026, .053), (.022, .054)]),
    # The plate under the globe.
    lathe("plate", [(.022, .066), (.036, .070), (.038, .073), (.036, .076), (.031, .077), (.029, .075)]),
    # The hood that holds the globe's top, the chimney and its domed cap.
    lathe("hood", [(.030, .160), (.033, .161), (.034, .165), (.031, .169), (.025, .174), (.0235, .180), (.0235, .204), (.026, .206), (.0375, .203), (.0395, .205), (.0385, .209), (.032, .219), (.025, .226), (.0225, .230), (.0225, .243), (.0245, .245), (.0235, .249), (.016, .256), (.006, .260), (.004, .265), (.001, .266)]),
]
for s in (-1, 1):
    # Side tubes carry air from the cap down to the flame.
    metal.append(tube(smooth([(s * .047, 0, .041), (s * .058, 0, .049), (s * .0665, 0, .066), (s * .0685, 0, .100), (s * .0675, 0, .150), (s * .062, 0, .184), (s * .046, 0, .206), (s * .022, 0, .213)]), .0068, 14))
    # Ears for the handle.
    metal.append(moved(lathe("ear", [(.006, -.002), (.0065, 0), (.0065, .004), (.004, .006)], 14), Matrix.Translation((s * .073, 0, .163)) @ Matrix.Rotation(s * math.pi / 2, 4, "Y")))
# Wires that guard the globe: a ring around its belly and two bows crossing in front and behind.
metal.append(tube([Vector((.0445 * math.cos(a), .0445 * math.sin(a), .116)) for a in (k / 40 * math.tau for k in range(41))], .0011, 6))
for turn in (-1, 1):
    for back in (0, math.pi):
        a = [back + math.pi / 2 + turn * t for t in (.75, .45, 0, -.45, -.75)]
        metal.append(tube(smooth([(r * math.cos(k), r * math.sin(k), z) for k, r, z in zip(a, (.036, .043, .0455, .043, .034), (.075, .092, .116, .142, .162))]), .0011, 6))
# The handle has tipped back against its ears.
bail = [Vector((.078 * math.cos(a), 0, .104 * math.sin(a))) for a in (k / 30 * math.pi for k in range(31))]
metal.append(moved(tube(bail, .0016, 8), Matrix.Translation((0, 0, .163)) @ Matrix.Rotation(math.radians(-28), 4, "X")))
metal = join("Metal", metal, 38)

brass = [
    # The burner, with the slit its wick comes through.
    lathe("burner", [(.020, .053), (.021, .060), (.019, .066), (.019, .078), (.016, .083), (.010, .088), (.007, .0905)], 28),
    # The filler cap, and the wheel that turns the wick.
    moved(lathe("filler", [(.011, -.006), (.011, .002), (.0135, .003), (.0135, .009), (.011, .011)], 18), Matrix.Translation((.026, -.028, .050)) @ Matrix.Rotation(.35, 4, "X")),
    tube([Vector((0, -.018, .062)), Vector((0, -.048, .060))], .0013, 8),
    moved(lathe("wheel", [(.0075, -.0015), (.0085, 0), (.0075, .0015)], 16), Matrix.Translation((0, -.048, .060)) @ Matrix.Rotation(math.pi / 2, 4, "X")),
]
brass = join("Brass", brass, 38)
glass = lathe("Glass", [(v.x, v.z) for v in smooth([(.0285, 0, .075), (.034, 0, .088), (.0395, 0, .108), (.0395, 0, .122), (.035, 0, .143), (.0295, 0, .163)], 5)], 40, False)
glass = join("Glass", [glass], 180)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_animations=False, export_texcoords=False, export_materials="NONE")
print("LANTERN", {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in (metal, brass, glass)}, os.path.getsize(OUT) // 1024, "KB")
