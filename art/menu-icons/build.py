"""Cut, recolor and shrink the menu icons: sources/*.png -> src/assets/ui/menu-*.png. Requires Pillow."""
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'src/assets/ui'
SIZE = 64


def cut(name):
    """Drop the black background, reached from the corners so dark parts of the object stay."""
    image = Image.open(HERE / 'sources' / f'{name}.png').convert('RGB')
    flood = image.copy()
    key = (255, 0, 255)
    w, h = image.size
    for corner in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)):
        ImageDraw.floodfill(flood, corner, key, thresh=22)
    mask = Image.new('L', image.size)
    mask.putdata([0 if pixel == key else 255 for pixel in flood.getdata()])
    mask = mask.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MinFilter(3))
    image.putalpha(mask)
    return image


def holes(image):
    """Also open background that the object closes off, such as the middle of the gear."""
    dark = image.convert('L').point(lambda v: 0 if v < 60 else 255)
    image.putalpha(ImageChops.multiply(image.getchannel('A'), dark))
    return image


def shrink(image, name):
    """At most 64 px a side, 15-bit color and 32 colors with a hard edge, like the street textures."""
    image = image.crop(image.getbbox())
    scale = SIZE / max(image.size)
    size = tuple(max(1, round(side * scale)) for side in image.size)
    small = image.resize(size, Image.LANCZOS)
    alpha = small.getchannel('A').point(lambda v: 255 if v > 110 else 0)
    rgb = ImageEnhance.Contrast(ImageEnhance.Sharpness(small.convert('RGB')).enhance(1.6)).enhance(1.08)
    rgb = rgb.point(lambda v: v >> 3 << 3).quantize(32, method=Image.MEDIANCUT, dither=Image.NONE).convert('RGB')
    rgb.putalpha(alpha)
    rgb.save(OUT / f'menu-{name}.png', optimize=True)


def metal(image, dark, mid, light):
    """Repaint the yellow metal of the gold medal and leave the red and white ribbon alone."""
    out = image.copy()
    pixels = out.load()
    ramp = [tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) for c in (dark, mid, light)]
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = pixels[x, y]
            if a and g > r * .55 and b < g * .75:
                t = min(1, (r * .4 + g * .6) / 235)
                low, high, k = (ramp[0], ramp[1], t / .7) if t < .7 else (ramp[1], ramp[2], (t - .7) / .3)
                pixels[x, y] = tuple(round(p + (q - p) * k) for p, q in zip(low, high)) + (a,)
    return out


def speaker(waves):
    """Drawn here, because the image model never gave a readable symbol. Same cream and light as the gear."""
    n = 512
    shape = Image.new('L', (n, n))
    d = ImageDraw.Draw(shape)
    d.rounded_rectangle((36, 180, 150, 332), 22, fill=255)
    d.polygon([(110, 190), (262, 74), (262, 438), (110, 322)], fill=255)
    if waves:
        d.arc((190, 156, 390, 356), -52, 52, fill=255, width=40)
        d.arc((120, 86, 470, 426), -50, 50, fill=255, width=42)
    else:
        d.line((322, 186, 462, 326), fill=255, width=46)
        d.line((322, 326, 462, 186), fill=255, width=46)
    soft = shape.filter(ImageFilter.GaussianBlur(9))
    light = ImageChops.subtract(ImageChops.offset(soft, -7, -8), ImageChops.offset(soft, 7, 8), 1, 128)
    out = Image.new('RGBA', (n, n))
    target, tone, inside = out.load(), light.load(), shape.load()
    for y in range(n):
        for x in range(n):
            if inside[x, y] > 127:
                k = max(-1, min(1, (tone[x, y] - 128) / 90))
                edge = (255, 252, 240) if k > 0 else (160, 128, 118)
                target[x, y] = tuple(round(p + (q - p) * abs(k)) for p, q in zip((240, 224, 192), edge)) + (255,)
    # Both states share one frame, so the cone does not move when the sound is switched.
    ImageDraw.Draw(out).point([(30, 60), (478, 452)], (0, 0, 0, 1))
    return out


if __name__ == '__main__':
    for name in ('scooter', 'trophy', 'helmet', 'stamp'):
        shrink(cut(name), name)
    shrink(holes(cut('gear')), 'gear')
    medal = cut('medal')
    shrink(medal, 'medal-gold')
    shrink(metal(medal, '4a5560', 'bcc6d0', 'ffffff'), 'medal-silver')
    shrink(metal(medal, '4a1c06', 'b45a1c', 'ffb070'), 'medal-bronze')
    shrink(speaker(True), 'sound-on')
    shrink(speaker(False), 'sound-off')
