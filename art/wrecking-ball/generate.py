"""Generate three ComfyUI concepts (A, B, C) per Wrecking Ball visual item and build one labeled sheet per item.

Usage: python art/wrecking-ball/generate.py [item ...]   (ComfyUI must be running, see art/comfyui.md)
Graph: art/vehicle-concepts/truck-a.api.json (Z-Image-Turbo, 640x640, 8 steps, CFG 1, res_multistep, simple).
Each concept saves <item>-<a|b|c>.png and <item>-<a|b|c>.api.json (prompt and seed) under concepts/.
"""
import copy, json, shutil, sys, time, urllib.request
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).parent / 'concepts'
SERVER = 'http://127.0.0.1:8197'
GRAPH = json.loads((ROOT / 'art/vehicle-concepts/truck-a.api.json').read_text())
COMFY_OUT = Path(__import__('os').environ['TEMP']) / 'pizza-comfy-output'

STYLE = ("Concept art for a 1997 low-poly console city racing game. Actual visibly faceted low polygon game mesh aesthetic, "
         "simple planar chamfers, matte painted colors, hard edges, sparse hand painted 64x64 atlas detail. Broad color blocks that read "
         "at driving speed. Flat soft daylight, neutral blue-gray sky background. Clean image without text or labels. ")

# Framing per item. Positive wording only: this text-only graph treats "no vehicle" as a hint to draw one, and a generic
# 'rider camera' phrase pulled cockpits, hands and handlebars into the first two runs.
OBJECT_VIEW = ("Slightly elevated three-quarter view from a short distance. The single object stands alone, centered, with equal "
               "breathing room, on an empty gray asphalt road under a plain pale sky. ")
VIEWS = {
  'swing-shadow': ("Camera looking straight down at an empty flat gray asphalt surface that fills the whole frame, with one shadow mark in the middle. "),
  'lane-markers': ("Low view looking down an empty straight road to the horizon, the road surface fills the frame, painted markings only. "),
  'hud-warning': ("Flat 2D game icon, centered and filling most of the frame, on a solid dark square background. "),
}

ITEMS = {
  'crane': ("One complete original rolling demolition crane parked beside a city street, shown whole. ", [
    "Yellow crawler crane with a tall lattice boom leaning over the road, black tracks, orange cab, red and white striped counterweight.",
    "Compact orange wheeled mobile crane with four fat tires and outriggers, short thick telescoping boom, warning light on the cab.",
    "Chunky toy-like blue and yellow crane truck with a very tall thin boom and a big sheave at the tip, hazard stripes on the base."]),
  'ball-cable': ("One complete original wrecking ball hanging from a steel cable at the tip of a crane boom, shown whole with the cable and boom tip. ", [
    "Classic matte dark iron ball with a few chips, thick steel cable, simple shackle at the top.",
    "Rusty brown-gray ball with a bright yellow and black hazard stripe band around the middle, thick cable with a hook.",
    "Glossy black ball with two bold orange rings, heavy chain links instead of a cable."]),
  'crushed-car': ("One crushed parked car, shown whole from the rear three-quarter view. ", [
    "A red compact sedan squashed completely flat like a pancake, a thin slab of crushed red metal lying on the ground with four wheels poking out at the corners, the roof pressed down onto the seats, height only knee high.",
    "A teal hatchback with its left half squashed flat against the ground and its right half still standing, one wheel popped off, hood folded up, a puff of dust.",
    "A yellow taxi squashed flat like a pancake, a thin yellow slab lying on the road with the taxi roof sign on top, wheels splayed out sideways."]),
  'facade': ("One building front wall section breaking away and falling into a fenced demolition site beside the road, shown whole. ", [
    "Red brick storefront wall with a big hole punched through, bricks tumbling, shop window frame twisted.",
    "Pastel concrete apartment facade with colored panels cracking into big slabs, balcony railing bending.",
    "Cream stucco shopfront with an awning and a sign board splitting apart into planks, chain-link fence in front."]),
  'rubble': ("A pile of demolition rubble on the ground beside a city street, shown whole. ", [
    "Chunky gray concrete blocks and orange brick pieces in a low heap.",
    "Scattered angular concrete chunks with bent rebar poking out and a little dust.",
    "Mixed heap of brick, wooden planks, pipes and a few yellow painted slabs."]),
  'swing-shadow': ("A flat road texture: gray asphalt with one dark shadow mark painted on it. ", [
    "The mark is a soft-edged dark disc with a darker core, simple and clean.",
    "The mark is a hard-edged dark ellipse stretched upward in the frame with a thin white outline ring.",
    "The mark is a dark disc surrounded by a thin red warning ring and short red tick marks around it."]),
  'lane-markers': ("A stretch of city road with the left half painted as a danger zone and the right half painted as the safe lane, flat painted on the asphalt. ", [
    "Left half painted red with white diagonal hatching, right half solid green with white chevrons pointing forward.",
    "Left half orange and white diagonal hazard stripes with a hard yellow edge line, right half translucent green tint.",
    "Left half a flat translucent red panel with a big bold X, right half a bright green panel with a large forward arrow."]),
  'hud-warning': ("A square video game HUD warning icon with one centered symbol. ", [
    "Pixel-art red warning triangle, thick black outline, with a round black wrecking ball hanging from a short chain in the middle.",
    "Yellow diamond construction sign with a black ball hanging from a crane hook, thick black border.",
    "Red and white striped circular badge with a ball and swing-arc symbol in the center."]),
}

# Items regenerated after the first run get a new seed block.
SEED_SHIFT = {name: 41 for name in ITEMS if name != 'crane'}

def submit(prompt_text, seed, prefix):
    graph = copy.deepcopy(GRAPH)
    graph['4']['inputs']['text'] = prompt_text
    graph['8']['inputs']['seed'] = seed
    graph['10']['inputs']['filename_prefix'] = prefix
    body = json.dumps({'prompt': graph}).encode()
    req = urllib.request.Request(SERVER + '/prompt', body, {'Content-Type': 'application/json'})
    pid = json.load(urllib.request.urlopen(req))['prompt_id']
    for _ in range(300):
        hist = json.load(urllib.request.urlopen(f'{SERVER}/history/{pid}'))
        if pid in hist:
            entry = hist[pid]
            if entry['status']['status_str'] != 'success':
                raise RuntimeError(json.dumps(entry['status'])[:600])
            image = entry['outputs']['10']['images'][0]
            return graph, COMFY_OUT / image.get('subfolder', '') / image['filename']
        time.sleep(1)
    raise TimeoutError(prefix)

def sheet(item):
    images = [Image.open(OUT / f'{item}-{c}.png').convert('RGB').resize((512, 512)) for c in 'abc']
    canvas = Image.new('RGB', (512 * 3 + 40, 512 + 60), (24, 24, 32))
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.truetype('arialbd.ttf', 34)
    for i, image in enumerate(images):
        x = 10 + i * 522
        canvas.paste(image, (x, 52))
        draw.text((x + 6, 8), 'ABC'[i], fill=(255, 220, 90), font=font)
    draw.text((200, 8), item, fill=(230, 230, 240), font=font)
    canvas.save(OUT / f'sheet-{item}.png')

if __name__ == '__main__':
    wanted = sys.argv[1:] or list(ITEMS)
    OUT.mkdir(parents=True, exist_ok=True)
    for n, item in enumerate(wanted):
        lead, variants = ITEMS[item]
        for i, variant in enumerate(variants):
            letter = 'abc'[i]
            seed = 7000 + 100 * list(ITEMS).index(item) + i + SEED_SHIFT.get(item, 0)
            graph, src = submit(STYLE + VIEWS.get(item, OBJECT_VIEW) + lead + variant, seed, f'wrecking-ball/{item}-{letter}')
            shutil.copy(src, OUT / f'{item}-{letter}.png')
            (OUT / f'{item}-{letter}.api.json').write_text(json.dumps(graph, indent=1))
            print(item, letter, seed, flush=True)
        sheet(item)
