"""Winter Clearing clay study. Run in a fresh Blender or the saved Lab workspace.

blender --background --factory-startup --python tools/blender/spruce.py
"""
from math import cos, sin, radians, pi
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector, Euler


OUT = Path(__file__).resolve().parents[2] / "assets/winter-clearing/trees/blender"
PX = 1 / (610 - 35)
UP = Vector((0, 0, 1))
# Projected side tip, reach, and chosen branch junction, in the prop grid.
WHORLS = [
    (530, 158, 500), (445, 145, 397), (370, 127, 323),
    (300, 105, 266), (240, 82, 208), (185, 60, 166),
    (140, 42, 127), (110, 27, 96), (70, 12, 62),
]
# Azimuths are art-directed from the front around the trunk. A opens a notch
# above the low fan. B puts the longest visible shoulders on alternating sides.
LAYOUTS = {
    "A": [
        (-84, -33, 20, 75, 127, 181, 232), (-107, -72, -22, 27, 86, 151, 212),
        (-80, -38, 11, 74, 138, 205), (-101, -67, -14, 50, 97, 168),
        (-76, -34, 32, 86, 155, 215), (-99, -48, 10, 73, 135),
        (-77, -5, 83, 168), (-97, -30, 47, 134), (-80, 29, 99, 198),
    ],
    "B": [
        (-94, -54, -6, 54, 101, 162, 223), (-78, -30, 38, 83, 128, 199),
        (-114, -65, -8, 49, 95, 152, 210), (-87, -29, 24, 83, 136, 193),
        (-108, -54, 6, 63, 117, 185), (-72, -19, 53, 105, 182),
        (-104, -40, 18, 83, 168), (-81, 3, 76, 159), (-117, -32, 79, 163),
    ],
}

# Socket height in the reference grid, arm length, downward travel, live arms.
# A/B retain the approved prop. These six profiles share the twig builder.
GROWTH = {
    # Low, full juvenile skirt, short flexible branches.
    "C": [(533,150,23,7),(448,138,32,7),(349,117,28,6),(260,87,23,6),
          (181,66,21,5),(110,39,14,4),(67,18,7,3)],
    # Young leader with wide gaps between small, upswept fans.
    "D": [(517,106,23,5),(449,120,36,5),(373,105,18,5),(303,94,24,4),
          (231,73,12,5),(169,59,18,4),(112,35,6,3),(72,17,2,3)],
    # Tall shaded stem, dead lower limbs and a thin crown.
    "E": [(409,83,49,3),(354,110,53,5),(299,103,41,4),(253,96,44,5),
          (204,74,38,4),(157,57,36,4),(115,39,29,4),(87,24,18,3),(61,12,8,3)],
    # Windward side pruned, snow held on the long sheltered shoulder.
    "F": [(476,133,54,5),(398,146,56,6),(331,128,52,5),(276,106,49,5),
          (203,82,33,4),(143,55,23,4),(98,27,18,3),(61,14,8,3)],
    # Broad, heavily laden specimen in an opening.
    "G": [(496,161,50,8),(426,152,53,7),(362,140,60,7),(302,118,54,6),
          (245,99,55,6),(193,82,43,5),(146,61,33,5),(110,38,22,4),
          (83,25,16,4),(60,12,8,3)],
    # Old, uneven crown with missing lower sectors and long pendulous forks.
    "H": [(463,114,82,3),(387,145,70,5),(326,122,61,4),(275,131,60,5),
          (220,92,48,5),(177,80,42,4),(123,55,36,3),(81,30,19,3),(60,15,7,3)],
}
STRUCTURE = {"A": WHORLS, "B": WHORLS}
for key, levels in GROWTH.items():
    STRUCTURE[key] = [(y+drop, reach, y) for y, reach, drop, _ in levels]
    turn = Random("phyllotaxis/" + key)
    LAYOUTS[key] = []
    for level, (_, _, _, count) in enumerate(levels):
        phase = level * 137.5 + turn.uniform(-26, 26)
        LAYOUTS[key].append(tuple(round(phase + j * 360/count + turn.uniform(-12,12))
                                  for j in range(count)))


def spine(y, layout):
    h = (610 - y) * PX
    lean = -9 * h if layout == "A" else 7 * h - 6 * sin(5 * h)
    if layout in GROWTH:
        lean = {"C": 5, "D": -11, "E": 3, "F": 34, "G": -3, "H": -19}[layout]*h**1.65
        if layout == "H":
            lean += 9*sin(h*7)
    return Vector((lean + 1.6 * sin(h * 13), 2 * sin(8 * h), 610 - y))


def link(name, data, parent):
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    return obj


def wood(name, parent):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 3
    curve.bevel_depth = PX
    curve.bevel_resolution = 2
    curve.use_fill_caps = True
    link(name, curve, parent)
    return curve


def limb(curve, points, radii):
    path = curve.splines.new("BEZIER")
    path.bezier_points.add(len(points) - 1)
    for p, co, radius in zip(path.bezier_points, points, radii, strict=True):
        p.co = co * PX
        p.handle_left_type = p.handle_right_type = "AUTO"
        p.radius = radius


class Clay:
    """Broad, tapered envelopes around the shoots. Kept separate from the wood."""

    def __init__(self):
        self.verts, self.faces = [], []

    def sweep(self, path, width, depth, roll, kind, load):
        start = len(self.verts)
        sections = [(0, .12), (.16, .78), (.35, 1), (.59, .84),
                    (.76, .68), (.9, .44), (.97, .23), (1, .035)]
        sides = 10
        for i, (t, size) in enumerate(sections):
            tangent = (path(t + .001) - path(t - .001)).normalized()
            across = UP.cross(tangent).normalized()
            top = tangent.cross(across)
            for j in range(sides):
                a = j * 2 * pi / sides
                x = cos(a) * (1 + .13 * sin(a * 3 + t * 8 + roll))
                z = sin(a) + x * roll * t
                offset = width * x * across + depth * z * top
                self.verts.append((path(t) + offset * size) * PX)
                if i:
                    k = start + (i - 1) * sides
                    u, v = k + j, k + (j + 1) % sides
                    self.faces.append((u, v, v + sides, u + sides))
        self.faces.append(tuple(reversed(range(start, start + sides))))
        self.faces.append(tuple(range(len(self.verts) - sides, len(self.verts))))

    def attach(self, name, parent):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.verts, [], self.faces, shade_flat=False)
        mesh.update()
        link(name, mesh, parent)


def snow_load(layout, level, angle):
    """Approximate retention. An arm in a gap receives more falling snow."""
    weather = Random(f"crown/{layout}/{level}/{angle}")
    shelter = 0
    levels = STRUCTURE[layout]
    if level + 1 < len(levels):
        above = LAYOUTS[layout][level + 1]
        gap = min(abs((angle - other + 180) % 360 - 180) for other in above)
        shelter = max(0, 1-gap/34) * levels[level+1][1] / levels[level][1]
    # One snowy shoulder facing the clearing, and a few forks that shed.
    drift = .11 * cos(radians(angle + (45 if layout == "A" else -15)))
    retained = weather.uniform(.75, 1.09) + drift - .49*shelter
    if layout == "F":
        retained += .42*sin(radians(angle))
    retained += {"C": .08, "D": -.22, "E": -.15, "G": .25, "H": -.08}.get(layout, 0)
    if weather.random() < (.04 if layout == "G" else .11):
        retained *= .23
    return max(.08, min(1, retained))


def arm(layout, level, angle, branches, shoots, clay, snow):
    tip, reach, joint = STRUCTURE[layout][level]
    rng = Random(f"Winter Clearing/{layout}/{level}/{angle}")
    pick = rng.uniform
    a = radians(angle)
    along = Vector((sin(a), -cos(a), 0))
    across = UP.cross(along)
    scale = (reach / 158) ** .71
    # Stagger the sockets within each whorl. The longest arms still aim at
    # the side landmarks, while the shorter arms can dip or reach upward.
    pose = Random(f"socket/{layout}/{level}/{angle}").uniform
    if layout in GROWTH:
        offset = 26 if layout == "D" else 13
        socket = joint + pose(-offset, offset) * scale
    else:
        socket = max(62, min(500, joint + pose(-26, 16) * scale ** .65))
    origin = spine(socket, layout)
    # Older shaded limbs settle below horizontal. The new extension grows
    # toward the light even where the older part of the same branch hangs.
    age = (socket - 35) * PX
    habit = Random(f"habit/{layout}/{level}/{angle}").uniform
    length = reach * habit(.77, 1.04)
    if layout == "F":
        length *= .74 + .26*along.x
    if layout == "H" and level < 4 and along.x > .25:
        length *= .55
    bow = habit(-.13, .13) * length
    vigour = {"C": .09, "D": .16, "H": -.12, "G": -.045}.get(layout, 0)
    rise = length * (.24 - .43*age + vigour + habit(-.15, .13))
    lift = length * habit(.085,.23) * (1.15-.5*age)
    crown = scale * habit(-6, 9)
    exposure = snow_load(layout, level, angle)
    load = snow * exposure
    weather = Random(f"storm/{layout}/{level}/{angle}")
    # Scale the cantilever deflection by the carried mass. The socket stays
    # fixed. Use the local reach and original side landmarks for the lever.
    flex = (.35*length + .48*(tip-joint)) * load * habit(.79,1.15)

    def stem(t):
        rest = rise*t + lift*t**4 + crown*sin(pi*t)
        bend = flex*t*t*(1.5-.5*t) + lift*.78*load*t**4
        return origin + along*(t*length) + across*(bow*t*t) + UP*(rest-bend)

    limb(branches, [stem(t) for t in (0, .23, .58, .83, 1)],
         [r * scale for r in (4.6, 3.9, 2.7, 1.3, .22)])
    # A single ridge, then paired but staggered side shoots. Their bases
    # overlap, while the hanging ends separate into fingers in projection.
    clay.sweep(lambda t: stem(.07 + .93 * t) + UP * (9 * scale * sin(pi * t)),
               scale * 18, scale * 13, pick(-.4, .4), "ridge", load)
    rows = 6 if reach > 100 else 5 if reach > 45 else 3
    for side in (-1, 1):
        drift = weather.uniform(-.22, .13)
        for j in range(rows):
            f = j / rows
            at = .14 + .79 * f + pick(-.045, .045)
            base = stem(at)
            span = min(length * (1 - at) * .93, length * pick(.18, .43))
            spread = length * side * pick(.19, .36) * (1 - .53 * f)
            retained = snow * max(0, min(1, exposure + drift + weather.uniform(-.26,.18)))
            if weather.random() < .18:
                retained *= .13
            weight = scale * (1 - .38*f) * pick(.87,1.2)
            # Lateral fans fork above and below the parent axis. A sheltered
            # shoot can still point up beneath a heavily loaded neighbour.
            pitch = weight*(pick(-18,19) + 9 - 15*age)
            curl = weight*pick(5,18)
            sag = weight * retained * pick(22,44) * (1.18 if layout == "H" else 1)
            slope = (stem(at+.02).z-stem(at-.02).z)/(.04*length)

            def shoot(t):
                turn = along*span*t + across*spread*(1.36*t-.36*t*t)
                dz = (.53*slope*span + pitch)*t + curl*(1-retained)*t**3 - sag*t*t
                return base + turn + UP*dz

            limb(shoots, [shoot(t) for t in (0, .44, .77, 1)],
                 [r * weight for r in (2, 1.4, .75, .18)])
            # Forks share a shoulder, then break into uneven hanging ends.
            # Keep a separate stream so changing a fork never moves its siblings.
            fork = Random(f"spray/{layout}/{level}/{angle}/{side}/{j}")
            breadth = weight * fork.uniform(.70, 1.21)
            clay.sweep(lambda t: shoot(t) + UP * (weight * (5 + 4 * sin(pi * t)) * (1 - t*t)),
                       10 * breadth, 8 * breadth, side * pick(.18, .62), "shoot", retained)
            if reach < 30:
                continue
            cross = UP.cross(along * span + across * spread).normalized()
            for k in range(fork.choice((2, 3, 4, 5))):
                direction = side if k % 2 else -side
                start = fork.uniform(.22, .42) + .092 * k
                end = min(1, start + fork.uniform(.23, .43))
                offset = cross * (direction * weight * fork.uniform(7, 16))
                hang = weight * (fork.uniform(-13, 12) + 12*retained)

                def twig(t):
                    return shoot(start + (end - start) * t) + offset * t - UP * hang * t * t

                limb(shoots, [twig(t) for t in (0, .55, 1)], [weight, .6 * weight, .12 * weight])
                size = breadth * fork.uniform(3, 6)
                clay.sweep(lambda t: twig(t) + UP * size * (1 - t),
                           size, size * .83, direction * .45, "twig", retained)


def inner_shoots(layout, branches, cover, snow):
    """Uneven secondary axes grow into the light between successive whorls."""
    levels = STRUCTURE[layout]
    count = {"A": 9, "B": 8, "C": 9, "D": 5, "E": 5, "F": 7, "G": 10, "H": 6}[layout]
    gaps = [(i,reach,lower,levels[i+1][2]) for i,(_,reach,lower) in enumerate(levels[:-1])]
    # Smaller retained lower branches form the broken skirt of a full crown.
    if layout in ("A", "B", "C", "G"):
        _, reach, bottom = levels[0]
        gaps.append((-1,reach*.87,555,bottom))
    for level, reach, lower, upper in gaps:
        rng = Random(f"interwhorl/{layout}/{level}")
        # A tall interval has several years' worth of irregular side growth.
        bands = max(1, round((lower - upper)/43))
        n = max(3, round(count*(.66+.46*reach/158)) + rng.randint(-1,1)) * bands
        phase = rng.uniform(0, 2*pi)
        for i in range(n):
            a = phase + i*2.39996 + rng.uniform(-.32,.32)
            y = upper + (lower-upper)*(i+rng.uniform(.05,.95))/n
            start = spine(y,layout)
            along = Vector((sin(a), -cos(a), 0))
            side = UP.cross(along)
            length = reach*rng.uniform(.52,.97)
            if layout == "F":
                length *= .74 + .26*along.x
            if layout == "H" and level < 4 and along.x > .25:
                length *= .54
            size = (reach/158)**.72 * rng.uniform(.76,1.09)
            # Most interior sprays stay dark. Put catches of powder on the
            # longest exposed forks and leave windows to the sky elsewhere.
            retained = snow*rng.uniform(.09,.45)
            if length > .68*reach and rng.random() < .76:
                retained += snow*rng.uniform(.19,.48)
            tilt = length*(rng.uniform(-.27,.24)+.12-.21*(y-35)*PX)
            if level == -1:
                tilt = max(tilt,-8.)
            lift = length*rng.uniform(.08,.23)
            bow = length*rng.uniform(-.19,.19)

            if level == -1:
                retained = min(retained,.56)

            def branch(t):
                z = tilt*t + lift*t**4*(1-retained) - length*.42*retained*t*t
                return start + length*t*along + side*bow*t*t + UP*z

            limb(branches, [branch(t) for t in (0, .58, 1)], [2.6*size, 1.45*size, .2])
            cover.sweep(branch, 15*size, 10*size, .16, "ridge", retained)
            for j in range(8):
                at = .09 + j*.10 + rng.uniform(-.035,.035)
                offset = side * (-1 if j%2 else 1) * length * rng.uniform(.16,.37)
                rise = size*rng.uniform(-26,27)
                bend = size*(rng.uniform(-9,9) - retained*24)
                roll = rng.uniform(-.83,.83)

                def shoot(t):
                    return branch(at + .23*t) + offset*t + UP*(rise*t+bend*t*t)

                limb(branches, [shoot(t) for t in (0, .55, 1)], [.94*size, .52*size, .12])
                cover.sweep(shoot, 10*size, 7*size, roll, "shoot", retained*rng.uniform(.36,1.04))


def tree(layout, x, envelope=Clay, snow=1.0):
    parent = link(f"Spruce_{layout}", None, None)
    parent.location.x = x
    trunk = wood(f"{layout}_Leader", parent)
    heights = [610, 597, 557] + [y for _, _, y in STRUCTURE[layout]] + [35]
    radii = [12, 8.7, 7.6, 7, 6, 5, 4.4, 3.9, 3, 2.6, 2.1, 1.7, .46]
    if layout in GROWTH:
        girth = {"C": .81, "D": .64, "E": .86, "H": 1.14}.get(layout, 1)
        radii = [girth*(.46 + 7.6*((y-35)*PX)**.86) for y in heights]
        radii[0] *= 1.48
    limb(trunk, [spine(y, layout) for y in heights], radii)
    if layout in ("E","H"):
        for i in range(7 if layout == "E" else 4):
            base = spine(545-19*i, layout)
            direction = Vector((sin(2.4*i), cos(2.4*i), -.35))
            end = base + direction*(14+9*(i%3))
            limb(trunk, [base, base.lerp(end,.45)-UP*2, end], [2.8,1.7,.6])
    for level, angles in enumerate(LAYOUTS[layout]):
        label = f"{layout}_{level + 1:02}"
        branches = wood(label + "_Arms", parent)
        shoots = wood(label + "_Shoots", parent)
        clay = envelope()
        for angle in angles:
            arm(layout, level, angle, branches, shoots, clay, snow)
        clay.attach(label + "_Clay", parent)
    inner = envelope()
    inner_shoots(layout, wood(layout + "_Inner", parent), inner, snow)
    inner.attach(layout + "_Inner_Clay", parent)
    return parent


def build():
    OUT.mkdir(parents=True, exist_ok=True)
    if not bpy.app.background and Path(bpy.data.filepath).parent != OUT:
        raise RuntimeError("Open the saved Lab workspace before rebuilding")
    for obj in list(bpy.context.scene.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.orphans_purge(do_recursive=True)
    tree("A", -.34)
    tree("B", .34)
    for area in bpy.context.screen.areas if bpy.context.screen else []:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.overlay.show_overlays = False
            space.shading.type = "SOLID"
            space.shading.show_cavity = True
            view = space.region_3d
            view.view_perspective = "ORTHO"
            view.view_rotation = Euler((radians(80), 0, 0)).to_quaternion()
            view.view_location = (0, 0, .5)
            view.view_distance = 1.28
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "Spruce-clay.blend"), check_existing=False)
    bpy.ops.export_scene.gltf(filepath=str(OUT / "Spruce-clay.glb"), export_format="GLB",
                              export_apply=True, export_yup=True, export_animations=False)


if __name__ == "__main__":
    build()
