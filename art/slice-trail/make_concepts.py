"""Three concepts (A, B, C) per Slice Trail visual item on a local ComfyUI server, plus gameplay-scale sheets.

Usage: python art/slice-trail/make_concepts.py [server [name ...]]   (default http://127.0.0.1:8188)
Graphs derive from art/city/concepts/market.api.json (Z-Image-Turbo). Each is saved as concepts/<item>-<letter>.api.json
and .png; concepts/sheet-<item>.png pastes all three onto concepts/base-frame.png at roughly gameplay size.
"""
import json, sys, time, urllib.parse, urllib.request
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
OUT = HERE / "concepts"
ONLY = sys.argv[2:]
TEMPLATE = HERE.parent / "city" / "concepts" / "market.api.json"
SERVER = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8188"
STYLE = ("Original 1997 PS1 arcade racing game asset, chunky low polygon flat shaded shapes, pixelated hand-painted "
         "low resolution textures, hard edges, limited bright palette. ")
GREEN = " One single isolated object, centred, on a perfectly flat solid pure green #00ff00 background, no shadow, no other objects."
BLACK = " Centred on a perfectly flat solid pure black background, nothing else, no characters, no road, no interface."
DECK = "A short wedge jump ramp for a scooter seen from low behind, rising away from the viewer, pizza themed, "
SLICE = "A collectible pizza slice pickup game icon pointing down, "

# item: (seed, width, height, background, paste box (x, y, width) on the 1280x720 frame, [A, B, C])
ITEMS = {
    # The deck concepts are flat top-down textures; paste() wraps them onto a wedge seen from the rider.
    "deck": (71900, 512, 768, "deck", None, [
        "Flat top-down game texture filling the whole frame edge to edge: one giant triangular pizza slice with red pepperoni pointing up the frame, golden crust band along the bottom, red and white checkered borders left and right.",
        "Flat top-down game texture filling the whole frame edge to edge: red pizza delivery box cardboard with three large yellow arrows pointing up and pizza slice stamps, darker fold lines along the sides.",
        "Flat top-down game texture filling the whole frame edge to edge: dark violet riveted metal plates, three wide yellow chevron arrows pointing up, a column of small pizza slice icons along each side edge."]),
    "slice": (71200, 640, 640, "green", (590, 380, 90), [
        SLICE + "thick 3D low polygon slice with puffy golden crust, melted cheese and three red pepperoni, bright yellow outline.",
        SLICE + "flat gold coin medallion with an embossed red pizza slice in the middle and a shiny rim.",
        SLICE + "neon hologram slice made of glowing orange and pink wireframe edges with sparkling star points."]),
    "burst": (71300, 896, 512, "black", (320, 190, 640), [
        "Game effect: five pizza slices fanning outward like fireworks from one point with orange spark trails.",
        "Game effect: an exploding pizza box throwing five slices forward, cardboard scraps and white smoke puffs.",
        "Game effect: five pizza slices riding curved golden light ribbons that arc away into the distance."]),
    "collect": (71400, 640, 640, "black", (540, 400, 200), [
        "Game pickup effect: a ring of yellow pixel stars popping outward.",
        "Game pickup effect: stretchy melted cheese splash with small red pepperoni dots flying outward.",
        "Game pickup effect: a vertical column of golden light with tiny rising coins."]),
    "fullset": (71500, 896, 512, "black", (340, 200, 600), [
        "Game bonus effect: a whole round pepperoni pizza assembled from slices, spinning inside a golden starburst.",
        "Particle burst sprite: a big flat gold star in the middle surrounded only by confetti squares, pepperoni dots and curly streamers.",
        "Particle burst sprite: exactly five pizza slices with pepperoni arranged in a circle, tips pointing inward, inside two thin bright orange rings."]),
    "counter": (71600, 768, 384, "green", (30, 175, 200), [
        "A small game HUD counter panel, dark navy plate with violet border, five little pizza slice icons in a row, two lit and three dim.",
        "A small game HUD counter, a round pie chart icon shaped like a pizza, divided into exactly five equal wedges like a pentagon, two wedges covered in pepperoni and three plain dark empty wedges, gold rim.",
        "A small game HUD counter, a red pizza box tab with a cream label showing the large characters 2/5 next to one slice icon."]),
}


def post(path, body):
    request = urllib.request.Request(SERVER + path, json.dumps(body).encode(), {"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(request))


def generate():
    base = json.loads(TEMPLATE.read_text())
    jobs = {}
    for item, (seed, width, height, background, _, prompts) in ITEMS.items():
        for index, prompt in enumerate(prompts):
            name = f"{item}-{'abc'[index]}"
            if ONLY and name not in ONLY:
                continue
            graph = json.loads(json.dumps(base))
            graph["4"]["inputs"]["text"] = STYLE + prompt + {"green": GREEN, "black": BLACK, "deck": ""}[background]
            graph["6"]["inputs"].update(width=width, height=height)
            graph["8"]["inputs"]["seed"] = seed + index
            graph["10"]["inputs"]["filename_prefix"] = "slice-trail/" + name
            (OUT / f"{name}.api.json").write_text(json.dumps(graph, indent=2) + "\n")
            jobs[name] = post("/prompt", {"prompt": graph})["prompt_id"]
    deadline = time.time() + 1500
    while jobs:
        if time.time() > deadline:
            raise SystemExit(f"Timed out waiting for {list(jobs)}")
        time.sleep(3)
        for name, job in list(jobs.items()):
            history = json.load(urllib.request.urlopen(f"{SERVER}/history/{job}"))
            if job not in history:
                continue
            images = [i for o in history[job]["outputs"].values() for i in o.get("images", [])]
            if not images:
                raise SystemExit(f"{name}: {history[job]['status']}")
            query = urllib.parse.urlencode(images[0])
            (OUT / f"{name}.png").write_bytes(urllib.request.urlopen(f"{SERVER}/view?{query}").read())
            del jobs[name]
            print("done", name, flush=True)


def wedge(frame, art):
    """Warps a top-down texture onto a jump ramp ahead and left of the rider, with a side wall."""
    near, far = ((380, 545), (660, 545)), ((470, 415), (610, 415))
    w, h = art.size
    quad = [far[0], far[1], near[1], near[0]]
    source = [(0, 0), (w, 0), (w, h), (0, h)]
    # PIL wants the map from output pixels back to the texture.
    rows, values = [], []
    for (x, y), (u, v) in zip(quad, source):
        rows.append([x, y, 1, 0, 0, 0, -u * x, -u * y]); values.append(u)
        rows.append([0, 0, 0, x, y, 1, -v * x, -v * y]); values.append(v)
    for c in range(8):
        pivot = max(range(c, 8), key=lambda r: abs(rows[r][c]))
        rows[c], rows[pivot], values[c], values[pivot] = rows[pivot], rows[c], values[pivot], values[c]
        for r in range(8):
            if r != c:
                k = rows[r][c] / rows[c][c]
                rows[r] = [a - k * b for a, b in zip(rows[r], rows[c])]
                values[r] -= k * values[c]
    coefficients = [values[i] / rows[i][i] for i in range(8)]
    warped = art.convert("RGB").transform(frame.size, Image.PERSPECTIVE, coefficients, Image.NEAREST)
    mask = Image.new("L", frame.size)
    ImageDraw.Draw(mask).polygon(quad, fill=255)
    frame = frame.copy()
    colour = tuple(c // 2 for c in art.convert("RGB").resize((1, 1)).getpixel((0, 0)))
    draw = ImageDraw.Draw(frame)
    for side in (0, 1):
        draw.polygon([far[side], near[side], (far[side][0], far[side][1] + 55)], fill=colour, outline="black")
    frame.paste(warped, (0, 0), mask)
    ImageDraw.Draw(frame).line(quad + [quad[0]], fill="black", width=3)
    return frame


def paste(frame, art, background, box):
    if background == "deck":
        return wedge(frame, art)
    x, y, width = box
    art = art.convert("RGB")
    size = (width, round(art.height * width / art.width))
    if background == "black":  # screen blend: black adds nothing
        layer = Image.new("RGB", frame.size)
        layer.paste(art.resize(size, Image.NEAREST), (x, y))
        return ImageChops.screen(frame, layer)
    r, g, b = art.split()
    # Keyed out where green clearly dominates.
    mask = ImageChops.subtract(g, ImageChops.lighter(r, b)).point(lambda v: 0 if v > 60 else 255)
    bounds = mask.getbbox()
    art, mask = art.crop(bounds), mask.crop(bounds)
    size = (width, round(art.height * width / art.width))
    frame = frame.copy()
    frame.paste(art.resize(size, Image.NEAREST), (x, y), mask.resize(size, Image.NEAREST))
    return frame


def sheets():
    base = Image.open(OUT / "base-frame.png").convert("RGB")
    font = ImageFont.load_default(56)
    for item, (_, _, _, background, box, _) in ITEMS.items():
        sheet = Image.new("RGB", (base.width, base.height * 3))
        for index, letter in enumerate("abc"):
            frame = paste(base, Image.open(OUT / f"{item}-{letter}.png"), background, box)
            ImageDraw.Draw(frame).text((600, 20), letter.upper(), fill="white", font=font, stroke_width=4, stroke_fill="black")
            sheet.paste(frame, (0, base.height * index))
        sheet.resize((960, 1620)).save(OUT / f"sheet-{item}.png")


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    generate()
    sheets()
