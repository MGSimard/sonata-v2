"""Spun brass reading lamp and bronze pedestal table for After Hours, in metres."""
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "assets/after-hours/lamp-table"
OUT = ROOT / "public/after-hours/lamp-table.glb"
PLAN = json.loads((ROOT / "src/graphics/lamp-table.json").read_text())
H = PLAN["height"]
R = PLAN["radius"]
FOOT = PLAN["foot"]
BASE = PLAN["base"]
BULB = PLAN["bulbHeight"]
BOTTOM, TOP = BULB - .105, BULB + .129
PLEATS = 48


def link(name, data=None, parent=None):
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    return obj


class Part:
    """Continuous rings for turned metal, cloth and bent wire. A UV cut runs down the back."""

    def __init__(self):
        self.points, self.faces, self.uv = [], [], []

    def ring(self, points, v):
        indices = []
        for i, p in enumerate(points):
            indices.append(len(self.points))
            self.points.append(p)
            self.uv.append((i / len(points), v))
        return indices

    def skin(self, rings, closed=False, caps=True):
        for a, b in zip(rings, rings[1:] + (rings[:1] if closed else [])):
            for i in range(len(a)):
                self.faces.append((a[i-1], a[i], b[i], b[i-1]))
        if not closed and caps:
            self.faces.extend((rings[0][::-1], rings[-1]))

    def turn(self, profile, n=96, closed=False, caps=True, fluted=False):
        rings = []
        for radius, z in profile:
            v = (z - BOTTOM) / (TOP - BOTTOM) if fluted else z
            row = []
            for i in range(n):
                a = math.tau * i / n
                r = radius
                if fluted:
                    # The silk tape gathers the ends of each knife pleat close to the hoops.
                    wave = math.asin(.94 * math.cos(PLEATS * a)) / math.asin(.94)
                    depth = .0037 + .0023 * (1 - v)
                    r += depth * wave * min(1, 21 * max(0, min(v, 1 - v) - .024))
                row.append((r * math.cos(a), r * math.sin(a), z))
            rings.append(self.ring(row, v))
        self.skin(rings, closed, caps)

    def wire(self, path, radius):
        rings = []
        up = Vector((0, 0, 1))
        path = list(map(Vector, path))
        for i, p in enumerate(path):
            along = (path[min(i+1, len(path)-1)] - path[max(0, i-1)]).normalized()
            if abs(along.dot(up)) > .99:
                up = Vector((1, 0, 0))
            across = along.cross(up).normalized()
            up = across.cross(along).normalized()
            rings.append(self.ring([p + radius * (up * math.cos(a) + across * math.sin(a))
                                    for a in (math.tau * j / 10 for j in range(10))], i))
        self.skin(rings)

    def finish(self, parent, name, material, planar=False):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces, shade_flat=False)
        mesh.update()
        layer = mesh.uv_layers.new(name="Grain")
        for face in mesh.polygons:
            if len(face.vertices) > 4:
                face.use_smooth = False
            wraps = min(self.uv[j][0] for j in face.vertices) == 0
            for k in face.loop_indices:
                j = mesh.loops[k].vertex_index
                u, v = self.uv[j]
                if planar:
                    x, y, _ = self.points[j]
                    u, v = .5 + x / (2 * R), .5 + y / (2 * R)
                elif wraps and u > .5:
                    u -= 1
                layer.data[k].uv = (u, v)
        obj = link(name, mesh, parent)
        obj.data.materials.append(material)
        return obj


def table(m):
    root = link("Side table")
    leg = Part()
    leg.turn([(FOOT-.015, 0), (FOOT-.01, 0), (FOOT-.009, .002), (FOOT-.009, .009)])
    leg.turn([(FOOT-.008, .006), (FOOT-.003, .006), (FOOT-.001, .007), (FOOT, .009),
              (FOOT, .015), (FOOT-.002, .05), (.126, .265), (.113, .462), (.111, H-.061),
              (.1115, H-.051), (.114, H-.045), (.120, H-.042), (.138, H-.041), (.138, H-.034)])
    leg.turn([(.131, H-.038), (.151, H-.038), (.159, H-.035), (.16, H-.031), (.16, H-.026)])
    leg.finish(root, "Burnished pedestal", m["bronze"])

    top = Part()
    top.turn([(R-.038, H-.029), (R-.026, H-.029), (R-.021, H-.028), (R-.015, H-.024),
              (R-.003, H-.015), (R-.0008, H-.012), (R, H-.009), (R, H-.006),
              (R-.001, H-.003), (R-.003, H-.001), (R-.006, H), (R-.012, H)], 192)
    top.finish(root, "Walnut tray", m["walnut"], planar=True)
    bead = Part()
    bead.turn([(R-.002, H-.011), (R+.0001, H-.010), (R+.0003, H-.009),
               (R+.0003, H-.007), (R, H-.006), (R-.002, H-.005)], 192, closed=True)
    bead.turn([(R-.014, H-.0008), (R-.014, H+.00032),
               (R-.0164, H+.00032), (R-.0164, H-.0008)], 192, closed=True)
    bead.turn([(FOOT-.002, .012), (FOOT+.0001, .012), (FOOT+.0001, .0135),
               (FOOT-.002, .0135)], 144, closed=True)
    bead.finish(root, "Brass stringing", m["brass"])
    return root


def lamp(m):
    root = link("Reading lamp")
    root.location = (PLAN["lampX"], -PLAN["lampZ"], H)
    pad = Part()
    pad.turn([(BASE-.01, 0), (BASE-.005, 0), (BASE-.005, .005)])
    pad.finish(root, "Felt sole", m["dark"])
    base = Part()
    base.turn([(BASE-.006, .003), (BASE-.002, .003), (BASE-.0006, .004), (BASE, .005),
               (BASE, .0065), (BASE-.001, .0075), (BASE-.002, .008), (BASE-.002, .014),
               (BASE-.0008, .015), (BASE, .0166), (BASE-.0005, .018), (BASE-.002, .0195),
               (BASE-.005, .021), (.063, .0225), (.042, .024), (.030, .026), (.023, .028),
               (.020, .031), (.018, .035), (.017, .038), (.015, .039), (.012, .039)])
    base.turn([(.011, .037), (.014, .038), (.015, .040), (.015, .042),
               (.013, .043), (.012, .044), (.012, .060), (.010, .062), (.008, .062)], 64)
    base.turn([(.0083, .060), (.0083, BOTTOM-.052)], 64)
    base.turn([(.009, BOTTOM-.065), (.011, BOTTOM-.063), (.011, BOTTOM-.056),
               (.013, BOTTOM-.054), (.023, BOTTOM-.053), (.025, BOTTOM-.051),
               (.025, BOTTOM-.049), (.024, BOTTOM-.047), (.017, BOTTOM-.045),
               (.015, BOTTOM-.042), (.015, BOTTOM-.011), (.018, BOTTOM-.009),
               (.021, BOTTOM-.008), (.021, BOTTOM-.004), (.019, BOTTOM-.002),
               (.019, BOTTOM+.03)], 64)
    base.finish(root, "Spun foot and stem", m["brass"])

    # A folded shade over a smooth luminous lining. Both ends are open.
    fabric = Part()
    fabric.turn([(.192 - .082*v + .004*math.sin(math.pi*v), BOTTOM + v*(TOP-BOTTOM))
                 for v in (0, .024, .05, .075, .14, .3, .5, .7, .86, .925, .95, .976, 1)],
                PLEATS * 10, caps=False, fluted=True)
    fabric.finish(root, "Pleated linen", m["shade"])
    lining = Part()
    lining.turn([(.107, TOP-.002), (.126, TOP-.066), (.148, TOP-.123),
                 (.186, BOTTOM+.002)], 144, caps=False)
    lining.finish(root, "Ivory lining", m["liner"])
    tape = Part()
    for r, h, slope in ((.192, BOTTOM, 1), (.110, TOP, -1)):
        profile = [(r-.0068, h+slope*.0048), (r-.0067, h+slope*.0007),
                   (r-.0056, h-slope*.0007), (r+.0008, h-slope*.0007),
                   (r+.0018, h), (r+.0021, h+slope*.0014),
                   (r+.0040 if slope < 0 else r+.0024, h+slope*.0062),
                   (r+.0036 if slope < 0 else r+.0014, h+slope*.007),
                   (r-.001, h+slope*.0065)]
        tape.turn(profile if slope > 0 else profile[::-1], 144, closed=True)
    tape.finish(root, "Silk binding", m["tape"])

    frame = Part()
    for angle in (0, math.pi):
        co, si = math.cos(angle), math.sin(angle)
        frame.wire([(r*co, r*si, z) for r, z in ((.015, BOTTOM+.008), (.031, BOTTOM+.008),
                    (.045, BOTTOM+.016), (.050, BOTTOM+.033), (.050, TOP-.044),
                    (.046, TOP-.030), (.038, TOP-.020), (.025, TOP-.014), (0, TOP-.014))], .0015)
    for angle in (.4, .4+math.tau/3, .4+2*math.tau/3):
        frame.wire([(0, 0, TOP-.008), (.11*math.cos(angle), .11*math.sin(angle), TOP-.004)], .00125)
    frame.turn([(.007, TOP-.017), (.009, TOP-.015), (.009, TOP-.006), (.006, TOP-.004),
                (.006, TOP+.001), (.010, TOP+.003), (.010, TOP+.007), (.009, TOP+.009),
                (.006, TOP+.010), (.005, TOP+.014), (.003, TOP+.015)], 48)
    frame.finish(root, "Harp, spider and finial", m["brass"])
    globe = Part()
    globe.turn([(.013, BOTTOM+.029), (.014, BULB-.058), (.017, BULB-.041),
                (.022, BULB-.032), (.028, BULB-.020), (.032, BULB-.010),
                (.033, BULB), (.032, BULB+.009), (.028, BULB+.018),
                (.021, BULB+.025), (.014, BULB+.030), (.006, BULB+.032), (.002, BULB+.0325)], 64)
    globe.finish(root, "Opal bulb", m["bulb"])
    return root


def material(name, rgb, roughness=.5, metal=0.):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.metallic, mat.roughness = metal, roughness
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = mat.diffuse_color
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metal
    return mat


def map_image(mat, socket, name, values):
    h, w = values.shape[:2]
    image = bpy.data.images.new(name, w, h, alpha=False)
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[:, :, :3] = np.clip(values, 0, 1)
    image.pixels.foreach_set(rgba.ravel())
    image.update()
    image.pack()
    tree = mat.node_tree
    node = tree.nodes.new("ShaderNodeTexImage")
    node.image = image
    node.location = (-680, 120)
    shader = tree.nodes.get("Principled BSDF")
    tree.links.new(node.outputs["Color"], shader.inputs[socket])


def walnut():
    """Cut cathedral grain through a slightly wandering trunk, with dark spring pores."""
    size = 1024
    rng = np.random.default_rng(1206)
    y, x = (np.indices((size, size), dtype=np.float32) + .5) / size
    along, across = .95*x + .31*y, .95*y - .31*x

    def grain(a, b):
        grid = rng.standard_normal((b, a), dtype=np.float32)
        u, v = along*a, across*b
        i, j = np.floor(u).astype(int), np.floor(v).astype(int)
        u, v = u-i, v-j
        u, v = u*u*(3-2*u), v*v*(3-2*v)
        return ((1-u)*grid[j%b, i%a] + u*grid[j%b, (i+1)%a])*(1-v) + (
            (1-u)*grid[(j+1)%b, i%a] + u*grid[(j+1)%b, (i+1)%a])*v

    offset = across - .39 + .023*np.sin(along*4.6) + .006*grain(4, 5) + .0015*grain(15, 13)
    depth = .14 + .092*along + .033*np.sin(5*along + .6) + .003*grain(8, 6)
    rings = np.hypot(offset, depth)*77 + .24*grain(3, 10) + .08*grain(17, 38)
    band = (.5 + .5*np.sin(math.tau*rings))**3
    vessel = np.maximum(0, grain(95, 492))
    value = (1 + .073*grain(3, 17) + .043*grain(12, 97) + .034*grain(24, 423)
             - .124*band - .075*vessel + .022*grain(400, 781))
    return value[:, :, None] * np.array([.353, .244, .175])


def linen():
    """Backlit flax, registered to the 48 folds and woven across the slant of the shade."""
    rng = np.random.default_rng(345)
    h, w = 512, 2048
    y, x = np.indices((h, w), dtype=np.float32) + .5
    u, v = x/w, y/h
    phase = math.tau*PLEATS*u + .025*np.sin(7*v + math.tau*u*13)
    folds = .894 + .128*np.cos(phase) + .017*np.cos(2*phase)
    yarn = (.018*np.cos(x*2.52) + .015*np.sin(y*2.48)
            + .016*rng.standard_normal((1,w)) + .009*rng.standard_normal((h,1))
            + .017*rng.standard_normal((h,w)))
    pool = .74 + .31*np.exp(-((v-.44)/.46)**2)
    edge = 1 - .25*np.exp(-np.minimum(v,1-v)*32)
    tint = np.stack([np.ones_like(v), .645 + .102*pool, .397 + .124*pool], axis=-1)
    return tint * ((folds + yarn) * pool * edge)[:, :, None]


def finishes():
    m = {
        "brass": material("Honey brass", (.78,.56,.22), .245, .94),
        "bronze": material("Smoked bronze", (.4,.21,.09), .37, .89),
        "walnut": material("Oiled walnut", (.15,.065,.025), .415),
        "dark": material("Charcoal felt", (.009,.005,.003), .86),
        "shade": material("Woven linen", (.23,.144,.06), .72),
        "tape": material("Wheat silk", (.27,.14,.046), .54),
        "liner": material("Parchment", (.55,.38,.23), .68),
        "bulb": material("Opal glass", (.78,.6,.4), .29),
    }
    for name, mat in m.items():
        mat["finish"] = name
    for key, rgb, power in [
        ("shade", (1.,1.,1.), 1.28), ("liner", (1.,.65,.34), 1.9),
        ("tape", (.30,.14,.047), .67), ("bulb", (1.,.72,.41), 9.),
    ]:
        node = m[key].node_tree.nodes.get("Principled BSDF")
        node.inputs["Emission Color"].default_value = (*rgb, 1)
        node.inputs["Emission Strength"].default_value = power
    map_image(m["shade"], "Emission Color", "Flax", linen())
    map_image(m["walnut"], "Base Color", "Crown cut walnut", walnut())
    return m


def studio(scene, clay):
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 960, 1240
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.world = bpy.data.worlds.new("Studio")
    scene.world.color = (.07, .06, .05)
    scene.view_settings.view_transform = "AgX"
    floor = bpy.data.meshes.new("Sweep")
    sweep = [(8, 0)] + [(-2 - 2*math.sin(i*math.pi/36), 2 - 2*math.cos(i*math.pi/36))
                        for i in range(19)] + [(-4, 8)]
    floor.from_pydata([(x, y, z) for x, z in sweep for y in (-8, 8)], [],
                      [(i, i+1, i+3, i+2) for i in range(0, 2*len(sweep)-2, 2)], shade_flat=False)
    link("Sweep", floor).data.materials.append(material("Espresso", (.027,.021,.017), .69))

    def aim(obj, eye):
        obj.location = eye
        obj.rotation_euler = (Vector((0, 0, .581)) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler()

    for name, eye, watts, width, height, tint in (
        ("Softbox", (1.7,-1.5,2.6), 92, 1.2, 1.45, (1.,.85,.69)),
        ("Window", (1.25,2.4,1.65), 74, .51, 2.2, (.77,.84,1.)),
        ("Strip", (-1.45,-.5,1.85), 96, .27, 1.5, (1.,.65,.39)),
    ):
        light = bpy.data.lights.new(name, 'AREA')
        light.shape = 'RECTANGLE'
        light.energy, light.size, light.size_y, light.color = watts, width, height, tint
        aim(link(name, light), eye)
    if not clay:
        pool = bpy.data.lights.new("Reading light", "POINT")
        pool.energy, pool.color, pool.shadow_soft_size = 3.5, (1.,.60,.29), .09
        link("Reading light", pool).location = (PLAN["lampX"], -PLAN["lampZ"], H + BOTTOM - .01)
    camera = link("Portrait", bpy.data.cameras.new("Portrait"))
    camera.data.lens = 72
    aim(camera, (2.87, -.32, 1.032))
    scene.camera = camera


def build(clay=False):
    WORK.mkdir(parents=True, exist_ok=True)
    stage = "Clay" if clay else "Lit"
    if not bpy.app.background and Path(bpy.data.filepath) != WORK / "LampTable.blend":
        raise RuntimeError("Open the dedicated LampTable.blend workspace")
    path = WORK / (f"LampTable-{stage}.blend" if bpy.app.background else "LampTable.blend")
    scene = bpy.data.scenes.new("After Hours | " + stage)
    bpy.context.window.scene = scene
    if clay:
        porcelain = material("Porcelain", (.37, .36, .34))
        m = dict.fromkeys(("brass", "bronze", "dark", "walnut", "shade", "tape", "liner", "bulb"), porcelain)
    else:
        m = finishes()
    roots = [table(m), lamp(m)]
    studio(scene, clay)
    scene.render.filepath = str(WORK / (stage + ".png"))
    for root in roots:
        for obj in [root, *root.children]:
            obj.select_set(True)
    bpy.context.view_layer.objects.active = roots[1]
    bpy.context.view_layer.update()
    out = WORK / "Clay.glb" if clay else OUT
    out.parent.mkdir(parents=True, exist_ok=True)
    if 'FINISHED' not in bpy.ops.export_scene.gltf(
            filepath=str(out), export_format='GLB', use_active_scene=True, use_selection=True,
            export_yup=True, export_texcoords=True, export_normals=True, export_extras=True,
            export_image_format='WEBP', export_image_quality=90,
            export_cameras=False, export_lights=False, check_existing=False):
        raise RuntimeError("Pair export failed")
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
