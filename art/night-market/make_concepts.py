"""Write the nine Neon Night Market concept graphs and run them on a local ComfyUI server.

Usage: python art/night-market/make_concepts.py [server]   (default http://127.0.0.1:8188)
Graphs are derived from art/city/concepts/market.api.json (Z-Image-Turbo, 8 steps, CFG 1).
Each graph is saved as concepts/<name>.api.json, the image as concepts/<name>.png.
"""
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
TEMPLATE = HERE.parents[0] / "city" / "concepts" / "market.api.json"
SERVER = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8188"

STYLE = ("Original 1997 PS1 arcade racing game screenshot, early textured 3D game graphics, distinctly low polygon "
         "flat shaded geometry, chunky pixelated hand-painted low resolution textures, nearest neighbour sampling, "
         "subtle ordered dithering, limited palette. ")
TAIL = " Hard edges, clean silhouettes, no interface, no readable text, no captions or watermark."
PALETTE = "Palette of deep plum, teal, warm red and gold."

CONCEPTS = {
    # name: (seed, width, height, prompt)
    "foodcart-a": (51101, 640, 640, STYLE + "A single runaway street food cart rolling toward the camera on a dark asphalt road, seen from "
        "low behind and slightly above at a three quarter angle. Boxy steel cart on two big spoked wheels, a striped red and cream canopy "
        "over a steaming noodle pot, a tall chimney vent puffing white steam, a paper lantern hanging from the canopy. " + PALETTE + TAIL),
    "foodcart-b": (51102, 640, 640, STYLE + "A single runaway street food cart rolling across a dark asphalt road, seen from a low three quarter "
        "angle. Squat teal wooden cart with a glass skewer grill case, gold trim, four small wheels, a round red lantern on a pole and a "
        "small steam vent on the roof. " + PALETTE + TAIL),
    "foodcart-c": (51103, 640, 640, STYLE + "A single runaway street food cart rolling across a dark road at night, three quarter view from "
        "low behind. Plum purple rolling kitchen box with a flat gold roof, two large wheels, a glowing paper lantern on each corner, "
        "a round steaming pot on top with white steam. " + PALETTE + TAIL),
    "stallrow-a": (52101, 896, 512, STYLE + "Wide landscape view straight down a narrow dusk street market from low behind a small pizza "
        "scooter at the lower center. Rows of stalls on both sides with striped canvas awnings in red, teal and gold, crates of produce, "
        "strings of glowing paper lanterns across the street, hanging pictogram signs, steam. " + PALETTE + TAIL),
    "stallrow-b": (52102, 896, 512, STYLE + "Wide landscape view straight down a narrow night street market from low behind a small pizza "
        "scooter. Stall fronts press in on both sides with bright painted red and white curbs, plum canvas awnings, round red lanterns on "
        "wires, neon pictogram signs of a noodle bowl and a skewer, wet road reflecting the lights. " + PALETTE + TAIL),
    "stallrow-c": (52103, 896, 512, STYLE + "Wide landscape view down a sunny daytime street market from low behind a small pizza scooter. "
        "Saturated striped awnings in teal, red and gold, unlit paper lanterns hanging on strings, fruit crates, hanging flags, white "
        "steam from food stalls, dark asphalt road with a painted curb. " + PALETTE + TAIL),
    "skyline-a": (53101, 1536, 384, STYLE + "A very wide panoramic horizon strip of a dense market district skyline at dusk. Layers of low "
        "rooftops with paper lantern strings, tall neon sign towers shaped like noodle bowls and lanterns, chimneys with steam, "
        "purple and magenta sky gradient. " + PALETTE + TAIL),
    "skyline-b": (53102, 1536, 384, STYLE + "A very wide panoramic horizon strip of a crowded night market skyline. Stepped pagoda style "
        "rooftops, rows of glowing red lanterns on wires, a few tall teal neon signs of pictograms, deep plum sky with stars. " + PALETTE + TAIL),
    "skyline-c": (53103, 1536, 384, STYLE + "A very wide panoramic horizon strip of a market district skyline in clear daylight. Rooftop awnings "
        "in teal and red, hanging flags, water towers, chimneys with white steam, pale blue sky with soft clouds. " + PALETTE + TAIL),
}


def post(path, body):
    request = urllib.request.Request(SERVER + path, json.dumps(body).encode(), {"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(request))


def main():
    base = json.loads(TEMPLATE.read_text())
    jobs = {}
    for name, (seed, width, height, prompt) in CONCEPTS.items():
        graph = json.loads(json.dumps(base))
        graph["4"]["inputs"]["text"] = prompt
        graph["6"]["inputs"].update(width=width, height=height)
        graph["8"]["inputs"]["seed"] = seed
        graph["10"]["inputs"]["filename_prefix"] = "night-market/" + name
        (HERE / "concepts" / (name + ".api.json")).write_text(json.dumps(graph, indent=2) + "\n")
        jobs[name] = post("/prompt", {"prompt": graph})["prompt_id"]
    pending = dict(jobs)
    while pending:
        time.sleep(3)
        for name, job in list(pending.items()):
            history = json.load(urllib.request.urlopen(f"{SERVER}/history/{job}"))
            if job not in history:
                continue
            entry = history[job]
            if entry["status"]["status_str"] != "success":
                raise SystemExit(f"{name} failed: {entry['status']}")
            image = entry["outputs"]["10"]["images"][0]
            query = urllib.parse.urlencode(image)
            data = urllib.request.urlopen(f"{SERVER}/view?{query}").read()
            (HERE / "concepts" / (name + ".png")).write_bytes(data)
            print("saved", name)
            del pending[name]


main()
