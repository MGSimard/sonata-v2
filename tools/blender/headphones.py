"""After Hours · a pair of headphones on an LP sleeve. Dimensions in mm until linked."""
import json
from math import asin, atan2, copysign, cos, hypot, pi, radians, sin, tau
from pathlib import Path
import sys

import bpy
from mathutils import Vector
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "assets/after-hours/headphones"
PLAN = json.loads((ROOT / "src/graphics/headphones.json").read_text())
SIDE = PLAN["side"] * 1000
THICK = PLAN["thickness"] * 1000
ANGLE = radians(PLAN["angle"])
CENTRE = Vector((PLAN["sleeveX"], -PLAN["sleeveZ"], 0))
CUP = 50.5


def link(name, data=None, parent=None):
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    return obj


class Part:
    def __init__(self):
        self.points, self.faces = [], []

    def row(self, points):
        a = len(self.points)
        self.points.extend(points)
        return list(range(a, len(self.points)))

    def join(self, rows, loop=False):
        for a, b in zip(rows, rows[1:] + (rows[:1] if loop else [])):
            for i in range(len(a)):
                self.faces.append((a[i-1], a[i], b[i], b[i-1]))
        if not loop:
            self.faces.extend([rows[0][::-1], rows[-1]])

    def turn(self, side, profile, *, loop=False, soft=False, n=88):
        """Revolve the shells from the ear outward. Gather the pad leather at the seam."""
        rows = []
        for x, r in profile:
            pts = []
            for i in range(n):
                a = tau*i/n
                crease = 0.
                if soft:
                    u = a + .009*sin(7*a) + .005*sin(16*a + .17*x)
                    crease = (.19*sin(38*u) + .18*cos(53*u + .19*x) + .12*cos(17*u)) * min(1, abs(x-39)*.09)
                rad = r + crease
                pts.append((side*x, rad*cos(a), CUP + side*rad*sin(a)))
            rows.append(self.row(pts))
        self.join(rows, loop)

    def sweep(self, path, width, depth, *, axis=(0,0,1), shape=1., n=12):
        """Elliptical or rounded rectangular sections along a bent rail or strip."""
        path = list(map(Vector, path))
        rows = []

        def rounded(x):
            return copysign(abs(x)**shape, x)

        for i, p in enumerate(path):
            t = (path[min(i+1,len(path)-1)] - path[max(0,i-1)]).normalized()
            across = t.cross(Vector(axis)).normalized()
            up = across.cross(t).normalized()
            rows.append(self.row([p + up * (width * rounded(cos(tau*j/n))) +
                                  across * (depth * rounded(sin(tau*j/n))) for j in range(n)]))
        self.join(rows)

    def box(self, x, y, z, w, d, h):
        self.join([self.row([(x+sx*w/2, y+sy*d/2, z+sz*h/2)
                            for sx, sy in ((-1,-1),(1,-1),(1,1),(-1,1))]) for sz in (-1,1)])

    def finish(self, parent, name, material, *, paper=False, pitch=0.):
        mesh = bpy.data.meshes.new(name)
        # Tip the entire headset about the cup centres. Only the soft pads flatten at contact.
        c, s = cos(pitch), sin(pitch)
        points = [(x, y*c - (z-CUP)*s, max(0., CUP + y*s + (z-CUP)*c)) for x, y, z in self.points]
        mesh.from_pydata([Vector(p)*.001 for p in points], [], self.faces, shade_flat=paper)
        mesh.update()
        if paper:
            uv = mesh.uv_layers.new(name="Print")
            for i, loop in enumerate(mesh.loops):
                x, y, _ = self.points[loop.vertex_index]
                uv.data[i].uv = (.5 + y/SIDE, .5 - x/SIDE)
        else:
            if material.get("finish") == "walnut":
                uv = mesh.uv_layers.new(name="Figure")
                for i, loop in enumerate(mesh.loops):
                    x, y, z = self.points[loop.vertex_index]
                    uv.data[i].uv = (.5 + y/104, .5 + (z-CUP)/104)
            for face in mesh.polygons:
                if len(face.vertices) > 4:
                    face.use_smooth = False
        obj = link(name, mesh, parent)
        obj.data.materials.append(material)
        return obj


def jacket(m):
    root = link("Night Pieces")
    root.location = CENTRE
    root.rotation_euler.z = ANGLE
    # Two printed boards enclose a darker pocket with a narrow paper lip at the open end.
    boards = Part()
    boards.box(0, 0, .58, SIDE, SIDE, 1.16)
    boards.box(0, 0, THICK-.72, SIDE, SIDE, .82)
    boards.box(0, -SIDE/2+1, THICK/2, SIDE-1, 2, THICK-.5)
    boards.finish(root, "Folded ivory board", m["paper"], paper=True)
    insert = Part()
    insert.box(0, -1, THICK/2, SIDE-1, SIDE-2.6, THICK-2.1)
    insert.finish(root, "Inner pocket", m["cloth"], paper=True)
    front = Part()
    front.box(0, 0, THICK-.155, SIDE, SIDE, .31)
    front.finish(root, "Printed face", m["cover"], paper=True)
    return root


def cups(m, root, pitch):
    leather, piping, cloth = Part(), Part(), Part()
    shell, accent, wood, grille, forks = Part(), Part(), Part(), Part(), Part()
    for side in (-1, 1):
        leather.turn(side, [(32,26.4),(41,25.8),(49,26.4),(52,28),(54,32),(54,44),
                            (52.7,47.4),(49,49.4),(45,50.1),(40,50.5),(36,50.3),
                            (32,49.6),(29,48.1),(27,45.6),(26,42),(25.7,38),(26,34),
                            (27.2,30.3),(29,28)], loop=True, soft=True, n=192)
        piping.turn(side, [(48,49.5),(48.2,50),(48.8,50.2),(49.3,49.9),(49.5,49.3),
                           (49.2,48.9),(48.2,49)], loop=True)
        cloth.turn(side, [(50,5),(50,24),(49.9,29),(51,32),(54,32),(54,5)])
        shell.turn(side, [(52,26),(52,43),(52.7,46.6),(53.5,47.3),(55.7,47.3),(56.5,46.6),
                          (56.7,45),(58,45),(59,46.1),(61,46.7),(67,46.7),(70,46.4),
                          (73.5,45.2),(77,42.7),(79,40),(80,36.2),(80,14)])
        accent.turn(side, [(56.7,44.5),(56.7,46.1),(57.2,46.5),(57.9,46.5),(58.3,46.1),
                           (58.3,44.5)], loop=True)
        wood.turn(side, [(77,27),(77,40.8),(77.8,41.5),(79.5,41.2),(83.5,38.8),(86,35.8),
                         (87.7,32.5),(88,29),(87.3,27),(86,25),(86,18)])
        accent.turn(side, [(86.6,26.4),(87.4,28.5),(88,28.2),(88.5,27.5),(88.5,26.8),
                           (88,26.2),(87,26)], loop=True)
        grille.turn(side, [(85.8,9),(86,25.5),(87,26.5),(87.8,26.6),(88.3,25),(88.5,21),(89,11),(89,4)])
        # Concentric ribs protect the acoustic fabric and catch the shade at grazing angles.
        for r in (12, 15, 18, 21, 24):
            x = 89.5 - .044*r
            shell.turn(side, [(x-.55,r-.33),(x-.55,r+.33),(x+.22,r+.32),
                              (x+.4,r),(x+.22,r-.32)], loop=True)
        accent.turn(side, [(88,4),(88,9.4),(89,9.4),(89.7,8.9),(90,7.8),(90,3)])
        shell.turn(side, [(89.8,3),(89.8,7.6),(90.2,7.35),(90.5,6.5),(90.6,2)])
        # The fork turns on two capped pivots above and below the cup.
        arc = [(side*(66.8 + 3.2*cos(a)), -54*cos(a), CUP + 46.6*sin(a))
               for a in (-pi/2 + pi*i/48 for i in range(49))]
        forks.sweep(arc, 3.45, 1.8, axis=(1,0,0), shape=.44, n=16)
        for end in (-1, 1):
            def pivot(h):
                return (side*66.8, 0, CUP+end*h)
            shell.sweep([pivot(45.6),pivot(48.6)], 4.8, 4.8, axis=(1,0,0), n=36)
            accent.sweep([pivot(48.5),pivot(49.7)], 3.4, 3.4, axis=(1,0,0), n=36)
            shell.sweep([pivot(49.68),pivot(49.83)], 1.93, .4, axis=(1,0,0), shape=.3)
    for part, name, key in [(leather,"Gathered ear pads","leather"), (piping,"Rolled seams","piping"),
                            (cloth,"Acoustic cloth","cloth"), (shell,"Ebonite housings","ebonite"),
                            (wood,"Walnut cups","walnut"), (grille,"Woven grilles","cloth"),
                            (accent,"Machined rings and pivots","gold"), (forks,"Swing forks","alloy")]:
        part.finish(root, name, m[key], pitch=pitch)


def band(m, root):
    inserts, links, buckles, pads, edge, seams = [Part() for _ in range(6)]
    # The arch, collars, slides and yokes share one plane. At both ends the tangent
    # of the arch runs parallel to the two rails, which sit 70 mm from the centre.
    def arc(t, offset=0., height=0.):
        a = t*pi/2
        return ((73+offset)*sin(a), -82-(69+offset)*cos(a), CUP+height)

    def path(offset=0., height=0.):
        return [arc(i/56, offset, height) for i in range(-56,57)]

    pads.sweep(path(), 17.8, 4., shape=.48, n=24)
    pads.sweep(path(-6), 15.8, 4.8, shape=.65, n=24)
    for side in (-1, 1):
        edge.sweep(path(1.6, side*16.9), .76, .76, n=8)
        for i in range(-33,33):
            seams.sweep([arc((i+q)/33, off, side*13.6) for q, off in ((.1,3.48),(.44,3.86),(.78,3.48))],
                        .26, .23, n=6)
        def slide(start, end, h=0.):
            return [(70*side, -y, CUP+h) for y in (start, end)]
        for h in (-5,5):
            links.sweep(slide(56, 82, h), 1.55, 1.55)
        inserts.sweep(slide(52,61), 9.1, 4.2, shape=.48)
        inserts.sweep(slide(76,89), 18.3, 8.4, shape=.36,n=20)
        buckles.sweep(slide(80,81.5), 18.52, 8.6, shape=.36,n=20)

    # The first point on the padded crown to meet the paper sets the resting angle.
    pitch = min(asin(CUP / hypot(y, CUP-z)) - atan2(CUP-z, -y) for x,y,z in pads.points)
    pads.finish(root, "Padded headband", m["leather"], pitch=pitch)
    edge.finish(root, "Corded edge", m["piping"], pitch=pitch)
    seams.finish(root, "Saddle thread", m["thread"], pitch=pitch)
    links.finish(root, "Telescoping rails", m["alloy"], pitch=pitch)
    buckles.finish(root, "Brass collars", m["gold"], pitch=pitch)
    inserts.finish(root, "Slider blocks", m["ebonite"], pitch=pitch)
    return pitch


def headphones(m):
    root = link("Listening headphones")
    f, r = PLAN["forward"], PLAN["right"]
    root.location = CENTRE + Vector((f*cos(ANGLE)-r*sin(ANGLE), f*sin(ANGLE)+r*cos(ANGLE), THICK*.001))
    root.rotation_euler.z = ANGLE + radians(PLAN["turn"])
    pitch = band(m, root)
    cups(m, root, pitch)
    return root


def material(name, rgb, roughness=.5, metal=0.):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.metallic, mat.roughness = metal, roughness
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metal
    return mat


def veneer():
    """A small bookmatched pair of figured walnut faces cut from the same sheet."""
    n = 512
    rng = np.random.default_rng(49)
    y, x = (np.indices((n, n), dtype=np.float32) + .5) / n
    fibre = x + .16*y + .021*np.sin(11*y+4*x) + .008*np.sin(23*y+12*x)
    pores = rng.normal(0, .034, (n,n))
    rings = tau*(fibre*29 + .21*np.sin(fibre*36) + .06*np.sin(fibre*157))
    tone = 1. + .145*np.sin(fibre*39) + .084*np.cos(rings) + .068*np.cos(rings*3) + pores
    rgba = np.ones((n,n,4), dtype=np.float32)
    rgba[:,:,:3] = tone[:,:,None] * np.array([.358,.189,.113])
    image = bpy.data.images.new("Walnut veneer", n, n, alpha=False)
    image.pixels.foreach_set(rgba.ravel())
    image.update()
    return image


def finishes():
    m = {
        "paper": material("Oat board", (.68,.55,.366), .72),
        "cover": material("Night Pieces", (.7,.59,.4), .56),
        "leather": material("Black nappa", (.014,.011,.010), .435),
        "piping": material("Burnished edges", (.026,.014,.010), .34),
        "thread": material("Flax thread", (.22,.106,.05), .61),
        "ebonite": material("Ebony lacquer", (.008,.006,.005), .275),
        "cloth": material("Acoustic weave", (.006,.004,.0035), .73),
        "gold": material("Antique gold", (.67,.34,.106), .28, .92),
        "alloy": material("Gunmetal", (.115,.094,.076), .31, .84),
        "walnut": material("Smoked walnut", (.14,.045,.019), .34),
    }
    for key, mat in m.items():
        mat["finish"] = key
    for key, image in [("cover", bpy.data.images.load(str(WORK / "Night-Pieces.png"))),
                       ("walnut", veneer())]:
        image.pack()
        tree = m[key].node_tree
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = image
        node.location = (-640, 200)
        shader = tree.nodes.get("Principled BSDF")
        tree.links.new(node.outputs["Color"], shader.inputs["Base Color"])
    return m


def studio(scene):
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1440, 928
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.world = bpy.data.worlds.new("Studio")
    scene.world.color = (.11, .10, .095)
    scene.view_settings.view_transform = "AgX"
    floor = bpy.data.meshes.new("Sweep")
    floor.from_pydata([(-8,-8,0), (8,-8,0), (8,8,0), (-8,8,0)], [], [(0,1,2,3)])
    link("Sweep", floor).data.materials.append(material("Espresso", (.044,.031,.023), .69))

    def aim(obj, eye):
        obj.location = CENTRE + Vector(eye)
        obj.rotation_euler = (Vector((0,0,.023)) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler()

    for name, eye, watts, width, height, tint in (
        ("Shade", (.12,-.43,.54), 7.4, .21,.35, (1.,.79,.57)),
        ("Window", (.35,.37,.44), 4.6, .37,.46, (.70,.83,1.)),
        ("Strip", (-.35,.09,.38), 6.2, .37,.075, (1.,.74,.51)),
    ):
        light = bpy.data.lights.new(name, "AREA")
        light.shape = "RECTANGLE"
        light.energy, light.size, light.size_y, light.color = watts, width, height, tint
        aim(link(name, light), eye)
    camera = link("Portrait", bpy.data.cameras.new("Portrait"))
    camera.data.lens = 72
    aim(camera, (.835,-.057,.541))
    scene.camera = camera


def build(clay=False):
    WORK.mkdir(parents=True, exist_ok=True)
    stage = "Clay" if clay else "Night Pieces"
    path = WORK / (f"Headphones-{stage}.blend" if bpy.app.background else "Headphones.blend")
    if not bpy.app.background and Path(bpy.data.filepath) != path:
        raise RuntimeError("Open the dedicated Headphones.blend workspace")
    scene = bpy.data.scenes.new("After Hours | " + stage)
    bpy.context.window.scene = scene
    if clay:
        porcelain = material("Porcelain", (.37,.36,.34))
        m = dict.fromkeys("paper cover leather piping cloth ebonite walnut gold alloy thread".split(), porcelain)
    else:
        m = finishes()
    roots = [jacket(m), headphones(m)]
    studio(scene)
    scene.render.filepath = str(WORK / (stage + ".png"))
    for root in roots:
        for obj in [root, *root.children]:
            obj.select_set(True)
    bpy.context.view_layer.objects.active = roots[1]
    bpy.context.view_layer.update()
    out = WORK / "Clay.glb" if clay else ROOT / "public/after-hours/headphones.glb"
    out.parent.mkdir(parents=True, exist_ok=True)
    if 'FINISHED' not in bpy.ops.export_scene.gltf(
            filepath=str(out), export_format='GLB', use_active_scene=True, use_selection=True,
            export_yup=True, export_texcoords=True, export_normals=True, export_extras=True,
            export_image_format='WEBP', export_image_quality=90,
            export_cameras=False, export_lights=False, check_existing=False):
        raise RuntimeError("Headphones export failed")
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.region_3d.view_perspective = 'CAMERA'
            view.overlay.show_overlays = False
            view.shading.color_type = 'MATERIAL'
            view.shading.show_cavity = True
    if "FINISHED" not in bpy.ops.wm.save_as_mainfile(filepath=str(path), check_existing=False):
        raise RuntimeError("Work file save failed")
    return str(out)


if __name__ == "__main__":
    build("--clay" in sys.argv)
