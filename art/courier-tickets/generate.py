"""Queue the Courier Tickets reward concepts on a running ComfyUI server and save them here.

Usage: python generate.py [server] [name ...]   Existing images are kept.
Reuses the graph in ../rider-concepts/slice-bolt-adult.api.json. Only the prompt, seed and output prefix change.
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

STYLE = (
    "1997 Playstation racing videogame screenshot, primitive LOW POLYGON geometry, faceted solid shapes, pixelated hand "
    "painted 128x128 textures with hard pixel edges, matte flat daylight, plain desaturated slate background, gray asphalt. "
    "One adult pizza courier riding a {paint} Italian step-through city scooter away from the camera, seen from directly "
    "behind and slightly above, tight framing on the back, helmet and scooter. {helmet}. Burnt orange canvas work jacket, "
    "{jacket}. Blue jeans, tan boots, small cream pizza box on the rear rack. No text, no letters, no logos."
)
PLAIN = {
    "paint": "red",
    "helmet": "Plain teal open-face motorcycle helmet",
    "jacket": "a large flat painted triangular pizza slice across the back",
}

# Three clearly different shapes per item: name -> (slot, description, seed).
CONCEPTS = {
    "flame-a": ("jacket", "a huge bold flat graphic of one single teardrop campfire flame filling the back, yellow core inside red with a thick dark outline", 1201),
    "flame-b": ("jacket", "a huge bold flat graphic of a row of hot rod flames licking upward from the jacket hem across the whole back, yellow and dark red", 1202),
    "flame-c": ("jacket", "one huge bold flat graphic filling the back of the jacket, a round red pepperoni pizza shaped like a fireball with three pointed yellow flame tails rising up above it, thick dark outline", 1253),
    "bolt-a": ("jacket", "a huge bold flat graphic of a yellow round disc with a dark navy lightning bolt cut through its middle", 1211),
    "bolt-b": ("jacket", "one huge bold flat graphic filling the back of the jacket, three short parallel diagonal yellow lightning bolts side by side like claw marks, thick dark navy outline", 1252),
    "bolt-c": ("jacket", "a huge bold flat graphic of a dark navy storm cloud with one short fat yellow lightning bolt under it", 1213),
    "crown-a": ("jacket", "a huge bold flat graphic of a simple gold crown with three tall points, dark outline, a red band at its base", 1221),
    "crown-b": ("jacket", "a huge bold flat graphic of a gold crown sitting on top of a cream pizza slice, thick dark outline", 1222),
    "crown-c": ("jacket", "a huge bold flat graphic of a wide five point gold crown inside a dark purple shield", 1223),
    "helmet-a": ("helmet", "Glossy black open-face motorcycle helmet with one wide gold stripe running front to back over the top", 1231),
    "helmet-b": ("helmet", "Bright yellow open-face motorcycle helmet covered all over with five big round dark red polka dots, dots clearly visible on the back of the helmet", 1254),
    "helmet-c": ("helmet", "Purple open-face motorcycle helmet with tall jagged orange flames painted all around its lower half, flames clearly visible on the back of the helmet", 1255),
    "paint-a": ("paint", "glossy pearl white scooter with turquoise side panels, white and turquoise", 1241),
    "paint-b": ("paint", "deep copper orange metallic scooter with dark chocolate brown lower panels, copper", 1242),
    "paint-c": ("paint", "vivid lime green scooter with dark forest green lower panels, lime green", 1243),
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
        slot, text, seed = CONCEPTS[name]
        graph = copy.deepcopy(GRAPH)
        graph["4"]["inputs"]["text"] = STYLE.format(**{**PLAIN, slot: text})
        graph["8"]["inputs"]["seed"] = seed
        graph["10"]["inputs"]["filename_prefix"] = f"courier-tickets/{name}"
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
