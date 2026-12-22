"""Remove the white background connected to the border: python cutout.py in.png out.png"""
import sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter

src = Image.open(sys.argv[1]).convert("RGB")
r, g, b = src.split()
darkest = ImageChops.darker(ImageChops.darker(r, g), b)
# 255 where the pixel is near white, then flood only the region that touches the border.
near = darkest.point(lambda v: 255 if v > 225 else 0)
padded = Image.new("L", (src.width + 2, src.height + 2), 255)
padded.paste(near, (1, 1))
ImageDraw.floodfill(padded, (0, 0), 128)
outside = padded.crop((1, 1, src.width + 1, src.height + 1)).point(lambda v: 255 if v == 128 else 0)

# In a thin band along the cut, turn the white blend into partial alpha and restore the dark edge colour.
band = outside.filter(ImageFilter.MaxFilter(5))
out = src.convert("RGBA")
pix, o, e = out.load(), outside.load(), band.load()
for y in range(src.height):
    for x in range(src.width):
        if not e[x, y]:
            continue
        cr, cg, cb, _ = pix[x, y]
        alpha = min(1.0, (255 - min(cr, cg, cb)) / 225)
        if o[x, y] and alpha < 0.15:
            pix[x, y] = (0, 0, 0, 0)
            continue
        a = max(alpha, 0.01)
        pix[x, y] = tuple(max(0, min(255, round((c - 255 * (1 - a)) / a))) for c in (cr, cg, cb)) + (round(a * 255),)
out.crop(out.getchannel("A").getbbox()).save(sys.argv[2])
print(out.getchannel("A").getbbox())
