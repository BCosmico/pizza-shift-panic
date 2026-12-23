# Turbo Slice audio

## Render the release audio

Use Node.js 24 and FFmpeg with FLAC and libmp3lame on PATH. From the repository root run `npm ci`, then `npm run audio`. Allow about 20 MB for working files. The game ships the rendered audio, so playing or building it needs no audio tools or model weights.

1. Edit [sounds.mjs](sounds.mjs) for ZzFX patches, layers, pitch slides, timing and jingles. Names match the [simulation cues](../../src/game.ts), with extra clips for the countdown, tire loop, beach surf bed and gull call. Edit [render.mjs](render.mjs) for [Freesound recordings](#freesound-workflow) and music trims.
2. The menu and results use [Market](market-1250.flac), 16 bars at 152 BPM. The driving loop uses [Redline](redline-9132.flac) from 5.245 seconds into the recording, 20 bars at about 182 BPM. Both loops use a 50 ms crossfade. [score.mjs](score.mjs) sets the driving loop length and generates two bars of low-time percussion. Ten repeats fit the loop exactly.
3. [render.mjs](render.mjs) writes stereo music and mono effects WAVs and matching Audacity label files in `work/`. In Audacity open a WAV, import the corresponding TXT labels and loop the labeled selection. Listen at each join and compare the truck horn, pedestrian bell and collapse alarm at low volume. Keep experiments in `work/`. The next render replaces the WAVs and labels.
4. Commit the sources and all three [runtime files](../../src/assets/audio/) together. The MP3 includes a short copy of the opposite end around each loop to accommodate encoder padding. The FLAC separates effects with silence. Each clip in `clips.json` has a start and duration in seconds. The tire loop skips the initial chirp on repeat using `tireAttack`.

[The Web Audio mixer](../../src/audio.ts) decodes both files after a user gesture. The menu and results use the same theme. The driving and rush loops start on the same downbeat. The extra percussion fades in at five seconds left, then drops out when the delivery scores. Keep both loops running through the connector. The engine and tire noise follow the scooter live. Warnings and jingles briefly lower the music.

Run `npm test`, `npm run build` and `npm run test:e2e`. Check the first two deliveries, the final five seconds, timeout, fast retry, muting and hiding the tab. Test headphones and phone speakers before tuning the balance.

## Freesound workflow

1. Start with the cue in [game.ts](../../src/game.ts). Decide how quickly it needs to start, how often it can repeat and what it must be distinguishable from. Search [Freesound](https://freesound.org/) for the physical sound and filter by Creative Commons 0. For a car warning try “stationary car horn” and “double honk”.
2. Verify the license on the individual sound page. Read the recording notes and check for background music, voices or uncredited samples. Prefer isolated recordings. Save the sound page, creator, ID, license and selected source file in the table below. Flag unclear rights before including a file in a commercial build.
3. Keep candidates under `work/`. Compare at matched levels in Audacity. Check speaker clarity and the time from the start of the clip to the first audible sound. For vehicle warnings, compare the horn against the pedestrian bell, tire squeal and the other horn.
4. Copy the chosen source beside this guide. Keep the Freesound ID in its filename. Record trims, filtering, fades and layering in the renderer so the bank can be rebuilt from the exact recording. With short clips, retain the attack and enough decay to avoid a click. Check sustained loops across several repetitions.
5. Run `npm run audio`. Set individual playback levels in [audio.ts](../../src/audio.ts) after rendering, since the renderer normalizes effects. Play the same route with music, engine and closely spaced warnings. Check that the warning starts in time, remains recognizable and leaves room for other cues.

The following sources are the high-quality MP3 previews from Freesound. Each sound page lists [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

| Source and creator | Saved recording | In-game use |
| --- | --- | --- |
| [Car Horn Honk.wav by DeVern](https://freesound.org/people/DeVern/sounds/349922/) | [car-349922.mp3](car-349922.mp3) | Use the double honk for crossing traffic. Layer the first single honk under the collision. |
| [ZUR_pfx_Truck_Horns_different_MS.wav by markuse](https://freesound.org/people/markuse/sounds/272203/) | [truck-272203.mp3](truck-272203.mp3) | Use the lower sustained blast at 11.1 seconds for the oncoming truck. |
| [Tires Squeaking.aif by RutgerMuller](https://freesound.org/people/RutgerMuller/sounds/104026/) | [tires-104026.mp3](tires-104026.mp3) | Trim to 85–715 ms, filter low rumble and loop the sustained portion for hard turns. |
| [Air (or steam) pressure release by brunoboselli](https://freesound.org/people/brunoboselli/sounds/457294/) | [air-brake-457294.mp3](air-brake-457294.mp3) | Beach `busPullout`: the first 1.25 s, high-passed at 500 Hz, fading out from 0.7 s and mixed at 0.55. |
| [BusHorn_LAURENPOND.wav by LaurenPonder](https://freesound.org/people/LaurenPonder/sounds/635681/) | [bus-horn-635681.mp3](bus-horn-635681.mp3) | Beach `busPullout`: the two-tone chord (about 312 and 517 Hz) as a 0.32 s toot from 1.80 s at +0.12 s, then a 0.57 s toot from 2.15 s at +0.5 s. High-passed at 150 Hz, low-passed at 3.8 kHz. |

### Beach Boulevard cues

- `busPullout` plays on the same tick as the shared `warning` honk, so it layers under it. The mixer plays it at 0.26, between the car honk (0.17) and the truck blast (0.38), and ducks the music for its length. Against the other horns: the car honk is a single bright 797 Hz tone with harmonics, the truck is a long low blast with a 124 Hz fundamental and strong energy under 600 Hz, and the bus is a mid-register 312 + 517 Hz chord with nothing below 260 Hz, sounded as a short toot, a gap and a long toot, with the air-brake hiss in front. The bus is spectrally closest to the truck (the 517 and 619 Hz partials sit near the truck's 490 and 614 Hz), so they are told apart by the hiss, the rhythm and the missing low end. Check them together at low volume.
- `ballBoing` is a synthesized boing. The mixer reads the closing speed from `run.ballBump.speed` and sets the playback rate from 0.88 at a standstill to 1.38 at 56 m/s, so no call from `main.ts` is needed.
- `sand` is a synthesized hiss with sparse grains. The simulation fires it once per drift and the mixer allows at most one play every 0.25 s.
- Beach ambience is the `surfLoop` bed (6 s, three swells) plus the synthesized `gull` call. It runs on beach courses, and during the delivery beat it follows the incoming course so it crosses over at the connector. It is ducked to 35% under a warning. A gull call comes every 9 to 17 seconds from a fixed seed, never within half a second of a warning, and sits above 1 kHz where the horns do not.
- This FFmpeg build rejects `-t .52` and `-ss .012` on the command line. Write a leading zero, or use `atrim=start=.012` inside a filter as the renderer does.

### Runaway Train cues

- `trainWarning` is a crossing bell: four struck iron strikes at 730 Hz with inharmonic partials, 0.3 s apart. The mixer plays it at 0.52.
- `trainHorn` is a two-note locomotive horn: 311 Hz for 0.42 s, then 370 Hz for 0.6 s, from a detuned pair of harmonic tones. The mixer plays it at 0.22 and keeps the pan from the track side.
- `trainHit` is a gate break: a low plank thump, a steel arm ring at 230 Hz and falling splinters. It plays at 0.365.
- `trainClear` is a D minor bell run over an air rush. It plays at 0.36.
- Levels match RMS, not peak. The replaced clips at their old gains had RMS 0.104 (truck blast at 0.38), 0.075 (car honk at 0.3), 0.080 (truck wreck at 0.32) and 0.095 (truck jingle at 0.32). The new clips give the same values at the gains above, with peaks of 0.39, 0.17, 0.28 and 0.28.

### Cloud Hop cues

All synthesized in [sounds.mjs](sounds.mjs).

- `cloudWarning` is a rising run of four bells over a breath of air. It plays at 0.24 and ducks the music.
- `cloudLaunch` is a rising whoosh, at 0.34.
- `cloudHop` is a soft springy bounce, at 0.3. The mixer raises its playback rate two semitones for each cloud.
- `cloudMiss` is a falling slide with air, at 0.26.
- `cloudClear` is a bell run with a high sparkle, at 0.32.

### Slice Trail cues

All synthesized in [sounds.mjs](sounds.mjs).

- `sliceRamp` is a short whoosh and thump with five rising pings, at 0.32.
- `slice` is a pop and two-note chime, at 0.3. The mixer raises its playback rate one pentatonic step for each slice.
- `sliceSet` is a D major fanfare that starts 0.14 s late, after the fifth chime. It plays at 0.34.

## Optional ACE-Step concept workflow

Use [the Windows ComfyUI setup](../comfyui.md) for the install paths. Put [the all-in-one Turbo checkpoint](https://huggingface.co/Comfy-Org/ace_step_1.5_ComfyUI_files/blob/371bb1680f8c88d8c1083f6ffb6330d3d55bff76/checkpoints/ace_step_1.5_turbo_aio.safetensors) in the shared `models/checkpoints` folder. This 10 GB file stays outside Git. Verify its SHA-256 with `Get-FileHash`.

```text
67b0f43aa5c51c840bd0228e6a935d8ff416ec87e5df2fc0637da17a561252bc
```

In PowerShell from the repo root, launch the local server with the same FP16 options as the vehicle workflow. Skip this step if your server is already running.

```powershell
$desktop = Join-Path $env:LOCALAPPDATA 'Comfy-Desktop'
$code = Join-Path $desktop 'ComfyUI-Installs/ComfyUI/ComfyUI'
$shared = Join-Path $desktop 'ComfyUI-Shared'
$output = Join-Path (Get-Location) 'art/audio/work'
& "$code/.venv/Scripts/python.exe" -s "$code/main.py" --listen 127.0.0.1 --port 8197 `
  --base-directory $shared --output-directory $output `
  --fp16-unet --fp16-text-enc --disable-all-custom-nodes --disable-auto-launch
```

In another PowerShell window at the repo root, submit the [saved API graph](market.api.json).

```powershell
$server = 'http://127.0.0.1:8197'
$graph = Get-Content art/audio/market.api.json -Raw | ConvertFrom-Json
$body = @{ prompt = $graph } | ConvertTo-Json -Depth 20
$job = Invoke-RestMethod "$server/prompt" -Method Post -ContentType 'application/json' -Body $body
$job.prompt_id
```

Check `Invoke-RestMethod "$server/history/$($job.prompt_id)"` after completion. The example writes a 32-second stereo FLAC under `work/audio/`. Change the prompt in node 2, match seeds in nodes 2 and 6, and match lengths in nodes 2 and 4. Audio codes are disabled to reduce memory use on the 8 GB GPU. Compare concepts in Audacity. Keep the approved recording because generation can vary across hardware and software versions.

## Sources and rights

The menu is a locally generated ACE-Step 1.5 Turbo recording from [market.api.json](market.api.json), seed 1250, with no reference recording. Its original 48 kHz stereo FLAC has SHA-256 `876db0a84599aaac6e764b7e3ecb2fd6bdbbd94106a22358b2b4d3925670a2a1`. The [Comfy-Org checkpoint](https://huggingface.co/Comfy-Org/ace_step_1.5_ComfyUI_files) is listed under Apache 2.0. Record the model and output terms during the commercial review.

Redline uses the same checkpoint and [redline.api.json](redline.api.json), seed 9132, with no reference recording. The 64-second source FLAC has SHA-256 `dbbc4de7c7ef0a35e0b828e9827701c62af43f6845312050f92681af73dfffc1`. The audition used the 182 BPM edit, even though the prompt requested 184.

The [Freesound inventory](#freesound-workflow) covers the horns and tires. The mixer changes tire pitch with speed and fades the sound out when grip returns. Check fast turns, light corrections, takeoff and braking.

The remaining effects and low-time percussion use original synthesis. [ZzFX 1.4.0](https://github.com/KilledByAPixel/ZzFX) by Frank Force is an MIT-licensed development dependency. Its code stays out of the game bundle. FFmpeg encodes the files locally.
