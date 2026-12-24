# Rights verification: models and Freesound sounds

Checked 2026-12-15 with web fetch. Quotes come from a summarising fetch of each page, not raw page text, so re-check exact wording in a browser before relying on it. Not legal advice.

| Item | Licence | Output commercial use | URL | Quote | Status |
| --- | --- | --- | --- | --- | --- |
| ACE-Step 1.5 Turbo AIO checkpoint `ace_step_1.5_turbo_aio.safetensors` (Comfy-Org repack) | Hugging Face tag `apache-2.0` | Not stated on the page | https://huggingface.co/Comfy-Org/ace_step_1.5_ComfyUI_files | "License: apache-2.0" | Licence VERIFIED (repo tag). Output terms UNVERIFIED. Upstream GitHub ACE-Step-1.5 README says "This project is licensed under MIT" (code, not checkpoint). |
| Z-Image-Turbo (`Tongyi-MAI/Z-Image-Turbo`) | Hugging Face tag `apache-2.0`; no LICENSE file in repo root | Not stated | https://huggingface.co/Tongyi-MAI/Z-Image-Turbo | "license: apache-2.0" (metadata only) | Licence VERIFIED (tag). Output terms UNVERIFIED. |
| Z-Image-Turbo ComfyUI file `z_image_turbo_bf16.safetensors` | Repo tag `apache-2.0`, names Tongyi-MAI as original | Not stated | https://huggingface.co/Comfy-Org/z_image_turbo | "License: apache-2.0" | Licence VERIFIED (tag). Identity with the upstream file UNVERIFIED. |
| Qwen 3 4B text encoder `qwen_3_4b.safetensors` (Comfy-Org repack; upstream Qwen/Qwen3-4B) | Tag `apache-2.0` on Qwen/Qwen3-4B; LICENSE file is Apache License 2.0 | No output clause in the LICENSE text (Section 2 grants copyright licence to reproduce the Work) | https://huggingface.co/Qwen/Qwen3-4B/blob/main/LICENSE | "Apache License, Version 2.0, January 2004" | Licence VERIFIED (LICENSE file). Output terms: no clause, but the repack is not confirmed as identical to upstream. |
| VAE `ae.safetensors` | Listed in Comfy-Org/z_image_turbo under `models/vae/` (repo tag `apache-2.0`) | Not stated | https://huggingface.co/Comfy-Org/z_image_turbo | "ae.safetensors: models/vae/" | UNVERIFIED: upstream origin and its own licence were not found. |
| Freesound 349922, "Car Horn Honk.wav", DeVern | "Creative Commons 0", linked to CC0 1.0 deed | Yes, per page | https://freesound.org/people/DeVern/sounds/349922/ | "You can copy, modify, distribute and perform the sound, even for commercial purposes, all without the need of asking permission to the author." | VERIFIED: CC0 1.0 link and uploader. Page shows "Creative Commons 0" without "1.0" in the label. No music or voices in the description. |
| Freesound 272203, "ZUR_pfx_Truck_Horns_different_MS.wav", markuse | "Creative Commons 0", linked to CC0 1.0 deed | Yes, per page | https://freesound.org/people/markuse/sounds/272203/ | "You can copy, modify, distribute and perform the sound, even for commercial purposes" | VERIFIED: CC0 1.0 link and uploader. No music or voices mentioned. |
| Freesound 104026, "Tires Squeaking.aif", RutgerMuller | "Creative Commons 0", linked to CC0 1.0 deed | Yes, per page | https://freesound.org/people/RutgerMuller/sounds/104026/ | "You can copy, modify, distribute and perform the sound, even for commercial purposes" | VERIFIED: CC0 1.0 link and uploader. No music or voices mentioned. |

## FLUX.2 klein 4B

Checked on 2026-12-24 at the official sources, for the PS1 art pass. Result: commercial use is allowed.

| File | Source | License | Evidence |
| --- | --- | --- | --- |
| `flux-2-klein-4b-fp8.safetensors` | [black-forest-labs/FLUX.2-klein-4B-fp8](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B-fp8) | Apache 2.0 | Local SHA-256 `97ed34fe…ccb6` matches. The [4B model card](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B) says "Open weights available for commercial use under the Apache 2.0 license" |
| `flux2-vae.safetensors` | Downloaded from Comfy-Org/flux2-dev, a repo tagged non-commercial | Apache 2.0 | [Black Forest Labs](https://github.com/black-forest-labs/flux2) releases the autoencoder under Apache 2.0. All 250 weight tensors are byte-identical to the copy in the Apache-tagged [Comfy-Org/flux2-klein-4B](https://huggingface.co/Comfy-Org/flux2-klein-4B). Only tensor names and an unused training counter differ |
| `qwen_3_4b.safetensors` | Already installed | Apache 2.0 | Already in the rights files. Local SHA-256 `6c671498…fc5a` matches the copy in the same klein repo |

The license text and model card do not mention ownership of generated images, the same accepted gap as Z-Image Turbo. FLUX.2 klein 9B and FLUX.2 dev have non-commercial licenses and are not used.

## Notes

- Freesound: the page's licence label is "Creative Commons 0"; the linked deed is CC0 1.0. The repo's README calls these "CC0 1.0" pages, which matches the link target.
- Model outputs: none of the model pages checked states whether generated outputs are commercially usable. Hugging Face pages require login for some (Z-Image-Turbo access gating was reported by the fetch).
- Reference files: `art/audio/README.md`, `art/comfyui.md`, `RIGHTS.md` flags 3 and 4.
