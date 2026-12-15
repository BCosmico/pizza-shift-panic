// Run node art/dash-pads/bake.mjs to rebuild the 24-frame loop and contact flash.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { paintPad } from './designs.js';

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
} finally {
  await browser.close();
}
