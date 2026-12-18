"""Model snowy spruce sprays and project them onto flat UV targets in Cycles."""
from math import pi, sin, cos
from pathlib import Path
from random import Random
import struct
import sys
import zlib

import bpy
from mathutils import Vector, noise
import numpy as np

OUT = Path(__file__).resolve().parents[2] / "assets/winter-clearing/trees/blender"
SIZE = .12
Z = Vector((0, 0, 1))


def material(name, rgb):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = mat.diffuse_color
    bsdf.inputs["Roughness"].default_value = .89
    return mat


class Geometry:
    def __init__(self):
        self.vertices, self.faces = [], []

    def sweep(self, a, b, radius, height, rings=8):
        axis = (b - a).normalized()
        across = Z.cross(axis).normalized()
        top = axis.cross(across)
        start = len(self.vertices)
        for i, (t, w) in enumerate(((0, .15), (.19, .92), (.43, 1), (.76, .78), (.94, .46), (1, .05))):
            center = a.lerp(b, t)
            for j in range(rings):
                u = 2 * pi * j / rings
                self.vertices.append(center + (across * (radius * cos(u)) + top * (height * sin(u))) * w)
                if i:
                    row = start + (i - 1) * rings
                    p, q = row + j, row + (j+1) % rings
                    self.faces.append((p, q, q+rings, p+rings))
        self.faces += [tuple(range(start+rings-1, start-1, -1)),
                       tuple(range(len(self.vertices)-rings, len(self.vertices)))]

    def needle(self, a, b, width):
        n = len(self.vertices)
        shoulder = a.lerp(b, .28)
        side = Z.cross(b - a).normalized() * width
        self.vertices.extend((a, shoulder + side, b, shoulder - side, shoulder + Z * width))
        for i in range(4):
            self.faces.append((n + (i+1) % 4, n + i, n + 4))

    def finish(self, name, mat, offset, merge=False):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([v * SIZE for v in self.vertices], [], self.faces, shade_flat=False)
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        obj.location = offset
        if merge:
            bpy.ops.object.select_all(action="DESELECT")
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            mesh.remesh_voxel_size = SIZE * .005
            bpy.ops.object.voxel_remesh()
            # A soft common crust over the fork, with shallow changes of plane.
            for v in obj.data.vertices:
                p = v.co / SIZE
                v.co.z += SIZE * (.009*noise.noise(p*11) + .002*noise.noise(p*42))
            obj.data.polygons.foreach_set("use_smooth", np.ones(len(obj.data.polygons), dtype=bool))
        obj.data.materials.append(mat)
        return obj


def sculpt(index, offset, mats):
    rng = Random(f"clearing spray {index}")
    rand = rng.uniform
    bark, tips, dark, snow = [Geometry() for _ in range(4)]
    load = (1, .81, .61, 0)[index]

    def brush(a, b, width):
        bark.sweep(a, b, width, width, 5)
        axis = (b-a).normalized()
        side = Z.cross(axis).normalized()
        for i in range(30):
            t = (i + rng.random()) / 30
            s = a.lerp(b, t)
            theta = i * 2.4 + rand(-.6, .6)
            direction = axis * rand(.48, 1.35) + side * cos(theta) + Z * (.67 * sin(theta))
            end = s + direction * rand(.021, .051) * (1 - .38*t)
            rng.choice((tips, dark, dark)).needle(s, end, rand(.0021, .0049))

    def cap(a, b, w):
        if not load:
            return
        a, b = a + Z*.039, b + Z*.03
        snow.sweep(a, b, w, w*.69, 12)
        side = Z.cross(b-a).normalized()
        for k in range(6):
            t = rand(.12, .76)
            r = w * rand(.31, .69)
            p = a.lerp(b, t) + side * (rand(-.84, .84)*w) + Z * rand(.08, .38)*w
            snow.sweep(p, p + (b-a) * rand(.14, .35) - Z * r * .31, r, r*.86)

    base = Vector((.5, .065, .114))
    tip = Vector((rand(.44, .56), .88, .083))
    brush(base, tip, .015)
    cap(base.lerp(tip, .06), base.lerp(tip, .97), .103 * load)
    for side in (-1, 1):
        for j in range(6):
            t = .03 + j * .128 + rand(0, .05)
            a = base.lerp(tip, t)
            spread = (1 - t) * rand(.27, .36)
            end = a + Vector((side*spread, min(.87-a.y, rand(.2, .38)), rand(-.017, .009)))
            brush(a, end, .009)
            for k in range(10):
                f = .06 + k * .086
                root = a.lerp(end, f)
                d = side * (1 if k % 2 else -.34)
                twig = root + Vector((d*rand(.042, .105), rand(.045, .109), rand(-.019, .022)))
                brush(root, twig, .0042)
                if load and k % 2 and rng.random() < load * .89 and f < .8:
                    cap(root, root.lerp(twig, .82), rand(.019, .038) * load)
            if j < 5 or index == 0:
                cap(a, a.lerp(end, rand(.73, 1)), load * rand(.058, .086)*(1-.39*t))
    return [geo.finish(f"{index}_{mat.name}", mat, offset, geo is snow)
            for geo, mat in zip((bark, tips, dark, snow), mats) if geo.faces]


def target():
    plane = Geometry()
    plane.vertices = [Vector(p) for p in [(0,0,0), (1,0,0), (1,1,0), (0,1,0)]]
    plane.faces = [(0,1,2,3)]
    mat = material("Projection", (.5, .5, .5))
    obj = plane.finish("UV target", mat, (0,0,0))
    uv = obj.data.uv_layers.new()
    for i, p in enumerate(plane.vertices):
        uv.data[i].uv = p.xy
    node = mat.node_tree.nodes.new("ShaderNodeTexImage")
    mat.node_tree.nodes.active = node
    return obj, node


def png(path, data):
    """Write straight RGBA or RGB data without display transforms on linear maps."""
    def chunk(tag, payload):
        return struct.pack(">I", len(payload)) + tag + payload + struct.pack(">I", zlib.crc32(tag+payload))
    h, w, c = data.shape
    raw = b"".join(b"\0" + row.tobytes() for row in np.uint8(np.clip(data[::-1]*255+.5, 0, 255)))
    header = struct.pack(">IIBBBBB", w, h, 8, 6 if c == 4 else 2, 0, 0, 0)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) +
                     chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


def bake(index, source, plane, node, pixels):
    bpy.ops.object.select_all(action="DESELECT")
    plane.location = source[0].location
    for obj in [*source, plane]:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = plane
    n = pixels * 2
    maps = {}
    for kind in ("DIFFUSE", "NORMAL", "AO", "MASK"):
        img = bpy.data.images.new(f"Spray {index} {kind}", n, n, alpha=True, float_buffer=True)
        img.colorspace_settings.name = "Non-Color"
        node.image = img
        bpy.context.scene.cycles.samples = 12 if kind == "AO" else 1
        bake_type = "DIFFUSE" if kind == "MASK" else kind
        bpy.ops.object.bake(type=bake_type, pass_filter={"COLOR"} if bake_type == "DIFFUSE" else set(),
                            use_selected_to_active=True, cage_extrusion=.048, max_ray_distance=.048,
                            normal_space="TANGENT", margin=0 if kind == "MASK" else 32, use_clear=True)
        data = np.empty(n*n*4, dtype=np.float32)
        img.pixels.foreach_get(data)
        maps[kind] = data.reshape(n, n, 4)[:, :, :3]
        node.image = None
        bpy.data.images.remove(img)
    # Missed rays are black in the pure diffuse pass. Supersample coverage
    # independently so transparent samples never darken the edge colours.
    coverage = (maps.pop("MASK").max(axis=2, keepdims=True) > .001).astype(np.float32)
    def down(a):
        return a.reshape(pixels, 2, pixels, 2, -1).mean(axis=(1, 3))
    alpha = down(coverage)
    rgb, normal, ao = [np.where(alpha > 0, down(x * coverage) / np.maximum(alpha, .001), down(x))
                       for x in maps.values()]
    rgba = np.concatenate((np.where(rgb <= .0031308, rgb*12.92, 1.055*np.maximum(rgb,0)**(1/2.4)-.055), alpha), axis=2)
    return {"BC": rgba, "N": normal, "AO": ao, "Alpha": np.repeat(alpha, 3, axis=2)}


def build(single=False):
    OUT.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    for obj in list(scene.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    mats = [material("Twig", (.072,.037,.024)), material("Needle tips", (.039,.083,.072)),
            material("Deep needles", (.009,.025,.024)), material("Powder", (.8,.835,.88))]
    plane, node = target()
    tiles = []
    for i in range(1 if single else 4):
        source = sculpt(i, (i%2 * SIZE*1.2, i//2 * SIZE*1.2, 0), mats)
        maps = bake(i, source, plane, node, 512)
        tiles.append(maps)
        for name, data in maps.items():
            png(OUT / f"Spray-{i}-{name}.png", data)
    if not single:
        for name in tiles[0]:
            data = np.vstack([np.hstack([tiles[i][name], tiles[i+1][name]]) for i in (0,2)])
            png(OUT / f"Spruce-{name}.png", data)
    bpy.data.objects.remove(plane, do_unlink=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / ("Spray.blend" if single else "Spruce-atlas.blend")))


if __name__ == "__main__":
    build("--single" in sys.argv)
