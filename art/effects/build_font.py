"""Extend the Jersey pixel fonts (SIL OFL 1.1) with the arrow and diamond glyphs the HUD needs.
Jersey N is drawn on a grid where capitals are N pixel rows tall, so bigger text gets finer detail
rather than bigger pixels. Run: python art/effects/build_font.py   (needs fonttools + brotli)"""
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen

HERE = Path(__file__).parent
BITMAPS = {  # 5 x 5 cells, scaled to the cap height of each size
    0x2192: ['..#..', '...#.', '#####', '...#.', '..#..'],
    0x2190: ['..#..', '.#...', '#####', '.#...', '..#..'],
    0x2191: ['..#..', '.###.', '#.#.#', '..#..', '..#..'],
    0x2193: ['..#..', '..#..', '#.#.#', '.###.', '..#..'],
    0x25C8: ['..#..', '.#.#.', '#.#.#', '.#.#.', '..#..'],
}

def build(size: int):
    font = TTFont(HERE / 'fonts' / f'Jersey{size}-Regular.ttf')
    cap = font['OS/2'].sCapHeight
    cell = cap / 5
    order = font.getGlyphOrder()
    names = {cp: f'pixel{cp:04x}' for cp in BITMAPS}
    font.setGlyphOrder(order + list(names.values()))
    glyf, hmtx = font['glyf'], font['hmtx']
    for cp, rows in BITMAPS.items():
        pen = TTGlyphPen(None)
        for r, row in enumerate(rows):
            for c, on in enumerate(row):
                if on != '#': continue
                x, y = round(cell * (c + 1)), round(cell * (4 - r))
                x2, y2 = round(cell * (c + 2)), round(cell * (5 - r))
                pen.moveTo((x, y)); pen.lineTo((x, y2)); pen.lineTo((x2, y2)); pen.lineTo((x2, y)); pen.closePath()
        glyf[names[cp]] = pen.glyph()
        hmtx[names[cp]] = (round(cell * 7), round(cell))
    for table in font['cmap'].tables:
        if table.isUnicode():
            for cp, name in names.items(): table.cmap[cp] = name
    family = f'Pizza Pixel {size}'
    for record in font['name'].names:
        if record.nameID in (1, 16): record.string = family
        elif record.nameID == 4: record.string = family
        elif record.nameID == 6: record.string = family.replace(' ', '-')
    font.flavor = 'woff2'
    out = HERE.parent.parent / 'src' / 'assets' / 'fonts' / f'pizza-pixel-{size}.woff2'
    font.save(out); print('wrote', out.name, 'cap rows', cap / (cap / size))

for size in (10, 15, 20, 25): build(size)
