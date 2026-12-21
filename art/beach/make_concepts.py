"""Write the Beach Boulevard concept graphs and run them on a local ComfyUI server.

Usage: python art/beach/make_concepts.py [server]   (default http://127.0.0.1:8188)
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
TAIL = " Hard edges, clean silhouettes, no interface, no readable text, no captions or watermark, no logos."
PALETTE = "Palette of sand, coral, turquoise, white and sunset orange."
BUS = ("A single tourist sightseeing bus driving toward the camera on a dark asphalt seafront road, seen from low behind and slightly "
       "above at a three quarter angle, long and narrow, about eleven metres long and two and a half metres wide. ")

CONCEPTS = {
    # name: (seed, width, height, prompt)
    "tourbus-a": (61101, 640, 640, STYLE + BUS + "Open-top double-decker: coral lower deck, white upper deck with no roof, rows of tourist "
        "seats in the open, a turquoise stripe, a small striped parasol canopy at the rear, two big black wheels. " + PALETTE + TAIL),
    "tourbus-b": (61102, 640, 640, STYLE + BUS + "Tram-style beach shuttle: single long turquoise and white body with a wide curved "
        "sun-roof, big panoramic windows, a coral nose, a sunset orange stripe, round yellow indicator lamps at the corners. " + PALETTE + TAIL),
    "tourbus-c": (61103, 640, 640, STYLE + BUS + "Open-air safari-style tour bus: sand coloured body, a striped coral and white fringed canopy "
        "on thin poles, no side walls on the upper part, sunset orange wheels hubs, a surfboard on the roof rack. " + PALETTE + TAIL),
    "hotel-a": (62101, 896, 512, STYLE + "Wide view of a seafront hotel frontage seen from the road in bright daylight. Stepped white "
        "and coral art deco hotel with rows of balconies, turquoise shutters, a striped awning over the entrance, palm trees in front, "
        "a low white sea wall. " + PALETTE + TAIL),
    "hotel-b": (62102, 896, 512, STYLE + "Wide view of a seafront hotel frontage at dusk from the road. Tall sand coloured hotel with warm "
        "lit windows, coral roof sign without text, parasols and palm trees on the pavement, sunset orange rim light. " + PALETTE + TAIL),
    "skyline-sea": (63101, 1536, 384, STYLE + "A very wide panoramic horizon strip of a seafront at sunset. Flat turquoise sea with a "
        "glittering orange sun path, a long pier with lamps, a few small white sailboats, distant hotel towers, a lifeguard hut on the sand "
        "in front, orange and pink sky. " + PALETTE + TAIL),
    "skyline-sea-day": (63102, 1536, 384, STYLE + "A very wide panoramic horizon strip of a seafront in bright daylight. Flat turquoise sea, "
        "a white pier, striped parasols along the sand, white hotel towers, palm trees, pale blue sky. " + PALETTE + TAIL),
}


def post(path, body):
    request = urllib.request.Request(SERVER + path, json.dumps(body).encode(), {"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(request))


def main():
    base = json.loads(TEMPLATE.read_text())
    jobs = {}
    (HERE / "concepts").mkdir(exist_ok=True)
    for name, (seed, width, height, prompt) in CONCEPTS.items():
        graph = json.loads(json.dumps(base))
        graph["4"]["inputs"]["text"] = prompt
        graph["6"]["inputs"].update(width=width, height=height)
        graph["8"]["inputs"]["seed"] = seed
        graph["10"]["inputs"]["filename_prefix"] = "beach/" + name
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
