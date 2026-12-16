"""Compare a render with a reference image, or a render with its earlier self. Needs Pillow."""
import argparse
from PIL import Image, ImageChops, ImageFilter, ImageStat

parser = argparse.ArgumentParser(description=__doc__)
commands = parser.add_subparsers(dest="command", required=True)
overlay = commands.add_parser("overlay", help="lay a flat render with a transparent background over the reference")
overlay.add_argument("reference")
overlay.add_argument("ours")
overlay.add_argument("out", help="prefix: writes <out>-side.jpg and <out>-over.jpg")
overlay.add_argument("--mask", help="white where the subject is in the reference; prints the overlap")
pair = commands.add_parser("pair", help="before on the left, after on the right")
pair.add_argument("before")
pair.add_argument("after")
pair.add_argument("out")
for command in (overlay, pair):
    command.add_argument("--box", type=lambda text: tuple(map(int, text.split(","))), help="crop to x,y,w,h")
args = parser.parse_args()


def same_size(a, b, names):
    if a.size != b.size:
        parser.error(f"{names} differ in size: {a.size} and {b.size}")


def beside(left, right, out):
    x, y, w, h = args.box or (0, 0, *left.size)
    sheet = Image.new("RGB", (w * 2 + 8, h), "white")
    sheet.paste(left.crop((x, y, x + w, y + h)), (0, 0))
    sheet.paste(right.crop((x, y, x + w, y + h)), (w + 8, 0))
    sheet.save(out, quality=92)
    print(out)


if args.command == "pair":
    before, after = (Image.open(path).convert("RGB") for path in (args.before, args.after))
    same_size(before, after, "before and after")
    beside(before, after, args.out)
else:
    reference, ours = Image.open(args.reference).convert("RGB"), Image.open(args.ours).convert("RGBA")
    same_size(reference, ours, "reference and render")
    alpha = ours.getchannel("A")
    if alpha.getextrema()[0] == 255:
        parser.error("the render has no transparent background, so its outline is unknown")
    flat = Image.new("RGB", ours.size, (32, 46, 66))
    flat.paste(ours, (0, 0), alpha)
    solid = alpha.point(lambda v: 255 if v > 100 else 0).filter(ImageFilter.MedianFilter(5))
    edge = ImageChops.subtract(solid, solid.filter(ImageFilter.MinFilter(5)))
    traced = reference.copy()
    traced.paste((60, 255, 90), (0, 0), edge)
    beside(reference, flat, f"{args.out}-side.jpg")
    beside(traced, Image.blend(reference, flat, .5), f"{args.out}-over.jpg")
    if args.mask:
        mask = Image.open(args.mask).convert("L").point(lambda v: 255 if v > 127 else 0)
        same_size(mask, solid, "mask and render")
        x, y, w, h = args.box or (0, 0, *solid.size)
        mask, solid = (image.crop((x, y, x + w, y + h)) for image in (mask, solid))
        area = lambda image: ImageStat.Stat(image).sum[0]
        print(f"overlap {area(ImageChops.darker(mask, solid)) / max(area(ImageChops.lighter(mask, solid)), 1):.3f}")
