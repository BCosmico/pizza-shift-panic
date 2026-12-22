"""Generate three ComfyUI concepts (A, B, C) per Runaway Train visual item and build one labeled sheet per item.

Usage: python art/runaway-train/generate.py [item ...]   (ComfyUI must be running, see art/comfyui.md)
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

STYLE = ("Concept art for a 1997 low-poly console city racing game. Actual visibly faceted low polygon game mesh aesthetic, "
         "simple planar chamfers, matte painted colors, hard edges, sparse hand painted 64x64 atlas detail. Broad color blocks that read "
         "at driving speed. Flat soft daylight, neutral blue-gray sky background. Clean image without text or labels. ")

# Framing per item. Positive wording only: this text-only graph treats "no vehicle" as a hint to draw one, and a generic
# 'rider camera' phrase pulled cockpits, hands and handlebars into the first two runs.
OBJECT_VIEW = ("Slightly elevated three-quarter view from a short distance. The single object stands alone, centered, with equal "
               "breathing room, on an empty gray asphalt road under a plain pale sky. ")
VIEWS = {
  'track': "Low view looking down an empty street to the horizon, the ground fills the frame. ",
  'jump-markers': "Low view looking down an empty straight road to the horizon, the road surface fills the frame, painted markings only. ",
  'back-row': "View from across an empty street, the buildings fill the frame side by side. ",
  'hud-warning': "Flat 2D game icon, centered and filling most of the frame, on a solid dark square background. ",
}

ITEMS = {
  'locomotive': ("One complete original freight locomotive on rails, shown whole. ", [
    "Chunky red diesel switcher with a tall cab, rounded nose hood, big round headlight and a yellow buffer beam with black hazard stripes.",
    "Heavy blue and orange streamlined diesel with a sloped blunt nose, wraparound dark windshield and twin headlights.",
    "Squat black and crimson steam locomotive with a large smokestack, brass bands, round boiler front and a slanted cowcatcher."]),
  'boxcar': ("One complete freight railway wagon on rails, shown whole. ", [
    "Tall rust-red boxcar with vertical ribs, a sliding door and a flat roof.",
    "Stack of two bright shipping containers, teal below and orange above, on a low railway wagon.",
    "Round silver tank wagon with a yellow stripe, end ladders and a top hatch."]),
  'flatbed': ("A thin empty railway platform car, a long low open deck like a tabletop sitting just above its wheels, open to the sky, shown whole. ", [
    "Bare wooden plank deck only a little higher than the wheels, yellow painted deck edge.",
    "Bare dark steel checker plate deck only a little higher than the wheels, yellow and black stripes on the thin side edge.",
    "Bare bright mustard yellow deck only a little higher than the wheels, black frame underneath."]),
  'track': ("A railway track crossing flat across a city street. ", [
    "Two dull steel rails on brown wooden sleepers over gray gravel ballast.",
    "Two bright rails set flush into yellow and black rubber crossing panels in the asphalt.",
    "Two rails on pale concrete sleepers with orange-brown ballast and thick rail heads."]),
  'crossing-post': ("One railway level crossing warning post, shown whole. ", [
    "White post with a red and white crossbuck X and two round red lamps side by side.",
    "Striped black and yellow post topped by one large blinking orange dome lamp and a bell.",
    "Gray post with a diamond warning sign showing a train silhouette and two stacked red lamps."]),
  'gate': ("One breakaway crossing barrier gate spanning a street, shown whole. ", [
    "Long red and white striped barrier arm on two counterweighted pivot boxes.",
    "Wooden plank fence barricade with red reflectors on three sawhorse legs.",
    "Yellow metal tube swing gate with black stripes and a red stop disc in the middle."]),
  'loading-ramp': ("One freight loading ramp standing on a street, shown whole. ", [
    "Steel wedge ramp with a diamond-plate surface, yellow edge stripes and a bright cyan lip.",
    "Wooden plank ramp on timber trestles with painted white arrows.",
    "Orange portable loading dock ramp with side rails and two big chevrons."]),
  'jump-markers': ("Flat road paint seen from the driver's viewpoint: arrows pointing away toward the horizon leading to a landing box farther up the lane. ", [
    "Cyan upward pointing chevrons, then a cyan outlined rectangle farther ahead.",
    "Yellow upward pointing stacked chevrons, then a yellow and white checkered rectangle farther ahead.",
    "Orange upward pointing arrow heads, then an orange concentric rectangle target farther ahead."]),
  'corridor-fence': ("One straight section of fence that separates a sidewalk from a railway, shown whole. ", [
    "Low gray chain-link fence on metal posts.",
    "Black iron railing with pointed bars and a small yellow warning plate.",
    "Concrete panel barrier with a yellow top stripe."]),
  'back-row': ("A row of simple buildings standing behind a railway. ", [
    "Brick warehouses with tall narrow windows, sawtooth roofs and loading doors.",
    "Pastel apartment blocks with small square windows, rooftop water tanks and laundry.",
    "Corrugated metal depot sheds with large roll-up doors and a water tower."]),
  'tunnel-mouth': ("One railway tunnel entrance with rails coming out of darkness, shown whole. ", [
    "Stone arch portal of big gray blocks set in a brick retaining wall.",
    "Square concrete portal with a yellow and black striped frame and a lamp above.",
    "Red brick arch with a carved keystone and ivy on the parapet."]),
  'gate-break': ("A crossing barrier bursting apart at the moment of impact, shown whole. ", [
    "Striped arm snapping into a few big red and white chunks with a flat yellow star burst.",
    "Wooden planks and splinters flying outward with square dust puffs.",
    "Bent yellow tubes and orange spark triangles flying from the hinge."]),
  'hud-warning': ("A single flat pixel art symbol on a plain solid black square, the symbol fills the frame. ", [
    "Red warning triangle with a thick white border and a black front view of a train locomotive inside.",
    "Yellow diamond with a thick black border and a black side view of a train locomotive with speed lines inside.",
    "A red and white railway crossbuck X above a black locomotive front with two round yellow headlights."]),
}

# Raise an entry here when regenerating an item.
SEED_SHIFT = {name: 41 for name in ('flatbed', 'jump-markers', 'hud-warning')}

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
            graph, src = submit(('' if item == 'hud-warning' else STYLE + VIEWS.get(item, OBJECT_VIEW)) + lead + variant, seed, f'runaway-train/{item}-{letter}')
            (OUT / f'{item}-{letter}.png').write_bytes(src)
            (OUT / f'{item}-{letter}.api.json').write_text(json.dumps(graph, indent=1))
            print(item, letter, seed, flush=True)
        sheet(item)
