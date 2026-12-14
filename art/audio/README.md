# Pizza Panic Shift audio

## Render the release audio

Use Node.js 24 and FFmpeg with FLAC and libmp3lame on PATH. From the repository root run `npm ci`, then `npm run audio`. Allow about 20 MB for working files. The game ships the rendered audio, so playing or building it needs no audio tools or model weights.

1. Edit [sounds.mjs](sounds.mjs) for ZzFX patches, layers, pitch slides, timing and jingles. Names match the [simulation cues](../../src/game.ts), with one extra countdown tick.
2. Edit [score.mjs](score.mjs) for **Hot on the Corner**, an original 150 BPM instrumental in D minor. One sixteenth lasts 100 ms. The eight-bar menu introduces the hook at half time. The 48-bar driving track trades the lead between brass and keys. The two-bar rush loop divides the driving loop evenly.
3. [render.mjs](render.mjs) writes stereo music and mono effects WAVs and matching Audacity label files in `work/`. In Audacity open a WAV, import the corresponding TXT labels and loop the labeled selection. Listen at each join and compare the truck horn, pedestrian bell and collapse alarm at low volume. Keep experiments in `work/`. The next render replaces the WAVs and labels.
4. Commit the sources and all three [runtime files](../../src/assets/audio/) together. The MP3 includes a short copy of the opposite end around each loop to accommodate encoder padding. The FLAC separates one-shots with silence. Each entry in `clips.json` holds the start and duration in seconds.

[The Web Audio mixer](../../src/audio.ts) decodes both files after a user gesture. The menu and results use the same theme. The driving and rush loops start on the same downbeat. The extra percussion fades in at five seconds left, then drops out when the delivery scores. Keep both loops running through the connector. The engine and tire noise follow the scooter live. Warnings and jingles briefly lower the music.

Run `npm test`, `npm run build` and `npm run test:e2e`. Check the first two deliveries, the final five seconds, timeout, fast retry, muting and hiding the tab. Test headphones and phone speakers before tuning the balance.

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

Check `Invoke-RestMethod "$server/history/$($job.prompt_id)"` after completion. The example writes a 32-second stereo FLAC under `work/audio/`. Change the prompt in node 2, match seeds in nodes 2 and 6, and match lengths in nodes 2 and 4. Audio codes are disabled to reduce memory use on the 8 GB GPU. Compare concepts in Audacity. Verify timing, levels and rights before using a new recording.

## Sources and rights

The release uses the original notes, synthesized instruments and patches in this directory. No sample pack, third-party recording, voice service or model output is included. [ZzFX 1.4.0](https://github.com/KilledByAPixel/ZzFX) by Frank Force is an MIT-licensed development dependency. Its code stays out of the game bundle. FFmpeg encodes the files locally. The optional [Comfy-Org checkpoint](https://huggingface.co/Comfy-Org/ace_step_1.5_ComfyUI_files) is listed under Apache 2.0. Keep generation settings and source records for any future accepted takes.
