"""Paint a model's own atlas from its shape, so flat color chips become PS1-style artwork.

Each large outer face is drawn flat from the side it looks toward (side, front, rear or top) into one 256 x 128 atlas.
Its base color is then shaded: lit from above, darker toward the sill, sky reflected in the glass. A painter function per
vehicle adds door lines, handles, stripes and logos in metres. Small parts and hidden faces use shaded chips instead.
Both sides of a vehicle share one picture, so side artwork is mirrored on one of them: no lettering there.

Runs inside Blender (needs its bundled numpy). Art rules: art/README.md#art-direction.
"""
from pathlib import Path

import bpy
import numpy as np

W, H = 256, 128
# Region of each view: x, y, width, height in atlas pixels, from the top left.
LAYOUTS = {
    "car": {"side": (0, 0, 128, 64), "top": (0, 64, 128, 64), "front": (128, 0, 64, 64), "rear": (192, 0, 64, 64)},
    # Long: the side is what the player rides past. Wide: the front is what comes at the player.
    "long": {"side": (0, 0, 192, 64), "top": (0, 64, 128, 32), "front": (192, 0, 64, 64), "rear": (0, 96, 64, 32)},
    # Portal: a gate seen from behind the player's shoulder, almost flat.
    "portal": {"rear": (0, 0, 128, 128), "side": (128, 0, 64, 64), "front": (192, 0, 64, 64), "top": (128, 80, 128, 16)},
    "wide": {"front": (0, 0, 192, 64), "side": (0, 64, 80, 64), "rear": (192, 0, 64, 64), "top": (80, 64, 48, 64)},
}
CHIPS = (128, 64)  # 16 chips of 8 x 8 per row
TILES = {"wheel": (128, 96, 32, 32), "taxi_sign": (160, 96, 48, 16), "checkers": (208, 96, 48, 12),
         "stripes": (160, 112, 32, 16), "vents": (192, 112, 32, 16), "door_ribs": (224, 112, 32, 16)}
BAYER = (np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) + .5) / 16
DITHER = np.tile(BAYER, (H // 4, W // 4))
BODYWORK = ("paint", "light", "dark", "roof", "blue", "blue_dark", "cream", "cargo", "cargo_light", "cargo_dark", "bronze")
LIGHTS = {"lamp", "red", "red_dark", "amber", "plate"}  # always small parts with their own highlight
SKY = ["d8f0f8", "9cd0e8", "5c98b8", "38607c", "284058", "203044"]  # reflected in glass, from the top down
AXES = {"side": (2, 1), "front": (0, 1), "rear": (0, 1), "top": (2, 0)}  # horizontal and vertical model axis


def rgb(color):
    return np.array([int(color[i:i + 2], 16) for i in (0, 2, 4)], float) if isinstance(color, str) else np.array(color, float)


def lit(color, k):
    """Darker below 1, toward white above it. k may be an array."""
    k = np.asarray(k, float)[..., None]
    return np.where(k <= 1, color * k, color + (255 - color) * (k - 1))


class Skin:
    def __init__(self, name, colors, body, layout="car", chip_area=.12):
        self.name, self.colors, self.body = name, {k: rgb(v) for k, v in colors.items()}, body
        self.regions = LAYOUTS[layout]
        self.pixels = np.zeros((H, W, 3))
        self.names = list(colors)
        self.finish = np.full((H, W), -1)       # index into names
        self.where = np.zeros((H, W, 2))        # model position of each pixel, horizontal and vertical
        self.part = np.zeros((H, W, 2))         # position inside its own face, 0 to 1 from the left and from the top
        self.uv = {}
        self._chips()
        self._project(chip_area)
        self._shade()

    # --- shape -> atlas ------------------------------------------------------------------------------------------

    def _project(self, chip_area):
        points = np.array(self.body.points, float)
        views = {view: [] for view in self.regions}
        middle = (points.min(0) + points.max(0)) / 2
        for index, (face, finish) in enumerate(zip(self.body.faces, self.body.finishes)):
            p = points[list(face)]
            normal = sum(np.cross(p[i] - p[0], p[i + 1] - p[0]) for i in range(1, len(p) - 1)) / 2
            area = np.linalg.norm(normal)
            if finish not in self.names or finish in LIGHTS or area < chip_area:
                continue
            axis = int(np.argmax(abs(normal)))
            if finish in ("glass", "reflection") and axis == 1 and abs(normal[2]) > .3 * area:
                axis = 2  # a sloped windscreen is painted from the front, so its sky stays upright
            out = p[:, axis].mean() - middle[axis]
            view = ("side", "top", "front")[axis]
            if axis == 1 and normal[1] and self._faces_down(index, p):
                continue
            if axis == 2 and out < 0:
                view = "rear"
            views[view].append((index, p, finish))
        self.projected = {}
        self.box = {}
        for view, faces in views.items():
            if not faces:
                continue
            across, up = AXES[view]
            every = np.concatenate([p for _, p, _ in faces])
            low, high = every.min(0), every.max(0)
            self.box[view] = (low[across], high[across], low[up], high[up])
            rx, ry, rw, rh = self.regions[view]
            depth = np.full((rh, rw), -np.inf)
            owner = np.full((rh, rw), -1)
            for index, p, finish in faces:
                if view == "side" and p[:, 0].mean() < 0:
                    continue
                q = self.to_pixels(view, p[:, across], p[:, up]) - (rx, ry)
                toward = {"side": p[:, 0], "top": p[:, 1], "front": p[:, 2], "rear": -p[:, 2]}[view]
                for i in range(1, len(p) - 1):
                    self._triangle(q[[0, i, i + 1]], toward[[0, i, i + 1]], index, depth, owner)
            for index, p, finish in faces:
                q = self.to_pixels(view, p[:, across], p[:, up])
                x0, y0 = q.min(0)
                x1, y1 = q.max(0)
                if view == "side" and p[:, 0].mean() < 0:
                    self.projected[index] = q
                    continue
                mask = owner == index
                size = abs(sum(q[i][0] * q[i - 1][1] - q[i - 1][0] * q[i][1] for i in range(len(q)))) / 2
                if finish != "reflection" and mask.sum() < size * .3:
                    continue  # mostly hidden behind another part
                self.projected[index] = q
                ys, xs = np.nonzero(mask)
                self.finish[ry + ys, rx + xs] = self.names.index(finish)
                self.part[ry + ys, rx + xs] = np.stack([(xs + rx + .5 - x0) / max(1, x1 - x0),
                                                        (ys + ry + .5 - y0) / max(1, y1 - y0)], 1)
            ys, xs = np.mgrid[0:rh, 0:rw]
            a0, a1, b0, b1 = self.box[view]
            self.where[ry:ry + rh, rx:rx + rw, 0] = a0 + (xs - .5) / (rw - 2) * (a1 - a0)
            self.where[ry:ry + rh, rx:rx + rw, 1] = b1 - (ys - .5) / (rh - 2) * (b1 - b0)

    def _faces_down(self, index, p):
        """Undersides keep a chip. A face is an underside when a parallel part of the model sits right above it."""
        points = np.array(self.body.points, float)
        inside = points[(abs(points[:, 0] - p[:, 0].mean()) < np.ptp(p[:, 0]) / 2 + .02)
                        & (abs(points[:, 2] - p[:, 2].mean()) < np.ptp(p[:, 2]) / 2 + .02)]
        return p[:, 1].mean() < inside[:, 1].mean()

    @staticmethod
    def _triangle(q, toward, index, depth, owner):
        (ax, ay), (bx, by), (cx, cy) = q
        area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
        if abs(area) < 1e-9:
            return
        h, w = depth.shape
        x0, x1 = max(0, int(q[:, 0].min())), min(w, int(q[:, 0].max()) + 2)
        y0, y1 = max(0, int(q[:, 1].min())), min(h, int(q[:, 1].max()) + 2)
        ys, xs = np.mgrid[y0:y1, x0:x1]
        px, py = xs + .5, ys + .5
        b = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / area
        c = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / area
        z = toward[0] * (1 - b - c) + toward[1] * b + toward[2] * c
        hit = (b >= -.001) & (c >= -.001) & (b + c <= 1.001) & (z > depth[y0:y1, x0:x1] + 1e-4)
        depth[y0:y1, x0:x1][hit] = z[hit]
        owner[y0:y1, x0:x1][hit] = index

    def to_pixels(self, view, across, up):
        rx, ry, rw, rh = self.regions[view]
        a0, a1, b0, b1 = self.box[view]
        return np.stack([rx + 1 + (np.asarray(across, float) - a0) / (a1 - a0) * (rw - 2),
                         ry + 1 + (b1 - np.asarray(up, float)) / (b1 - b0) * (rh - 2)], -1)

    # --- base shading --------------------------------------------------------------------------------------------

    def _shade(self):
        for view, (rx, ry, rw, rh) in self.regions.items():
            if view not in self.box:
                continue
            region = np.s_[ry:ry + rh, rx:rx + rw]
            dither, finish = DITHER[region], self.finish[region]
            a0, a1, b0, b1 = self.box[view]
            up = (self.where[region][..., 1] - b0) / (b1 - b0)
            along = (self.where[region][..., 0] - a0) / (a1 - a0)
            k = 1.06 - .10 * along - .08 * (1 - up) if view == "top" else .88 + .26 * up
            k = np.round(k * 26 + dither - .5) / 26
            for i, name in enumerate(self.names):
                mask = finish == i
                if not mask.any():
                    continue
                if name in ("glass", "reflection"):
                    self.pixels[region][mask] = self._glass(self.part[region], dither)[mask]
                else:
                    self.pixels[region][mask] = lit(self.colors[name], k)[mask]

    @staticmethod
    def _glass(part, dither):
        """Sky at the top, dark at the bottom, with two bright diagonal streaks."""
        ramp = np.array([rgb(c) for c in SKY])
        slant = part[..., 0] + part[..., 1] * .45
        streak = ((slant > .30) & (slant < .44)) | ((slant > .50) & (slant < .55))
        step = part[..., 1] * (len(SKY) - .6) - np.where(streak, 1.3, 0)
        step = np.clip(np.round(step * 3 + (dither - .5) * .8) / 3, 0, len(SKY) - 1)
        low = np.minimum(step.astype(int), len(SKY) - 2)
        return ramp[low] + (ramp[low + 1] - ramp[low]) * (step - low)[..., None]

    def _chips(self):
        """An 8 x 8 chip per color: lit top edge, darker bottom edge. Lamps get a bright spot."""
        for i, (name, color) in enumerate(self.colors.items()):
            x, y = CHIPS[0] + 8 * (i % 16), CHIPS[1] + 8 * (i // 16)
            v = np.arange(8)[:, None] * np.ones((1, 8))
            k = 1.10 - .035 * v
            k[0], k[-1] = 1.28, .74
            if name in LIGHTS and name != "plate":
                yy, xx = np.mgrid[0:8, 0:8]
                r = np.hypot(xx - 2.6, yy - 2.4)
                k = np.clip(1.75 - r * .16, .78, 1.75)
            if name == "glass":
                self.pixels[y:y + 8, x:x + 8] = self._glass(np.stack(np.meshgrid(np.arange(8) / 8, np.arange(8) / 8), -1), .5)
            else:
                self.pixels[y:y + 8, x:x + 8] = lit(color, k)
            self.uv[name] = (x, y)
        for name, (x, y, w, h) in TILES.items():
            tile = getattr(self, "_" + name)(np.arange(w)[None] * np.ones((h, 1), int), np.arange(h)[:, None] * np.ones((1, w), int))
            self.pixels[y:y + h, x:x + w] = tile

    def _wheel(self, u, v):
        x, y = u - 15.5, v - 15.5
        r = np.hypot(x, y)
        angle = np.arctan2(y, x)
        rubber, rim = self.colors["rubber"], self.colors["rim"]
        out = lit(rubber, 1.10 - y * .006)
        out[(r < 14.2) & (r > 12.6)] = lit(rubber, 1.22)
        light = 1.08 - (x + y) * .022
        spokes = abs((angle / (2 * np.pi) * 5) % 1 - .5) < .27
        out = np.where((r < 10.4)[..., None], lit(rim, light), out)
        out = np.where(((r < 8.4) & (r > 3.6) & ~spokes)[..., None], lit(rubber, 1.05), out)
        out = np.where(((r < 10.4) & (r > 9.2))[..., None], lit(rim, light + .25), out)
        out = np.where((r < 3)[..., None], lit(rim, light + .35), out)
        return out

    def _taxi_sign(self, u, v):
        out = np.ones(u.shape + (3,)) * rgb("fff0a8")
        out[:2], out[-2:] = rgb("fffce0"), rgb("f0b030")
        out[3:4], out[12:13] = rgb("ffd850"), rgb("ffd850")
        rows = {"T": ("111111", "111111", "001100", "001100", "001100", "001100", "001100", "001100"),
                "A": ("001100", "011110", "110011", "110011", "111111", "111111", "110011", "110011"),
                "X": ("110011", "110011", "011110", "001100", "001100", "011110", "110011", "110011"),
                "I": ("111111", "111111", "001100", "001100", "001100", "001100", "111111", "111111")}
        for i, letter in enumerate("TAXI"):
            for y, row in enumerate(rows[letter]):
                for x, bit in enumerate(row):
                    if bit == "1":
                        out[4 + y, 7 + i * 9 + x] = rgb("282038")
        return out

    def _checkers(self, u, v):
        dark = (u // 3 + v // 6) % 2 == 1
        out = np.where(dark[..., None], rgb("282430"), rgb("fff4d0"))
        edge = v % 6 == 0
        return np.where(edge[..., None], np.where(dark[..., None], rgb("484458"), rgb("ffffff")), out)

    def _stripes(self, u, v):
        gold = (u + v // 2) % 8 < 4
        k = 1.18 - v * .024
        return np.where(gold[..., None], lit(self.colors["gold"], k), lit(rgb("2c2838"), k))

    def _vents(self, u, v):
        row = v % 4
        k = np.select([row == 0, row == 1, row == 2], [1.45, 1.1, .8], .45)
        out = lit(rgb("707480"), k)
        out[:, :1], out[:, -1:] = rgb("a8acb8"), rgb("585c68")
        return out

    def _door_ribs(self, u, v):
        row = v % 4
        return lit(self.colors["paint"], np.select([row == 0, row == 1, row == 2], [1.35, 1.12, 1.0], .72))

    # --- brushes, in model metres --------------------------------------------------------------------------------

    def _area(self, view, a0, a1, b0, b1, only):
        x, y, w, h = self.regions[view]
        (px0, py1), (px1, py0) = self.to_pixels(view, a0, b0), self.to_pixels(view, a1, b1)
        px0, px1 = sorted((int(round(px0)), int(round(px1))))
        py0, py1 = sorted((int(round(py0)), int(round(py1))))
        px1, py1 = max(px1, px0 + 1), max(py1, py0 + 1)
        area = np.s_[max(y, py0):min(y + h, py1), max(x, px0):min(x + w, px1)]
        allowed = np.isin(self.finish[area], [self.names.index(n) for n in only if n in self.names])
        return area, allowed

    def fill(self, view, a0, a1, b0, b1, color, only=BODYWORK):
        """A block of color, shaded like the bodywork around it."""
        area, allowed = self._area(view, a0, a1, b0, b1, only)
        up = (self.where[area][..., 1] - self.box[view][2]) / (self.box[view][3] - self.box[view][2])
        k = np.round((1.04 if view == "top" else .88 + .26 * up) * 26 + DITHER[area] - .5) / 26
        self.pixels[area][allowed] = lit(rgb(color), k * np.ones(allowed.shape))[allowed]

    def tone(self, view, a0, a1, b0, b1, k, only=BODYWORK):
        """Darken or lighten what is there."""
        area, allowed = self._area(view, a0, a1, b0, b1, only)
        self.pixels[area][allowed] = lit(self.pixels[area], np.full(allowed.shape, k))[allowed]

    def seam(self, view, a0, a1, b0, b1, only=BODYWORK):
        """A panel gap one pixel wide, with a lit edge beside it. Give a horizontal or a vertical line."""
        rx, ry, rw, rh = self.regions[view]
        dx = (self.box[view][1] - self.box[view][0]) / (rw - 2)
        dy = (self.box[view][3] - self.box[view][2]) / (rh - 2)
        self.tone(view, a0, a1, b0, b1, .62, only)
        if a0 == a1:
            self.tone(view, a0 + dx, a0 + dx, b0, b1, 1.22, only)
        else:
            self.tone(view, a0, a1, b0 - dy, b0 - dy, 1.22, only)

    def door(self, view, a0, a1, b0, b1, handle=None):
        for a in (a0, a1):
            self.seam(view, a, a, b0, b1)
        self.seam(view, a0, a1, b0, b0)
        self.seam(view, a0, a1, b1, b1)
        if handle:
            self.handle(view, *handle)

    def handle(self, view, a, b, width=.20):
        dy = (self.box[view][3] - self.box[view][2]) / (self.regions[view][3] - 2)
        self.fill(view, a - width / 2, a + width / 2, b - dy, b, "303040")
        self.fill(view, a - width / 2, a + width / 2, b, b + dy, "f0f0f0")

    def window(self, view, a0, a1, b0, b1, only=BODYWORK):
        area, allowed = self._area(view, a0, a1, b0, b1, only)
        h, w = allowed.shape
        part = np.stack(np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h), -1)
        self.pixels[area][allowed] = self._glass(part, DITHER[area])[allowed]

    def picture(self, view, path, a0, a1, b0, b1, only=BODYWORK, mirror=False):
        """Paste a pixel picture with alpha, sampled to fit."""
        image = bpy.data.images.load(str(path))
        w, h = image.size
        art = np.array(image.pixels[:]).reshape(h, w, 4)[::-1]
        bpy.data.images.remove(image)
        area, allowed = self._area(view, a0, a1, b0, b1, only)
        ys = ((np.arange(allowed.shape[0]) + .5) / allowed.shape[0] * h).astype(int)
        xs = ((np.arange(allowed.shape[1]) + .5) / allowed.shape[1] * w).astype(int)
        sample = art[ys][:, xs[::-1] if mirror else xs]
        allowed &= sample[..., 3] > .5
        self.pixels[area][allowed] = sample[..., :3][allowed] * 255

    def disc(self, view, a, b, radius, color, only=BODYWORK):
        area, allowed = self._area(view, a - radius, a + radius, b - radius, b + radius, only)
        h, w = allowed.shape
        y, x = np.mgrid[0:h, 0:w]
        r = np.hypot((x + .5) / w * 2 - 1, (y + .5) / h * 2 - 1)
        allowed &= r <= 1
        self.pixels[area][allowed] = lit(rgb(color), 1.18 - .36 * (y + .5) / h)[allowed]

    # --- output --------------------------------------------------------------------------------------------------

    def _bleed(self):
        """Repeat edge colors into the empty pixels of each view, so nothing dark shows along an edge."""
        for view, (rx, ry, rw, rh) in self.regions.items():
            region = np.s_[ry:ry + rh, rx:rx + rw]
            known, pixels = self.finish[region] >= 0, self.pixels[region]
            for _ in range(max(rw, rh)):
                if known.all() or not known.any():
                    break
                for shift, axis in ((1, 0), (-1, 0), (1, 1), (-1, 1)):
                    other = np.roll(known, shift, axis)
                    edge = [slice(None), slice(None)]
                    edge[axis] = 0 if shift == 1 else -1
                    other[tuple(edge)] = False
                    take = other & ~known
                    pixels[take] = np.roll(pixels, shift, axis)[take]
                    known |= take

    def material(self):
        self._bleed()
        pixels = (np.clip(self.pixels, 0, 255).astype(int) >> 3 << 3) / 255  # 15-bit color
        image = bpy.data.images.new(self.name + " paint", width=W, height=H, alpha=False)
        image.pixels.foreach_set(np.concatenate([pixels, np.ones((H, W, 1))], 2)[::-1].astype(np.float32).ravel())
        image.pack()
        material = bpy.data.materials.new(self.name + " atlas")
        material.use_nodes = True
        nodes = material.node_tree.nodes
        shader = nodes.get("Principled BSDF")
        shader.inputs["Roughness"].default_value = .86
        texture = nodes.new("ShaderNodeTexImage")
        texture.image = image
        texture.interpolation = "Closest"
        material.node_tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])
        return material

    def coords(self, builder, index):
        """UVs of one face: its view, a named tile, or its color chip."""
        face, finish = builder.faces[index], builder.finishes[index]
        if builder is self.body and index in self.projected:
            corners = self.projected[index]
        elif finish in TILES:
            x, y, w, h = TILES[finish]
            if finish == "wheel":
                p = np.array([builder.points[i] for i in face], float)
                p = (p - builder.hub) / builder.radius
                corners = np.stack([x + 16 + p[:, 2] * 15.4, y + 16 - p[:, 1] * 15.4], -1)
            else:
                corners = [(x + .5, y + h - .5), (x + w - .5, y + h - .5), (x + w - .5, y + .5), (x + .5, y + .5)]
        else:
            x, y = self.uv[finish]
            corners = [(x + .5, y + 7.5), (x + 7.5, y + 7.5), (x + 7.5, y + .5), (x + .5, y + .5)]
            if len(face) != 4:
                corners = [(x + 4, y + 4)] * len(face)
            else:
                # The lit edge of a chip belongs at the top of an upright face.
                p = np.array([builder.points[i] for i in face], float)
                if np.ptp(p[:, 1]) > .01:
                    order = np.argsort(p[:, 1], kind="stable")
                    low = set(order[:2].tolist())
                    if (0 in low) != (1 in low) or (2 in low) != (3 in low):
                        corners = corners[1:] + corners[:1] if 1 in low and 2 in low else corners[3:] + corners[:3]
                    elif 2 in low:
                        corners = corners[2:] + corners[:2]
        return [(cx / W, 1 - cy / H) for cx, cy in corners]
