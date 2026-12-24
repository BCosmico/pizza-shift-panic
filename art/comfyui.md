# Run the saved ComfyUI graphs

The courier and traffic concepts use a text-only Z-Image-Turbo graph. Start with the [courier API graph](rider-concepts/slice-bolt-adult.api.json) or one of the [vehicle graphs](vehicle-concepts/README.md). If ComfyUI is already running, use the address shown in its console and go straight to [Submit a graph](#submit-a-graph).

## Choose a model

| Model | Use it for | Settings |
| --- | --- | --- |
| **FLUX.2 klein 4B** | Try it first for textures, signs and props | 4 steps, CFG 1, `euler`, `Flux2Scheduler`, text encoder loaded as type `flux2` |
| **Z-Image Turbo** | Use it when it does better on an item. It made the pizza and the asphalt | 8 steps, CFG 1, `res_multistep`, simple scheduler |

- **Never use** FLUX.2 klein 9B or FLUX.2 dev. Their licenses are non-commercial.
- **Never use** LoRAs trained on ripped game screenshots, because the game will be sold.
- Follow the [art direction](README.md#art-direction). Prompts that start with "clean cheerful 1990s 3D console game texture, pre-rendered CGI look, freshly painted, spotless" match it. "Hand-painted, chunky" gives a modern mobile-game look.
- Prompts, seeds and both graphs for the PS1 textures are kept in [ps1-look](ps1-look/README.md).

FLUX.2 klein 4B needs these files:

| Model folder | Filename |
| --- | --- |
| `diffusion_models` | `flux-2-klein-4b-fp8.safetensors` |
| `text_encoders` | `qwen_3_4b.safetensors` |
| `vae` | `flux2-vae.safetensors` |

Both models need most of an 8 GB GPU. Stop any local language model server first, and stop ComfyUI before measuring the game's frame time.

## Find the Windows installation

For Comfy Desktop's standalone install, get the install path from the desktop app or list it in PowerShell.

```powershell
Get-Content (Join-Path $env:APPDATA 'Comfy Desktop/installations.json') -Raw |
  ConvertFrom-Json |
  Where-Object { $_.status -eq 'installed' -and $_.installPath } |
  Select-Object name, installPath
```

In the setup used for the vehicle art, the install contains `ComfyUI/main.py` and `ComfyUI/.venv/Scripts/python.exe`. The latter runs ComfyUI with PyTorch installed. If you see `ModuleNotFoundError: No module named 'torch'` when launching with `standalone-env/python.exe`, switch to the `ComfyUI/.venv` interpreter. For a different distribution, use the Python interpreter configured by its launcher.

The Z-Image Turbo graph looks for these files under the configured model directory.

| Model folder | Filename |
| --- | --- |
| `diffusion_models` | `z_image_turbo_bf16.safetensors` |
| `text_encoders` | `qwen_3_4b.safetensors` |
| `vae` | `ae.safetensors` |

This example uses the standalone install's default Windows paths and a separate output directory. Set the two paths to match your installation. Run it in its own PowerShell window and wait for the server URL. The two FP16 options were used with the 8 GB RTX 2080 Super.

```powershell
$comfyInstall = Join-Path $env:LOCALAPPDATA 'Comfy-Desktop/ComfyUI-Installs/ComfyUI'
$comfyShared = Join-Path $env:LOCALAPPDATA 'Comfy-Desktop/ComfyUI-Shared'
$comfyCode = Join-Path $comfyInstall 'ComfyUI'
$comfyPython = Join-Path $comfyCode '.venv/Scripts/python.exe'
$conceptOutput = Join-Path $env:TEMP 'pizza-comfy-output'

Push-Location $comfyCode
try {
  & $comfyPython -s main.py --listen 127.0.0.1 --port 8197 `
    --base-directory $comfyShared --output-directory $conceptOutput `
    --fp16-unet --fp16-text-enc --disable-all-custom-nodes
} finally {
  Pop-Location
}
```

For this layout, `--base-directory` points ComfyUI to the shared `models` directory. If your installation uses a different model mapping, launch through its configured app and use that server instead. If port 8197 is occupied, choose a free port and use it in the server address below.

## Submit a graph

From the repository root in another PowerShell window, set `$comfyServer` to the URL from the launch console. Submit one image first to confirm the server and model paths. For new concepts, copy the graph and edit the prompt in node 4, the seed in node 8 and the output filename prefix in node 10. The saved examples use a 640 × 640 latent, eight steps, CFG 1, the `res_multistep` sampler and the simple scheduler.

```powershell
$comfyServer = 'http://127.0.0.1:8197'
Invoke-RestMethod "$comfyServer/queue" -TimeoutSec 5

$conceptGraph = Get-Content art/rider-concepts/slice-bolt-adult.api.json -Raw |
  ConvertFrom-Json
$conceptBody = @{ prompt = $conceptGraph } | ConvertTo-Json -Depth 50
$conceptJob = Invoke-RestMethod "$comfyServer/prompt" -Method Post `
  -ContentType 'application/json' -Body $conceptBody
$conceptJob.prompt_id
```

After the queue finishes, check the history from the same window for the output filename or any execution error. An empty response while the job is queued or running is expected.

```powershell
Invoke-RestMethod "$comfyServer/history/$($conceptJob.prompt_id)" |
  ConvertTo-Json -Depth 20
```

The output goes under the configured output directory. A filename prefix such as `pizza-courier/slice-bolt-adult` creates a subdirectory. Save the selected PNG beside its API JSON in the repo so the prompt and seed are easy to retrieve.
