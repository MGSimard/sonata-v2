"""After Hours. The curtain wall is at Y=0 and the room is on the +Y side. Metres."""
import json
from math import cos, exp, sin, sqrt
from pathlib import Path
import sys

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "assets/after-hours/window"
PLAN = json.loads((ROOT / "src/graphics/window.json").read_text())


def link(name, data=None, parent=None):
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    return obj


def finish(name, colour, clay):
    mat = bpy.data.materials.new(name)
    mat["finish"] = name
    mat.diffuse_color = (*((.42,.41,.40) if clay else colour), 1)
    mat.roughness = .82 if name == "velvet" else .45
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Roughness"].default_value = mat.roughness
    return mat


def part(root, name, mat, points, faces, smooth=False):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces, shade_flat=not smooth)
    mesh.materials.append(mat)
    mesh.update()
    return link(name, mesh, root)


def window(root, clay):
    wood = finish("walnut", (.08,.032,.016), clay)
    trim = finish("stop", (.018,.011,.008), clay)
    glass = finish("pane", (.009,.036,.083), False)
    left, right, sill, head, recess = (PLAN[k] for k in ("left","right","sill","head","recess"))

    # Run a stepped section around four mitred corners. The glazing sits behind the stop.
    def ring(inset, y):
        return [(left+inset,y,sill+inset), (left+inset,y,head-inset),
                (right-inset,y,head-inset), (right-inset,y,sill+inset)]

    def casing(name, mat, section):
        verts = [point for inset,y in section for point in ring(inset,y)]
        faces = []
        for i in range(0, len(verts)-4, 4):
            for k in range(4):
                a, b = i+k, i+(k+1)%4
                faces.append((a,b,b+4,a+4))
        part(root, name, mat, verts, faces)

    casing("Walnut reveal", wood, [(-.024,0), (-.024,.008), (-.022,.01), (.008,.01),
                                  (.011,.007), (.011,-.076), (.014,-.079), (.041,-.079),
                                  (.044,-.082), (.044,-recess)])
    casing("Glazing bead", trim, [(.044,-.097), (.054,-.097), (.056,-.099), (.056,-recess)])
    part(root, "Fixed light", glass, ring(.042,-recess), [(0,1,2,3)])


STEPS = 20  # Samples between a valley and the next crest


def section(start, end, folds, phase, t):
    """Horizontal cut through the velvet, from the heading (t=1) to the hem (t=0)."""
    pitch = (end-start)/(2*folds)
    free = (1-t)**1.25
    foot = exp(-t*12)
    turns = []
    for i in range(2*folds+1):
        # The tape holds the top in line. The weight below pulls the folds open by
        # slightly different amounts. Neighbouring crests share the same slow drift.
        a = phase+i*1.09
        spread = (i/folds-1)*(.011*free+.006*foot)
        sway = sin(a+1.4*t)*(.002+.009*free) + .005*sin(i*.51+t*3+phase)
        x = start + i*pitch + spread + sway
        settle = .004*cos(a*.73+t*4) + free*.006*sin(i*1.79+phase)
        if i%2:
            y = .153 + settle + .005*cos(a+1.8*t) + foot*.008
            radius = .040 + .006*sin(a+2*t) + .005*free
        else:
            y = .031 + settle + .004*free + foot*.012
            radius = .026 + .005*cos(a-t)
        turns.append((x,y,radius))

    for i, ((x,y,r),(xx,yy,rr)) in enumerate(zip(turns,turns[1:])):
        # Horizontal Bezier tangents give the cloth a broad round nose even when
        # a deep return is packed into a narrow space. R = 3*handle²/(2*depth).
        scale = 2*abs(yy-y)/3
        left, right = x+sqrt(r*scale), xx-sqrt(rr*scale)
        for step in range(STEPS):
            u = step/STEPS
            v = 1-u
            yield (v**3*x + 3*v*v*u*left + 3*v*u*u*right + u**3*xx,
                   y + u*u*(3-2*u)*(yy-y))
    yield turns[-1][:2]


def drape(root, name, mat, start, end, count, phase):
    columns = count*2*STEPS
    # Keep the weave coordinate attached to the cloth, including the folded hem.
    top = list(section(start, end, count, phase, 1.))
    along = [0.]
    for a,b in zip(top,top[1:]):
        along.append(along[-1]+(Vector(b)-Vector(a)).length)
    drop = PLAN["drop"]
    levels = [.0,.001,.0025,.006,.014,.024,.027,.028,.029,.030,.032,.041,.057]
    levels += [.08+i*.84/30 for i in range(31)] + [.956,.98,.99,1.]
    vertices, coords, faces = [], [], []
    for row,t in enumerate(levels):
        line = list(section(start, end, count, phase, t))
        for col,(x,y) in enumerate(line):
            s = along[col]
            # Roll the fabric under at the floor and draw in the blind stitch.
            before = Vector(line[max(0,col-1)])
            after = Vector(line[min(columns,col+1)])
            dx, dy = (after-before).normalized()
            edge = .0017*exp(-t*drop/.002) + .0011*exp(-((t-.029)/.0013)**2)
            ease = .0019*sin(39*s + phase + t*18)*exp(-t*16)
            x, y = x+dy*(edge+ease), y-dx*(edge+ease)
            hem = .0055+.0024*sin(s*14+phase)+.0017*cos(s*32)
            z = hem*(1-t) + drop*t
            vertices.append((x,y,z))
            coords.append((s,drop*t))
            if row and col:
                d = len(vertices)-1
                a = d-columns-2
                faces.append((a,d-1,d,a+1))
    cloth = part(root, name, mat, vertices, faces, smooth=True)
    uv = cloth.data.uv_layers.new(name="Cloth metres")
    for loop in cloth.data.loops:
        uv.data[loop.index].uv = coords[loop.vertex_index]
    lining = cloth.modifiers.new("Returned velvet edges", "SOLIDIFY")
    lining.thickness = .0028
    lining.offset = -1


def studio(scene, side=False):
    camera = link("Window study", bpy.data.cameras.new("Window study"))
    camera.data.lens = 60
    camera.location = (2.65,4.5,1.43) if side else (0,5.25,1.3)
    camera.rotation_euler = (Vector((.05,0,1.31))-camera.location).to_track_quat("-Z","Y").to_euler()
    scene.camera = camera
    scene.render.resolution_x, scene.render.resolution_y = 940, 1080
    scene.render.resolution_percentage = 100
    if bpy.app.background:
        return
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.region_3d.view_perspective = "CAMERA"
            space.region_3d.view_camera_zoom = 22
            space.overlay.show_overlays = False
            space.shading.type = "SOLID"
            space.shading.color_type = "MATERIAL"
            space.shading.show_cavity = True


def build(clay=False):
    WORK.mkdir(parents=True, exist_ok=True)
    stage = "Clay" if clay else "Velvet"
    path = WORK / (f"Window-{stage}.blend" if bpy.app.background else "Window.blend")
    if not bpy.app.background and Path(bpy.data.filepath) != path:
        raise RuntimeError("Open the dedicated Window.blend workspace")
    scene = bpy.data.scenes.new("After Hours | Window " + stage)
    bpy.context.window.scene = scene
    root = link("After Hours | Window")
    window(root, clay)
    fabric = finish("velvet", (.102,.014,.015), clay)
    a,b = PLAN["parting"]
    drape(root, "Nook curtain", fabric, -.78, a, 2, 1.7)
    drape(root, "Long curtain", fabric, b, .90, 8, .11)
    studio(scene, side=not clay)
    for obj in [root, *root.children_recursive]:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = root
    bpy.context.view_layer.update()
    output = WORK / "Clay.glb" if clay else ROOT / "public/after-hours/window.glb"
    output.parent.mkdir(parents=True, exist_ok=True)
    if "FINISHED" not in bpy.ops.export_scene.gltf(
            filepath=str(output), export_format="GLB", use_active_scene=True, use_selection=True,
            export_apply=True, export_yup=True, export_normals=True, export_texcoords=True,
            export_extras=True, export_lights=False, export_cameras=False, check_existing=False):
        raise RuntimeError("Window export failed")
    if "FINISHED" not in bpy.ops.wm.save_as_mainfile(filepath=str(path), check_existing=False):
        raise RuntimeError("Window save failed")
    return {"file":str(output), "scene":scene.name, "parts":len(root.children_recursive)}


if __name__ == "__main__":
    build("--clay" in sys.argv)
