"""Builds the Winter Clearing ice as a seamless tile, independent of any shoreline.

blender --background --factory-startup --python tools/blender/ice.py

Writes public/winter/ice-relief.webp (normal x, normal z, height) and
public/winter/ice-layers.webp (surface cracks, frost, cracks and bubbles inside the ice).
The tile spans TILE metres, so the shader can place it at its true size.
Set ICE_SIZE=1024 for a quick draft.
"""
import os
from concurrent.futures import ThreadPoolExecutor
from functools import wraps

import bpy
import numpy as np

TILE, SIZE = 8.0, int(os.environ.get("ICE_SIZE", 2048))
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "winter")
axis = (np.arange(SIZE, dtype=np.float32) + .5) / SIZE
X, Y = np.meshgrid(axis, axis)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def banded(draw):
    """Runs `draw` on narrow bands of rows, a few at a time: the same result, several times sooner."""
    @wraps(draw)
    def run(x, y, *rest):
        bands = [slice(r, r + 64) for r in range(0, SIZE, 64)]
        with ThreadPoolExecutor(max(1, min(6, (os.cpu_count() or 2) - 2))) as pool:
            parts = list(pool.map(lambda band: draw(x[band], y[band], *rest), bands))
        if isinstance(parts[0], tuple):
            return tuple(np.concatenate(part) for part in zip(*parts))
        return np.concatenate(parts)
    return run


@banded
def noise(x, y, cells, seed):
    """Seamless value noise between 0 and 1."""
    grid = np.random.default_rng(seed).random((cells, cells), dtype=np.float32)
    u, v = x * cells, y * cells
    i, j = np.floor(u).astype(np.int32), np.floor(v).astype(np.int32)
    p, q = u - i, v - j
    p, q = p * p * (3 - 2 * p), q * q * (3 - 2 * q)
    i, j, k, l = i % cells, j % cells, (i + 1) % cells, (j + 1) % cells
    return (grid[j, i] * (1 - p) + grid[j, k] * p) * (1 - q) + (grid[l, i] * (1 - p) + grid[l, k] * p) * q


def layered(x, y, cells, seed, octaves=5, keep=.5):
    total, weight, out = 0., 1., 0.
    for k in range(octaves):
        out = out + weight * noise(x, y, cells << k, seed + k)
        total, weight = total + weight, weight * keep
    return out / total


@banded
def plates(x, y, cells, seed, jitter=.9):
    """Distance in metres to the nearest break between plates, and a random value per plate."""
    rng = np.random.default_rng(seed)
    at = .5 + (rng.random((cells, cells, 2), dtype=np.float32) - .5) * jitter
    tag = rng.random((cells, cells), dtype=np.float32)
    u, v = x * cells, y * cells
    i, j = np.floor(u).astype(np.int32), np.floor(v).astype(np.int32)
    near = np.full_like(x, 9.)
    nx, ny, own = np.zeros_like(x), np.zeros_like(x), np.zeros_like(x)
    around = [(a, b) for a in range(-2, 3) for b in range(-2, 3)]
    for a, b in around:
        c = at[(j + b) % cells, (i + a) % cells]
        dx, dy = i + a + c[..., 0] - u, j + b + c[..., 1] - v
        d = dx * dx + dy * dy
        closer = d < near
        near = np.where(closer, d, near)
        nx, ny = np.where(closer, dx, nx), np.where(closer, dy, ny)
        own = np.where(closer, tag[(j + b) % cells, (i + a) % cells], own)
    edge = np.full_like(x, 9.)
    for a, b in around:
        c = at[(j + b) % cells, (i + a) % cells]
        dx, dy = i + a + c[..., 0] - u, j + b + c[..., 1] - v
        gx, gy = dx - nx, dy - ny
        length = np.sqrt(gx * gx + gy * gy)
        side = ((dx + nx) * gx + (dy + ny) * gy) * .5 / np.maximum(length, 1e-5)
        edge = np.where(length > 1e-3, np.minimum(edge, side), edge)
    return np.maximum(edge, 0) / cells * TILE, own


def warped(amount, cells, seed, octaves=4):
    return (X + (layered(X, Y, cells, seed, octaves) - .5) * amount,
            Y + (layered(X, Y, cells, seed + 50, octaves) - .5) * amount)


# Large plates. Their breaks wander, open and close, and refreeze into low ridges.
wx, wy = warped(.085, 6, 11, 6)
gap, plate = plates(wx, wy, 8, 3)
open_ = layered(X, Y, 7, 21, 3)
width = .004 + .020 * smoothstep(.42, .72, open_)
crack = (1 - smoothstep(width * .35, width, gap)) * smoothstep(.26, .46, open_)
ridge = np.exp(-(gap / (.022 + .035 * open_)) ** 2) * smoothstep(.36, .62, open_)

# Finer breaks inside some of the plates, and hairlines that die out.
fx, fy = warped(.05, 12, 31, 5)
fine, chip = plates(fx, fy, 21, 5)
shattered = smoothstep(.50, .66, layered(X, Y, 5, 41, 3) + (plate - .5) * .25)
hair = (1 - smoothstep(.0015, .0085, fine)) * shattered * smoothstep(.35, .6, noise(X, Y, 40, 45))

# Dry snow the wind left: whole plates powdered, crisp drift edges, dust caught against ridges.
sx, sy = warped(.05, 9, 61, 5)
drift = layered(sx, sy * 1., 5, 71, 6, .52)
grain = layered(X, Y, 128, 81, 4, .7)
lying = drift + (plate - .5) * .20 + np.exp(-gap / .05) * .045 * open_ + (grain - .5) * .07
crust = smoothstep(.555, .600, lying)
bloom = smoothstep(.40, .60, lying) * .30 * smoothstep(.25, .75, grain)
flecks = smoothstep(.735, .80, layered(X, Y, 180, 87, 2, .6)) * smoothstep(.38, .55, drift)
frost = np.clip(np.maximum(crust * (.82 + .18 * grain), bloom) + flecks * .5, 0, 1)

# Seen through the surface: old breaks healed over, and strings of trapped air.
dx, dy = warped(.10, 5, 91, 5)
deep_gap, _ = plates(dx, dy, 6, 9)
veil = layered(X, Y, 6, 95, 5)
deep = np.exp(-deep_gap / .022) * smoothstep(.36, .62, veil) * .75
bubble, size = plates(X, Y, 90, 7, .7)
air = smoothstep(.022, .036, bubble) * (size > .72) * smoothstep(.55, .68, veil)
deep = np.clip(deep + air * .7 + smoothstep(.5, .85, veil) * .22, 0, 1)

# Relief in metres. Plates heave a little against each other.
relief = (plate - .5) * .010 * smoothstep(0, .05, gap) + (layered(X, Y, 10, 101, 4) - .5) * .012
relief += ridge * .011 - crack * .007 - hair * .0022
relief += crust * (.008 + .006 * (drift - .55) / .2) + grain * (.0007 + .0030 * crust) + flecks * .0012
step = TILE / SIZE
slope_x = (np.roll(relief, -1, 1) - np.roll(relief, 1, 1)) / (2 * step)
slope_y = (np.roll(relief, -1, 0) - np.roll(relief, 1, 0)) / (2 * step)
length = np.sqrt(slope_x ** 2 + slope_y ** 2 + 1)
surface = np.clip(np.maximum(crack, hair * .55) + ridge * .30, 0, 1)


def save(name, *channels):
    image = bpy.data.images.new(name, SIZE, SIZE, alpha=False)
    image.colorspace_settings.name = "Non-Color"
    pixels = np.ones((SIZE, SIZE, 4), np.float32)
    for k, channel in enumerate(channels):
        pixels[..., k] = channel
    image.pixels.foreach_set(pixels.ravel())
    image.filepath_raw = os.path.abspath(os.path.join(OUT, name + ".webp"))
    image.file_format = "WEBP"
    image.save(quality=96)
    print(name, os.path.getsize(image.filepath_raw) // 1024, "KB", [round(float(c.mean()), 3) for c in channels])


os.makedirs(OUT, exist_ok=True)
save("ice-relief", .5 - .5 * slope_x / length, .5 - .5 * slope_y / length,
     np.clip((relief - relief.min()) / np.ptp(relief), 0, 1))
save("ice-layers", surface, frost, deep)
