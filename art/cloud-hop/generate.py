"""Generate three ComfyUI concepts (A, B, C) per Cloud Hop visual item and build one labeled sheet per item.

Usage: python art/cloud-hop/generate.py [item ...]   (ComfyUI must be running, see art/comfyui.md)
Graph: art/vehicle-concepts/truck-a.api.json (Z-Image-Turbo, 640x640, 8 steps, CFG 1, res_multistep, simple).
Each concept saves <item>-<a|b|c>.png and <item>-<a|b|c>.api.json (prompt and seed) under concepts/.
"""
import copy, json, sys, time, urllib.parse, urllib.request
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).parent / 'concepts'
SERVER = 'http://127.0.0.1:8188'
GRAPH = json.loads((ROOT / 'art/vehicle-concepts/truck-a.api.json').read_text())

STYLE = ("Screenshot of a 1997 low-poly console city racing game. Visibly faceted low polygon meshes, simple planar chamfers, "
         "matte painted colors, hard edges, sparse hand painted 64x64 textures, broad color blocks that read at driving speed. "
         "Bright blue sky, teal and orange city blocks. Clean image without text or labels. ")

# Every concept is framed as the chase camera behind the scooter, so it is judged at gameplay scale.
CHASE = ("Chase camera view from behind and above a small pizza delivery scooter and its rider in an orange jacket, the scooter "
         "small in the lower middle of the frame, the street running ahead to the horizon. ")
HIGH = ("Chase camera view from behind a small pizza delivery scooter and its rider in an orange jacket, high in the sky above "
        "the city rooftops, the street far below. ")
ICON = "Flat 2D pixel art game icon, centered and filling most of the frame, on a solid dark square background. "

ITEMS = {
  'cloud-ramp': (CHASE + "A launch ramp spans the whole width of the street just ahead. ", [
    "Sky blue wedge ramp with a white cloud painted on its deck, white edge stripes, and a puffy cloud floating above it.",
    "White ramp made of stacked rounded cloud blocks with a pastel pink and blue deck and a floating cloud sign overhead.",
    "Steel stunt ramp painted deep indigo with big gold upward chevrons and a golden framed cloud emblem hanging above on two poles."]),
  'cloud-icon': (ICON, [
    "A white rounded cloud with a thick navy outline and three small lavender shade blocks.",
    "A white cloud with a yellow upward arrow rising from its top, thick dark outline.",
    "A round sky blue badge with a white cloud and two small motion lines under it, gold rim."]),
  'cloud-body': (HIGH + "The scooter rolls across one solid floating cloud platform, two more clouds wait ahead. ", [
    "Clouds built from big round white faceted puffs with a flat top and pale lavender undersides.",
    "Flat wide slab-like clouds with chunky square-cut edges, cream top and blue gray shaded sides.",
    "Fluffy pink and peach sunset clouds made of many small angular puffs with a flat white top."]),
  'landing-marker': (HIGH + "A floating white cloud ahead carries a clear landing marker painted on its flat top. ", [
    "An orange double ring with a chevron pointing forward.",
    "A cyan rectangle outline with three cyan forward arrows inside.",
    "A yellow five pointed star inside a thick yellow circle."]),
  'puff-in': (HIGH + "A new cloud is forming in mid air ahead, halfway grown. ", [
    "Several small white puffs swirling inward and merging into one big cloud.",
    "A single cloud inflating like a balloon with a ring of tiny square sparkles around it.",
    "Cube shaped white voxel blocks stacking themselves into a cloud shape."]),
  'bounce-squash': (HIGH + "The scooter has just landed on a cloud and the cloud squashes under the wheels. ", [
    "The cloud flattens and bulges wide at the sides, a few round puffs popping outward.",
    "A deep bowl shaped dent in the cloud with concentric white ripple rings spreading out.",
    "The cloud compresses with a burst of small yellow and white triangle sparks under the tyres."]),
  'dispersal': (HIGH + "Looking down behind the scooter, the cloud it just left is breaking apart. ", [
    "The cloud splits into a handful of small round puffs drifting apart and shrinking.",
    "The cloud unravels into long thin white wind streaks trailing backward.",
    "The cloud bursts into many small white square fragments scattering downward."]),
  'falling-pose': ("Side view from a short distance of a pizza delivery scooter and rider in an orange jacket falling through the sky "
                   "below a white cloud, city rooftops far below. ", [
    "The rider hangs on with legs kicked out behind, the scooter nose tipped down, pizza box lid flapping.",
    "The rider and scooter tumble tilted sideways, one hand waving in the air, loose pizza slices around them.",
    "The rider sits upright and startled, scooter level like a dropping elevator, short upward speed lines."]),
  'road-landing': (CHASE + "The scooter has just slammed down onto the street after falling from the sky. ", [
    "A wide ring of chunky tan dust puffs around both wheels.",
    "Cracked asphalt star under the wheels with a few flying road chips.",
    "A splash of white cloud puffs bursting out around the wheels as if the rider brought cloud down with them."]),
}

# Raise an entry here when regenerating an item.
SEED_SHIFT = {}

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
            query = urllib.parse.urlencode({k: image.get(k, '') for k in ('filename', 'subfolder', 'type')})
            return graph, urllib.request.urlopen(f'{SERVER}/view?{query}').read()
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
            seed = 9000 + 100 * list(ITEMS).index(item) + i + SEED_SHIFT.get(item, 0)
            graph, src = submit(('' if lead == ICON else STYLE) + lead + variant, seed, f'cloud-hop/{item}-{letter}')
            (OUT / f'{item}-{letter}.png').write_bytes(src)
            (OUT / f'{item}-{letter}.api.json').write_text(json.dumps(graph, indent=1))
            print(item, letter, seed, flush=True)
        sheet(item)
