"""Rebuild the snow-covered spruce family, including their Cycles atlas."""
from math import cos, sin, tau, radians
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector, Euler, noise
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import spray
from spruce import OUT, PX, UP, link, spine, tree


def powder():
    mat = spray.material("Snow and needles", (.8, .83, .88))
    nodes = mat.node_tree.nodes
    connect = mat.node_tree.links.new
    bsdf = nodes.get("Principled BSDF")
    maps = {}
    for i, suffix in enumerate(("BC", "N", "AO")):
        node = nodes.new("ShaderNodeTexImage")
        node.image = bpy.data.images.load(str(OUT / f"Spruce-{suffix}.png"))
        if suffix != "BC":
            node.image.colorspace_settings.name = "Non-Color"
        node.image.pack()
        node.location = (-960, 300 - i*335)
        maps[suffix] = node
    connect(maps["BC"].outputs["Color"], bsdf.inputs["Base Color"])
    clip = nodes.new("ShaderNodeMath")
    clip.operation = "GREATER_THAN"
    clip.inputs[1].default_value = .36
    clip.location = (-535, 60)
    connect(maps["BC"].outputs["Alpha"], clip.inputs[0])
    connect(clip.outputs[0], bsdf.inputs["Alpha"])
    normal = nodes.new("ShaderNodeNormalMap")
    normal.location = (-535, -140)
    connect(maps["N"].outputs["Color"], normal.inputs["Color"])
    connect(normal.outputs[0], bsdf.inputs["Normal"])
    group = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
    group.interface.new_socket(name="Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    occlusion = nodes.new("ShaderNodeGroup")
    occlusion.node_tree = group
    occlusion.location = (-530, -430)
    connect(maps["AO"].outputs["Color"], occlusion.inputs[0])
    nodes.active = maps["BC"]
    return mat


def crown(layout):
    # Open cone around the whorls. Sample its nearest side, never its base.
    rings = []
    sides = 96
    for y, radius in ((566, 179), (35, 2)):
        for j in range(sides):
            a = tau * j / sides
            rings.append((spine(y, layout) + Vector((cos(a), sin(a), 0))*radius) * PX)
    faces = [(i, (i+1)%sides, (i+1)%sides+sides, i+sides) for i in range(sides)]
    return BVHTree.FromPolygons(rings, faces)


class Snow(spray.Geometry):
    """Fuse overlapping deposits in a whorl to give the lip real thickness."""
    def __init__(self, mat):
        super().__init__()
        self.mat = mat
        self.unit = 0

    def mound(self, path, start, end, radius, height, offset):
        a, b = path(start), path(end)
        # Follow a curved support rather than spanning its full chord.
        mid = path((start+end)*.5)
        lift = UP * offset
        self.sweep(a+lift, mid.lerp(b, .54)+lift*.88, radius, height, 12)
        self.sweep(mid.lerp(a, .51)+lift, b+lift*.36, radius*.85, height*.83, 12)

    def cover(self, path, width, depth, kind, load):
        if kind == "ridge":
            self.unit = max(self.unit, depth / 13)
            if load > .21:
                self.mound(path, -.045, .62, width*(.42+.35*load), depth*(.23+.44*load), depth*.16)
                self.mound(path, .38, .68+.24*load, width*(.31+.35*load), depth*(.21+.34*load), 0)
            elif load > .08:
                # After a partial release, a little snow stays on the upper
                # fork, with a gap between it and the last exposed tip.
                self.mound(path, .21, .49 + load, width*.52, depth*.39, -depth*.22)
                if load > .14:
                    self.mound(path, .71, .91, width*.31, depth*.25, -depth*.14)
        elif kind == "shoot" and load > .27:
            self.mound(path, -.08, .44+.57*load, width*(.67+.54*load),
                       depth*(.52+.4*load), depth*.74)
            if load > .56:
                self.mound(path, .42, .65+.32*load, width*.69, depth*.81, depth*.76)
        elif kind == "twig" and load > .72 and noise.noise(path(.5)*.11) > .12:
            self.mound(path, -.16, .8, width*1.25, depth*1.24, depth*.41)

    def attach(self, name, parent):
        if not self.faces:
            return
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([p * PX for p in self.vertices], [], self.faces)
        mesh.update()
        obj = link(name, mesh, parent)
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        mesh.remesh_voxel_size = max(.65, self.unit*2.15) * PX
        bpy.ops.object.voxel_remesh()
        smooth = obj.modifiers.new("Settled snow", "SMOOTH")
        smooth.factor, smooth.iterations = .78, 3
        bpy.ops.object.modifier_apply(modifier=smooth.name)
        for vert in obj.data.vertices:
            q = vert.co / (PX * self.unit)
            vert.co += PX*self.unit*(2.35*noise.noise_vector(q*.072) + .68*noise.noise_vector(q*.2))
        for face in obj.data.polygons:
            face.use_smooth = True
        obj.data.materials.append(self.mat)
        obj.select_set(False)


class Fans:
    """Conform a folded strip to each branch path, UV base at the socket."""
    def __init__(self, cone, rng, mat, powder_mat):
        self.cone, self.rng, self.mat = cone, rng, mat
        self.snow = Snow(powder_mat)
        self.buds = Random(rng.getrandbits(64))
        self.vertices, self.faces, self.uv = [], [], []

    def strip(self, path, width, depth, roll, tile, height, sections):
        first = len(self.vertices)
        for row in range(sections + 1):
            v = row / sections
            t = (v - .06) / .89
            center = path(t)
            axis = (path(t+.003) - path(t-.003)).normalized()
            right = axis.cross(UP).normalized()
            arch = right.cross(axis)
            for col in range(5):
                u = col / 4
                x = u*2 - 1
                p = center + right * (x * width) + arch * (height + depth * (roll*x - 1.25*x*x))
                self.vertices.append(p * PX)
                self.uv.append(((tile%2 + .002 + u*.996)*.5, (tile//2 + .002 + v*.996)*.5))
                if row and col:
                    k = first + row*5 + col
                    self.faces.append((k-6, k-5, k, k-1))

    def extensions(self, path, width, load):
        # Short fans break out of the plane of the older shoot. Keep bare
        # ends projecting beyond the snow, even on a loaded stem.
        rand = self.buds.uniform
        for j in range(3):
            t0 = .34 + .23*j + rand(-.08,.08)
            base = path(t0)
            axis = (path(t0+.06)-base).normalized()
            side = UP.cross(axis).normalized()
            length = width * rand(1.35,2.65)
            lateral = side * (1 if j%2 else -1) * rand(.36,1.)
            rise = rand(.55,1.48) if j else rand(-1.25,.52)
            tip = (axis*.64 + lateral + UP*(rise-.4*load)).normalized()*length

            def bud(t):
                return base + tip*t + UP*(length*.17*t*t)

            self.strip(bud, width*rand(.57,1.12), width*.41, rand(-1.9,1.9), 3, 0, 3)

    def sweep(self, path, width, depth, roll, kind, load):
        self.snow.cover(path, width, depth, kind, load)
        if kind == "ridge":
            for side in (-1, 1):
                self.strip(path, width*1.84, depth, side*1.4, 3, -depth*.81, 7)
                # The end of the woody curve sits above the hanging skirts.
                # Wrap it with a much shorter fan, tapering with the stem.
                def tip(t):
                    return path(.68 + .35*t) + UP*depth*(.22*t - .28)

                self.strip(tip, width*.89, depth*.51, side*1.27, 3, depth*.21, 4)
        elif kind == "shoot":
            tile = 1 if load > .85 else 2 if load > .49 else 3
            self.strip(path, width*2.45, depth, roll, tile, -depth*.21 if tile != 3 else depth*.24, 5)
            self.strip(path, width*2.6, depth, -roll*2, 3, -depth*.92, 4)
            self.extensions(path, width, load)
        elif self.rng.random() < .74:
            self.strip(path, width*2.35, depth, roll, 3, -.28*depth, 3)

    def attach(self, name, parent):
        self.snow.attach(name.replace("_Clay", "_Snow"), parent)
        name = name.replace("_Clay", "_Sprays")
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces, shade_flat=False)
        mesh.update()
        layer = mesh.uv_layers.new(name="Spray")
        for loop in mesh.loops:
            layer.data[loop.index].uv = self.uv[loop.vertex_index]
        normals = []
        for vertex in mesh.vertices:
            _, direction, _, _ = self.cone.find_nearest(vertex.co)
            normals.append(vertex.normal.lerp(direction, .58).normalized())
        mesh.normals_split_custom_set_from_vertices(normals)
        mesh.materials.append(self.mat)
        link(name, mesh, parent)


def dress(layout, x, mat, bark, snow, amount=1.):
    cone = crown(layout)
    rng = Random("frost/" + layout)
    factory = lambda: Fans(cone, rng, mat, snow)
    root = tree(layout, x, factory, snow=amount)
    if not amount:
        root.name = f"Dry_{layout}"
    for obj in root.children:
        if obj.type == "CURVE":
            obj.data.materials.append(bark)
    # Short juvenile sprays close the exposed gaps at the leader while the
    # narrow tip still breaks the skyline.
    top = factory()
    for j, y in enumerate((46, 49, 51, 54, 57, 60, 67, 71, 73, 78, 81, 83, 87,
                           89, 92, 106, 114, 118, 131, 150, 158, 177, 195)):
        a = j * 2.38 + rng.uniform(-.25, .25)
        start = spine(y, layout)
        reach = min(19, (y-35)*.35)
        delta = Vector((cos(a), sin(a), rng.uniform(-.18,.62))) * reach
        axis = lambda t: start + delta*t - UP*reach*.54*amount*t*t
        tile = rng.choice((0,1,2,3))
        top.strip(axis, reach*.89, reach*.36, .55, tile if amount else 3, 0, 4)
        top.strip(axis, reach, reach*.3, -1.2, 3, -reach*.25, 4)
    top.attach(layout + "_Spire", root)


def build(rebake=True, growth=False):
    OUT.mkdir(parents=True, exist_ok=True)
    if not bpy.app.background and Path(bpy.data.filepath) not in (OUT/"Spruce-clay.blend", OUT/"Spruce.blend"):
        raise RuntimeError("Open the generated spruce workspace first")
    if growth and not bpy.app.background:
        raise RuntimeError("Use a fresh headless session for the dry study")
    if rebake:
        spray.build()
    for obj in list(bpy.context.scene.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.orphans_purge(do_recursive=True)
    mat = powder()
    bark = spray.material("Bark", (.059, .032, .022))
    snow = spray.material("Settled snow", (.8, .835, .88))
    if growth:
        dress("A", -.36, mat, bark, snow, amount=0.)
        dress("A", .36, mat, bark, snow)
    else:
        for i, layout in enumerate("ABCDEFGH"):
            dress(layout, (i-3.5)*.72, mat, bark, snow)
    for area in bpy.context.screen.areas if bpy.context.screen else []:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.overlay.show_overlays = False
            space.shading.type = "MATERIAL"
            view = space.region_3d
            view.view_perspective = "ORTHO"
            view.view_rotation = Euler((radians(80), 0, 0)).to_quaternion()
            view.view_location = (0, 0, .5)
            view.view_distance = 3.5
    bpy.context.view_layer.update()
    name = "Spruce-growth" if growth else "Spruce"
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / f"{name}.blend"), check_existing=False)
    bpy.ops.export_scene.gltf(filepath=str(OUT / f"{name}.glb"), export_format="GLB",
                              export_apply=True, export_yup=True, export_animations=False)


if __name__ == "__main__":
    build("--reuse-atlas" not in sys.argv, "--growth" in sys.argv)
