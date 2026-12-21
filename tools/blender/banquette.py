"""After Hours banquette. Run from Blender Lab or with --background --factory-startup --python banquette.py."""
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "assets/after-hours/banquette"
OUT = ROOT / "public/after-hours/banquette.glb"
PLAN = json.loads((ROOT / "src/graphics/banquette.json").read_text())
RADIUS = PLAN["radius"]
ANGLE = math.radians(PLAN["sweep"])
LENGTH = RADIUS * ANGLE
DEPTH = PLAN["depth"]
TILE = .52


def point(s, d, z):
    """Walk s metres along the outer rim and d metres toward the centre."""
    a, r = s / RADIUS, RADIUS - d
    return Vector((-r * math.sin(a), -r * math.cos(a), z))


def gauss(x):
    return math.exp(-x * x)


def section(first, *curves):
    """Closed upholstery cross section. Return depth, height, outward normal and distance along it."""
    result = []
    length = 0
    start = Vector(first)
    for n, p, q, end in curves:
        p, q, end = Vector(p), Vector(q), Vector(end)
        for i in range(n):
            v, u = i / n, 1 - i / n
            pos = start * u**3 + 3 * p * u*u*v + 3 * q * u*v*v + end * v**3
            tangent = ((p - start) * u*u + 2 * (q - p) * u*v + (end - q) * v*v).normalized()
            if result:
                length += (pos - result[-1][0]).length
            result.append((pos, Vector((tangent.y, -tangent.x)), length))
        start = end
    return result


# The lower back tucks behind the seat. The crown rolls back from the lumbar bulge.
BACK = section((.037, .037),
    (3, (.068, .034), (.151, .034), (.18, .037)),
    (4, (.208, .04), (.219, .055), (.219, .086)),
    (6, (.219, .182), (.212, .368), (.214, .416)),
    (7, (.215, .456), (.244, .477), (.246, .545)),
    (10, (.248, .618), (.235, .712), (.213, .797)),
    (9, (.194, .871), (.168, .903), (.107, .904)),
    (7, (.043, .905), (.014, .875), (.011, .823)),
    (8, (.006, .630), (.005, .265), (.008, .09)),
    (4, (.009, .052), (.015, .039), (.037, .037)))

SEAT = section((.219, .237),
    (5, (.315, .231), (.582, .231), (.657, .236)),
    (5, (.692, .239), (DEPTH, .261), (DEPTH, .306)),
    (7, (DEPTH, .357), (.69, .391), (.658, .413)),
    (9, (.616, .442), (.544, .452), (.462, .451)),
    (10, (.365, .45), (.262, .444), (.226, .425)),
    (5, (.201, .411), (.196, .389), (.196, .336)),
    (5, (.196, .287), (.195, .24), (.219, .237)))

APRON = section((.194, .036),
    (3, (.28, .033), (.581, .033), (.654, .036)),
    (4, (.684, .037), (.69, .048), (.691, .073)),
    (4, (.693, .105), (.693, .181), (.691, .21)),
    (4, (.689, .229), (.682, .235), (.661, .236)),
    (3, (.594, .238), (.25, .238), (.193, .236)),
    (3, (.182, .22), (.182, .05), (.194, .036)))

FOOT = section((.064, 0),
    (2, (.18, 0), (.51, 0), (.626, 0)),
    (3, (.638, 0), (.638, .005), (.638, .015)),
    (2, (.638, .025), (.638, .035), (.638, .05)),
    (2, (.54, .053), (.17, .053), (.063, .05)),
    (3, (.05, .05), (.05, 0), (.064, 0)))


class Skin:
    def __init__(self):
        self.positions, self.faces, self.uv, self.shade = [], [], [], []

    def vertex(self, pos, u, v, shade=1.):
        self.positions.append(pos)
        self.uv.append((u / TILE, v / TILE))
        self.shade.append(shade)
        return len(self.positions) - 1

    def join(self, a, b):
        for i in range(len(a)):
            self.faces.append((a[i-1], b[i-1], b[i], a[i]))

    def object(self, name, material, parent):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.positions, [], self.faces, shade_flat=False)
        mesh.update()
        layer = mesh.uv_layers.new(name="Hide")
        # Unwrap along each ring. The closing quad crosses the UV cut on the underside.
        for face in mesh.polygons:
            loops = list(face.loop_indices)
            coords = [self.uv[mesh.loops[j].vertex_index] for j in loops]
            low, high = min(v for u, v in coords), max(v for u, v in coords)
            for j, (u, v) in zip(loops, coords):
                if len(loops) == 4 and high - low > .5 and v == low:
                    v = high + .01
                layer.data[j].uv = (u, v)
        color = mesh.color_attributes.new(name="Recess", type='FLOAT_COLOR', domain='POINT')
        color.data.foreach_set("color", [c for k in self.shade for c in (k, k, k, 1.)])
        ob = link("Banquette | " + name, mesh)
        ob.parent = parent
        ob.data.materials.append(material)
        return ob


def stations(start, end, divisions):
    # Spend most of the samples on the gathering at each join.
    steps = math.ceil((end - start) / .018)
    samples = [start + i * (end - start) / steps for i in range(steps + 1)]
    for i in range(1, divisions):
        seam = LENGTH * i / divisions
        samples = [s for s in samples if abs(s - seam) > .045]
        samples.extend(seam + x for x in (-.038, -.023, -.013, -.007, -.003, 0, .003, .007, .013, .023, .038))
    return sorted(samples)


def pad(name, profile, centre, panels, radius, inset, skin, trim, stitches):
    start, end = inset + radius, LENGTH - inset - radius
    rows = []
    for i in range(6, 0, -1):
        a = math.pi * i / 12
        rows.append((start - radius * math.sin(a), 1 - math.cos(a)))
    rows += [(s, 0) for s in stations(start, end, panels)]
    rows += [(end + radius * math.sin(math.pi * i / 12), 1 - math.cos(math.pi * i / 12)) for i in range(1, 7)]
    previous = None
    first = None
    front = []
    for s, turn in rows:
        ring = []
        # Unroll the rounded ends onto the hide, including the travel around the corner.
        arc = math.acos(1 - turn)
        u = s * (1 - centre[0] / RADIUS) + math.copysign(radius * (arc - math.sin(arc)), s - LENGTH/2)
        # Front and back have different radii. A seam runs radially across the whole cushion.
        gap = abs(s - LENGTH / panels * min(panels - 1, max(1, round(s * panels / LENGTH)))) if panels else 1.
        fold = gauss(gap / .005) + .56 * gauss(gap / .021)
        for pos, normal, v in profile:
            d, h = pos
            ao = 1.
            lift = 0
            if name == "Back":
                exposed = min(1., max(0., (h - .38) * 9)) * min(1., d * 18)
                lift = exposed * (.0032 * math.sin(2 * math.pi * s * panels / LENGTH - 1.57) - .005 * fold)
                lift += exposed * .00135 * math.sin(114*s + 5*h + 1.5*math.sin(31*s)) * (.18 + .82 * gauss((h - .79) / .11))
                lift *= 1 - .7 * max(normal.y, 0.)
                ao = (.98 - .66 * gauss((h - .415) / .078)) * (1 - .43 * fold * exposed)
            elif name == "Seat":
                lift = max(0., normal.y + .38 * normal.x) * (.0045 * math.sin(2 * math.pi * s * panels / LENGTH - 1.57) - .006 * fold)
                ao = (1 - .79 * gauss((d - .211) / .085)) * (1 - .42 * fold)
                ao *= 1 - .65 * gauss((h - .238) / .022)
            elif name == "Apron":
                ao = .72 - .42 * gauss((h - .235) / .027) - .23 * gauss((h - .034) / .04)
            # Roll into the end panel, preserving the asymmetric section and rounded shoulders.
            d += normal.x * lift * (1 - turn) - (d - centre[0]) * turn * radius / centre[2]
            h += normal.y * lift * (1 - turn) - (h - centre[1]) * turn * radius / centre[3]
            ring.append(skin.vertex(point(s, d, h), u, v, ao))
        if previous is not None:
            skin.join(previous, ring)
        else:
            first = ring
        if name == "Seat":
            front.append(skin.positions[ring[17]])
        if name in ("Seat", "Back") and .72 < turn < .76:
            # The saddle stitch follows the first row inboard of the cord.
            sew(stitches, [skin.positions[j] for j in ring], -1 if s < start else 1)
        previous = ring
    if front:
        tube(trim, front, .0019, False)

    # Close the two end panels with planar UVs and a slight crown.
    for side, ring in ((-1, first), (1, previous)):
        at = inset if side < 0 else LENGTH - inset
        cap = []
        for j in ring:
            p = skin.positions[j]
            cap.append(skin.vertex(p, RADIUS - math.hypot(p.x, p.y), p.z, skin.shade[j]))
        crown = skin.vertex(point(at + side * radius * .10, *centre[:2]), *centre[:2])
        for i in range(len(cap)):
            face = (crown, cap[i-1], cap[i])
            skin.faces.append(face if side == -1 else face[::-1])
        if name in ("Seat", "Back"):
            line = [skin.positions[j] for j in ring]
            tube(trim, line, .0032, True)


def tube(skin, line, radius, closed):
    """Leather welting rolled over a narrow cord."""
    rings = []
    up = Vector((0, 0, 1))
    distance = 0.
    for i, p in enumerate(line):
        if i:
            distance += (p - line[i-1]).length
        tangent = (line[(i + 1) % len(line)] - line[i-1]).normalized() if closed else (
            line[min(i+1, len(line)-1)] - line[max(i-1, 0)]).normalized()
        if closed:
            up = Vector((p.y, -p.x, 0)).normalized()
        across = tangent.cross(up).normalized()
        up = across.cross(tangent).normalized()
        ring = []
        for j in range(8):
            a = -math.tau * j / 8
            ring.append(skin.vertex(p + radius * (up * math.cos(a) + across * math.sin(a)), distance, radius * a))
        if rings:
            skin.join(rings[-1], ring)
        rings.append(ring)
    if closed:
        skin.join(rings[-1], rings[0])
    else:
        for cap in (rings[0], rings[-1][::-1]):
            for i in range(1, len(cap) - 1):
                skin.faces.append((cap[0], cap[i], cap[i+1]))


def sew(skin, loop, side):
    """Short lengths of waxed thread arched over the rolled end of the leather."""
    points = [*loop, loop[0]]
    distances = [0.]
    for a, b in zip(points, points[1:]):
        distances.append(distances[-1] + (b - a).length)
    count = round(distances[-1] / .0062)
    step = distances[-1] / count
    i = 0
    for stitch in range(count):
        row = []
        for fraction, height, half in ((.08, -.00022, .00031), (.39, .00075, .00051), (.70, -.00022, .00031)):
            s = (stitch + fraction) * step
            while s > distances[i+1]:
                i += 1
            a, b = points[i:i+2]
            along = (b - a).normalized()
            out = Vector((-a.y, a.x, 0)).normalized()
            normal = (-out * side + along.cross(out) * .42).normalized()
            across = normal.cross(along)
            p = a + (s - distances[i]) * along + normal * height
            row.append([skin.vertex(p + across * v, s, v) for v in (-half, half)])
        for left, right in zip(row, row[1:]):
            skin.faces.append((left[0], right[0], right[1], left[1]))


def link(name, data):
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def simple(name, rgb, roughness):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1.)
    mat.roughness = roughness
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Roughness"].default_value = roughness
    return mat


def hide_maps():
    """Tileable tumbled grain, larger pull marks and irregular dye on a 52 cm square of hide."""
    size = 1024
    rng = np.random.default_rng(318)
    v, u = np.indices((size, size), dtype=np.float32) / size

    def noise(width, height):
        grid = rng.standard_normal((height, width), dtype=np.float32)
        x, y = u * width, v * height
        i, j = x.astype(int), y.astype(int)
        x, y = x - i, y - j
        x, y = x*x*(3 - 2*x), y*y*(3 - 2*y)
        right, above = (i+1) % width, (j+1) % height
        return ((1 - x) * grid[j, i] + x * grid[j, right]) * (1 - y) + ((1 - x) * grid[above, i] + x * grid[above, right]) * y

    # Dimpled cells with meandering boundaries. The nearest two distances give a valley at the join.
    count = 184
    seeds = rng.uniform(.05, .95, (count, count, 2)).astype(np.float32)
    x = count * u + .36 * noise(23, 31) + .10 * noise(236, 236)
    y = count * v + .36 * noise(22, 25) + .10 * noise(226, 226)
    a, b = np.floor(x).astype(int), np.floor(y).astype(int)
    near = far = np.full_like(u, 20)
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            dx, dy = seeds[(b+j) % count, (a+i) % count].transpose(2, 0, 1)
            dist = (x - a - i - dx)**2 + .74 * (y - b - j - dy)**2
            far = np.minimum(far, np.maximum(near, dist))
            near = np.minimum(near, dist)
    pores = np.exp(-8. * (np.sqrt(far) - np.sqrt(near)))
    pull = noise(86, 9) + .43 * noise(173, 18)
    fleck = noise(512, 512)
    hide = .45 * noise(5, 6) + .32 * noise(15, 18) + .23 * noise(38, 36)
    height = -.35 * pores - .24 * near + .1 * fleck + .22 * pull + .43 * hide
    dx, dy = (np.roll(height, 1, axis) - np.roll(height, -1, axis) for axis in (1, 0))
    normal = np.stack([dx, dy, np.full_like(dx, 2.6)], axis=-1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    dye = 1 + .092 * hide + .017 * pull - .092 * pores + .039 * fleck
    colour = dye[..., None] * np.array([.346, .196, .139])
    return colour, normal * .5 + .5


def leather():
    hide = simple("Chestnut | aniline leather", (.098, .032, .017), .395)
    tree = hide.node_tree
    shader = tree.nodes.get("Principled BSDF")
    colour, normals = hide_maps()

    def tile(name, values, data, y):
        h, w = values.shape[:2]
        image = bpy.data.images.new(name, w, h, alpha=False, is_data=data)
        rgba = np.ones((h, w, 4), dtype=np.float32)
        rgba[:, :, :3] = np.clip(values, 0, 1)
        image.pixels.foreach_set(rgba.ravel())
        image.update()
        image.pack()
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = image
        node.location = (-680, y)
        return node.outputs["Color"]

    tree.links.new(tile("Chestnut", colour, False, 280), shader.inputs["Base Color"])
    normal = tree.nodes.new("ShaderNodeNormalMap")
    normal.location = (-350, -60)
    tree.links.new(tile("Tumbled grain", normals, True, -60), normal.inputs["Color"])
    tree.links.new(normal.outputs["Normal"], shader.inputs["Normal"])
    return {
        "Back": hide, "Apron": hide, "Seat": hide,
        "Welt": simple("Oxblood | cord", (.071, .019, .010), .34),
        "Stitch": simple("Waxed linen", (.25, .111, .037), .56),
        "Foot": simple("Ebonised plinth", (.012, .007, .005), .49),
    }


def model(materials):
    root = link("After Hours | Banquette", None)
    root.empty_display_size = .15
    welt, stitches = Skin(), Skin()
    for name, profile, centre, panels, radius, inset in (
        ("Back", BACK, (.115, .46, .12, .44), 10, .043, .006),
        ("Seat", SEAT, (.45, .345, .26, .11), 5, .037, .016),
        ("Apron", APRON, (.445, .135, .26, .105), 0, .017, .025),
        ("Foot", FOOT, (.34, .025, .30, .025), 0, .006, .075),
    ):
        skin = Skin()
        pad(name, profile, centre, panels, radius, inset, skin, welt, stitches)
        skin.object(name, materials[name], root)
    welt.object("Welt", materials["Welt"], root)
    stitches.object("Stitch", materials["Stitch"], root)
    return root


def studio(scene):
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1440
    scene.render.resolution_y = 680
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.world = bpy.data.worlds.new("Studio")
    scene.world.color = (.11, .10, .095)
    scene.view_settings.view_transform = 'AgX'
    floor = bpy.data.meshes.new("Sweep")
    floor.from_pydata([(-70, -70, -.0005), (70, -70, -.0005), (70, 70, -.0005), (-70, 70, -.0005)], [], [(0, 1, 2, 3)])
    link("Sweep", floor).data.materials.append(simple("Charcoal", (.022, .020, .018), .74))
    target = Vector((-.79, -.45, .414))

    def aim(obj, eye):
        obj.location = eye
        obj.rotation_euler = (target - Vector(eye)).to_track_quat('-Z', 'Y').to_euler()

    for name, eye, watts, width, height, tint in (
        ("Window", (1.4, -2.2, 2.8), 218, 1.9, 1.1, (1., .84, .71)),
        ("Fill", (-.2, 3.1, 2.3), 125, 2.7, 1.7, (.84, .91, 1.)),
        ("Strip", (-2.35, -1.25, 2.4), 160, 2.4, .46, (1., .77, .57)),
    ):
        light = bpy.data.lights.new(name, 'AREA')
        light.shape = 'RECTANGLE'
        light.energy, light.size, light.size_y, light.color = watts, width, height, tint
        aim(link(name, light), eye)

    camera = link("Portrait", bpy.data.cameras.new("Portrait"))
    camera.data.lens = 72
    aim(camera, (5.05, 2.01, 1.61))
    scene.camera = camera
    return camera


def build(clay=False):
    """Create an isolated scene in a dedicated work file. Leave other scenes alone."""
    WORK.mkdir(parents=True, exist_ok=True)
    stage = "Clay" if clay else "Leather"
    # A headless export should leave the live file and its earlier studies intact.
    file = WORK / (f"Banquette-{stage}.blend" if bpy.app.background else "Banquette.blend")
    if not bpy.app.background and Path(bpy.data.filepath) != file:
        raise RuntimeError("Open the banquette workspace before running a live pass")
    scene = bpy.data.scenes.new("After Hours | " + stage)
    bpy.context.window.scene = scene
    if clay:
        grey = simple("Porcelain", (.38, .36, .34), .52)
        materials = dict.fromkeys(("Back", "Seat", "Apron", "Foot", "Welt", "Stitch"), grey)
    else:
        materials = leather()
    root = model(materials)
    studio(scene)
    scene.render.filepath = str(WORK / (stage + ".png"))
    for obj in [root, *root.children]:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = root
    bpy.context.view_layer.update()
    output = WORK / "Clay.glb" if clay else OUT
    output.parent.mkdir(parents=True, exist_ok=True)
    if 'FINISHED' not in bpy.ops.export_scene.gltf(filepath=str(output), export_format='GLB', use_active_scene=True, use_selection=True,
                export_yup=True, export_vertex_color='ACTIVE', export_texcoords=True, export_normals=True,
                export_tangents=not clay, export_image_format='WEBP', export_image_quality=90, export_cameras=False, export_lights=False, check_existing=False):
        raise RuntimeError("GLB export failed")
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.region_3d.view_perspective = 'CAMERA'
            view.overlay.show_overlays = False
            view.shading.color_type = 'MATERIAL'
            view.shading.show_cavity = True
    if 'FINISHED' not in bpy.ops.wm.save_as_mainfile(filepath=str(file), check_existing=False):
        raise RuntimeError("Working file save failed")
    return str(output)


if __name__ == "__main__":
    build("--clay" in sys.argv)
