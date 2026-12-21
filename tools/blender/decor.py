"""After Hours trim, entrance console and tea table. Millimetres, +Y towards the records."""
import json
import runpy
import sys
from math import cos, sin, pi, tau
from pathlib import Path
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "assets/after-hours/decor"
joinery = runpy.run_path(str(ROOT / "tools/blender/door.py"))
link, finish, block, part = (joinery[k] for k in ("link", "finish", "block", "part"))
plan = json.loads((ROOT / "src/graphics/timber.json").read_text())
door = json.loads((ROOT / "src/graphics/door.json").read_text())
nook = json.loads((ROOT / "src/graphics/nook.json").read_text())
F, B, S, C = [plan["walls"][k] * s for k,s in [("front",1000),("back",1000),("shelves",-1000),("curtains",-1000)]]
R = 1000 * plan["shelfRadius"]
outer = (door["width"] / 2 + door["gap"]) * 1000 + 69
left, right = -1000 * door["z"] + outer, -1000 * door["z"] - outer
bay = (left + S)/2


def materials():
    palette = {
        "walnut":"66412b", "reed":"472719", "edge":"84563b", "ebony":"291b16",
        "shadow":"140e0c", "brass":"bd8d52", "cloth":"bba47d", "paper":"d7c5a6",
        "oxblood":"642b21", "indigo":"32383f", "coffee":"23140b", "ivory":"eadfc6",
        "celadon":"818975", "black":"211d1b", "bronze":"745538",
    }
    def linear(v):
        c = v/255
        return c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4
    return {name:finish(name,tuple(linear(v) for v in bytes.fromhex(rgb))) for name,rgb in palette.items()}


def turned(root, label, material, x,y,z, profile, flutes=0):
    # A closed radial section. The order runs up the outer face and back down the inside.
    count = max(80, flutes * 6)
    points, faces = [], []
    for r,h in profile:
        for i in range(count):
            a = tau*i/count
            radius = max(.03, r - (1.45*(1+cos(flutes*a)) if flutes else 0))
            points.append((x + radius*cos(a), y + radius*sin(a), z + h))
    for j in range(len(profile)):
        lo,hi = count*j, count*((j+1)%len(profile))
        for i in range(count):
            k = (i+1)%count
            faces.append((lo+i,lo+k,hi+k,hi+i))
    obj = part(root, label, material, points, faces, 0)
    obj.data.shade_smooth()
    obj.data.set_sharp_from_angle(angle=.64)
    return obj


def trim(root, m):
    # Each run follows the actual wall. Mitre the returns at the entrance corner.
    def runs(d, run):
        arc = [(B+R-(R-d)*cos(i*pi/160), S-R+(R-d)*sin(i*pi/160)) for i in range(81)]
        r = nook["radius"] * 1000
        angle = (nook["pitch"] * nook["count"] - nook["straight"]) / nook["radius"]
        curve = [angle + (pi/2-angle)*i/48 for i in range(49)]
        plaster = [(B+r-(r-d)*sin(a), C+r-(r-d)*cos(a)) for a in curve]
        if run == "plaster":
            return [plaster + [(B+d,820)]]
        if run == "cove":
            return [[(B+d,820), *arc, (F-d,S-d), (F-d,C)]]
        a = [*plaster, *arc, (F-d,S-d)]
        return [a + [(F-d,left)],[(F-d,right),(F-d,C)]]
    def band(label, material, inset, h0, h1, run="base", chamfer=1.2):
        for front, rear in zip(runs(inset,run),runs(-1,run)):
            pts = [(x,y,h) for p,q in zip(front,rear) for (x,y),h in [(p,h0),(p,h1),(q,h1),(q,h0)]]
            faces = [(3,2,1,0)]
            for i in range(0,len(pts)-4,4):
                for j in range(4):
                    k = (j+1)%4
                    faces.append((i+j,i+k,i+4+k,i+4+j))
            faces.append(tuple(range(len(pts)-4,len(pts))))
            part(root,label,material,pts,[tuple(reversed(f)) for f in faces],chamfer)
    band("Recessed plinth",m["shadow"],13,-2,15)
    band("Walnut skirting",m["walnut"],20,15,84)
    band("Bead",m["edge"],22,81,89)
    band("Quirk",m["shadow"],12,89,94)
    band("Top step",m["reed"],14,94,105)
    for name in ("plaster","cove"):
        band("Lower fillet",m["reed"],11,2531,2542,name)
        band("Shadow line",m["shadow"],9,2542,2548,name)
        band("Cornice",m["walnut"],18,2548,2565,name)
        band("Cornice lip",m["walnut"],24,2565,2571,name)
    band("Plaster return",m["reed"],12,2571,2620,"plaster")



def etching(root,m):
    # Whistler, Nocturne. Public domain, The Met, accession 41.1.200.
    image = bpy.data.images.load(str(WORK / "372754.jpg"))
    image.pack()
    ink = finish("print",(.8,.78,.73))
    nodes = ink.node_tree.nodes
    source = nodes.new("ShaderNodeTexImage")
    source.image = image
    ink.node_tree.links.new(source.outputs["Color"],nodes.get("Principled BSDF").inputs["Base Color"])
    w,h = 977,977*image.size[1]/image.size[0]
    z = 1559
    block(root,"Frame backing",m["shadow"],F-12,bay,z,20,w+200,h+191,2)
    block(root,"Oat linen",m["cloth"],F-24,bay,z,6,w+185,h+184,1)
    for i in (-1,1):
        for size,depth,offset,material in [(28,46,91,"ebony"),(6,32,73,"brass"),(7,35,66,"walnut")]:
            block(root,"Frame side",m[material],F-depth/2-3,bay+i*(w/2+offset),z,
                  depth,size,h+2*offset+size,1.25)
            block(root,"Frame end",m[material],F-depth/2-3,bay,z+i*(h/2+offset),
                  depth,w+2*offset-size,size,1.25)
    obj = part(root,"Nocturne",ink,[(F-28,bay+u*w/2,z+v*h/2+6) for u,v in
                                  [(1,-1),(-1,-1),(-1,1),(1,1)]],[(0,1,2,3)],0)
    uv = obj.data.uv_layers.new()
    for i,coord in enumerate([(0,0),(1,0),(1,1),(0,1)]):
        uv.data[i].uv = coord
    return {"height":z/1000, "halfWidth":(w/2+105)/1000, "halfHeight":round((h/2+105)/1000,5)}


def book(root, m, x,y,z, size, cloth):
    d,w,h = size
    for a in [-1,1]:
        block(root,"Cloth cover",cloth,x,y,z+h/2+a*(h/2-1.1),d,w,2.2,.7)
    block(root,"Leaves",m["paper"],x+2,y,z+h/2,d-9,w-7,h-4.4,1)
    block(root,"Bound spine",cloth,x-d/2+2,y,z+h/2,6,w,h,2.8)
    for shift in [-1,1]:
        block(root,"Foil rule",m["brass"],x-d/2-1,y+shift*(w/2-21),z+h/2,1,1,h-4,.35)
    return z+h


def console(root,m):
    x = F-215
    depth, width, spacing, foot = 350, 1626, 603, 115
    for side in (-1,1):
        y = bay+side*spacing
        turned(root,"Foot",m["ebony"],x,y,0,[(0,0),(foot-1,0),(foot,25),(0,25)])
        turned(root,"Foot ring",m["brass"],x,y,25,[(0,0),(116,0),(116,7),(0,7)])
        turned(root,"Fluted pier",m["walnut"],x,y,32,[(0,0),(120,0),(120,644),(0,644)],48)
        turned(root,"Neck",m["ebony"],x,y,676,[(0,0),(105,0),(105,29),(0,29)])
    block(root,"Undercut",m["ebony"],x,bay,710,302,1550,20,7)
    block(root,"Pencil edge",m["brass"],x,bay,720,336,1610,4,1.7)
    block(root,"Rounded top",m["edge"],x,bay,741,depth,width,38,18)
    turned(root,"Stoneware bottle",m["celadon"],x+13,bay+611,760,
        [(0,0),(65,0),(66,9),(79,18),(93,38),(99,66),(98,87),(89,123),
         (69,158),(42,187),(30,205),(26,232),(26,290),(31,294),(31,300),(22,300),
         (19,298),(19,241),(0,200)])
    turned(root,"Tenmoku bud vase",m["black"],x-37,bay+432,760,
        [(0,0),(46,0),(48,7),(61,22),(65,54),(60,88),(45,111),(19,128),(18,144),
         (12,144),(12,123),(0,100)])
    h = book(root,m,x,bay-452,760,(233,325,43),m["oxblood"])
    h = book(root,m,x-5,bay-458,h,(214,287,32),m["indigo"])
    h = book(root,m,x+3,bay-463,h,(198,261,22),m["cloth"])
    turned(root,"Spun bronze dish",m["bronze"],x,bay-473,h,
        [(0,0),(38,0),(40,7),(75,18),(94,31),(98,40),(96,41),(89,34),(73,24),(44,15),(0,14)])
    return {"x":x/1000, "z":-bay/1000, "halfWidth":width/2000, "halfDepth":depth/2000,
            "legOffset":spacing/1000, "foot":foot/1000}


def drinks(root,m):
    x,y = -2330,-221
    radius, foot = 234, 146
    def lathe(name,mat,p):
        return turned(root,name,m[mat],x,y,0,p)
    lathe("Cast base","ebony",[(0,0),(144,0),(foot,6),(142,12),(119,18),(84,20),(64,24),(47,33),(30,49),(0,49)])
    lathe("Stem","brass",[(0,40),(34,40),(31,52),(22,65),(18,94),(15,436),(21,463),(55,483),(0,483)])
    lathe("Tulip","ebony",[(0,463),(42,463),(76,479),(196,495),(223,505),(0,505)])
    lathe("Table lip","brass",[(0,505),(230,505),(radius,509),(radius,519),(230,522),(0,522)])
    lathe("Polished walnut","reed",[(0,522),(229,522),(232,524),(232,536),(228,539),(0,539)])
    # Small handleless tea bowl and saucer.
    turned(root,"Saucer",m["black"],x+37,y+59,539,
        [(0,0),(46,0),(47,4),(71,7),(85,14),(84,17),(60,11),(31,8),(0,8)])
    turned(root,"Tea bowl",m["ivory"],x+37,y+59,547,
        [(0,0),(23,0),(24,5),(32,11),(39,21),(43,38),(44,59),(42,60),(40,58),(37,35),(32,21),(0,13)])
    turned(root,"Tea",m["coffee"],x+37,y+59,547,[(0,41),(40,41),(40,47),(0,47)])
    return {"x":x/1000, "z":-y/1000, "radius":radius/1000, "foot":foot/1000}


def build(clay=False):
    WORK.mkdir(parents=True,exist_ok=True)
    path = WORK / ("Background.blend" if bpy.app.background else "Decor.blend")
    if not bpy.app.background and Path(bpy.data.filepath)!=path:
        raise RuntimeError("Open Decor.blend first")
    scene = bpy.data.scenes.new("After Hours | Interior details")
    bpy.context.window.scene = scene
    m = materials()
    root = link("After Hours | Decor")
    trim(link("Millwork", parent=root), m)
    entry = link("Entrance", parent=root)
    # Emit the same footprints in Sonata coordinates for shadows and the orbit camera.
    layout = {"frame":etching(entry,m), "console":console(entry,m),
              "tea":drinks(link("Tea table", parent=root),m)}
    camera = link("Entrance elevation",bpy.data.cameras.new("Entrance elevation"))
    camera.data.lens = 29
    camera.location = (.21,.64,1.3)
    camera.rotation_euler = (Vector((4.3,.64,1.3))-camera.location).to_track_quat("-Z","Y").to_euler()
    scene.camera = camera
    scene.render.resolution_x,scene.render.resolution_y = 1380,780
    scene.render.resolution_percentage = 100
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.region_3d.view_perspective = "CAMERA"
            space.region_3d.view_camera_zoom = 13
            space.overlay.show_overlays = False
            space.shading.type = "SOLID"
            space.shading.color_type = "SINGLE" if clay else "MATERIAL"
            space.shading.show_cavity = True
            space.shading.cavity_type = "BOTH"
    bpy.context.view_layer.update()
    if not clay:
        output = ROOT / "public/after-hours/decor.glb"
        output.parent.mkdir(parents=True,exist_ok=True)
        bpy.ops.object.select_all(action="DESELECT")
        for item in [root,*root.children_recursive]:
            item.select_set(True)
        if "FINISHED" not in bpy.ops.export_scene.gltf(
                filepath=str(output),export_format="GLB",use_active_scene=True,
                use_selection=True,export_apply=True,export_yup=True,export_normals=True,export_extras=True,
                export_image_format="WEBP",export_image_quality=90,export_lights=False,export_cameras=False,check_existing=False):
            raise RuntimeError("Decor export failed")
        (ROOT / "src/graphics/decor.json").write_text(json.dumps(layout,indent=2)+"\n",encoding="utf8")
    if "FINISHED" not in bpy.ops.wm.save_as_mainfile(filepath=str(path),check_existing=False):
        raise RuntimeError("Decor save failed")
    return {"scene":scene.name, "parts":len(root.children_recursive), "layout":layout}


if __name__=="__main__":
    build("--clay" in sys.argv)
