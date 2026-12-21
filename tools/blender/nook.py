"""After Hours. Walnut battens on felt. +Y looks into the room, +X toward the window."""
import json
from math import cos, sin
from pathlib import Path
import sys

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "assets/after-hours/nook"
PLAN = json.loads((ROOT / "src/graphics/nook.json").read_text())
R, STRAIGHT, HEIGHT = (PLAN[k] for k in ("radius", "straight", "height"))
COUNT, PITCH, WIDTH, DEPTH, FELT = (PLAN[k] for k in ("count", "pitch", "width", "projection", "felt"))


def link(name, data, parent=None):
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    return obj


def finish(name, color, roughness):
    mat = bpy.data.materials.new(name)
    mat["finish"] = name
    mat.diffuse_color = (*color, 1)
    mat.roughness = roughness
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Roughness"].default_value = roughness
    return mat


def point(s, across, depth, z):
    # Each face lies flat on its own tangent to the bent lining.
    a = max(s-STRAIGHT, 0.) / R
    x = max(STRAIGHT-s, 0.) - (R-depth)*sin(a)
    y = R - (R-depth)*cos(a)
    return (x + across*cos(a), y - across*sin(a), z)


def lining(root, mat):
    end = COUNT*PITCH
    path = [0., STRAIGHT] + [STRAIGHT+(end-STRAIGHT)*i/20 for i in range(1,21)]
    profile = [(0.,0.), (FELT,0.), (FELT,HEIGHT), (0.,HEIGHT)]
    verts = [point(s,0.,d,z) for s in path for d,z in profile]
    faces = [(0,1,2,3)]
    for start in range(0,len(verts)-4,4):
        for i in range(4):
            a, b = start+i, start+(i+1)%4
            faces.append((a,a+4,b+4,b))
    faces.append(tuple(reversed(range(len(verts)-4,len(verts)))))
    mesh = bpy.data.meshes.new("Bending felt")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    mesh.materials.append(mat)
    uv = mesh.uv_layers.new(name="Lining")
    for loop in mesh.loops:
        i = loop.vertex_index
        uv.data[loop.index].uv = (path[i//4], verts[i][2])
    return link("Charcoal felt", mesh, root)


def battens(root, mat):
    verts, faces, coords = [], [], []
    half = WIDTH/2
    # A slight embed seats both edges in the felt where it curves.
    profile = [(-half,-.0005),(half,-.0005),(half,DEPTH),(-half,DEPTH)]
    for i in range(COUNT):
        base = len(verts)
        for z in (.005,HEIGHT-.005):
            for x,d in profile:
                verts.append(point((i+.5)*PITCH,x,FELT+d,z))
                # One integer interval per board. Keep local section coordinates
                # through the bevel so the grain and the edge shading turn together.
                coords.append((i+.5+x, d/DEPTH))
        faces.extend([(base+3,base+2,base+1,base),tuple(range(base+4,base+8))])
        for j in range(4):
            a, b = base+j, base+(j+1)%4
            faces.append((a,b,b+4,a+4))
    mesh = bpy.data.meshes.new("Quarter-sawn walnut")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    mesh.materials.append(mat)
    uv = mesh.uv_layers.new(name="Section")
    for loop in mesh.loops:
        uv.data[loop.index].uv = coords[loop.vertex_index]
    obj = link("Walnut battens", mesh, root)
    edge = obj.modifiers.new("Soft arris", "BEVEL")
    edge.width, edge.segments = .002, 4
    edge.harden_normals = True
    obj.modifiers.new("Face normals", "WEIGHTED_NORMAL")
    return obj


def studio(scene, clay):
    camera = link("Slat study", bpy.data.cameras.new("Slat study"))
    camera.location = (.83, .85, 3.03) if clay else (2.15, 3.38, 1.55)
    target = Vector((.02,.03,2.46) if clay else (.32,0,1.31))
    camera.rotation_euler = (target-camera.location).to_track_quat("-Z","Y").to_euler()
    camera.data.lens = 36 if clay else 44
    scene.camera = camera
    scene.render.resolution_x, scene.render.resolution_y = (1400,750) if clay else (940,1200)
    scene.render.resolution_percentage = 100
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.display.shading.show_cavity = True
    if bpy.app.background:
        return
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.region_3d.view_perspective = "CAMERA"
            space.region_3d.view_camera_zoom = 20
            space.overlay.show_overlays = False
            space.shading.type = "SOLID"
            space.shading.light = "STUDIO"
            space.shading.color_type = "MATERIAL"
            space.shading.show_cavity = True


def build(clay=False):
    WORK.mkdir(parents=True, exist_ok=True)
    stage = "Clay" if clay else "Walnut"
    path = WORK / (f"Nook-{stage}.blend" if bpy.app.background else "Nook.blend")
    if not bpy.app.background and Path(bpy.data.filepath) != path:
        raise RuntimeError("Open the dedicated Nook.blend workspace")
    scene = bpy.data.scenes.new("After Hours | Nook " + stage)
    bpy.context.window.scene = scene
    root = link("After Hours | Slatted wall", None)
    grey = (.42,.4,.38)
    liner = lining(root, finish("felt", grey if clay else (.005,.003,.002), .96))
    wood = battens(root, finish("walnut", grey if clay else (.336,.129,.045), .46))
    studio(scene, clay)
    for obj in (root, liner, wood):
        obj.select_set(True)
    bpy.context.view_layer.objects.active = wood
    bpy.context.view_layer.update()
    output = WORK / "Clay.glb" if clay else ROOT / "public/after-hours/nook.glb"
    output.parent.mkdir(parents=True, exist_ok=True)
    if "FINISHED" not in bpy.ops.export_scene.gltf(
            filepath=str(output), export_format="GLB", use_active_scene=True, use_selection=True,
            export_apply=True, export_yup=True, export_normals=True, export_texcoords=True,
            export_extras=True, export_cameras=False, export_lights=False, check_existing=False):
        raise RuntimeError("Slat export failed")
    if "FINISHED" not in bpy.ops.wm.save_as_mainfile(filepath=str(path), check_existing=False):
        raise RuntimeError("Nook save failed")
    return {"output":str(output), "scene":scene.name, "extent":list(liner.dimensions)}


if __name__ == "__main__":
    build("--clay" in sys.argv)
