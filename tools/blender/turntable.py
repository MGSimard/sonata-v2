"""After Hours · the walnut turntable. Build in millimetres, export in metres."""
from math import cos, pi, sin, tau
from pathlib import Path
import sys

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "assets/after-hours/record-wall"


def link(name, data=None, parent=None):
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    return obj


def finish(name, rgb, roughness, metal=0.):
    mat = bpy.data.materials.new(name)
    mat["finish"] = name
    mat.diffuse_color = (*rgb, 1)
    mat.metallic, mat.roughness = metal, roughness
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metal
    return mat


class Part:
    def __init__(self):
        self.vertices, self.faces = [], []

    def skin(self, rings):
        last = []
        for points in rings:
            start = len(self.vertices)
            self.vertices.extend(points)
            row = list(range(start, len(self.vertices)))
            if not last:
                self.faces.append(row[::-1])
            else:
                for j in range(len(row)):
                    self.faces.append((last[j-1], last[j], row[j], row[j-1]))
            last = row
        self.faces.append(last)

    def shaft(self, a, b, r, n=28, bevel=.32):
        axis = Vector(b) - Vector(a)
        h = axis.length
        axis.normalize()
        x = axis.orthogonal().normalized()
        y = axis.cross(x)
        ring = [x*cos(tau*i/n) + y*sin(tau*i/n) for i in range(n)]
        f = min(bevel, .24*h, .35*r)
        profile = [(0, r-1.2*f), (0, r-.72*f), (.28*f, r-.22*f), (f, r),
                   (h-f, r), (h-.28*f, r-.22*f), (h, r-.72*f), (h, r-1.2*f)]
        self.skin([[Vector(a) + axis*z + d*s for d in ring] for z, s in profile])

    def disc(self, x, y, z, r, h, n=48, bevel=.6):
        self.shaft((x,y,z), (x,y,z+h), r, n, bevel)

    def block(self, x, y, z, w, d, h, r, f=1., angle=0.):
        rings = []
        for height, inset in [(0,1.3*f),(0,.83*f),(.3*f,.28*f),(f,0),
                              (h-f,0),(h-.3*f,.28*f),(h,.83*f),(h,1.3*f)]:
            loop = []
            for i, (sx, sy) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]):
                for j in range(9):
                    a = (i+j/8)*pi/2
                    u = sx*(w/2-r) + (r-inset)*cos(a)
                    v = sy*(d/2-r) + (r-inset)*sin(a)
                    loop.append((x+u*cos(angle)-v*sin(angle), y+u*sin(angle)+v*cos(angle), z+height))
            rings.append(loop)
        self.skin(rings)

    def mesh(self, name, material, root):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([Vector(p)*.001 for p in self.vertices], [], self.faces, shade_flat=False)
        mesh.update()
        mesh.materials.append(material)
        link(name, mesh, root)


def build_player(clay):
    root = link("After Hours | Turntable")
    walnut, ebony, rubber, nickel, brass, vinyl, label, ivory, red = [Part() for _ in range(9)]
    # Stacked plinth with a hairline inlay, resilient feet and a smoked upper plate.
    for x in (-181,181):
        for y in (-134,134):
            rubber.disc(x,y,0,21,9)
            brass.disc(x,y,9,21,2)
            ebony.disc(x,y,11,23,10)
    ebony.block(0,0,20,446,356,10,12)
    walnut.block(0,0,29,452,362,43,13,2.4)
    brass.block(0,0,71.9,449,359,1.15,12,.22)
    ebony.block(0,0,73,447,357,5,11,1.15)
    brass.block(-169,-180.9,51,60,1,10, .4,.13)
    ebony.block(-169,-181.43,51.8,58,.22,8.4,.1,.05)
    for i, h in enumerate((2,4,6,4,2)):
        brass.block(-169+3*(i-2),-181.56,56-h/2,1.4,.22,h,.1,.04)

    # A weighted stepped platter and a twelve-inch record, centre label and spindle.
    x = -47
    for part, z, radius, height in [
        (rubber,78,136,5), (nickel,83,153,3), (ebony,86,154,15),
        (nickel,101,154.4,5), (rubber,106,148,3), (vinyl,109,151,1.9),
        (label,110.9,49.5,.23), (ivory,111.13,25,.1), (label,111.23,23.8,.1),
        (nickel,111.33,3.5,10),
    ]:
        part.disc(x,0,z,radius,height,144 if radius > 25 else 64,1.)
    for i, length in enumerate((28, 21, 12)):
        ivory.block(x,36-i*3,111.15,length,1.25,.12,.24,.035)
    ivory.disc(x,-33,111.15,4,.14)

    # Speed selector, cue button and a pilot light.
    for x, y, r in ((-188,-138,15),(-143,-148,7)):
        rubber.disc(x,y,78,r+2,2)
        nickel.disc(x,y,80,r,8)
        ebony.disc(x,y,88,r-1,1.25)
        brass.block(x,y+r*.48,89.25,1.15,r*.68,.25,.36,.09)
    red.disc(-164,-143,78,2.15,1.2)

    # The arm pivots in a fork. The rear counterweight balances the cartridge on the cue rest.
    for part, z, r, h in [(ebony,78,28,6),(brass,84,24,2),(nickel,86,22,11),
                          (ebony,97,19,21),(brass,118,19,1.25),(ebony,119.25,16,18)]:
        part.disc(156,84,z,r,h)
    for side in (-1,1):
        px = 156+side*15
        ebony.block(px,84,113,7,23,31,3)
        nickel.shaft((px-5,84,132),(px+5,84,132),7)
        brass.shaft((px-6,84,132),(px+6,84,132),3)
    nickel.shaft((156,84,132),(167,157,132),5)
    ebony.shaft((162,124,132),(167,157,132),19,56)
    nickel.shaft((166,150.5,132),(166.4,153,132),19.3,56)
    brass.shaft((162.5,127,132),(162.8,129,132),19.4,56)
    nickel.shaft((156,84,132),(128,-103,127),4.2)
    ebony.shaft((130,-90,127.35),(127,-109,126.8),5.4)
    brass.shaft((129,-97,127.2),(128.5,-100,127.1),5.65)
    ebony.disc(136,-49,78,10,5)
    nickel.disc(136,-49,83,3.1,37)
    ebony.block(136,-49,119,19,9,5,2)
    for side in (-1,1):
        ebony.block(136+side*7,-49,123,3,8,11,1,.5)
    ebony.block(120,-120,123,17,39,7,3,.8,-.41)
    nickel.shaft((126,-116,127),(145,-126,133),1.45)
    nickel.shaft((145,-126,133),(153,-129,133),1.65)
    for x in (112,120):
        nickel.disc(x,-128,130,1.45,.52)
    brass.block(117,-127,113,13,20,10,2,.5,-.41)
    red.block(114,-132,109,11,11,4,1,.46,-.41)
    nickel.shaft((114,-133,109),(111,-137,105),.38,12)
    ebony.disc(193,53,78,10,11)
    nickel.disc(193,53,89,9,3)
    nickel.shaft((193,53,91),(186,24,111),1.85)
    ebony.shaft((186,24,111),(189,11,117),3)

    grey = finish("Clay", (.36,.36,.36), .56) if clay else None
    for part, name, colour, rough, metal in [
        (walnut, "Veneer", (.207,.084,.034), .32, 0),
        (ebony, "Enamel", (.017,.014,.012), .24, .26),
        (rubber, "Rubber", (.006,.005,.004), .68, 0),
        (nickel, "Nickel", (.66,.595,.52), .22, .86),
        (brass, "Champagne", (.76,.41,.135), .26, .81),
        (vinyl, "Vinyl", (.009,.008,.009), .21, 0),
        (label, "Label", (.52,.112,.036), .64, 0),
        (ivory, "Ink", (.91,.75,.47), .61, 0),
        (red, "Vermilion", (.67,.043,.014), .28, .1),
    ]:
        part.mesh(name, grey or finish(name, colour, rough, metal), root)
    return root


def studio(scene):
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 8
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1152, 720
    scene.render.resolution_percentage = 100
    scene.world = bpy.data.worlds.new("Studio")
    scene.world.color = (.12,.116,.11)
    floor = bpy.data.meshes.new("Floor")
    floor.from_pydata([(-3,-3,0), (3,-3,0), (3,3,0), (-3,3,0)], [], [(0,1,2,3)])
    link("Floor", floor).data.materials.append(finish("Floor", (.052,.039,.032), .64))

    def aim(obj, eye):
        obj.location = eye
        obj.rotation_euler = (Vector((0,0,.065)) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler()

    for name, eye, watts, w, h in [("Key", (-.25,-.48,.6), 9,.52,.27),
                                  ("Rim", (.14,.42,.31), 7,.54,.095),
                                  ("Fill", (.6,-.24,.22), 4,.22,.42)]:
        area = bpy.data.lights.new(name, "AREA")
        area.shape = "RECTANGLE"
        area.energy, area.size, area.size_y = watts, w, h
        aim(link(name, area), eye)
    camera = link("Portrait", bpy.data.cameras.new("Portrait"))
    camera.data.lens = 62
    aim(camera, (.62,-.84,.525))
    scene.camera = camera


def build(clay=False):
    WORK.mkdir(parents=True, exist_ok=True)
    stage = "Clay" if clay else "Turntable"
    path = WORK / (stage + ".blend" if bpy.app.background else "Turntable.blend")
    if not bpy.app.background and Path(bpy.data.filepath) != path:
        raise RuntimeError("Open the dedicated Turntable.blend workspace")
    scene = bpy.data.scenes.new("After Hours | " + stage)
    bpy.context.window.scene = scene
    root = build_player(clay)
    studio(scene)
    for obj in [root, *root.children]:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = root
    bpy.context.view_layer.update()
    out = WORK / "Clay.glb" if clay else ROOT / "public/after-hours/turntable.glb"
    out.parent.mkdir(parents=True, exist_ok=True)
    if 'FINISHED' not in bpy.ops.export_scene.gltf(
            filepath=str(out), export_format='GLB', use_active_scene=True, use_selection=True,
            export_yup=True, export_normals=True, export_extras=True, export_cameras=False,
            export_lights=False, check_existing=False):
        raise RuntimeError("Turntable export failed")
    scene.render.filepath = str(WORK / (stage + ".png"))
    if 'FINISHED' not in bpy.ops.wm.save_as_mainfile(filepath=str(path), check_existing=False):
        raise RuntimeError("Work file save failed")
    return str(out)


if __name__ == "__main__":
    build("--clay" in sys.argv)
