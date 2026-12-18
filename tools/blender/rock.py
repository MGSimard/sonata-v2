"""Turns a CC0 Poly Haven boulder scan into a snow-capped Winter Clearing rock.

blender --background --factory-startup --python-exit-code 1 --python tools/blender/rock.py -- <letter>

Downloads the scan once into assets/winter-clearing/rocks/source/ (ignored), then writes public/winter/rock-<letter>.glb.
The stone keeps the scan's own maps. The snow is grown from its upward faces as real geometry.
Each rock is 1 unit across and stands on y = 0.
"""
import json
import os
import sys
import urllib.request

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
# Scan, height of its level top, snow depth, how far down the sides it clings (lower is farther), seed.
# Everything above the top is pressed down to it, so each rock ends in a broad, nearly flat table.
ROCKS = {
    "a": ("rock_09", .20, .050, .66, 3),
    "b": ("namaqualand_boulder_04", .21, .046, .60, 11),
    "c": ("namaqualand_boulder_05", .22, .044, .56, 19),
    "d": ("namaqualand_boulder_03", .23, .048, .58, 27),
}
STONE, SNOW = 8000, 7000
letter = sys.argv[sys.argv.index("--") + 1]
scan, top, depth, cling, seed = ROCKS[letter]


def fetch(url, path):
    if os.path.exists(path):
        return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    request = urllib.request.Request(url, headers={"User-Agent": "asset-download/1.0"})
    with urllib.request.urlopen(request, timeout=60) as response, open(path + ".part", "wb") as out:
        out.write(response.read())
    os.replace(path + ".part", path)


folder = os.path.join(ROOT, "assets", "winter-clearing", "rocks", "source", scan)
listing = os.path.join(folder, "files.json")
fetch(f"https://api.polyhaven.com/files/{scan}", listing)
with open(listing) as f:
    gltf = json.load(f)["gltf"]["1k"]["gltf"]
for name, entry in gltf["include"].items():
    fetch(entry["url"], os.path.join(folder, *name.split("/")))
source = os.path.join(folder, scan + ".gltf")
fetch(gltf["url"], source)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]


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


def triangles(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


use(meshes[0])
for o in meshes:
    o.select_set(True)
if len(meshes) > 1:
    bpy.ops.object.join()
stone = bpy.context.view_layer.objects.active
world = stone.matrix_world.copy()
stone.parent = None
stone.data.transform(world)
stone.matrix_world = Matrix()
for o in list(bpy.context.scene.objects):
    if o is not stone:
        bpy.data.objects.remove(o)
points = np.array([v.co for v in stone.data.vertices])
low, high = points.min(0), points.max(0)
scale = 1 / max(high[0] - low[0], high[1] - low[1])
middle = Vector(((low[0] + high[0]) / 2, (low[1] + high[1]) / 2, low[2]))
stone.data.transform(Matrix.Scale(scale, 4) @ Matrix.Translation(-middle))

shift = Vector((seed * 1.9, seed * .7, 0))
for v in stone.data.vertices:
    # The table dips, steps and slopes a little, or it reads as a sawn block.
    flat = Vector((v.co.x, v.co.y, 0))
    broken = noise.noise(flat * 2.1 + shift) * .085 + noise.noise(flat * 5.5 - shift) * .035
    level = top + broken + .05 * v.co.x
    if v.co.z > level:
        v.co.z = level + (v.co.z - level) * .16
stone.data.update()
if stone.data.has_custom_normals:
    with bpy.context.temp_override(object=stone, active_object=stone):
        bpy.ops.mesh.customdata_custom_splitnormals_clear()

# Snow lies where a face looks up and nothing hangs over it. Noise tears its edge.
# The scan's seams are welded first so the crust grows as one piece.
cap = stone.copy()
cap.data = stone.data.copy()
cap.name = "cap"
bpy.context.collection.objects.link(cap)
cap.data.materials.clear()
bm = bmesh.new()
bm.from_mesh(cap.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
bm.to_mesh(cap.data)
bm.free()
modify(cap, "DECIMATE", ratio=min(1, 30000 / triangles(cap)))
# Snow bridges the small hollows, so it follows a softened stone.
bm = bmesh.new()
bm.from_mesh(cap.data)
tree = BVHTree.FromBMesh(bm)
bm.normal_update()
soft = {v: v.normal.copy() for v in bm.verts}
for _ in range(6):
    soft = {v: (n + sum((soft[e.other_vert(v)] for e in v.link_edges), Vector()) / max(1, len(v.link_edges))).normalized() for v, n in soft.items()}
offset = Vector((seed * 3.7, seed * 1.3, seed * 2.1))


def lies(v):
    p = v.co
    torn = noise.fractal(p * 7 + offset, .8, 2.1, 6) * .46 + noise.noise(p * 3.2 - offset) * .42
    open_ = tree.ray_cast(p + Vector((0, 0, .01)), Vector((0, 0, 1)), .5)[0] is None
    return soft[v].z + torn if open_ else -1


amount = {v: lies(v) for v in bm.verts}
bmesh.ops.delete(bm, geom=[f for f in bm.faces if sum(amount[v] for v in f.verts) / len(f.verts) < cling], context="FACES")
# Keep the crust and a few larger scraps caught on ledges.
seen, scraps = set(), []
for start in bm.faces:
    if start in seen:
        continue
    island, queue = [], [start]
    seen.add(start)
    while queue:
        f = queue.pop()
        island.append(f)
        for e in f.edges:
            for g in e.link_faces:
                if g not in seen:
                    seen.add(g)
                    queue.append(g)
    if sum(f.calc_area() for f in island) < .0025:
        scraps += island
bmesh.ops.delete(bm, geom=scraps, context="FACES")
bm.verts.ensure_lookup_table()
# Depth swells quickly from a thin edge to a deep middle, leaning up more than outward.
reach = {v: 0. if v.is_boundary else 9. for v in bm.verts}
for _ in range(40):
    for e in bm.edges:
        a, b = e.verts
        length = e.calc_length()
        reach[a] = min(reach[a], reach[b] + length)
        reach[b] = min(reach[b], reach[a] + length)
lift = {}
for v in bm.verts:
    swell = 1 - np.exp(-reach[v] / .030)
    lump = 1 + .28 * noise.noise(v.co * 4 + offset) + .10 * noise.noise(v.co * 13 - offset) + .06 * noise.noise(v.co * 31 + offset)
    lift[v] = (soft[v] * .55 + Vector((0, 0, .75))) * depth * (.22 + .78 * swell) * lump
under = {v: v.co - soft[v] * .02 for v in bm.verts}
faces = [[v.index for v in f.verts] for f in bm.faces]
bm.verts.index_update()
faces = [[v.index for v in f.verts] for f in bm.faces]
count = len(bm.verts)
borders = [(e.link_loops[0].vert.index, e.link_loops[0].link_loop_next.vert.index) for e in bm.edges if len(e.link_loops) == 1]
verts = [v.co + lift[v] for v in bm.verts] + [under[v] for v in bm.verts]
shell = faces + [[i + count for i in reversed(f)] for f in faces] + [[b, a, a + count, b + count] for a, b in borders]
bm.free()
mesh = bpy.data.meshes.new("Snow")
mesh.from_pydata(verts, [], shell)
snow = bpy.data.objects.new("Snow", mesh)
bpy.context.collection.objects.link(snow)
bpy.data.objects.remove(cap)
modify(snow, "REMESH", mode="VOXEL", voxel_size=.0070)
modify(snow, "SMOOTH", factor=.5, iterations=3)
modify(snow, "DECIMATE", ratio=min(1, SNOW / triangles(snow)))
modify(stone, "DECIMATE", ratio=min(1, STONE / triangles(stone)))
stone.name = stone.data.name = "Stone"
for o in (stone, snow):
    use(o)
    bpy.ops.object.shade_smooth()
snow.data.materials.append(bpy.data.materials.new("Snow"))

out = os.path.join(ROOT, "public", "winter", f"rock-{letter}.glb")
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_image_format="WEBP", export_image_quality=82, export_animations=False)
print("ROCK", letter, scan, "stone", triangles(stone), "snow", triangles(snow), "height", round(max(v.co.z for v in stone.data.vertices), 3), os.path.getsize(out) // 1024, "KB")
