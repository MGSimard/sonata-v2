"""After Hours entrance. Millimetres in the joinery, metres in the room. The room faces -Y."""
import json
from math import cos, sin, tau
from pathlib import Path
import sys

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "assets/after-hours/door"
PLAN = json.loads((ROOT / "src/graphics/door.json").read_text())
W, H, GAP, JAMB, SILL = (PLAN[k]*1000 for k in ("width", "height", "gap", "jamb", "undercut"))
PIN = Vector((-W/2-GAP/2, -11, 0))


def link(name, data=None, parent=None):
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    return obj


def finish(name, rgb, metal=0., roughness=.42):
    mat = bpy.data.materials.new(name)
    mat["finish"] = name
    mat.diffuse_color = (*rgb, 1)
    mat.metallic, mat.roughness = metal, roughness
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    for key, value in [("Base Color", mat.diffuse_color), ("Metallic", metal), ("Roughness", roughness)]:
        shader.inputs[key].default_value = value
    return mat


def part(parent, name, mat, vertices, faces, bevel):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([Vector(p)*.001 - parent.location for p in vertices], [], faces, shade_flat=True)
    mesh.update()
    mesh.materials.append(mat)
    obj = link(name, mesh, parent)
    if bevel:
        edge = obj.modifiers.new("Eased edges", "BEVEL")
        edge.width, edge.segments = bevel*.001, 3
        edge.harden_normals = True
        obj.modifiers.new("Face normals", "WEIGHTED_NORMAL")
    return obj


def block(parent, name, mat, x, y, z, width, depth, height, bevel=1.):
    points = [(x+i*width/2, y+j*depth/2, z+k*height/2)
              for k in (-1, 1) for i, j in ((-1,-1),(1,-1),(1,1),(-1,1))]
    faces = [(3,2,1,0),(4,5,6,7)] + [(i,(i+1)%4,4+(i+1)%4,4+i) for i in range(4)]
    return part(parent, name, mat, points, faces, bevel)


def turn(parent, name, mat, a, b, radius, bevel=.4):
    axis = (Vector(b)-Vector(a)).normalized()
    u = axis.orthogonal().normalized()
    v = axis.cross(u)
    n = 48
    points = [Vector(p) + radius*(u*cos(tau*i/n)+v*sin(tau*i/n)) for p in (a,b) for i in range(n)]
    faces = [tuple(reversed(range(n))),tuple(range(n,2*n))]
    faces.extend((i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n))
    return part(parent, name, mat, points, faces, bevel)


def model(m):
    frame = link("After Hours | Entrance")
    leaf = link("Door | Inward swing", parent=frame)
    leaf.location = PIN*.001
    half, head = W/2+GAP, H+SILL+GAP
    # The jambs line the actual cut in the wall. The rear stops close the sightline around the leaf.
    for sign in (-1,1):
        block(frame, "Jamb", m["frame"], sign*(half+JAMB/2), 58, head/2, JAMB, 132, head, 1.5)
        block(frame, "Stop", m["shadow"], sign*(half-7), 55, head/2, 14, 20, head, .7)
        block(frame, "Casing", m["frame"], sign*(half+36), -6, head/2, 52, 16, head, 1.7)
        block(frame, "Outer step", m["bead"], sign*(half+65), -3, head/2, 8, 10, head)
    block(frame, "Head", m["frame"], 0, 58, head+JAMB/2, 2*(half+JAMB), 132, JAMB, 1.5)
    block(frame, "Head stop", m["shadow"], 0, 55, head-7, 2*half-28, 20, 14, .7)
    block(frame, "Lintel casing", m["rail"], 0, -6, head+31, 2*half+124, 16, 62, 1.7)
    block(frame, "Lintel edge", m["bead"], 0, -3, head+65, 2*half+138, 10, 8)
    block(frame, "Threshold", m["threshold"], 0, 51, 1.75, 2*half, 132, 3.5, 1.2)

    # A single recessed field is bounded by two stiles and cross-grain rails.
    stile, lower, upper = 114, 176, 114
    inner = W-2*stile
    h = H-upper-lower
    centre = SILL+lower+h/2
    for sign in (-1,1):
        block(leaf, "Stile", m["stile"], sign*(W-stile)/2, 21, SILL+H/2, stile, 46, H, 1.7)
    block(leaf, "Bottom rail", m["cross"], 0, 21, SILL+lower/2, inner, 46, lower, 1.3)
    block(leaf, "Top rail", m["cross"], 0, 21, SILL+H-upper/2, inner, 46, upper, 1.3)
    block(leaf, "Field", m["veneer"], 0, 21, centre, inner, 22, h, 1.5)
    for sign in (-1,1):
        block(leaf, "Vertical bead", m["bead"], sign*(inner/2-9), 10, centre, 18, 21, h, 3.4)
        block(leaf, "Horizontal bead", m["bead"], 0, 10, centre+sign*(h/2-9), inner-36, 21, 18, 3.4)

    # Three working hinge axes are collinear. Alternate knuckles belong to the frame and the leaf.
    for z in (226, 1110, H-186):
        for i in range(5):
            low = z-50+i*20
            turn(frame if i%2 == 0 else leaf, "Hinge barrel", m["brass"], (*PIN.xy,low), (*PIN.xy,low+19.6), 6.5)
        for parent, dx in ((frame,-4.5),(leaf,4.5)):
            block(parent, "Hinge return", m["brass"], PIN.x+dx,-5,z,3,11,96,.6)

    lockset(leaf, m)
    return frame, leaf


def lockset(leaf, m):
    x, z = W/2-63, 1035
    brass, dark = m["brass"], m["ebony"]
    for y, sign in [(-2,-1),(44,1)]:
        def spindle(name, material, a, b, r):
            turn(leaf, name, material, (x,y+sign*a,z), (x,y+sign*b,z), r)
        spindle("Rose", dark, 0, 2, 28)
        spindle("Stepped brass", brass, 2, 6, 26.5)
        spindle("Collar", brass, 6, 12, 16.5)
        spindle("Neck", brass, 12, 62, 10.5)
        for dx in (-21,21):
            turn(leaf, "Screw", brass, (x+dx,y+sign*6,z), (x+dx,y+sign*7,z), 2.7)
            block(leaf, "Slot", dark, x+dx,y+sign*7,z,3.75,.2,.65,.05)
        for a,b,r,mat in [(-7,21,11.8,brass),(21,119,11,dark),(119,124,11.7,brass),(124,131,10.5,dark)]:
            turn(leaf, "Return lever", mat, (x-a,y+sign*60,z), (x-b,y+sign*60,z), r, .85)


def studio(scene):
    camera = link("Door study", bpy.data.cameras.new("Door study"))
    camera.data.lens = 63
    camera.location = (-2.12, -4.18, 1.59)
    camera.rotation_euler = (Vector((0,0,1.07))-camera.location).to_track_quat("-Z","Y").to_euler()
    scene.camera = camera
    scene.render.resolution_x, scene.render.resolution_y = 960, 1080
    scene.render.resolution_percentage = 100
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.region_3d.view_perspective = "CAMERA"
            space.region_3d.view_camera_zoom = 19
            space.overlay.show_overlays = False
            space.shading.type = "SOLID"
            space.shading.color_type = "MATERIAL"
            space.shading.show_cavity = True


def build(clay=False):
    WORK.mkdir(parents=True, exist_ok=True)
    stage = "Clay" if clay else "Walnut"
    path = WORK / (f"Door-{stage}.blend" if bpy.app.background else "Door.blend")
    if not bpy.app.background and Path(bpy.data.filepath) != path:
        raise RuntimeError("Open the dedicated Door.blend workspace")
    scene = bpy.data.scenes.new("After Hours | Door " + stage)
    bpy.context.window.scene = scene
    grey = finish("Clay", (.42,.41,.4)) if clay else None
    wood = {"frame":(.076,.034,.018), "rail":(.076,.034,.018), "shadow":(.009,.005,.003),
            "stile":(.148,.065,.034), "cross":(.148,.065,.034), "bead":(.054,.024,.012),
            "veneer":(.19,.088,.042), "ebony":(.015,.009,.006), "threshold":(.057,.032,.019)}
    m = {k:grey or finish(k, v) for k,v in wood.items()}
    m["brass"] = grey or finish("brass", (.69,.38,.134), .88, .28)
    frame, leaf = model(m)
    studio(scene)
    for obj in [frame, *frame.children_recursive]:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = leaf
    bpy.context.view_layer.update()
    output = WORK / "Clay.glb" if clay else ROOT / "public/after-hours/door.glb"
    output.parent.mkdir(parents=True, exist_ok=True)
    if "FINISHED" not in bpy.ops.export_scene.gltf(
            filepath=str(output), export_format="GLB", use_active_scene=True, use_selection=True, export_apply=True,
            export_yup=True, export_normals=True, export_extras=True, export_lights=False, export_cameras=False,
            check_existing=False):
        raise RuntimeError("Door export failed")
    if "FINISHED" not in bpy.ops.wm.save_as_mainfile(filepath=str(path), check_existing=False):
        raise RuntimeError("Working file save failed")
    return {"output":str(output), "scene":scene.name, "pivot":leaf.name, "components":len(frame.children_recursive)}


if __name__ == "__main__":
    build("--clay" in sys.argv)
