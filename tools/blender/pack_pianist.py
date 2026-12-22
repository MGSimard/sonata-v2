"""Packs the Pianist for the app. Run after `export` in pianist.py, with Pillow and NumPy installed.

    python tools/blender/pack_pianist.py [the exported .glb] [the packed .glb]

gltfpack stores the mesh in fewer bits and compresses it. Lossy WebP keeps colour at half its resolution, and in a normal map
everything is colour. So the map's x and y become one tall grey picture, x above y, at two thirds of the size with less than
half the error. `src/graphics/pianist.ts` puts them back together. The gold's map is already lossless WebP and stays as it is.
"""
import io
import json
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).parents[2]
SOURCE = ROOT / "assets/character/pianist/pianist-raw.glb"
OUT = ROOT / "public/pianist/pianist.glb"
# 16 bits place a vertex to 0.02 mm. The normals need 10, because the glaze mirrors. Bones and materials keep their names.
MESH = "-cc -vp 16 -vt 16 -vn 10 -kn -km".split()
QUALITY = 88


def grey(png):
    """The normal map's x above its y, as grey WebP."""
    x, y, _ = np.moveaxis(np.array(Image.open(io.BytesIO(png)).convert("RGB")), 2, 0)
    out = io.BytesIO()
    Image.fromarray(np.concatenate([x, y])).convert("RGB").save(out, "WEBP", quality=QUALITY, method=6)
    return out.getvalue()


def main(source, out):
    with tempfile.TemporaryDirectory() as folder:
        small = Path(folder) / "small.glb"
        subprocess.run(["node", ROOT / "node_modules/gltfpack/cli.js", *MESH, "-i", source, "-o", small], check=True)
        data = small.read_bytes()
    length = struct.unpack_from("<I", data, 12)[0]
    gltf, binary = json.loads(data[20:20 + length]), data[28 + length:]
    pictures = {image["bufferView"]: image for image in gltf["images"]}
    packed = bytearray()
    for i, view in enumerate(gltf["bufferViews"]):
        # Compressed geometry lives in the extension. Its fallback buffer isn't in the file.
        place = view.get("extensions", {}).get("EXT_meshopt_compression", view)
        start, size = place.get("byteOffset", 0), place["byteLength"]
        chunk = binary[start:start + size]
        if i in pictures and pictures[i]["mimeType"] == "image/png":
            chunk, pictures[i]["mimeType"] = grey(chunk), "image/webp"
        packed += bytes(-len(packed) % 4)
        place["byteOffset"], place["byteLength"] = len(packed), len(chunk)
        packed += chunk
        if i in pictures:
            print(pictures[i]["name"], f"{size / 1024:.0f} -> {len(chunk) / 1024:.0f} KB")
    packed += bytes(-len(packed) % 4)
    gltf["buffers"][0]["byteLength"] = len(packed)
    for texture in gltf["textures"]:
        if "source" in texture:
            texture["extensions"] = {"EXT_texture_webp": {"source": texture.pop("source")}}
    text = json.dumps(gltf, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(packed)) + struct.pack("<I4s", len(text), b"JSON")
                    + text + struct.pack("<I4s", len(packed), b"BIN\0") + packed)
    print(out.name, f"{source.stat().st_size / 1024:.0f} -> {out.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main(*(Path(given).resolve() for given in (sys.argv[1:] or (SOURCE, OUT))))
