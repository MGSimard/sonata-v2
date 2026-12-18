"""Models the Winter Clearing lantern after the concept sheet's close-up tile and keyframe.

blender --background --factory-startup --python-exit-code 1 --python tools/blender/lantern.py

Writes public/winter/lantern.glb, in metres, standing on y = 0, with the meshes Iron, Glass and Snow.
The flame burns at FLAME above the ground: keep LANTERN_FLAME in src/graphics/winter-place.ts the same.
"""
import math
import os

import bmesh
import bpy
from mathutils import Vector, noise

OUT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "winter", "lantern.glb"))
FLAME = .925
bpy.ops.wm.read_factory_settings(use_empty=True)


def add(name, verts, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    return o


def lathe(name, outline, sides, caps=True):
    """Turns [radius, height] points around the upright axis. Six sides give flat panes."""
    verts = [(r * math.cos(k / sides * math.tau), r * math.sin(k / sides * math.tau), z) for r, z in outline for k in range(sides)]
    faces = [[i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k]
             for i in range(len(outline) - 1) for k in range(sides)]
    if caps:
        faces += [list(reversed(range(sides))), [(len(outline) - 1) * sides + k for k in range(sides)]]
    return add(name, verts, faces)


def bar(a, b, wide, deep):
    """A square bar from a to b, one face turned outward."""
    a, b = Vector(a), Vector(b)
    along = (b - a).normalized()
    out = Vector((a.x + b.x, a.y + b.y, 0)).normalized()
    side = along.cross(out).normalized() * wide / 2
    out = side.cross(along).normalized() * deep / 2
    verts = [p + s * side + t * out for p in (a, b) for s, t in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    o = add("bar", verts, [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]])
    return o


def use(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def modify(o, kind, **settings):
    use(o)
    m = o.modifiers.new(kind, kind)
    for key, value in settings.items():
        setattr(m, key, value)
    bpy.ops.object.modifier_apply(modifier=m.name)


def join(name, parts):
    use(parts[0])
    for o in parts:
        o.select_set(True)
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = name
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    o.data.materials.clear()
    o.data.materials.append(bpy.data.materials.new(name))
    return o


corner = lambda k, r, z: (r * math.cos(k / 6 * math.tau), r * math.sin(k / 6 * math.tau), z)

# A slim turned post, swelling into rings under the head.
post = lathe("post", [
    (.030, -.35), (.032, .0), (.060, .01), (.062, .035), (.046, .050), (.040, .075), (.028, .10), (.025, .34), (.021, .575),
    (.033, .588), (.035, .602), (.023, .618), (.024, .648), (.038, .668), (.040, .682), (.032, .692), (.036, .712), (.052, .726),
], 20)
iron = [
    # The stepped tray.
    lathe("tray", [(.046, .722), (.094, .742), (.098, .760), (.122, .768), (.126, .786), (.146, .794), (.146, .810), (.122, .816)], 6),
    lathe("eave", [(.142, 1.092), (.176, 1.100), (.184, 1.110), (.184, 1.122), (.170, 1.130)], 6),
    # A roof that sweeps in, a small cupola and its cap.
    lathe("roof", [(.172, 1.128), (.132, 1.160), (.092, 1.200), (.060, 1.236), (.046, 1.250)], 6),
    lathe("cupola", [(.034, 1.245), (.034, 1.282), (.046, 1.294), (.056, 1.300), (.056, 1.308), (.034, 1.326), (.014, 1.340)], 6),
]
for k in range(6):
    iron.append(bar(corner(k, .119, .806), corner(k, .151, 1.100), .016, .014))
    for (r0, z0), (r1, z1) in zip([(.180, 1.126), (.134, 1.166), (.094, 1.206), (.061, 1.242)], [(.134, 1.166), (.094, 1.206), (.061, 1.242), (.046, 1.254)]):
        iron.append(bar(corner(k, r0, z0), corner(k, r1, z1), .009, .016))
    # Rails along the foot and the head of every pane.
    for r, z, deep in ((.121, .824, .012), (.149, 1.088, .012)):
        iron.append(bar(corner(k, r, z), corner(k + 1, r, z), deep, .010))
for o in iron:
    modify(o, "BEVEL", width=.0022, segments=2, limit_method="ANGLE", angle_limit=math.radians(25))
finial = lathe("finial", [(.010, 1.334), (.011, 1.346), (.018, 1.356), (.018, 1.364), (.008, 1.374), (.012, 1.386), (.011, 1.394), (.004, 1.408), (.001, 1.440)], 12)
iron = join("Iron", [post, *iron, finial])

# Six panes, narrower at the foot. Each has its own 0 to 1 coordinates.
verts, faces = [], []
for k in range(6):
    verts += [corner(k, .118, .818), corner(k + 1, .118, .818), corner(k + 1, .149, 1.094), corner(k, .149, 1.094)]
    faces.append([k * 4, k * 4 + 1, k * 4 + 2, k * 4 + 3])
glass = add("Glass", verts, faces)
uv = glass.data.uv_layers.new(name="UVMap")
for loop in glass.data.loops:
    uv.data[loop.index].uv = ((0, 0), (1, 0), (1, 1), (0, 1))[loop.vertex_index % 4]
glass = join("Glass", [glass])

# Snow on the roof, worn thin toward the ridges and hanging a little over the eave, then on the cupola.
shell = [(.188, 1.120), (.192, 1.130), (.178, 1.142), (.140, 1.178), (.100, 1.217), (.068, 1.250), (.040, 1.262)]
roof = lathe("roof snow", shell + [(.040, 1.240), (.090, 1.196), (.130, 1.156), (.168, 1.124)], 6, False)
cap = lathe("cap snow", [(.055, 1.306), (.054, 1.315), (.036, 1.334), (.013, 1.350), (.012, 1.336), (.032, 1.322)], 12, False)
for o in (roof, cap):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    ring = 6 if o is roof else 12
    last = len(bm.verts) // ring - 1
    bm.verts.ensure_lookup_table()
    for k in range(ring):
        bm.faces.new([bm.verts[i] for i in (last * ring + k, last * ring + (k + 1) % ring, (k + 1) % ring, k)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    modify(o, "REMESH", mode="VOXEL", voxel_size=.0042)
    modify(o, "SMOOTH", factor=.5, iterations=5)
    for v in o.data.vertices:
        p = v.co.copy()
        around = math.atan2(p.y, p.x) / math.tau * 6
        ridge = abs(around - round(around)) if o is roof else 1
        out = math.hypot(p.x, p.y)
        # Thin along the ridges, so the iron shows. Uneven and dripping at the edge.
        v.co.z += noise.noise(p * 26) * .006 + noise.noise(p * 70) * .0025 - .013 * math.exp(-(ridge / .07) ** 2)
        if o is roof and out > .165:
            v.co.z += min(0, noise.noise(p * 34 + Vector((7, 1, 3)))) * .030
    modify(o, "DECIMATE", ratio=.14)
# A small drift where the post goes into the ground.
drift = lathe("drift", [(.030, .070), (.048, .058), (.080, .036), (.125, .014), (.18, -.002), (.25, -.030)], 28, False)
modify(drift, "SUBSURF", levels=1)
for v in drift.data.vertices:
    v.co.z += noise.noise(v.co * 9) * .010 * min(1, math.hypot(v.co.x, v.co.y) / .1)
snow = join("Snow", [roof, cap, drift])
use(snow)
bpy.ops.object.shade_smooth()
use(iron)
bpy.ops.object.shade_smooth_by_angle(angle=math.radians(32))

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_animations=False)
print("LANTERN", {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in (iron, glass, snow)}, os.path.getsize(OUT) // 1024, "KB")
