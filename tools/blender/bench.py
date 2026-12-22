"""Sonata's adjustable artist bench, in metres. Original geometry, no textures.

blender -b --factory-startup --python-exit-code 1 -P tools/blender/bench.py

Each moving piece is its own node, and src/graphics/bench.ts moves them as the real mechanism would. A screw with
opposite threads carries two nuts. They slide the upper ends of two pairs of crossed arms, which lift the seat.
"""
import json
import math
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "assets/bench"
OUT = ROOT / "public/piano/bench.glb"
PLAN = json.loads((ROOT / "src/graphics/bench.json").read_text())
W, D = PLAN["width"], PLAN["depth"]
ARM, PIVOT, BASE, DROP, LEAD = (PLAN[k] for k in ("arm", "pivot", "base", "drop", "lead"))
LEG_X, LEG_Y = PLAN["legs"]
RAIL_TOP = .354  # of the standing frame
# Linear colour, roughness, metalness. Lacquer, brass and iron match the piano's own.
FINISHES = {
    "Lacquer": ((.0100, .0080, .0078), .078, .05),
    "Leather": ((.0165, .0140, .0130), .40, 0),
    "Cambric": ((.0080, .0075, .0075), .95, 0),
    "Brass": ((.79, .51, .14), .26, .84),
    "Enamel": ((.0260, .0240, .0230), .34, .25),
    "Steel": ((.42, .46, .55), .30, .90),
}


class Node:
    """One rigid piece. Points are x to the right, y away from the keys and z up. Blender's exporter turns them Y up."""

    def __init__(self, name):
        self.name, self.points, self.faces, self.finish = name, [], [], []

    def add(self, points, faces, finish):
        start = len(self.points)
        self.points.extend(tuple(p) for p in points)
        self.faces.extend(tuple(start + i for i in f) for f in faces)
        self.finish.extend([finish] * len(faces))

    def loft(self, rings, finish, caps=True, closed=False):
        n, faces = len(rings[0]), []
        for r in range(len(rings) - (0 if closed else 1)):
            a, b = r * n, (r + 1) % len(rings) * n
            faces += [(a + i, a + (i+1) % n, b + (i+1) % n, b + i) for i in range(n)]
        if caps and not closed:
            faces += [tuple(range(n))[::-1], tuple((len(rings)-1) * n + i for i in range(n))]
        self.add([p for ring in rings for p in ring], faces, finish)

    def turn(self, at, axis, profile, finish, n=16):
        """Rings of (radius, distance along the axis)."""
        turn = Vector((0, 0, 1)).rotation_difference(Vector(axis)).to_matrix()
        self.loft([[Vector(at) + turn @ Vector((r * math.cos(math.tau*i/n), r * math.sin(math.tau*i/n), s))
                    for i in range(n)] for r, s in profile], finish)

    def rod(self, a, b, r, finish, n=10):
        d = Vector(b) - Vector(a)
        self.turn(a, d, [(r - .0006, 0), (r, .0006), (r, d.length - .0006), (r - .0006, d.length)], finish, n)

    def block(self, centre, size, r, finish):
        """A box with rounded upright edges and a chamfer above and below."""
        x, y, z = centre
        w, d, h = (s / 2 for s in size)
        self.loft([[(x + px, y + py, z + pz) for px, py in outline(w - i, d - i, r)]
                   for i, pz in ((r * .5, -h), (0, -h + r * .5), (0, h - r * .5), (r * .5, h))], finish)


def outline(w, d, r, steps=2):
    """A rounded rectangle, anticlockwise, from half sizes."""
    r = min(r, w, d)
    return [(sx * (w - r) + r * math.cos(a), sy * (d - r) + r * math.sin(a))
            for k, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1)))
            for a in (math.pi / 2 * (k + i / steps) for i in range(steps + 1))]


def smooth(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def standing():
    node = Node("Base")
    for sx in (-1, 1):
        for sy in (-1, 1):
            def ring(half, z, r=.0035):
                return [(sx * LEG_X + x, sy * LEG_Y + y, z) for x, y in outline(half, half, r)]
            node.loft([ring(.0110, 0), ring(.0118, .0012), ring(.0118, .005)], "Cambric")
            # A brass shoe, a tapered shaft and a collar under the square head, after the piano's own legs.
            node.loft([ring(h, z) for h, z in ((.0142, .0045), (.0152, .0055), (.0160, .0300), (.0168, .0312),
                                              (.0168, .0342), (.0160, .0354))], "Brass")
            node.loft([ring(h, z) for h, z in ((.0148, .0350), (.0212, .2330), (.0222, .2352), (.0240, .2364),
                                              (.0246, .2386), (.0246, .2414), (.0240, .2436), (.0222, .2448),
                                              (.0218, .2475), (.0220, .2500), (.0232, .2512), (.0232, RAIL_TOP - .0015),
                                              (.0218, RAIL_TOP))], "Lacquer")
            # Corner brace inside the rails.
            node.block((sx * (LEG_X - .030), sy * (LEG_Y - .030), .322), (.012, .012, .050), .002, "Enamel")
    high, mid = .058, RAIL_TOP - .0305
    for s in (-1, 1):
        node.block((0, s * (D/2 - .0245), mid), (2 * LEG_X - .044, .021, high), .0025, "Lacquer")
        node.block((s * (W/2 - .0245), 0, mid), (.021, 2 * LEG_Y - .044, high), .0025, "Lacquer")
        # Channels along the front and back rails. The lower ends of the arms run in them.
        for sx in (-1, 1):
            x = sx * .141
            node.block((x, s * .1632, BASE), (.200, .0022, .025), .0006, "Enamel")
            for up in (-1, 1):
                node.block((x, s * .1602, BASE + up * .0115), (.200, .0064, .0020), .0005, "Enamel")
    return node


PITCH, ROW = .115, .1  # between buttons in a row, and between rows


def pad(node):
    w, d = W / 2, D / 2
    # The mesh lines run through every button, so the pleats between them fall on edges.
    edge = [0, .0012, .0040, .0085, .0145]
    def lines(half, step):
        inner = [i * step for i in range(-99, 100) if abs(i * step) < half - edge[-1] - step * .4]
        return [-half + e for e in edge] + inner + [half - e for e in edge[::-1]]
    xs, ys = lines(w, PITCH / 16), lines(d, ROW / 8)
    corner = .034

    def waves(x, y):
        a, b = x / PITCH + y / (2 * ROW), -x / PITCH + y / (2 * ROW)
        return abs(math.sin(math.pi * a)), abs(math.sin(math.pi * b))

    def height(x, y):
        inside = min(w - abs(x), d - abs(y))
        roll = .022
        rolled = 0 if inside >= roll else roll - math.sqrt(max(0, roll**2 - (roll - inside)**2))
        crown = .009 * (1 - (1 - (x/w)**4) * (1 - (y/d)**4))
        calm = smooth(.006, .062, inside)
        a, b = waves(x, y)
        pleat = 1 - min(1, min(a, b)) ** .55
        i, j = round(2 * x / PITCH), round(y / ROW)
        near = math.hypot(x - i * PITCH / 2, y - j * ROW) if (i + j) % 2 == 0 else 1
        return -rolled - crown - calm * (.0052 * pleat + .0085 * math.exp(-(near / .017)**2))

    def place(x, y):
        # Draw the square corners of the grid in to a rounded outline.
        cx, cy = abs(x) - (w - corner), abs(y) - (d - corner)
        if cx > 0 and cy > 0:
            k = max(cx, cy) / math.hypot(cx, cy)
            return math.copysign(w - corner + cx * k, x), math.copysign(d - corner + cy * k, y)
        return x, y

    points = [(*place(x, y), height(x, y)) for y in ys for x in xs]
    faces, n = [], len(xs)
    for j in range(len(ys) - 1):
        for i in range(n - 1):
            p, q, r, s = j*n + i, j*n + i + 1, (j+1)*n + i + 1, (j+1)*n + i
            a, b = waves((xs[i] + xs[i+1]) / 2, (ys[j] + ys[j+1]) / 2)
            # x rises with y along the lines where b is zero.
            faces += [(p, q, r), (p, r, s)] if b < a else [(p, q, s), (q, r, s)]
    border = [i for i in range(n)] + [j*n + n-1 for j in range(1, len(ys))] + \
             [(len(ys)-1)*n + i for i in range(n-2, -1, -1)] + [j*n for j in range(len(ys)-2, 0, -1)]
    # The sides fall to a seam and tuck in under the pad.
    walls = []
    for inset, z in ((-.0012, -.0350), (-.0006, -.0420), (.0035, -.0475)):
        row = []
        for i in border:
            x, y, _ = points[i]
            row.append(len(points))
            points.append((x * (1 - inset / w), y * (1 - inset / d), z))
        walls.append(row)
    for upper, lower in zip([border] + walls, walls):
        for i in range(len(border)):
            j = (i + 1) % len(border)
            faces.append((upper[i], lower[i], lower[j], upper[j]))
    node.add(points, faces, "Leather")
    # Piping round the seam.
    path = [Vector((x, y, 0)) for x, y in outline(w - .0010, d - .0010, corner, 6)]
    rings = []
    for i, p in enumerate(path):
        along = (path[(i+1) % len(path)] - path[i-1]).normalized()
        out = Vector((along.y, -along.x, 0))
        rings.append([p + out * .0028 * math.cos(a) + Vector((0, 0, -.0468 + .0028 * math.sin(a)))
                      for a in (math.tau * k / 6 for k in range(6))])
    node.loft([r[::-1] for r in rings], "Leather", closed=True)
    for j in range(-1, 2):
        for i in range(-5, 6):
            x, y = i * PITCH / 2, j * ROW
            if (i + j) % 2 == 0 and w - abs(x) > .04:
                z = height(x, y)
                node.turn((x, y, z - .001), (0, 0, 1), [(.0074, 0), (.0072, .0018), (.0052, .0034), (.0022, .0041)],
                          "Leather", 10)
    # Black cambric closes the underside.
    node.add([(x, y, -.0500) for x, y in outline(w - .024, d - .024, .01)], [tuple(range(12))[::-1]], "Cambric")


def seat():
    """Local zero is the top of the padding."""
    node = Node("Seat")
    pad(node)
    # One moulded rail, mitred round the corners. Each entry is its inset and height.
    section = [(.0110, -.0920), (.0095, -.0905), (.0095, -.0620), (.0102, -.0605), (.0128, -.0598), (.0140, -.0580),
               (.0142, -.0540), (.0120, -.0520), (.0070, -.0510), (.0070, -.0490), (.0300, -.0490), (.0310, -.0920)]
    rings = [[(x, y, z) for x, y in outline(W/2 - inset, D/2 - inset, max(.002, .012 - inset * .3), 3)]
             for inset, z in section]
    node.loft(rings, "Lacquer", closed=True)
    for sx in (-1, 1):
        # Bearings for the screw, bushed where it leaves the rail, and brackets for the upper pivots.
        node.block((sx * .2525, 0, -DROP), (.012, .040, .032), .002, "Enamel")
        node.turn((sx * (W/2 - .0100), 0, -DROP), (sx, 0, 0), [(.0150, 0), (.0150, .0018), (.0138, .0030), (.0085, .0030)],
                  "Brass", 20)
        for sy in (-1, 1):
            node.block((sx * PIVOT, sy * .1610, -.066), (.030, .0030, .034), .001, "Enamel")
            node.rod((sx * PIVOT, sy * .1440, -DROP), (sx * PIVOT, sy * .1640, -DROP), .0045, "Steel")
    return node


def screw():
    node = Node("Screw")
    node.rod((-.2990, 0, 0), (.2990, 0, 0), .0052, "Steel", 12)
    for s in (-1, 1):
        # Opposite hands on the two halves drive the nuts apart or together.
        n, start, turns = 10, .044, 14
        rings = []
        for i in range(turns * n + 1):
            a, x = s * math.tau * i / n, start + LEAD * i / n
            rings.append([(s * (x + dx), r * math.cos(a), r * math.sin(a))
                          for dx, r in ((-.0028, .0048), (-.0006, .0074), (.0006, .0074), (.0028, .0048))])
        node.loft(rings if s > 0 else [r[::-1] for r in rings], "Steel")
        node.turn((s * .2835, 0, 0), (s, 0, 0), [(.0090, 0), (.0105, .0006), (.0105, .0052), (.0090, .0058)], "Brass", 20)
        # The hand wheel is lightly fluted so a turn can be seen, with a brass boss.
        def grip(r, x, depth=.0011):
            return [(s * (.2890 + x), (r + depth * math.cos(12 * a)) * math.cos(a), (r + depth * math.cos(12 * a)) * math.sin(a))
                    for a in (s * math.tau * k / 48 for k in range(48))]
        node.loft([grip(.0150, 0, 0), grip(.0205, .0012, .0006), grip(.0218, .0030), grip(.0218, .0150),
                   grip(.0204, .0172, .0006), grip(.0170, .0182, 0)], "Lacquer")
        node.turn((s * (.2890 + .0178), 0, 0), (s, 0, 0), [(.0118, 0), (.0118, .0012), (.0106, .0021), (.0030, .0027)],
                  "Brass", 24)
    return node


def arm(name, way, plane, upper):
    """Two parallel bars from a fixed pivot at the origin to the sliding end, and the rod that joins them."""
    node = Node(name)
    outline_ = [(math.cos(a) * .0085, math.sin(a) * .0085) for a in (math.pi/2 + math.pi * i/6 for i in range(7))]
    outline_ += [(ARM - x, -y) for x, y in outline_]
    for sy in (-1, 1):
        y = sy * plane
        node.loft([[(way * x * k + way * ARM/2 * (1-k), y + t, z * k) for x, z in outline_[::way]]
                   for t, k in ((-.0020, .985), (-.0015, 1), (.0015, 1), (.0020, .985))], "Enamel")
        # Rivet at the crossing.
        node.turn((way * ARM/2, y - sy * .0030, 0), (0, -sy, 0), [(.0052, -.0014), (.0052, .0004), (.0034, .0016)], "Steel", 10)
    end = plane + (.0075 if upper else .0035)
    node.rod((way * ARM, -end, 0), (way * ARM, end, 0), .0042, "Steel")
    if not upper:
        node.rod((0, -.1625, 0), (0, .1625, 0), .0042, "Steel")
    return node


def nut(name):
    node = Node(name)
    node.block((0, 0, 0), (.020, .026, .024), .003, "Enamel")
    for s in (-1, 1):
        node.turn((s * .0095, 0, 0), (s, 0, 0), [(.0105, 0), (.0105, .0045), (.0095, .0055)], "Brass", 6)
    return node


def finish_mesh(node, materials):
    mesh = bpy.data.meshes.new(node.name)
    mesh.from_pydata(node.points, [], node.faces)
    names = sorted(set(node.finish), key=list(FINISHES).index)
    for name in names:
        mesh.materials.append(materials[name])
    mesh.polygons.foreach_set("material_index", [names.index(f) for f in node.finish])
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.validate()
    mesh.update()
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(mesh)
    # Every shell is closed except the cambric sheet, which must face down.
    bmesh.ops.recalc_face_normals(bm, faces=[f for f in bm.faces if len(f.verts) != 12])
    leather = names.index("Leather") if "Leather" in names else -1
    for e in bm.edges:
        limit = 60 if any(f.material_index == leather for f in e.link_faces) else 32
        e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < math.radians(limit)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(node.name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def pose(objects, height):
    """The same arithmetic as src/graphics/bench.ts, for checking in Blender."""
    top = height - DROP
    t = math.asin((top - BASE) / ARM)
    reach = PIVOT - ARM * math.cos(t)
    objects["Seat"].matrix_world = Matrix.Translation((0, 0, height))
    objects["Screw"].matrix_world = Matrix.Translation((0, 0, top))
    for side, s in (("Left", -1), ("Right", 1)):
        # Rotation about Blender's y runs the other way from the runtime's z.
        objects[f"Arm{side}Upper"].matrix_world = Matrix.Translation((s * PIVOT, 0, top)) @ Matrix.Rotation(-s * t, 4, "Y")
        objects[f"Arm{side}Lower"].matrix_world = Matrix.Translation((s * PIVOT, 0, BASE)) @ Matrix.Rotation(s * t, 4, "Y")
        objects[f"Nut{side}"].matrix_world = Matrix.Translation((s * reach, 0, top))


def main():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    WORK.mkdir(parents=True, exist_ok=True)
    materials = {}
    for name, (colour, roughness, metal) in FINISHES.items():
        m = materials[name] = bpy.data.materials.new(name)
        m.use_nodes = True
        shader = m.node_tree.nodes["Principled BSDF"]
        shader.inputs["Base Color"].default_value = (*colour, 1)
        shader.inputs["Roughness"].default_value = roughness
        shader.inputs["Metallic"].default_value = metal
    nodes = [standing(), seat(), screw()]
    for side, s in (("Left", -1), ("Right", 1)):
        nodes += [arm(f"Arm{side}Upper", -s, .1540, True), arm(f"Arm{side}Lower", -s, .1490, False), nut(f"Nut{side}")]
    objects = {n.name: finish_mesh(n, materials) for n in nodes}
    bpy.context.view_layer.update()
    for name, o in objects.items():
        o.data.calc_loop_triangles()
        print(f"{name}: {len(o.data.loop_triangles)} triangles")
    pose(objects, PLAN["height"])
    bpy.ops.object.select_all(action="SELECT")
    if "FINISHED" not in bpy.ops.export_scene.gltf(
            filepath=str(OUT), export_format="GLB", use_selection=True, export_yup=True, export_texcoords=False,
            export_normals=True, export_cameras=False, export_lights=False, check_existing=False):
        raise RuntimeError("Bench export failed")
    bpy.ops.wm.save_as_mainfile(filepath=str(WORK / "Bench.blend"), check_existing=False)
    print(OUT, OUT.stat().st_size)


if __name__ == "__main__":
    main()
