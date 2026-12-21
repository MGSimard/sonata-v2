"""After Hours wool rug. A shaped pile and bound edge, with the pattern from rug.mjs."""
import json
from math import copysign, sin, sqrt
from pathlib import Path
import sys

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "assets/after-hours/rug"
PLAN = json.loads((ROOT / "src/graphics/rug.json").read_text())
WIDTH, LENGTH, PILE = (PLAN[k] for k in ("width", "depth", "height"))


def link(name, data):
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def row(span):
    # Follow the cord around the edge, over its crown and up into the pile.
    steps = int(span/.038)
    binding = [(0.,.0005), (0.,.004), (.0007,.006), (.0025,.008),
               (.005,.0086), (.008,.0075), (.0095,.008), (.011,.010),
               (.013,.0114), (.016,PILE), (.024,PILE)]
    middle = [(.04+(span-.08)*i/steps, PILE) for i in range(steps+1)]
    return binding + middle + [(span-d,z) for d,z in reversed(binding)]


def rug():
    across, down = row(WIDTH), row(LENGTH)
    vertices, faces, coords = [], [], []
    for j,(v,b) in enumerate(down):
        for i,(u,a) in enumerate(across):
            x, y = u-WIDTH/2, v-LENGTH/2
            edge = min(u, WIDTH-u, v, LENGTH-v)
            # Round off the four tips and let the edges wander by a few millimetres.
            dx = max(0., abs(x)-WIDTH/2+.019)
            dy = max(0., abs(y)-LENGTH/2+.019)
            if dx and dy:
                x -= copysign(dx*(1-sqrt(1-.5*(dy/.019)**2)), x)
                y -= copysign(dy*(1-sqrt(1-.5*(dx/.019)**2)), y)
            x += .0025*sin(7*y+3*x) + .0011*sin(31*y+x)
            y += .002*sin(9*x-2*y) + .0008*sin(43*x-y)
            z = min(a,b)
            z += (1-min(edge/.16,1))*(.0008+.0005*sin(15*x+11*y)+.0003*sin(26*y-45*x))
            vertices.append((x,y,z))
            coords.append((u/WIDTH,v/LENGTH))
            if i and j:
                d = len(vertices)-1
                c = d-len(across)
                faces.append((c-1,c,d,d-1))
    mesh = bpy.data.meshes.new("Wool and binding")
    mesh.from_pydata(vertices, [], faces, shade_flat=False)
    mesh.update()
    uv = mesh.uv_layers.new(name="Pattern")
    for loop in mesh.loops:
        uv.data[loop.index].uv = coords[loop.vertex_index]
    return link("After Hours | Rug", mesh)


def studio(scene, clay):
    camera = link("Rug study", bpy.data.cameras.new("Rug study"))
    if clay:
        camera.location = (1.86,-2.44,.17)
        target = Vector((1.37,-1.88,0))
        camera.data.lens = 32
    else:
        camera.location = (0,0,5)
        target = Vector((0,0,0))
        camera.data.type = "ORTHO"
        camera.data.ortho_scale = 4.34
    camera.rotation_euler = (target-camera.location).to_track_quat("-Z","Y").to_euler()
    scene.camera = camera
    scene.render.resolution_x, scene.render.resolution_y = (1400,760) if clay else (950,1160)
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
            space.shading.light = "STUDIO" if clay else "FLAT"
            space.shading.color_type = "MATERIAL" if clay else "TEXTURE"
            space.shading.show_cavity = clay


def build(clay=False):
    WORK.mkdir(parents=True, exist_ok=True)
    stage = "Clay" if clay else "Wool"
    path = WORK / (f"Rug-{stage}.blend" if bpy.app.background else "Rug.blend")
    if not bpy.app.background and Path(bpy.data.filepath) != path:
        raise RuntimeError("Open the dedicated Rug.blend workspace")
    scene = bpy.data.scenes.new("After Hours | Rug " + stage)
    bpy.context.window.scene = scene
    cloth = rug()
    mat = bpy.data.materials.new(stage)
    mat.diffuse_color = (.42,.4,.38,1)
    if not clay:
        mat.use_nodes = True
        nodes = mat.node_tree.nodes
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(str(WORK / "Madder.jpg"))
        # 2048 px along the rug is as fine as the room shows it.
        width, depth = tex.image.size
        tex.image.scale(round(width * 2048 / max(width, depth)), round(depth * 2048 / max(width, depth)))
        tex.image.pack()
        nodes.active = tex
        shader = nodes.get("Principled BSDF")
        shader.inputs["Roughness"].default_value = .94
        mat.node_tree.links.new(tex.outputs["Color"], shader.inputs["Base Color"])
    cloth.data.materials.append(mat)
    studio(scene, clay)
    cloth.select_set(True)
    bpy.context.view_layer.objects.active = cloth
    bpy.context.view_layer.update()
    output = WORK / "Clay.glb" if clay else ROOT / "public/after-hours/rug.glb"
    output.parent.mkdir(parents=True, exist_ok=True)
    if "FINISHED" not in bpy.ops.export_scene.gltf(
            filepath=str(output), export_format="GLB", use_active_scene=True, use_selection=True,
            export_yup=True, export_normals=True, export_texcoords=True, export_image_format="WEBP", export_image_quality=90,
            export_cameras=False, export_lights=False, check_existing=False):
        raise RuntimeError("Rug export failed")
    if "FINISHED" not in bpy.ops.wm.save_as_mainfile(filepath=str(path), check_existing=False):
        raise RuntimeError("Rug save failed")
    return {"output":str(output), "scene":scene.name, "extent":list(cloth.dimensions)}


if __name__ == "__main__":
    build("--clay" in sys.argv)
