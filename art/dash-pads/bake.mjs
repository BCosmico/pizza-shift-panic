// Run node art/dash-pads/bake.mjs to rebuild the 24-frame loop, contact flash and ramp panels.
// The panels go to art/ps1-look/sources/base/: then run `python art/ps1-look/build.py road-panels`, which paints the
// pizza slice on them and writes src/assets/road-panels.png.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { paintPad } from './designs.js';
import { paintRoadPanels } from './road-panels.js';

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: paintPad.toString() });
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 640;
    const ctx = canvas.getContext('2d');
    for (let frame = 0; frame < 25; frame++) {
      ctx.setTransform(0.5, 0, 0, 0.5, (frame % 5) * 128, Math.floor(frame / 5) * 128);
      paintPad(ctx, 'oven', frame / 24, frame === 24);
    }
    return canvas.toDataURL();
  });
  writeFileSync(new URL('../../src/assets/oven-rush.png', import.meta.url), Buffer.from(image.split(',')[1], 'base64'));
  await page.addScriptTag({ content: paintRoadPanels.toString() });
  const panels = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 256;
    paintRoadPanels(canvas.getContext('2d'));
    return canvas.toDataURL();
  });
  writeFileSync(new URL('../ps1-look/sources/base/road-panels.png', import.meta.url), Buffer.from(panels.split(',')[1], 'base64'));
} finally {
  await browser.close();
}
