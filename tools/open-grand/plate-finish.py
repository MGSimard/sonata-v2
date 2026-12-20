"""Export linear data textures from the game-ready casting, in Blender background mode."""
from mathutils.bvhtree import BVHTree
import numpy as np
import struct, zlib

def png(path, data):
    # Rows are already in sampling order. No gamma, ICC or premultiplied alpha.
    def chunk(name, raw):
        return struct.pack(">I",len(raw))+name+raw+struct.pack(">I",zlib.crc32(name+raw))
    h,w,c=data.shape
    header=struct.pack(">IIBBBBB",w,h,8,{1:0,3:2}[c],0,0,0)
    rows=np.pad(data,((0,0),(1,0),(0,0))).reshape(h,-1)[:,c-1:]
    path.write_bytes(b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",header)+chunk(b"IDAT",zlib.compress(rows.tobytes(),9))+chunk(b"IEND",b""))

def bake(mesh,p,f,folder):
    # Normal XY and cavity share the original Pin bank projection. Average
    # 2x2 samples in linear space. Blender's first row is the low V edge.
    deck=mesh.materials[1]
    assert deck.name.startswith('Cast iron | recessed seats')
    bank=np.empty((2048,512,3),'f')
    for node in deck.node_tree.nodes:
        if node.type!='TEX_IMAGE':continue
        img=node.image
        assert img.size[:]==(1024,4096) and img.colorspace_settings.name=='Non-Color'
        data=np.empty(4096*1024*4,'f')
        img.pixels.foreach_get(data)
        small=data.reshape(2048,2,512,2,4).mean((1,3))
        if img.name.startswith('seat-normal'):bank[:,:,:2]=small[:,:,:2]
        elif img.name.startswith('seat-cavity'):bank[:,:,2]=small[:,:,0]
    assert bank[:,:,2].min()<.5 and bank[:,:,0].max()>.6
    png(folder/'pin-bank.png',np.rint(255*bank).astype('B'))

    # Topmost height per 2.5 mm cell. Bake only nearby occlusion, so neither
    # scene inherits a fixed light direction. The green channel rejects
    # projection onto the underside and onto surfaces far below a brace.
    tree=BVHTree.FromPolygons(p.tolist(),f.tolist(),all_triangles=True)
    def heights():
        for z in np.arange(576):
            for x in np.arange(1024):
                hit=tree.ray_cast((.16+(x+.5)*.0025,1.1,-.72+(z+.5)*.0025),(0,-1,0))[0]
                yield hit.y if hit else 0
    h=np.fromiter(heights(),'f').reshape(576,1024)
    ao=np.zeros_like(h)
    for a in np.arange(16)*np.pi/8:
        horizon=np.zeros_like(h)
        for r in (2,4,8,15,26,42):
            x,z=np.rint([r*np.cos(a),r*np.sin(a)]).astype(int)
            rise=np.maximum(0,np.roll(h,(z,x),(0,1))-h-.0015)
            horizon=np.maximum(horizon,rise/np.hypot(rise,r*.0025)*(1-r/56))
        ao+=horizon/16
    # Empty cells stay unoccluded.
    tex=np.stack([np.where(h>0,ao,0),np.clip((h-.79)/.22,0,1),np.zeros_like(h)],axis=2)
    png(folder/'plate-relief.png',np.rint(255*tex).astype('B'))
