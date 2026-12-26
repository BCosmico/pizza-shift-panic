import atlasUrl from './assets/effects.png';
import { FX } from './effects.ts';
import type { TipsBurst } from './tips-burst.ts';

/** Draws the plate, HUD labels and canvas coins from the tip presentation state. */
export function createTipsView(burst: TipsBurst, cabinet: HTMLElement, plate: HTMLElement, number: HTMLElement, label: HTMLElement, drivingLabel: HTMLElement, canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  const atlas = new Image();
  atlas.src = atlasUrl;
  const icon = plate.querySelector<HTMLElement>('.tips-coin') ?? plate;
  let drawn = false;
  let layout: { box: DOMRect; target: DOMRect } | undefined;
  addEventListener('resize', () => { layout = undefined; });
  let shownText = '';
  let labelKey = '';

  function render(riderPosition: () => { x: number; y: number }) {
    const text = String(burst.shown);
    if (text !== shownText) {
      shownText = text;
      number.textContent = text;
    }
    plate.style.setProperty('--bump', burst.bump.toFixed(2));
    const pose = burst.label();
    const key = pose ? `${pose.text}|${pose.scale.toFixed(2)}|${pose.alpha.toFixed(2)}` : '';
    if (key !== labelKey) {
      labelKey = key;
      if (pose) {
        if (label.textContent !== pose.text) label.textContent = pose.text;
        label.style.opacity = pose.alpha.toFixed(2);
        label.style.transform = `translate(-50%, -50%) scale(${pose.scale.toFixed(2)})`;
        label.hidden = false;
      } else {
        label.hidden = true;
      }
    }
    const driving = burst.drivingLabel();
    drivingLabel.hidden = !driving;
    if (driving) {
      if (drivingLabel.textContent !== driving.text) drivingLabel.textContent = driving.text;
      drivingLabel.style.opacity = driving.alpha.toFixed(2);
      drivingLabel.style.setProperty('--rise', String(driving.rise));
    }
    if (!ctx) return;
    if (!burst.busy || !atlas.complete) {
      if (drawn) ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawn = false;
      layout = undefined;
      return;
    }
    layout ??= { box: cabinet.getBoundingClientRect(), target: icon.getBoundingClientRect() };
    const { box, target } = layout;
    const width = Math.round(box.width), height = Math.round(box.height);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const portrait = height > width;
    const unit = width / (portrait ? 360 : 480);
    const poses = burst.coins({
      // The delivery close-up fills the middle of a portrait screen, so the coins pop above the courier.
      cx: width / 2, cy: height / 2, popY: height * (portrait ? 0.32 : 0.5), tx: target.left + target.width / 2 - box.left, ty: target.top + target.height / 2 - box.top, unit,
    }, riderPosition);
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = false;
    // The coin art fills 24 of the 32 px cell, and a scale of 1 is 9 pixels of the 480 scale across.
    const cell = 9 * unit * 32 / 24;
    for (const coin of poses) {
      ctx.save();
      ctx.globalAlpha = coin.alpha;
      ctx.translate(Math.round(coin.x), Math.round(coin.y));
      ctx.rotate(coin.rot);
      const size = cell * coin.scale;
      const column = (FX.coin + coin.frame) % 8, row = Math.floor((FX.coin + coin.frame) / 8);
      ctx.drawImage(atlas, column * 32, row * 32, 32, 32, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
    drawn = true;
  }

  return { render };
}
