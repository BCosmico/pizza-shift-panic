"""Paints the eleven riders over the stock atlas and writes src/rider-skins.ts.

    python art/ps1-look/riders.py [preview.png]

The paintings are the trial riders in art/rider-concepts/outfits/riders2.py, drawn again here in code. riders2.py is run
unchanged as well, and the script stops if an owned pixel differs. A rider has four layers: the skin (hands and face),
the own clothes, the back picture (only the pixels the emblem changes, so an equipped print replaces it) and, for roxy
and luna, the helmet. Each layer stores only its changed pixels, '.' for the layer beneath, as outfits.py does. The
picture is compared with the jacket beneath it, not with stock.
"""
import sys
from PIL import Image, ImageDraw

from outfits import ROOT, GLB, MOCKUPS, ATLAS, CLOTHES, SKIN, HEADGEAR, CHARS, stock, base, shaded, star, rgb, mix, paint_skin

OUT = ROOT / 'src/rider-skins.ts'
BACK = (0, 0, 64, 64)
HELMETS = ['roxy', 'luna']
WOMEN = ['roxy', 'luna', 'pepper', 'bianca', 'rosa', 'coco']
RIDERS = ['roxy', 'luna', 'pepper', 'bianca', 'rosa', 'coco', 'sal', 'otis', 'kenji', 'viggo', 'dex']


def mockups():
    """riders2.py as committed, run unchanged. Its glb() is replaced, so each finished atlas is kept and nothing is written."""
    source = (MOCKUPS / 'riders2.py').read_text(encoding='utf8').split("if __name__=='__main__':")[0]
    argv = sys.argv
    sys.argv = ['riders2.py', str(GLB), str(MOCKUPS)]
    namespace = {'__name__': 'riders2'}
    try:
        exec(compile(source, 'riders2.py', 'exec'), namespace)
    finally:
        sys.argv = argv
    kept = {}

    def keep(im, *args):
        kept['im'] = im.convert('RGB').copy()
        return b'', 0

    namespace['glb'] = keep
    images = {}
    for name in RIDERS:
        namespace[name]()
        images[name] = kept['im']
    return images


def keep_eyes(im):
    """Puts back the stock whites and pupils of the eyes, so that a rider's paint never covers them."""
    for y in range(105, 118):
        for x in range(40, 68):
            c = stock.getpixel((x, y))
            if min(c) > 225 or max(c) < 40: im.putpixel((x, y), c)


def face(im, tone, lips=None, brow='#3a2018', lash=True):
    """Hands and face. The stock eye whites and pupils stay; the women get two lashes per eye, and nothing else."""
    paint_skin(im, tone)
    shaded(im, (32, 104, 76, 128), tone, .12, .12)
    d = ImageDraw.Draw(im)
    k = rgb('#14121c')
    keep_eyes(im)
    for x in (41, 58): d.rectangle((x, 104, x + 8, 104), fill=rgb(brow))
    if lash:
        for e, o in ((40, -1), (67, 1)):
            d.line([(e, 108), (e + 2 * o, 106)], fill=k)
            d.line([(e, 111), (e + 2 * o, 110)], fill=k)
        for x in (35, 68): d.rectangle((x, 117, x + 4, 118), fill=mix(rgb(tone), rgb('#ff5a70'), .4))
    d.rectangle((49, 122, 58, 123), fill=rgb(lips) if lips else mix(rgb(tone), (60, 10, 10), .55))


# Each painter returns the whole atlas. emblem=False leaves out only the back picture.

def roxy(emblem):
    im, d = base('#18a09a', '#ffe9c4', '#ffe9c4', '#ffe9c4', '#ffe9c4', '#3c4f86', '#f4f0e6', '#ff6f4d', '#ff6f4d', '#7a2036', '#ff9070')
    d.rectangle((0, 17, 63, 20), fill=rgb('#ff6f4d')); d.rectangle((0, 22, 63, 24), fill=rgb('#ffc62e'))
    if emblem: d.polygon(star(31, 37, 13), fill=rgb('#ffc62e'), outline=rgb('#8a4a10'))
    for x in (74, 94, 114): d.rectangle((x - 3, 0, x + 3, 63), fill=rgb('#ffe9c4'))
    face(im, '#eab08c', '#d83a48', '#a03818')
    return im


def luna(emblem):
    im, d = base('#7a56d8', '#9d7cf0', '#ffe27a', '#4a2f9a', '#ffe27a', '#2c2550', '#ffe27a', '#ffffff', '#3a2f80', '#241c50', '#5547b0')
    if emblem:
        d.ellipse((17, 17, 45, 45), fill=rgb('#ffe27a')); d.ellipse((25, 14, 49, 38), fill=rgb('#7a56d8'))
        for x, y, r in ((40, 24, 5), (49, 38, 3), (12, 24, 3)): d.polygon(star(x, y, r), fill=(255, 255, 255))
    for x, y, r in ((70, 14, 4), (82, 34, 5), (92, 12, 5), (104, 38, 4), (118, 18, 5), (74, 48, 3), (96, 50, 4), (122, 46, 3)):
        d.polygon(star(x, y, r), fill=rgb('#ffe27a'))
    face(im, '#d99a72', '#b83268', '#1c1836')
    return im


def pepper(emblem):
    im, d = base('#ffc22a', '#ff5a3c', '#ffffff', '#ff5a3c', '#ffffff', '#2a7f8f', '#ff5a3c', '#ffffff', '#ffc22a', '#ffc22a')
    if emblem:
        d.ellipse((16, 16, 46, 46), fill=rgb('#ff5a3c'), outline=rgb('#8a1c14'))
        d.polygon([(31, 40), (22, 32), (22, 25), (27, 23), (31, 27), (35, 23), (40, 25), (40, 32)], fill=(255, 255, 255))
    face(im, '#8a5236', '#c8364c', '#24140e')
    return im


def bianca(emblem):
    im, d = base('#ff6fae', '#ffffff', '#ffffff', '#ffffff', '#ffffff', '#f7f2ff', '#ff6fae', '#ffffff', '#46c8f0', '#46c8f0')
    d.rectangle((0, 16, 63, 17), fill=rgb('#46c8f0'))
    if emblem:
        for a, b in (((22, 20), (30, 38)), ((40, 20), (33, 38))): d.line([a, b], fill=rgb('#2d8a3a'), width=2)
        for x, y in ((24, 38), (37, 38)):
            d.ellipse((x - 8, y - 6, x + 8, y + 9), fill=rgb('#e0203c'), outline=rgb('#7a0c24'))
            d.rectangle((x - 4, y - 3, x - 2, y), fill=(255, 255, 255))
        d.polygon([(30, 20), (48, 14), (46, 24), (38, 26)], fill=rgb('#46b84c'))
    face(im, '#f2bd9a', '#e84078', '#b88028')
    return im


def rosa(emblem):
    im, d = base('#c84a6a', '#f3d9e4', '#fff2d8', '#fff2d8', '#fff2d8', '#5a4a78', '#7a4a30', '#ffffff', '#ffffff', '#ffffff')
    for y in range(17, 54, 6):
        for x in range(2 + (y // 6 % 2) * 4, 64, 8):
            d.rectangle((x, y, x + 2, y + 2), fill=rgb('#ffd4e0')); d.point((x + 1, y + 1), fill=rgb('#ffc62e'))
    face(im, '#eab896', '#c84a5a', '#a8a0b0')
    d.ellipse((38, 104, 52, 117), outline=rgb('#d8a020')); d.ellipse((55, 104, 69, 117), outline=rgb('#d8a020'))
    d.line((52, 110, 55, 110), fill=rgb('#d8a020'))
    keep_eyes(im)  # the frame passes behind the eyes: the owner's eyes are everyone's
    return im


def coco(emblem):
    im, d = base('#28242e', '#28242e', '#ff5fb0', '#ff5fb0', '#ff5fb0', '#3a5a9a', '#ff5fb0', '#ffffff', '#28242e', '#28242e')
    if emblem: d.polygon([(36, 14), (20, 34), (30, 34), (25, 50), (44, 28), (33, 28), (42, 14)], fill=rgb('#ff5fb0'), outline=(255, 255, 255))
    face(im, '#f0c09a', '#e84a8a', '#8a3a68')
    return im


def sal(emblem):
    # The stripes are the jacket itself, so the back has no picture.
    im, d = base('#f4efe4', '#f4efe4', '#d8372c', '#eab48e', '#eab48e', '#4a5a78', '#3a2a26', '#ffffff', '#ffffff', '#ffffff')
    for x in range(1, 64, 8): d.rectangle((x, 0, x + 2, 63), fill=rgb('#d8372c'))
    for x in range(77, 128, 8): d.rectangle((x, 104, x + 2, 127), fill=rgb('#d8372c'))
    for x in (12, 46): d.rectangle((x, 0, x + 5, 63), fill=rgb('#3a4866'))
    d.rectangle((0, 50, 63, 63), fill=rgb('#3a4866'))
    face(im, '#eab48e', None, '#2c1c18', False)
    shaded(im, (48, 72, 64, 88), '#eab48e')
    return im


def otis(emblem):
    im, d = base('#2f9e5a', '#ffd23a', '#ffd23a', '#ffd23a', '#ffd23a', '#7a4a2c', '#ffffff', '#ff7a2a', '#ffffff', '#ffffff')
    d.rectangle((0, 15, 63, 17), fill=rgb('#e0382e'))
    if emblem:
        d.ellipse((14, 20, 48, 52), fill=rgb('#17151f')); d.ellipse((19, 25, 43, 47), outline=rgb('#3a3748'))
        d.ellipse((24, 29, 38, 43), fill=rgb('#ffd23a')); d.ellipse((30, 35, 32, 37), fill=rgb('#17151f'))
    face(im, '#6e4028', None, '#1c1210', False)
    return im


def kenji(emblem):
    im, d = base('#e8eef4', '#e0463a', '#e0463a', '#e0463a', '#1f2a44', '#1f2a44', '#e0463a', '#ffffff', '#ffffff', '#ffffff')
    if emblem:
        d.ellipse((15, 18, 47, 50), fill=rgb('#e0463a'))
        for y, o in ((36, 0), (41, 4), (46, 8)):
            for x in range(15 + o, 47 - o, 8): d.arc((x, y - 3, x + 8, y + 4), 180, 360, fill=(255, 255, 255))
    face(im, '#e6b48c', None, '#17151f', False)
    return im


def viggo(emblem):
    im, d = base('#5a4636', '#c8b090', '#c8b090', '#c8b090', '#8a6a48', '#3a4a52', '#6a4a30', '#f0d070', '#f0d070', '#f0d070')
    if emblem:
        d.polygon([(31, 14), (44, 22), (40, 36), (31, 48), (22, 36), (18, 22)], fill=rgb('#c8d2dc'), outline=rgb('#2a2028'))
        d.polygon([(31, 20), (36, 30), (31, 41), (26, 30)], fill=rgb('#3f7fae'))
    face(im, '#f0c4a0', None, '#b8782a', False)
    return im


def dex(emblem):
    im, d = base('#201e28', '#201e28', '#c8d0dc', '#201e28', '#201e28', '#7a2a3a', '#17151c', '#ffffff', '#ffffff', '#ffffff')
    for x in range(4, 62, 7): d.rectangle((x, 13, x + 2, 15), fill=rgb('#e4ecf4'))
    if emblem:
        d.line((17, 20, 45, 48), fill=rgb('#7dff3a'), width=6); d.line((45, 20, 17, 48), fill=rgb('#7dff3a'), width=6)
    face(im, '#e8b898', None, '#2a6a18', False)
    return im


PAINTERS = {'roxy': roxy, 'luna': luna, 'pepper': pepper, 'bianca': bianca, 'rosa': rosa, 'coco': coco,
            'sal': sal, 'otis': otis, 'kenji': kenji, 'viggo': viggo, 'dex': dex}


def encode(image, reference, boxes):
    """Palette patches for the pixels in `boxes` that differ from `reference`: one patch per box, trimmed to its changes."""
    keys, patches = {}, []
    for box in boxes:
        changed = [(x, y) for y in range(box[1], box[3]) for x in range(box[0], box[2])
                   if image.getpixel((x, y)) != reference.getpixel((x, y))]
        if not changed: continue
        left, top = min(x for x, _ in changed), min(y for _, y in changed)
        right, bottom = max(x for x, _ in changed) + 1, max(y for _, y in changed) + 1
        rows = []
        for y in range(top, bottom):
            row = ''
            for x in range(left, right):
                if image.getpixel((x, y)) == reference.getpixel((x, y)):
                    row += '.'
                    continue
                code = '#%02x%02x%02x' % image.getpixel((x, y))
                if code not in keys:
                    if len(keys) == len(CHARS): sys.exit('more colors than palette characters')
                    keys[code] = CHARS[len(keys)]
                row += keys[code]
            rows.append(row)
        patches.append({'x': left, 'y': top, 'rows': rows})
    return {'colors': {char: code for code, char in keys.items()}, 'patches': patches}


def apply(out, skin):
    """Writes a skin's painted pixels into `out`, the way src/outfits.ts paintSkin reads them."""
    for patch in skin['patches']:
        for dy, row in enumerate(patch['rows']):
            for dx, char in enumerate(row):
                if char != '.': out.putpixel((patch['x'] + dx, patch['y'] + dy), rgb(skin['colors'][char]))


def layers(name):
    """The four layers of one rider, each relative to the layer beneath it."""
    full = PAINTERS[name](True)
    jacket = PAINTERS[name](False)
    return {
        'jacket': encode(jacket, stock, CLOTHES),
        'picture': encode(full, jacket, [BACK]),
        'skin': encode(full, stock, SKIN),
        'helmet': encode(full, stock, HEADGEAR) if name in HELMETS else None,
        'full': full,
    }


def check(name, parts, mock):
    """The layers, stacked, must equal the mockup in every owned area. Other changes are only counted."""
    out = stock.copy()
    for layer in ('jacket', 'picture', 'skin', 'helmet'):
        if parts[layer]: apply(out, parts[layer])
    owned = CLOTHES + SKIN + (HEADGEAR if name in HELMETS else [])
    def eye_white(x, y):
        c = stock.getpixel((x, y))
        return 105 <= y < 118 and 40 <= x < 68 and (min(c) > 225 or max(c) < 40)
    kept = sum(1 for y in range(ATLAS) for x in range(ATLAS) if eye_white(x, y) and mock.getpixel((x, y)) != out.getpixel((x, y)))
    wrong = sum(1 for y in range(ATLAS) for x in range(ATLAS)
                if any(x0 <= x < x1 and y0 <= y < y1 for x0, y0, x1, y1 in owned)
                and out.getpixel((x, y)) != mock.getpixel((x, y)) and not eye_white(x, y))
    cells = sum(1 for y in range(64, 72) for x in range(ATLAS) if mock.getpixel((x, y)) != stock.getpixel((x, y)))
    painted = sum(1 for y in range(ATLAS) for x in range(ATLAS) if out.getpixel((x, y)) != stock.getpixel((x, y)))
    touched = sum(1 for y in range(64, 72) for x in range(ATLAS) if out.getpixel((x, y)) != stock.getpixel((x, y)))
    return wrong, kept, cells, painted, touched


def preview(images, path):
    sheet = Image.new('RGB', (4 * 512 + 3 * 8, 3 * 512 + 2 * 8), (0x20, 0x20, 0x20))
    for i, im in enumerate(images):
        sheet.paste(im.resize((512, 512), Image.NEAREST), ((i % 4) * 520, (i // 4) * 520))
    sheet.save(path)


def ts_colors(colors):
    if not colors: return ['      colors: {},']
    items = list(colors.items())
    lines = ['      colors: {']
    for i in range(0, len(items), 8):
        lines.append('        ' + ', '.join(f"'{char}': '{code}'" for char, code in items[i:i + 8]) + ',')
    return lines + ['      },']


def ts_layer(label, skin):
    lines = [f'    {label}: {{'] + ts_colors(skin['colors']) + ['      patches: [']
    for patch in skin['patches']:
        lines.append(f"        {{ x: {patch['x']}, y: {patch['y']}, rows: [")
        lines += [f"          '{row}'," for row in patch['rows']]
        lines.append('        ] },')
    return lines + ['      ],', '    },']


if __name__ == '__main__':
    mock = mockups()
    built, failed = {}, []
    for name in RIDERS:
        parts = layers(name)
        wrong, kept, cells, painted, touched = check(name, parts, mock[name])
        print(f'{name}: {wrong} owned pixels differ from riders2.py, {kept} eye whites kept over the mockup, '
              f'{painted} atlas pixels painted, {cells} mockup pixels in rows 64-71 left to the hair, {touched} of them painted')
        if wrong or touched: failed.append(name)
        if kept and name != 'rosa': failed.append(name + ' (eyes)')
        if not parts['picture']['patches'] and name not in ('sal', 'rosa'): failed.append(name + ' (no picture)')
        built[name] = parts
    if failed:
        sys.exit('mismatch: ' + ', '.join(failed))

    text = '// Generated by art/ps1-look/riders.py. Do not edit by hand.\n' \
           "import type { Skin } from './outfits.ts';\n\n" \
           "/** Each rider's layers, each one only its changed pixels over the layer beneath: the hands and face, the own clothes, the back picture and, for roxy and luna, the helmet. */\n" \
           'export const riderSkins: Record<string, { skin: Skin; jacket: Skin; picture: Skin; helmet?: Skin }> = {\n'
    for name in RIDERS:
        text += f'  {name}: {{\n'
        for layer in ('skin', 'jacket', 'picture', 'helmet'):
            if built[name][layer] is not None:
                text += '\n'.join(ts_layer(layer, built[name][layer])) + '\n'
        text += '  },\n'
    text += '};\n'
    OUT.write_text(text, encoding='utf8', newline='\n')

    if len(sys.argv) > 1:
        preview([built[name]['full'] for name in RIDERS], sys.argv[1])
