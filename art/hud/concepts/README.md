# HUD concept options

Five directions, one shortlisted image each (seed noted per entry). Comparison sheet: [options.png](options.png).

### A: Chunky cartoon plates

- Style: Chunky rounded cartoon kart-racer plates with thick outlines, bold outlined numerals, item-slot boost box.
- Seed: 101 (other variants in `all/`, seeds 101, 202, 303)
- Prompt (node 4): Video game screenshot, 1990s-style low-poly 3D racing arcade game, rear three-quarter view from behind a small pizza delivery scooter with a rider in a helmet and a cream pizza box on the rear rack, scooter driving down a city street toward a distant horizon, landscape 16:9 frame, flat-shaded polygons, hard pixel edges. In-game HUD overlay on top of the frame, UI layout reference, must read clearly at 480 pixels wide. Slots: TIME LEFT plate top left with large numerals, SCORE plate top right, SPEED readout in KM/H bottom left, DELIVERY progress bar and BOOST bar bottom right. Palette ink dark purple-black, cream, gold yellow, heat orange-red, mint green. Chunky rounded HUD plates with thick dark outlines, saturated cartoon colors, bold outlined numerals in the top left time plate, score plate top right with a bold outlined number, speed in a rounded badge bottom left with KM/H label, a square item-slot style boost box bottom right with a boost meter beside it, delivery progress as a rounded chunky bar. Cartoon kart racing feel, bright saturated colors, glossy plastic bevels. Direction: chunky rounded cartoon kart-racer plates.
- Image: ![A shortlist](hud-a-101.png)
- Graph: [hud-a-101.api.json](hud-a-101.api.json)

### B: Bubbly pop and lap strip

- Style: Playful bubbly pop numerals, lap-style progress strip, bright primary colors, stamped pop-in callouts.
- Seed: 101 (other variants in `all/`, seeds 101, 202, 303)
- Prompt (node 4): Video game screenshot, 1990s-style low-poly 3D racing arcade game, rear three-quarter view from behind a small pizza delivery scooter with a rider in a helmet and a cream pizza box on the rear rack, scooter driving down a city street toward a distant horizon, landscape 16:9 frame, flat-shaded polygons, hard pixel edges. In-game HUD overlay on top of the frame, UI layout reference, must read clearly at 480 pixels wide. Slots: TIME LEFT plate top left with large numerals, SCORE plate top right, SPEED readout in KM/H bottom left, DELIVERY progress bar and BOOST bar bottom right. Palette ink dark purple-black, cream, gold yellow, heat orange-red, mint green. Playful bubbly numerals with thick white outlines and drop shadows, a lap-style progress strip along the bottom right with small pizza slice markers, bright primary red yellow and blue colors, a stamped pop-in callout banner in the upper center, time as a bubbly badge top left, score top right, speed as a round bubbly dial bottom left with KM/H. Direction: bubbly pop numerals and a lap-style strip.
- Image: ![B shortlist](hud-b-101.png)
- Graph: [hud-b-101.api.json](hud-b-101.api.json)

### C: Loud countdown and arrow

- Style: Loud countdown timer top center, large score counter, forward arrow guidance, minimal frames over the road.
- Seed: 101 (other variants in `all/`, seeds 101, 202, 303)
- Prompt (node 4): Video game screenshot, 1990s-style low-poly 3D racing arcade game, rear three-quarter view from behind a small pizza delivery scooter with a rider in a helmet and a cream pizza box on the rear rack, scooter driving down a city street toward a distant horizon, landscape 16:9 frame, flat-shaded polygons, hard pixel edges. In-game HUD overlay on top of the frame, UI layout reference, must read clearly at 480 pixels wide. Slots: TIME LEFT plate top left with large numerals, SCORE plate top right, SPEED readout in KM/H bottom left, DELIVERY progress bar and BOOST bar bottom right. Palette ink dark purple-black, cream, gold yellow, heat orange-red, mint green. A very large countdown timer at top center in loud yellow and orange digits, a very large score counter top right, a large forward arrow painted on the road ahead pointing to a gold delivery bay, speed readout bottom left, thin boost and delivery bars along the bottom right, minimal translucent frames over the road so most of the scene stays visible. Direction: big loud countdown and forward arrow guidance.
- Image: ![C shortlist](hud-c-101.png)
- Graph: [hud-c-101.api.json](hud-c-101.api.json)

### D: Cabinet cluster

- Style: Sporty cabinet instrument cluster, bottom-left dial with rev-style arc, sharp angled plates, blue and orange.
- Seed: 101 (other variants in `all/`, seeds 101, 202, 303)
- Prompt (node 4): Video game screenshot, 1990s-style low-poly 3D racing arcade game, rear three-quarter view from behind a small pizza delivery scooter with a rider in a helmet and a cream pizza box on the rear rack, scooter driving down a city street toward a distant horizon, landscape 16:9 frame, flat-shaded polygons, hard pixel edges. In-game HUD overlay on top of the frame, UI layout reference, must read clearly at 480 pixels wide. Slots: TIME LEFT plate top left with large numerals, SCORE plate top right, SPEED readout in KM/H bottom left, DELIVERY progress bar and BOOST bar bottom right. Palette ink dark purple-black, cream, gold yellow, heat orange-red, mint green. Sporty arcade cabinet instrument cluster: a circular speedometer dial with a rev-style arc at bottom left with KM/H, sharp angled plates and slanted edges, cool blue and orange color scheme, time in an angled strip top left, score in an angled plate top right, delivery progress and boost as slanted bars bottom right. Direction: sporty cabinet instrument cluster.
- Image: ![D shortlist](hud-d-101.png)
- Graph: [hud-d-101.api.json](hud-d-101.api.json)

### E: Pixel blend

- Style: Blend of the strongest ideas in the game palette with pixel-font lettering.
- Seed: 101 (other variants in `all/`, seeds 101, 202, 303)
- Prompt (node 4): Video game screenshot, 1990s-style low-poly 3D racing arcade game, rear three-quarter view from behind a small pizza delivery scooter with a rider in a helmet and a cream pizza box on the rear rack, scooter driving down a city street toward a distant horizon, landscape 16:9 frame, flat-shaded polygons, hard pixel edges. In-game HUD overlay on top of the frame, UI layout reference, must read clearly at 480 pixels wide. Slots: TIME LEFT plate top left with large numerals, SCORE plate top right, SPEED readout in KM/H bottom left, DELIVERY progress bar and BOOST bar bottom right. Palette ink dark purple-black, cream, gold yellow, heat orange-red, mint green. Pixel font lettering throughout, ink dark panels with cream text, gold numerals for the timer top left, heat orange-red accents on the speed readout bottom left with KM/H, a mint green boost bar bottom right, a chunky rounded delivery progress bar, a small angled arrow for the gold delivery bay, score plate top right. Direction: Blend in the game palette with pixel font lettering.
- Image: ![E shortlist](hud-e-101.png)
- Graph: [hud-e-101.api.json](hud-e-101.api.json)

## Shared settings

- Models: `z_image_turbo_bf16.safetensors` (diffusion_models, UNETLoader, weight_dtype default), `qwen_3_4b.safetensors` (text_encoders, CLIPLoader type lumina2), `ae.safetensors` (vae)
- Resolution: 896 x 512 latent (16:9), batch 1. No fallback was needed; no OOM on the RTX 2080 Super
- Sampling: 8 steps, CFG 1.0, sampler `res_multistep`, scheduler `simple`, denoise 1.0, ModelSamplingAuraFlow shift 3.0
- ComfyUI launch: `--listen 127.0.0.1 --port 8197 --fp16-unet --fp16-text-enc --disable-all-custom-nodes`
- Base graph: `art/rider-concepts/slice-bolt-adult.api.json`; only nodes 4 (prompt), 6 (size), 8 (seed) and 10 (filename prefix) were changed
- Style is set in each prompt, not by a negative prompt (the base graph uses ConditioningZeroOut)
- Scene: low-poly pizza scooter seen from behind on a city street, with the HUD slots: TIME LEFT top left, SCORE top right, SPEED KM/H bottom left, DELIVERY and BOOST bars bottom right. Text in the images is garbled; these are layout and style references only.
- Reference names from the brief appear nowhere in the prompts. The first render set used them and was discarded and re-rendered.
