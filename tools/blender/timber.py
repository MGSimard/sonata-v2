"""After Hours. Lay walnut across the room, with +Y pointing toward the record wall."""
import hashlib
import json
from math import sqrt
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "assets/after-hours/timber"
PLAN = json.loads((ROOT / "src/graphics/timber.json").read_text())
NOOK = json.loads((ROOT / "src/graphics/nook.json").read_text())
WALL = PLAN["walls"]
SCAN = WORK / "walnut_veneer_02_diff_2k.jpg"
DIGEST = "e0fe7e76c288dae50a95a27ff7d3ab6040d3f0439f3eb6d61a3f53af84e132d7"


def link(name, data, parent=None):
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    return obj


def outline(x, radius):
    # The facing runs 10 mm under the curved wall. The extra radius covers
    # the chord between two samples at the tight end of a cut.
    dx = max(WALL["back"] + radius - x, 0.)
    return sqrt((radius+.01)**2 - dx**2) - radius


def limits(x):
    return (-WALL["curtains"] - outline(x, NOOK["radius"]),
            -WALL["shelves"] + outline(x, PLAN["shelfRadius"]))


def cuts(rng, low, high, previous):
    # Stagger the end joints between courses. Keep a usable length at either wall.
    def stagger(ends):
        return min((abs(a-b) for a in ends[1:-1] for b in previous[1:-1]), default=1.)

    candidates = []
    for _ in range(24):
        ends = [low, low + rng.uniform(.55, 1.99)]
        while high - ends[-1] > 2.1:
            ends.append(ends[-1] + min(rng.uniform(1.14, 1.98), high-ends[-1]-.59))
        ends.append(high)
        if stagger(ends) > .28:
            return ends
        candidates.append(ends)
    return max(candidates, key=stagger)


def surface(root, mat, overhead):
    rng = Random(1423 if overhead else 1831)
    name = "Ceiling veneer" if overhead else "Oiled floor"
    rows = PLAN["ceilingRows" if overhead else "floorRows"]
    width = (WALL["front"] - WALL["back"]) / rows
    z = NOOK["height"] if overhead else 0.
    # Distance from a joint, setback below the finished face and remaining light.
    # The ceiling leaves meet flush. Only the floorboards have a bevel.
    edge = [(0., 0., 1.)] if overhead else [
        (0., .00085, .52), (.00085, .00016, .74), (.0022, 0., .92), (.004, 0., 1.)]
    vertices, faces, uvs, colors = [], [], [], []
    ends = []
    for row in range(rows):
        left = WALL["back"] + row*width
        ends = limits(left) if overhead else cuts(rng, *limits(left), ends)
        for k, (a,b) in enumerate(zip(ends, ends[1:])):
            # Cut each board independently. A bend needs more samples only at the wall.
            curved = left < WALL["back"] + PLAN["shelfRadius"] and k in (0, len(ends)-2)
            xs = [(left+d,h,c) for d,h,c in edge]
            if curved:
                xs.extend((left+width*(j/16)**2,0.,1.) for j in range(1,16) if width*(j/16)**2 > edge[-1][0])
            xs.extend((left+width-d,h,c) for d,h,c in reversed(edge))
            offsets = [(d,h,c,False) for d,h,c in edge] + [(d,h,c,True) for d,h,c in reversed(edge)]
            u, v = rng.random(), rng.random()
            along = rng.choice([-1,1]) / rng.uniform(1.78, 2.91)
            across = rng.choice([-1,1]) / rng.uniform(1.14, 1.83)
            stain = rng.uniform(.84, 1.) if overhead else rng.uniform(.59, 1.)
            for i,(x,h,c) in enumerate(xs):
                bottom, top = limits(x)
                low = bottom if k == 0 else a
                high = top if k == len(ends)-2 else b
                for j,(d,drop,light,last) in enumerate(offsets):
                    y = high-d if last else low+d
                    height = max(h,drop)
                    vertices.append((x,y,z+height if overhead else z-height))
                    uvs.append((u+(y-a)*along, v+(x-left)*across))
                    tint = min(c,light) * stain
                    colors.append((tint,tint,tint,1.))
                    if i and j:
                        n = len(vertices)-1
                        m = n-len(offsets)
                        face = (m-1,n-1,n,m)
                        faces.append(face[::-1] if overhead else face)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces, shade_flat=True)
    mesh.update()
    mesh.materials.append(mat)
    layer = mesh.uv_layers.new(name="Walnut cut")
    for loop in mesh.loops:
        layer.data[loop.index].uv = uvs[loop.vertex_index]
    tint = mesh.color_attributes.new(name="Stain", type="FLOAT_COLOR", domain="POINT")
    tint.data.foreach_set("color", [v for rgba in colors for v in rgba])
    return link(name, mesh, root)


def finish(name, image):
    mat = bpy.data.materials.new(name)
    mat["finish"] = name
    mat.diffuse_color = (.42, .40, .38, 1.)
    if image:
        mat.use_nodes = True
        nodes = mat.node_tree.nodes
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = image
        nodes.active = tex
        shader = nodes.get("Principled BSDF")
        shader.inputs["Roughness"].default_value = .7 if name == "ceiling" else .51
        mat.node_tree.links.new(tex.outputs["Color"], shader.inputs["Base Color"])
    return mat


def studio(scene, clay):
    camera = link("Timber study", bpy.data.cameras.new("Timber study"))
    camera.location = (1.8, -1.84, .18) if clay else (1.87, -1.95, .91)
    target = Vector((1.46,-1.42,0.) if clay else (.94,-.91,0.))
    camera.rotation_euler = (target-camera.location).to_track_quat("-Z","Y").to_euler()
    camera.data.lens = 34
    scene.camera = camera
    scene.render.resolution_x, scene.render.resolution_y = 1440, 810
    scene.render.resolution_percentage = 100
    scene.render.engine = "BLENDER_WORKBENCH"

    def look(shading):
        shading.light = "STUDIO"
        shading.color_type = "MATERIAL" if clay else "TEXTURE"
        shading.show_cavity = True

    look(scene.display.shading)
    if not bpy.app.background:
        for area in bpy.context.screen.areas:
            if area.type == "VIEW_3D":
                space = area.spaces.active
                space.region_3d.view_perspective = "CAMERA"
                space.region_3d.view_camera_zoom = 20
                space.overlay.show_overlays = False
                space.shading.type = "SOLID"
                look(space.shading)


def build(clay=False):
    WORK.mkdir(parents=True, exist_ok=True)
    stage = "Clay" if clay else "Walnut"
    path = WORK / (f"Timber-{stage}.blend" if bpy.app.background else "Timber.blend")
    if not bpy.app.background and Path(bpy.data.filepath) != path:
        raise RuntimeError("Open the dedicated Timber.blend workspace")
    image = None
    if not clay:
        if hashlib.sha256(SCAN.read_bytes()).hexdigest() != DIGEST:
            raise RuntimeError("Expected Poly Haven Walnut Veneer 02, 2K diffuse JPEG")
        image = bpy.data.images.load(str(SCAN))
        image.pack()
    scene = bpy.data.scenes.new("After Hours | Timber " + stage)
    bpy.context.window.scene = scene
    root = link("After Hours | Floor and ceiling", None)
    floor = surface(root, finish("floor", image), False)
    ceiling = surface(root, finish("ceiling", image), True)
    studio(scene, clay)
    for obj in (root, floor, ceiling):
        obj.select_set(True)
    bpy.context.view_layer.objects.active = floor
    bpy.context.view_layer.update()
    output = WORK / "Clay.glb" if clay else ROOT / "public/after-hours/timber.glb"
    output.parent.mkdir(parents=True, exist_ok=True)
    if "FINISHED" not in bpy.ops.export_scene.gltf(
            filepath=str(output), export_format="GLB", use_active_scene=True, use_selection=True,
            export_yup=True, export_normals=True, export_texcoords=True, export_vertex_color="ACTIVE",
            export_image_format="WEBP", export_image_quality=90, export_extras=True, export_cameras=False, export_lights=False,
            check_existing=False):
        raise RuntimeError("Timber export failed")
    if "FINISHED" not in bpy.ops.wm.save_as_mainfile(filepath=str(path), check_existing=False):
        raise RuntimeError("Timber save failed")
    return {"output":str(output), "scene":scene.name, "extent":list(floor.dimensions)}


if __name__ == "__main__":
    build("--clay" in sys.argv)
