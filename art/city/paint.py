"""Bake repeating street tiles and a six-row panorama. Requires Pillow."""
from pathlib import Path
from random import Random
from math import sin, pi
from PIL import Image, ImageDraw, ImageColor

OUT = Path(__file__).resolve().parents[2] / 'src/assets'
rng = Random(1977)
W, H = 1536, 128
sky = Image.new('RGB', (W, H*6))
# Zenith, horizon, cloud shadow, highlight, far hills, city. Same order as atmosphere.ts.
palettes = [
    '285ac7 90e8ff a6c6f0 fff8d8 668fc4 526c9c',
    '45209b ff807e a74994 ff9e8d 773f99 392862',
    '101137 483e91 252158 353268 29265a 18173b',
    '925ca7 ffd997 ef9187 ffd8a3 b87796 704e7e',
    '263252 8a9eb0 424966 65708a 475876 303852',
    '677fa7 e8f8ff bfcde0 f7faff a1b3cc 7686a2',
]
for row, palette in enumerate(palettes):
    top, bottom, shade, light, hills, city = [ImageColor.getrgb('#'+s) for s in palette.split()]
    im = Image.new('RGB', (W, H))
    d = ImageDraw.Draw(im)
    for y in range(H):
        for x in range(4):
            t = max(0, min(1, (y-34)/69))
            bias = ((0, 2), (3, 1))[y%2][x%2]
            t = int(t*23 + bias/4)/23
            col = tuple(round(a+(b-a)*t) for a,b in zip(top,bottom))
            for u in range(x,W,4):
                im.putpixel((u,y),col)
    if row == 2:
        for i in range(310):
            d.point((rng.randrange(W),rng.randrange(5,92)), '#aea6ec')
    if row in (1,2,3):
        x,y,r = [(751,65,29),(781,48,13),(792,78,19)][row-1]
        for j in range(-r,r+1):
            if row == 1 and j>0 and j%6==0:
                continue
            w = int((r*r-j*j)**.5)
            d.line((x-w,y+j,x+w,y+j), '#fff4ce' if row==2 else '#ffcf83' if j<0 else '#ff9d73')
    for x in range(25,W-100,75):
        y = rng.randrange(49,87)
        if row in (1,2,3) and abs(x-740)<90:
            continue
        for j in range(6):
            a = x+j*11
            h = rng.randrange(5,24) if row in (0,5) else rng.randrange(2,7)
            d.ellipse((a,y-h,a+33,y+4),shade)
            d.ellipse((a,y-h,a+30,y),light)
        d.rectangle((x,y,x+88,y+4),shade)
        d.line((x-8,y+5,x+101,y+5),shade)
    for x in range(W):
        y = int(89+7*sin(x*12*pi/W)+3*sin(x*46*pi/W))
        d.line((x,y,x,H),hills)
    buildings = Random(26)
    for x in range(0,W,12):
        y = buildings.randint(81,103)
        if buildings.random()<.14:
            y -= 13
            d.line((x+5,y-7,x+5,y),city)
            d.rectangle((x+2,y-3,x+8,y),city)
        d.rectangle((x,y,x+10,H),city)
        if row in (1,2,4):
            for j in range(y+3,108,5):
                if rng.random()<.6:
                    d.line((x+2,j,x+4,j),'#ffa373')
    d.rectangle((0,104,W,H),city)
    sky.paste(im,(0,row*H))
sky.save(OUT/'skyline.png')

for name in ['asphalt','paving','steel','stucco','slice','windows','shop','bolt','disc']:
    im = Image.new('RGB',(64,64),'#eeeeee')
    d = ImageDraw.Draw(im)
    if name == 'paving':
        for y in range(0,64,16):
            for x in range(-16 if y%32 else 0,64,32):
                d.rectangle((x,y,x+31,y+15),'#ada4a1')
                d.rectangle((x,y,x+30,y+14),'white')
                d.rectangle((x+1,y+1,x+30,y+14),rng.choice(['#ddd9d2','#ede8e4']))
    if name == 'steel':
        for y in range(0,64,8):
            for x in range(0,64,8):
                for i in range(4):
                    a=x+(i if x%16 else 3-i)
                    d.line((a,y+i,a+2,y+i),'#a8a6ae')
                    d.point((a,y+i+1),'white')
    if name in ('asphalt','stucco','paving'):
        for i in range(440):
            x,y=rng.randrange(64),rng.randrange(64)
            v=rng.randrange(194,256)
            d.line((x,y,x+rng.randrange(3),y),(v,v,v))
    if name in ('windows','shop'):
        d.rectangle((0,0,63,63),'#24213e')
        for x in range(3,62,20):
            d.rectangle((x,4,x+16,57),'#71a5ac' if name=='windows' else '#ffc176')
            d.polygon([(x,4),(x+16,4),(x+16,20),(x,46)],'#abd3c9' if name=='windows' else '#ffe1a0')
        d.rectangle((0,15,63,18),'#433350')
        d.rectangle((0,59,63,63),'#e7b08a')
    if name in ('bolt','disc','slice'):
        d.rectangle((0,0,63,63),'#322048' if name!='slice' else '#cc344e')
        if name=='bolt':
            d.polygon([(28,6),(52,6),(34,27),(49,27),(15,59),(25,35),(11,35)],'#54fff0')
        elif name=='disc':
            d.ellipse((7,7,56,56),'#ff5389')
            d.ellipse((17,17,46,46),'#40204d')
            d.ellipse((27,27,36,36),'#ffe091')
        else:
            d.polygon([(5,13),(59,13),(32,58)],'#ffda67')
            d.rounded_rectangle((3,7,61,17),4,'#ff9948')
            for x,y in [(20,24),(41,24),(31,38)]:
                d.ellipse((x-4,y-4,x+4,y+4),'#d44737')
    im.save(OUT/(name+'.png'))

# Neon Night Market textures. Appended last so the seeded streams above (and every earlier PNG) stay identical.
# market-awning.png: four 16 px colourways (red/cream, teal/cream, plum/gold, gold/red). Each row is 12 px of
# vertical stripes (8 px wide) plus a 4 px scalloped valance, so a quad that uses one row reads as a canvas awning.
# lantern.png: four 16 px paper lanterns (red, gold, teal, plum) with gold caps and a lit centre band.
MARKET = {'plum': '#3d2146', 'teal': '#2aa6a0', 'red': '#d9473f', 'gold': '#ffc94a', 'cream': '#fff0ca'}
awning = Image.new('RGB', (64, 64), MARKET['plum'])
d = ImageDraw.Draw(awning)
for row, (a, b, edge) in enumerate([('red', 'cream', 'red'), ('teal', 'cream', 'teal'),
                                    ('plum', 'gold', 'gold'), ('gold', 'red', 'red')]):
    y0 = row * 16
    for x in range(0, 64, 8):
        d.rectangle((x, y0, x + 7, y0 + 11), MARKET[a if (x // 8) % 2 == 0 else b])
        # Scallop under each stripe, in the stripe's own colour, with a dark seam above it.
        colour = MARKET[a if (x // 8) % 2 == 0 else b]
        d.polygon([(x, y0 + 12), (x + 7, y0 + 12), (x + 7, y0 + 13), (x + 5, y0 + 15), (x + 2, y0 + 15), (x, y0 + 13)], colour)
    d.line((0, y0 + 11, 63, y0 + 11), '#3d2146')
    for x in range(0, 64, 8):
        d.point((x, y0), '#ffffff')
awning.save(OUT/'market-awning.png')

lantern = Image.new('RGB', (64, 16), '#2a1830')
d = ImageDraw.Draw(lantern)
for i, (body, lit) in enumerate([('#d9473f', '#ff8a5c'), ('#ffc94a', '#fff0a0'), ('#2aa6a0', '#8ff3df'), ('#7a3a86', '#d79bff')]):
    x0 = i * 16
    d.rectangle((x0, 0, x0 + 15, 15), body)
    d.rectangle((x0, 0, x0 + 15, 1), MARKET['gold'])
    d.rectangle((x0, 14, x0 + 15, 15), MARKET['gold'])
    d.rectangle((x0, 5, x0 + 15, 10), lit)
    for x in range(x0 + 2, x0 + 16, 4):
        d.line((x, 2, x, 13), tuple(max(0, c - 40) for c in ImageColor.getrgb(body)))
lantern.save(OUT/'lantern.png')
