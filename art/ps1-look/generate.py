"""Every prompt and seed behind the PS1 art, and the two ComfyUI graphs that made it.

    python art/ps1-look/generate.py NAME [--seed N] [--server URL] --out DIR
    python art/ps1-look/generate.py NAME --dry-run      (print the graph; nothing is sent)
    python art/ps1-look/generate.py --list

Needs a running ComfyUI with the models in art/comfyui.md and only the standard library. The picture is saved as
DIR/NAME_SEED.png. Pick the good one, copy it into sources/ and point build.py at it.

New prompt: one entry in PROMPTS with status, model, width, height, seed, server folder/name and text. Use klein
(FLUX.2 klein 4B) first and zit (Z-Image Turbo) when it does better. Never a non-commercial model or LoRA.
"""
import argparse
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

SERVER = 'http://127.0.0.1:8197'
SHIPPED, CANDIDATE, REJECTED = 'shipped', 'candidate', 'rejected'  # candidate: made, not in the game yet

# Shared openings and endings of the prompts. CLEAN and FLAT are the current style.
CLEAN = 'Clean cheerful 1990s 3D console game texture, pre-rendered CGI look, freshly painted, spotless, new, soft sunlight from the top left, bright bevelled top edges and soft darker lower edges. '
FLAT = ' Straight-on orthographic view, fills the entire frame edge to edge with no surroundings, no perspective, no text, no dirt, no cracks, no stains.'
CGI = 'Pre-rendered 1990s 3D computer graphics, raytraced glossy plastic and metal, '
WORN = 'Texture photograph for a 1990s 3D console game, '
EDGE = ' Straight-on orthographic view, fills the entire square frame edge to edge with no surroundings, no perspective, no text.'
FRAME = ' Straight-on orthographic view, fills the entire frame edge to edge with no surroundings, no perspective, no text.'
HAND = 'Hand-painted 1990s console platformer game texture, chunky exaggerated shapes, rich saturated warm colours, painted light from the top left with bright highlights on upper edges and deep dark grooves below, hue-shifted shadows, slightly grimy. '
HAND_END = ' Flat orthographic front view, fills the whole square frame edge to edge, no perspective, no text, no letters.'

FLAT_SIGNS = FLAT.replace('no text, ', 'no text, no letters, ')
WINDOWS = 'A wide row of exactly three identical apartment windows side by side, chunky glossy white window frames, soft teal-blue glass with a pale diagonal sky reflection, '
SHOPFRONT = 'A wide street-level shopfront, one single big display window seen straight from the front, warm soft golden light inside, '

# name: (status, model, width, height, seed, ComfyUI file prefix, prompt)
PROMPTS = {
    # Shipped: the source in sources/ named in the comment came from this row.
    # sources/brick.png
    'brick': (SHIPPED, 'klein', 512, 512, 4095, 'klein4/wall',
        CLEAN + 'Neat painted brick wall, large even rounded bricks all painted the same pale cream colour, soft shading on every brick, gentle shade differences from brick to brick, eight rows, perfectly regular.' + FLAT),
    # sources/candidates/plaster.png: its two slabs looked stained once repeated
    'plaster-trowel': (REJECTED, 'klein', 512, 512, 4096, 'klein4/stucco',
        CLEAN + 'Smooth pale cream stucco plaster wall with soft gentle trowel bumps, even colour, evenly lit.' + FLAT),
    # sources/big-brick.png
    'big-brick': (SHIPPED, 'klein', 512, 512, 4097, 'klein4/trainbrick',
        CLEAN + 'Neat brick wall of plump rounded pale sandy bricks in slightly different warm shades, clean light mortar with soft shadow, seven regular rows.' + FLAT),
    # sources/window-flowerbox.png
    'window-flowerbox': (SHIPPED, 'klein', 1024, 416, 4098, 'klein4/windows',
        CLEAN + 'A wide row of exactly three identical apartment windows side by side, chunky glossy white window frames, half-lowered cheerful striped roller blinds, soft teal-blue glass with a pale diagonal sky reflection, a planter box with small red and pink flowers and green leaves along the whole bottom edge.' + FLAT),
    # sources/shop-lit.png
    'shop-lit': (SHIPPED, 'klein', 1024, 416, 4099, 'klein4/shop',
        CLEAN + 'A wide row of exactly three large identical window panes side by side in one chunky glossy cream-white frame, warm soft golden light inside, neat orange and cream curtains tied at both sides of every pane, soft peach gradient glass, gentle colours, not too bright.' + FLAT),
    # Three candidates each (seeds 5101 to 5103, art/ps1-look/candidates.jpg). The seed here is the one in sources/.
    'window-blinds': (SHIPPED, 'klein', 1024, 416, 5103, 'street/window-blinds',
        CLEAN + WINDOWS + 'each with a half-lowered cheerful yellow and cream striped roller blind, plain thick white window sill along the bottom, no flowers.' + FLAT_SIGNS),
    'window-curtains': (SHIPPED, 'klein', 1024, 416, 5102, 'street/window-curtains',
        CLEAN + WINDOWS + 'each with neat coral pink curtains tied open at both sides, plain thick white window sill along the bottom, no flowers.' + FLAT_SIGNS),
    'window-shutters': (SHIPPED, 'klein', 1024, 416, 5102, 'street/window-shutters',
        CLEAN + WINDOWS + 'each with a pair of open glossy green louvred wooden shutters on its left and right, plain thick white window sill along the bottom, no flowers.' + FLAT_SIGNS),
    'shop-bakery': (SHIPPED, 'klein', 1024, 416, 5102, 'street/shop-bakery',
        CLEAN + SHOPFRONT + 'bakery: shelves full of big chunky golden loaves, baguettes and croissants, glossy cream and light blue frame, glass door on the right.' + FLAT_SIGNS),
    'shop-records': (SHIPPED, 'klein', 1024, 416, 5103, 'street/shop-records',
        CLEAN + SHOPFRONT + 'record shop: big shiny black vinyl records with pink and yellow labels hung in a neat row, colourful album covers below without any writing, glossy purple frame, glass door on the right.' + FLAT_SIGNS),
    'shop-pizzeria': (SHIPPED, 'klein', 1024, 416, 5103, 'street/shop-pizzeria',
        CLEAN + SHOPFRONT + 'pizzeria: big round pepperoni pizzas on display on the counter, a glowing brick pizza oven behind, glossy red frame, red and white checked half curtain, glass door on the right.' + FLAT_SIGNS),
    'plaster': (SHIPPED, 'klein', 512, 512, 5102, 'street/plaster',
        CLEAN + 'Pale cream painted stucco wall, fine soft rounded bumps spread evenly all over like orange peel, gentle light on every bump, completely even from edge to edge, no bricks, no panels, no frame.' + FLAT_SIGNS),
    'concrete': (SHIPPED, 'klein', 512, 512, 5101, 'street/concrete',
        CLEAN + 'Smooth pale grey moulded concrete wall panel, four large square panels with soft bevelled joints and one small round hole near each panel corner, even colour.' + FLAT_SIGNS),
    'stripes': (SHIPPED, 'klein', 1024, 320, 5103, 'street/stripes',
        CLEAN + 'Glossy plastic road barrier board painted with bold diagonal stripes in bright red and clean white, thick even stripes leaning right, glossy highlight along the top edge.' + FLAT_SIGNS),
    'bulb': (SHIPPED, 'klein', 768, 512, 5102, 'street/bulb',
        CLEAN + 'Roadworks arrow board: dark navy rounded rectangular metal case with a thick bevelled yellow rim, inside it one large chevron arrow pointing right made of big round glowing amber light bulbs, each bulb shiny and round, dark background between bulbs.' + FLAT_SIGNS),
    'grass': (SHIPPED, 'klein', 512, 512, 5101, 'street/grass',
        CLEAN + 'Neat short bright green lawn seen from directly above, soft tufts, even colour, no flowers, no path.' + FLAT_SIGNS),
    'slabs': (SHIPPED, 'klein', 512, 512, 5102, 'street/slabs',
        CLEAN + 'Neat light warm grey square paving slabs seen from directly above, four by four grid, soft bevelled edges, thin clean joints.' + FLAT_SIGNS),
    'fence': (SHIPPED, 'klein', 768, 320, 5102, 'street/fence',
        CLEAN + 'Neat white painted wooden picket fence, chunky rounded pickets standing side by side with two horizontal rails behind them, plain bright green hedge filling every gap.' + FLAT_SIGNS),
    'hedge': (REJECTED, 'klein', 768, 320, 5101, 'street/hedge',
        CLEAN + 'Neatly trimmed dense green garden hedge wall, chunky rounded leaves, lighter at the top, darker at the bottom.' + FLAT_SIGNS),
    'plaster-panel': (REJECTED, 'klein', 512, 512, 5103, 'street/plaster-panel',
        CLEAN + 'Smooth pale cream painted plaster wall, very faint soft shading, almost completely even colour, evenly lit, no bricks, no pattern.' + FLAT_SIGNS),
    # Events (S7 to S9). Three candidates each, seeds 5201 to 5203, art/ps1-look/candidates-events.jpg.
    'cloud-sky': (REJECTED, 'klein', 768, 512, 5201, 'events/cloud-sky',
        CLEAN + 'Painted summer sky panel, deep clean blue at the bottom fading to pale cyan at the top, a few plump white rounded cartoon clouds with soft lilac shading underneath, bold simple shapes.' + FLAT_SIGNS),
    'cloud-top': (REJECTED, 'klein', 512, 512, 5201, 'events/cloud-top',
        CLEAN + 'The top of a soft plump white cloud seen from directly above, many even rounded puffs side by side like whipped cream, gentle pale lilac-blue shade between the puffs, spread evenly from edge to edge.' + FLAT_SIGNS),
    # sources/cloud.png
    'cloud-cushion': (SHIPPED, 'klein', 512, 512, 5203, 'events/cloud-cushion',
        CLEAN + 'Extreme close-up of fluffy white cloud surface filling the whole picture, plump soft rounded billows packed tightly together in every direction like popcorn, white highlights and gentle pale blue-lilac shade in the folds, no gaps, no background visible, cropped by all four edges.' + FLAT_SIGNS),
    'cloud-item': (REJECTED, 'klein', 768, 512, 5201, 'events/cloud-item',
        'Glossy pre-rendered 1990s 3D game item: one plump cartoon cloud with a big round middle puff, smaller round puffs on both sides and a flat bottom, bright white lit from the top left, soft lilac-blue shading underneath, seen straight from the front, isolated on plain pure black background.'),
    # sources/star-coin.png
    'star-coin': (SHIPPED, 'klein', 512, 512, 5201, 'events/star-coin',
        'Glossy pre-rendered 1990s 3D game item: one big round gold medal coin with a thick bevelled rim and a large raised five-pointed star in the middle, one point straight up, strong highlight at the top left, warm orange shading at the bottom right, seen straight from the front, perfectly round, isolated on plain pure black background.'),
    # sources/water.png
    'flood-water': (SHIPPED, 'klein', 512, 512, 5203, 'events/flood-water',
        CLEAN + 'Stylized rushing river water seen from directly above, pale grey-blue, smooth flowing horizontal waves with crisp white foam lines and small bright highlights, even from edge to edge, no rocks, no shore.' + FLAT_SIGNS),
    # sources/planks.png
    'planks': (SHIPPED, 'klein', 512, 512, 5202, 'events/planks',
        CLEAN + 'Six wide smooth light honey-coloured wooden scaffold planks lying side by side horizontally, thin dark gaps between them, soft wood grain, two round steel screws at both ends of every plank.' + FLAT_SIGNS),
    # sources/deck-plate.png
    'deck-plate': (SHIPPED, 'klein', 512, 512, 5203, 'events/deck-plate',
        CLEAN + 'Drawbridge deck of four large square painted steel plates, two by two, light blue-grey paint, raised bevelled edges, a neat row of shiny round rivets along every plate edge, no rust.' + FLAT_SIGNS),
    # sources/chequer.png
    'chequer': (SHIPPED, 'klein', 512, 512, 5202, 'events/chequer',
        CLEAN + 'Silver steel chequer plate floor seen from directly above, large raised diamond treads in a regular alternating pattern, four by four, each with a bright highlight on its upper left edge.' + FLAT_SIGNS),
    # Smaller touches (S10, S11). Three candidates each, seeds 5301 to 5303, art/ps1-look/candidates-touches.jpg.
    # sources/crate.png
    'crate': (SHIPPED, 'klein', 512, 512, 5301, 'touches/crate',
        CLEAN + 'One square side of a chunky wooden toy crate, four smooth honey-orange horizontal planks inside a thick darker caramel wooden frame, one wide diagonal brace from corner to corner, big round shiny golden nail heads in the corners, plump rounded bevelled edges.' + FLAT_SIGNS),
    # sources/sand.png
    'sand': (SHIPPED, 'klein', 512, 512, 5302, 'touches/sand',
        CLEAN + 'Clean pale golden beach sand seen from directly above, soft smooth wavy wind ripples running from left to right, gentle light crests and slightly warmer troughs, very low contrast, even from edge to edge, no footprints, no shells, no stones.' + FLAT_SIGNS),
    # sources/asphalt.png
    'asphalt': (SHIPPED, 'zit', 512, 512, 2100, 'zit2/asphalt',
        'Texture photograph of worn grey city asphalt from directly above, coarse gravel speckle, two slightly darker vertical tyre-polished bands, fine cracks, a tar repair patch, even light, no markings, fills the entire square frame.'),
    # sources/bolt.png
    'bolt': (SHIPPED, 'klein', 512, 512, 2101, 'klein2/bolt',
        CGI + 'square illuminated shop sign, fat bevelled cyan lightning bolt with chrome edge on a dark blue metal panel with screws and a yellow metal border, specular highlights, soft glow, scratched.' + EDGE),
    # sources/disc.png
    'disc': (SHIPPED, 'klein', 512, 512, 2102, 'klein2/disc',
        CGI + 'square illuminated record shop sign, large shiny black vinyl record with pink label and rainbow reflections, purple metal panel with screws and chrome border, scratched.' + EDGE),
    # sources/sign.png
    'sign': (SHIPPED, 'klein', 512, 512, 2103, 'klein2/sign',
        CGI + 'square illuminated pizzeria sign, glossy pepperoni pizza slice pointing down with melted cheese, deep red metal panel with screws and a gold metal border, specular highlights.' + EDGE),
    # sources/whole-pizza.png
    'whole-pizza': (SHIPPED, 'zit', 512, 512, 1996, 'zit/whole-pizza',
        'Glossy pre-rendered 1990s 3D game item: one whole round pepperoni pizza, perfectly circular, chunky exaggerated puffy golden crust all around the edge, thin ring of red tomato sauce, thick melted orange-yellow cheese, exactly five very big round shiny red pepperoni in a ring, one at each point of a star, nothing in the middle, strong highlights from the top left and dark shading at the bottom right, seen straight from directly above, centered, complete, isolated on plain pure black background, no plate.'),
    # sources/pizza.png
    'pizza': (SHIPPED, 'zit', 512, 512, 1995, 'zit/pizza',
        'Glossy pre-rendered 1990s 3D game item: one triangular slice of pepperoni pizza, chunky exaggerated puffy golden crust along the top, tip pointing straight down, thick melted orange-yellow cheese dripping over the edges, big curled shiny pepperoni, strong highlight and dark shading, seen straight from the front, isolated on plain pure black background.'),
    # sources/fire.png
    'fire': (SHIPPED, 'klein', 512, 512, 3098, 'klein3/fire',
        'Photograph of a wide roaring orange gas flame shooting straight up, small yellow-white core at the bottom, mostly rich orange body, deep red ragged licking tips, isolated on pure black background, centered.'),
    # sources/smoke.png
    'smoke': (SHIPPED, 'klein', 512, 512, 3099, 'klein3/smoke',
        'Photograph of one dense billowing puff of dusty smoke with five big distinct rounded lobes, irregular outline, strongly lit from the top left, very dark shadows between the lobes and underneath, isolated on pure black background, centered.'),

    # Rejected: worn and grimy. Kept as the record only.
    'window-worn': (REJECTED, 'klein', 1024, 416, 3095, 'klein3/windows',
        WORN + 'saturated warm colours, strong sunlight from the top left, bright top edges and dark recesses, some dirt. A wide row of exactly three identical apartment windows side by side sharing one chunky faded teal-green wooden frame, each with a half-lowered cream slatted blind above and blue sky-reflecting glass below, simple bold shapes, pale stone sill along the whole bottom edge with drip stains.' + FRAME),
    'shop-worn': (REJECTED, 'klein', 1024, 416, 3096, 'klein3/shop',
        WORN + 'saturated warm colours, bright top edges and dark recesses, some dirt. A wide row of exactly three large identical window panes side by side at dusk in one chunky dark brown wooden frame, glowing bright warm yellow light inside, simple orange curtains tied at the sides of every pane, one lamp silhouette and one potted plant silhouette, bold simple shapes, bright at the top fading to orange at the bottom.' + FRAME),
    'stucco-worn': (REJECTED, 'klein', 512, 512, 3097, 'klein3/wall',
        WORN + 'saturated warm colours, strong sunlight from the top left, bright top edges and dark recesses, some dirt. Old Mediterranean stucco wall, rough pale cream plaster with soft mottled blotches, three patches where the plaster has fallen off showing chunky horizontal bricks, evenly lit, no shadows across it.' + FRAME),
    'big-brick-worn': (REJECTED, 'klein', 512, 512, 2099, 'klein2/trainbrick',
        WORN + 'realistic aged material, saturated warm colours, strong raking sunlight from the top left, dark shadowed recesses, dirt and stains. Old weathered brick wall, pale sandy bricks of varied shades, chipped corners, soot stains, deep dark mortar joints, seven rows of bricks.' + EDGE),
    'container-worn': (REJECTED, 'klein', 512, 512, 2106, 'klein2/container',
        WORN + 'realistic aged material, saturated warm colours, strong raking sunlight from the top left, dark shadowed recesses, dirt and stains. Side of an orange-red corrugated steel freight boxcar, vertical ribs, sliding door in the middle with handle bars, rivets, rust streaks, faded cream stripe.' + EDGE),

    # Rejected: the first hand-painted round, which looked like a modern mobile game. Either model was run.
    'windows-handpainted': (REJECTED, 'zit', 512, 512, 1996, 'zit/windows',
        HAND + 'One wide old Italian city apartment window with three glass panes, chunky teal painted wooden frame with chipped paint, half-open slatted blinds, dark blue glass with a soft sky reflection, thick stone sill with drip stains.' + HAND_END),
    'shop-handpainted': (REJECTED, 'zit', 512, 512, 1997, 'zit/shop',
        HAND + 'One Italian delicatessen shop window glowing warm yellow from inside, three panes, dark wooden frame, shelves with hanging salami, cheese wheels and bottles in silhouette, brighter at the top, dark at the bottom.' + HAND_END),
    'wall-handpainted': (REJECTED, 'zit', 512, 512, 1998, 'zit/wall',
        HAND + 'Pale cream plaster wall, plaster cracked and fallen off in a few patches showing chunky bricks, water streaks, mottled stains, almost monochrome pale colour.' + HAND_END),
    'trainbrick-handpainted': (REJECTED, 'zit', 512, 512, 1999, 'zit/trainbrick',
        HAND + 'Wall of chunky rounded old bricks, each brick a slightly different shade, chipped corners, bright top edges, deep dark mortar gaps, pale beige almost monochrome colour, about six rows of bricks.' + HAND_END),
    'asphalt-handpainted': (REJECTED, 'zit', 512, 512, 2000, 'zit/asphalt',
        '1990s racing game road texture seen from directly above, medium grey worn asphalt with coarse speckled gravel, subtle vertical darker tyre-worn streaks, a few hairline cracks and tar patches, no road markings, no perspective, fills the whole square frame.'),
    'bolt-handpainted': (REJECTED, 'zit', 512, 512, 2001, 'zit/bolt',
        HAND + 'Square electronics shop sign, fat bevelled cyan lightning bolt with thick chrome edge and glossy highlight, on a dark blue enamel panel with rivets and a chunky yellow metal border, light glow around the bolt.' + HAND_END),
    'disc-handpainted': (REJECTED, 'zit', 512, 512, 2002, 'zit/disc',
        HAND + 'Square record shop sign, big shiny black vinyl record with pink label and rainbow light reflections in the grooves, on a purple enamel panel with rivets and a chunky chrome border.' + HAND_END),
    'sign-handpainted': (REJECTED, 'zit', 512, 512, 2003, 'zit/sign',
        HAND + 'Square pizzeria sign, a chunky glossy pepperoni pizza slice pointing down with dripping cheese, on a deep red enamel panel with rivets and a chunky gold border.' + HAND_END),
    'fire-handpainted': (REJECTED, 'zit', 512, 512, 2004, 'zit/fire',
        '1990s video game explosion sprite: a single jet of fire pointing straight up, white hot core at the bottom fading to yellow, orange then deep red ragged tips, soft smooth gradient, isolated on plain pure black background, centered.'),
    'smoke-handpainted': (REJECTED, 'zit', 512, 512, 2005, 'zit/smoke',
        '1990s video game sprite: a single round billowing puff of light grey smoke, chunky cauliflower lobes, lit from the top left, dark underside, isolated on plain pure black background, centered.'),
    'container-handpainted': (REJECTED, 'zit', 512, 512, 2006, 'zit/container',
        HAND + 'Side of a rusty orange-red corrugated steel freight train boxcar, chunky vertical ribs, sliding door in the middle, rivets, rust streaks, faded cream stripe.' + HAND_END),
}


def node(kind, **inputs):
    return {'class_type': kind, 'inputs': inputs}


def klein(text, width, height, seed, prefix):
    """FLUX.2 klein 4B fp8 (Apache 2.0), 4 steps."""
    return {
        '1': node('UNETLoader', unet_name='flux-2-klein-4b-fp8.safetensors', weight_dtype='default'),
        '2': node('CLIPLoader', clip_name='qwen_3_4b.safetensors', type='flux2', device='default'),
        '3': node('VAELoader', vae_name='flux2-vae.safetensors'),
        '4': node('CLIPTextEncode', clip=['2', 0], text=text),
        '5': node('ConditioningZeroOut', conditioning=['4', 0]),
        '6': node('EmptyFlux2LatentImage', width=width, height=height, batch_size=1),
        '7': node('Flux2Scheduler', steps=4, width=width, height=height),
        '8': node('KSamplerSelect', sampler_name='euler'),
        '9': node('CFGGuider', model=['1', 0], positive=['4', 0], negative=['5', 0], cfg=1.0),
        '10': node('RandomNoise', noise_seed=seed),
        '11': node('SamplerCustomAdvanced', noise=['10', 0], guider=['9', 0], sampler=['8', 0], sigmas=['7', 0],
                   latent_image=['6', 0]),
        '12': node('VAEDecode', samples=['11', 0], vae=['3', 0]),
        '13': node('SaveImage', images=['12', 0], filename_prefix=prefix),
    }


def zit(text, width, height, seed, prefix):
    """Z-Image Turbo (Apache 2.0), 8 steps."""
    return {
        '1': node('UNETLoader', unet_name='z_image_turbo_bf16.safetensors', weight_dtype='default'),
        '2': node('CLIPLoader', clip_name='qwen_3_4b.safetensors', type='lumina2', device='default'),
        '3': node('VAELoader', vae_name='ae.safetensors'),
        '4': node('CLIPTextEncode', clip=['2', 0], text=text),
        '5': node('ConditioningZeroOut', conditioning=['4', 0]),
        '6': node('EmptySD3LatentImage', width=width, height=height, batch_size=1),
        '7': node('ModelSamplingAuraFlow', model=['1', 0], shift=3.0),
        '8': node('KSampler', model=['7', 0], positive=['4', 0], negative=['5', 0], latent_image=['6', 0], seed=seed,
                  steps=8, cfg=1.0, sampler_name='res_multistep', scheduler='simple', denoise=1.0),
        '9': node('VAEDecode', samples=['8', 0], vae=['3', 0]),
        '10': node('SaveImage', images=['9', 0], filename_prefix=prefix),
    }


def graph(name, seed=None):
    _, model, width, height, default_seed, prefix, text = PROMPTS[name]
    make = klein if model == 'klein' else zit
    return make(text, width, height, default_seed if seed is None else seed, prefix)


def generate(server, workflow, timeout=600):
    """Queue the graph, wait for it and return the PNG bytes."""
    body = json.dumps({'prompt': workflow}).encode()
    request = urllib.request.Request(f'{server}/prompt', body, {'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(request) as reply:
            job = json.load(reply)['prompt_id']
    except urllib.error.HTTPError as error:
        sys.exit(f'ComfyUI refused the graph: {error.read()[:900]!r}')
    except urllib.error.URLError as error:
        sys.exit(f'No ComfyUI at {server}: {error.reason}')
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        with urllib.request.urlopen(f'{server}/history/{job}') as reply:
            done = json.load(reply).get(job)
        if done:
            images = [i for output in done['outputs'].values() for i in output.get('images', [])]
            if not images:
                sys.exit(f'ComfyUI made no picture: {done.get("status")}')
            query = urllib.parse.urlencode({key: images[0][key] for key in ('filename', 'subfolder', 'type')})
            with urllib.request.urlopen(f'{server}/view?{query}') as reply:
                return reply.read()
        time.sleep(1)
    sys.exit(f'Timed out after {timeout} s waiting for {job}')


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('name', nargs='?', choices=list(PROMPTS), metavar='NAME')
    parser.add_argument('--seed', type=int, help='default: the seed in the table')
    parser.add_argument('--server', default=SERVER)
    parser.add_argument('--out', type=Path, help='folder for the picture')
    parser.add_argument('--dry-run', action='store_true', help='print the graph and send nothing')
    parser.add_argument('--list', action='store_true', help='list the prompts')
    args = parser.parse_args()
    if args.list:
        for name, (status, model, width, height, seed, *_) in PROMPTS.items():
            print(f'{name:24} {status:10} {model:6} {width}x{height} seed {seed}')
        return
    if not args.name:
        parser.error('give a NAME, or --list')
    workflow = graph(args.name, args.seed)
    if args.dry_run:
        print(json.dumps(workflow, indent=1))
        return
    if not args.out:
        parser.error('--out DIR is required')
    picture = generate(args.server.rstrip('/'), workflow)
    args.out.mkdir(parents=True, exist_ok=True)
    seed = PROMPTS[args.name][4] if args.seed is None else args.seed
    path = args.out / f'{args.name}_{seed}.png'
    path.write_bytes(picture)
    print(path)


if __name__ == '__main__':
    main()
