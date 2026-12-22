"""blender -b "assets/open-grand/Open Grand - Optimized.blend" -P tools/open-grand/export-rebuild.py"""
import bpy, json, re, struct, sys
import numpy as np
from pathlib import Path

assert bpy.app.background and Path(bpy.data.filepath).stem == "Open Grand - Optimized"
out = Path(bpy.data.filepath).parent / "rebuild.glb"
proxy = "--game-ready" in sys.argv
collection = bpy.data.collections["game-ready" if proxy else "03 | Reconstruction"]
prefix = "game-ready | " if proxy else "Build | "
if proxy:
    out = Path(bpy.data.filepath).parent / "game-ready.glb"
graph = bpy.context.evaluated_depsgraph_get()
parts = ["Static"]
points, normals, finishes, colors, indices = [], [], [], [], []
offset = 0
# Shorten the undercarriage to a real concert grand's height. See stance.mjs.
leg_cut = float(re.search(r"legCut = ([\d.]+)", (Path(__file__).parent / "instrument/stance.mjs").read_text())[1])

def shorten(name, y):
    # Raise the floor to meet the feet. Casters, mouldings, pedals and lyre joints keep their shape. Only the
    # plain run of each leg, lyre post, stay and pedal rod gets shorter.
    top = .4805 if name == "Legs and mounts" else .438
    return y + leg_cut * np.clip((top - y) / (top - .204), 0, 1)

def read(items, prop, size, dtype="f"):
    data = np.empty(len(items)*size, dtype)
    items.foreach_get(prop, data)
    return data.reshape(-1, size)

from mathutils.kdtree import KDTree

def linkage_tags(mesh, pos, source):
    # Recover the original mechanism ID by majority vote per connected part.
    folder = Path(bpy.data.filepath).parent / "full"
    parts = json.loads((folder/"scene.json").read_text())["parts"]
    index = next(i for i,p in enumerate(parts) if p["name"] == source)
    points = np.fromfile(folder/f"{index}p", "f").reshape(-1,3)
    labels = np.fromfile(folder/f"{index}t", "f").reshape(-1,4)[:,3].astype(int)
    tree = KDTree(len(points))
    for i, p in enumerate(points):
        tree.insert(p, i)
    tree.balance()
    neighbors = [[] for _ in pos]
    for a,b in read(mesh.edges,"vertices",2,"i"):
        neighbors[a].append(b)
        neighbors[b].append(a)
    tags = np.full(len(pos), -1)
    for start in range(len(pos)):
        if tags[start] >= 0:
            continue
        ids = [start]
        tags[start] = 0
        for i in ids:
            for j in neighbors[i]:
                if tags[j] < 0:
                    ids.append(j)
                    tags[j] = 0
        tags[ids] = np.bincount([labels[tree.find(pos[j])[1]] for j in ids]).argmax()
    return tags

# Extra rings let the speaking lengths flex while both ends remain anchored.
for obj in collection.all_objects:
    if obj.type == "CURVE" and obj.name.startswith(prefix + "String "):
        line = obj.data.splines[0]
        a,b = [p.co.copy() for p in line.points]
        line.points.add(7)
        for j,point in enumerate(line.points):
            point.co = a.lerp(b,j/8)
bpy.context.view_layer.update()

for obj in collection.all_objects:
    if obj.type not in {"MESH", "CURVE"}:
        continue
    name = obj.name.removeprefix(prefix)
    # The desk hides the hammers from the player. It stays in the .blend.
    if name == "Music desk":
        continue
    part = 0
    if name.startswith(("Action ", "Damper ", "Key ", "String ")) or name in ("Pedal 1", "Rod 1"):
        part = len(parts)
        parts.append(name)
    evaluated = obj.evaluated_get(graph)
    mesh = evaluated.to_mesh()
    # Undo the source's Blender axis conversion. Local +X goes toward the tail.
    world = np.array(evaluated.matrix_world, dtype="f")[[0,2,1]]
    world[2] *= -1
    if proxy:
        world[2,3] -= 2.7
    pos = read(mesh.vertices, "co", 3) @ world[:,:3].T + world[:,3]
    pos[:,1] = shorten(name, pos[:,1])
    normal = read(mesh.corner_normals, "vector", 3) @ np.linalg.inv(world[:,:3])
    normal /= np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-8)
    faces = mesh.loop_triangles
    loops = read(faces, "loops", 3, "i").ravel()
    mat = np.repeat(read(faces, "material_index", 1, "i"), 3)
    vertex = read(mesh.loops, "vertex_index", 1, "i").ravel()
    # Split only at material boundaries and normal seams.
    tags = np.column_stack((vertex[loops], mat, np.rint(normal[loops]*32767).astype("i")))
    _, unique, remap = np.unique(tags.view("V20").ravel(), return_index=True, return_inverse=True)
    palette = np.array([(*m.diffuse_color[:3], m.roughness, m.metallic) for m in mesh.materials], "f")
    surface = palette[mat[unique]]
    points.append(pos[vertex[loops[unique]]])
    normals.append(normal[loops[unique]])
    colors.append(np.column_stack((surface[:,:3], np.ones(len(unique)))).astype("f"))
    coat = {"Fallboard":3, "Soundboard panel":2, "Lid exterior":1, "Case shell":1}.get(name,0)
    if proxy and name == "Iron plate":
        import runpy
        bake = runpy.run_path(str(Path(__file__).with_name("plate-finish.py")))["bake"]
        bake(mesh, pos, read(faces, "vertices", 3, "i"), Path(__file__).resolve().parents[2] / "public/piano")
        # Separate casting and pin bank without changing the other brass hardware.
        coat = 4 + mat[unique]
        surface[:] = [((x/255 + .055)/1.055)**2.4 for x in (207,171,104)] + [.244,.77]
    if name == 'Pedal 1': coat = -386
    if name == 'Rod 1': coat = -514
    if name in ("Damper linkage","Upper linkage"):
        if proxy and "mechanism_id" in mesh.attributes:
            tags = read(mesh.attributes["mechanism_id"].data,"value",1,"i").ravel()
        else:
            tags = linkage_tags(mesh,pos,"backaction" if name == "Damper linkage" else "pedals")
        coat = -tags[vertex[loops[unique]]]
    if name.startswith("String "):
        x = points[-1][:,0]
        coat = 10 + (x-x.min())/(x.max()-x.min())
    finishes.append(np.column_stack((np.full(len(unique),part),surface[:,3:]*255,np.broadcast_to(coat,(len(unique),)))).astype("f"))
    indices.append((offset + remap.ravel()).astype("I"))
    offset += len(unique)
    evaluated.to_mesh_clear()

views, accessors, binary = [], [], bytearray()
def stream(chunks, kind, component=5126):
    values = np.concatenate(chunks)
    views.append(dict(buffer=0, byteOffset=len(binary), byteLength=values.nbytes))
    a = dict(bufferView=len(views)-1, componentType=component, count=len(values), type=kind)
    if not accessors:
        a.update(min=values.min(0).tolist(), max=values.max(0).tolist())
    accessors.append(a)
    binary.extend(values.tobytes())
    return len(views)-1

attrs = dict(POSITION=stream(points,"VEC3"), NORMAL=stream(normals,"VEC3"),
             COLOR_0=stream(colors,"VEC4"), _SURFACE=stream(finishes,"VEC4"))
primitive = dict(attributes=attrs,indices=stream(indices,"SCALAR",5125))
doc = dict(asset=dict(version="2.0",copyright="Open Grand contributors, MIT"),scene=0,
           scenes=[dict(nodes=[0])], nodes=[dict(name="Open Grand",mesh=0,extras=dict(parts=parts))],
           meshes=[dict(primitives=[primitive])], buffers=[dict(byteLength=len(binary))],
           bufferViews=views,accessors=accessors)
header = json.dumps(doc).encode()
header += b" " * (-len(header)%4)
with out.open("wb") as f:
    f.write(struct.pack("<4sIII4s",b"glTF",2,28+len(header)+len(binary),len(header),b"JSON"))
    f.write(header)
    f.write(struct.pack("<I4s",len(binary),b"BIN\0"))
    f.write(binary)
print(out,offset,len(parts),sum(map(len,indices))//3)



