"""Queue the Daily medal concepts on a running ComfyUI server and save them here.

Usage: python generate.py [server] [name ...]   Existing images are kept.
Reuses the graph in ../rider-concepts/slice-bolt-adult.api.json. Only the prompt, seed, size and output prefix change.
"""
import copy
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
GRAPH = json.loads((HERE.parent / "rider-concepts/slice-bolt-adult.api.json").read_text(encoding="utf-8"))

HELMET = (
    "1997 Playstation racing videogame screenshot, primitive LOW POLYGON geometry, faceted solid shapes, pixelated hand "
    "painted 128x128 textures with hard pixel edges, matte flat daylight, plain desaturated slate background, gray asphalt. "
    "One adult pizza courier riding a red Italian step-through city scooter away from the camera, seen from directly "
    "behind and slightly above, tight framing on the back, helmet and scooter. {}. Burnt orange canvas work jacket, "
    "a large flat painted triangular pizza slice across the back. Blue jeans, tan boots, small cream pizza box on the "
    "rear rack. No text, no letters, no logos."
)
MEDALS = (
    "1990s arcade videogame HUD icon set, bold chunky pixel art, thick dark navy outline, flat colors with two shades each, "
    "hard pixel edges, on a plain very dark navy background. Exactly three icons of the same size in one horizontal row, "
    "evenly spaced: the first in brown bronze, the second in pale gray silver, the third in bright yellow gold. {}. "
    "Simple silhouettes readable at tiny size. No text, no letters, no numbers."
)
CARD = (
    "1990s arcade videogame user interface panel, bold chunky pixel art, thick dark outlines, flat colors, hard pixel edges, "
    "seen straight on, on a plain very dark navy background. {}. No text, no letters, no numbers."
)

# Three clearly different ideas per item: name -> (template, description, seed, width, height).
CONCEPTS = {
    "helmet-a": (HELMET, "White open-face motorcycle helmet with one wide green stripe and one wide red stripe running front to back over the top, Italian racing stripes, clearly visible on the back of the helmet", 2301, 640, 640),
    "helmet-b": (HELMET, "Black open-face motorcycle helmet covered with big bold five-pointed gold stars, stars clearly visible on the back of the helmet", 2302, 640, 640),
    "helmet-c": (HELMET, "Lime green open-face motorcycle helmet with thick cream white melted cheese dripping down from the top in long rounded drips, drips clearly visible on the back of the helmet", 2303, 640, 640),
    "medals-a": (MEDALS, "Each icon is a round medal hanging from a short red and white striped ribbon, with a triangular pizza slice embossed on the disc", 2311, 960, 448),
    "medals-b": (MEDALS, "Each icon is one large triangular pizza slice made entirely of shiny metal, with three round pepperoni and a crust on top, no ribbon", 2312, 960, 448),
    "medals-c": (MEDALS, "Each icon is a solid heraldic shield with a flat top and pointed bottom, a lighter rim, and one big plain five-pointed star in the middle, no ribbon", 2333, 960, 448),
    "card-a": (CARD, "A cream paper cafe loyalty card with a red checkered border and exactly seven round stamp slots in one row, the first three slots filled with red ink pizza slice stamps, the other four are empty dashed circles", 2321, 960, 448),
    "card-b": (CARD, "An open cardboard pizza box seen from above holding one large round pizza cut into seven equal slices, three slices are full color pepperoni pizza, the four other slices are empty pale dashed outlines", 2322, 640, 640),
    "card-c": (CARD, "A long horizontal strip of exactly seven square postage stamps joined by perforated edges, the first three stamps are bright colored with a pizza slice picture and a black wavy postmark, the other four stamps are blank pale gray", 2323, 960, 448),
}


def call(server, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(server + path, data, {"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.read()


def main():
    server = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8188"
    wanted = sys.argv[2:] or list(CONCEPTS)
    jobs = {}
    for name in wanted:
        if (HERE / f"{name}.png").exists():
            continue
        template, text, seed, width, height = CONCEPTS[name]
        graph = copy.deepcopy(GRAPH)
        graph["4"]["inputs"]["text"] = template.format(text)
        graph["6"]["inputs"].update(width=width, height=height)
        graph["8"]["inputs"]["seed"] = seed
        graph["10"]["inputs"]["filename_prefix"] = f"daily-medals/{name}"
        jobs[json.loads(call(server, "/prompt", {"prompt": graph}))["prompt_id"]] = name
    print("queued", len(jobs), flush=True)
    while jobs:
        for job, name in list(jobs.items()):
            entry = json.loads(call(server, f"/history/{job}")).get(job)
            if not entry:
                continue
            del jobs[job]
            images = entry["outputs"].get("10", {}).get("images", [])
            if not images:
                print("FAILED", name, json.dumps(entry["status"])[:600], flush=True)
                continue
            query = urllib.parse.urlencode({k: images[0][k] for k in ("filename", "subfolder", "type")})
            (HERE / f"{name}.png").write_bytes(call(server, "/view?" + query))
            print("saved", name, flush=True)
        time.sleep(1)


if __name__ == "__main__":
    main()
