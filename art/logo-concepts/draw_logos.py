"""Hand-drawn vector versions of the Turbo Slice logos A and B. Run: python draw_logos.py"""
from pathlib import Path
import math

HERE = Path(__file__).parent

# Letters on a 100-unit cap height: (advance width, path). Counters use even-odd fill.
GLYPHS = {
    "T": (82, "M0 0H82V29H56V100H26V29H0Z"),
    "U": (80, "M0 0H29V64Q29 74 40 74Q51 74 51 64V0H80V66Q80 100 40 100Q0 100 0 66Z"),
    "R": (84, "M0 0H48Q81 0 81 31Q81 50 66 58L85 100H53L39 66H29V100H0Z"
              "M29 24V43H43Q52 43 52 33.5Q52 24 43 24Z"),
    "B": (82, "M0 0H49Q77 0 77 26Q77 41 66 48Q83 54 83 73Q83 100 50 100H0Z"
              "M29 22V38H43Q50 38 50 30Q50 22 43 22ZM29 60V78H45Q54 78 54 69Q54 60 45 60Z"),
    "O": (84, "M42 -1Q84 -1 84 50Q84 101 42 101Q0 101 0 50Q0 -1 42 -1Z"
              "M42 26Q30 26 30 50Q30 74 42 74Q54 74 54 50Q54 26 42 26Z"),
    "S": (79, "M75 8L68 33Q54 24 40 24Q30 24 30 31Q30 36 47 39Q79 46 79 70Q79 101 39 101"
              "Q17 101 0 91L8 66Q24 76 39 76Q49 76 49 69Q49 64 33 61Q2 54 2 30Q2 -1 42 -1Q61 -1 75 8Z"),
    "L": (64, "M0 0H30V72H66V100H0Z"),
    "I": (31, "M0 0H31V100H0Z"),
    "C": (79, "M80 10L67 35Q58 26 47 26Q30 26 30 50Q30 74 47 74Q58 74 67 65L80 90"
              "Q66 101 45 101Q0 101 0 50Q0 -1 45 -1Q66 -1 80 10Z"),
    "E": (65, "M0 0H66V26H30V38H61V62H30V74H66V100H0Z"),
}


def word(text, x, y, height, squeeze=1.0, gap=7, lean=13):
    """Return (paths, width) for an italic word whose baseline-left is (x, y)."""
    k = height / 100
    at, parts = 0, []
    for ch in text:
        if ch == " ":
            at += 36
            continue
        width, d = GLYPHS[ch]
        parts.append(f'<path transform="translate({at} 0)" d="{d}" fill-rule="evenodd"/>')
        at += width + gap
    total = (at - gap) * k * squeeze
    group = (f'<g transform="translate({x} {y}) skewX({-lean}) scale({k * squeeze} {k}) '
             f'translate(0 -100)">{"".join(parts)}</g>')
    return group, total


def layer(shape, k, fill="none", stroke="none", width=0, dx=0, dy=0):
    """Paint a word once. Stroke width is in screen units (k converts to glyph units)."""
    return (f'<g transform="translate({dx} {dy})" fill="{fill}" stroke="{stroke}" '
            f'stroke-width="{width / k}" stroke-linejoin="miter" stroke-miterlimit="3">{shape}</g>')


def gradient(name, stops):
    body = "".join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops)
    return f'<linearGradient id="{name}" x1="0" y1="0" x2="0" y2="1">{body}</linearGradient>'


def pepperoni(x, y, r):
    return (f'<circle cx="{x}" cy="{y}" r="{r}" fill="#d9201c" stroke="#8c0d10" stroke-width="{r * .18}"/>'
            f'<circle cx="{x - r * .3}" cy="{y - r * .3}" r="{r * .25}" fill="#ff7a55"/>')


def svg(width, height, defs, body):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" '
            f'width="{width}" height="{height}"><defs>{defs}</defs>{body}</svg>\n')


def logo_a():
    navy, black = "#0b0c3f", "#08080c"
    defs = (
        gradient("hot", [(0, "#fff81a"), (.38, "#ffd500"), (.66, "#ff8a00"), (1, "#e81c0c")])
        + gradient("chrome", [(0, "#ffffff"), (.3, "#e9eef5"), (.5, "#8d98aa"), (.53, "#3d465c"),
                              (.66, "#aeb8c8"), (.86, "#f4f7fb"), (1, "#9aa4b6")])
        + gradient("ring", [(0, "#ffffff"), (.45, "#8993a5"), (.55, "#eef2f7"), (1, "#545d70")])
        + '<clipPath id="oval"><ellipse cx="500" cy="380" rx="428" ry="205"/></clipPath>'
    )
    body = ['<ellipse cx="500" cy="380" rx="466" ry="243" fill="#08080c"/>',
            '<ellipse cx="500" cy="380" rx="454" ry="231" fill="url(#ring)"/>',
            '<ellipse cx="500" cy="380" rx="434" ry="211" fill="#08080c"/>',
            '<g clip-path="url(#oval)"><rect width="1000" height="700" fill="#fff"/>']
    # Checkered floor leaning with the lettering.
    cell = 58
    body.append('<g transform="translate(500 380) rotate(-5) skewX(-24)" fill="#00aeb4">')
    for row in range(-5, 5):
        for col in range(-12, 12):
            if (row + col) % 2 == 0:
                body.append(f'<rect x="{col * cell}" y="{row * cell}" width="{cell}" height="{cell}"/>')
    body.append("</g></g>")

    # Speed stripe and slice.
    body.append('<g transform="translate(0 44)"><path d="M20 590L905 508L985 494L900 535L300 597L330 582Z" fill="#e2160f" '
                'stroke="#08080c" stroke-width="8"/>')
    body.append('<g transform="translate(118 572) rotate(-6)">'
                '<path d="M0 -48L300 14L8 54Z" fill="#ffd23c" stroke="#08080c" stroke-width="12" stroke-linejoin="round"/>'
                '<path d="M2 -46Q-44 2 8 54L30 48Q-6 4 24 -42Z" fill="#d9761a" stroke="#08080c" stroke-width="8"/>'
                + pepperoni(66, -10, 19) + pepperoni(108, 26, 15) + pepperoni(160, 6, 17) + pepperoni(215, 16, 9)
                + "</g></g>")

    # TURBO: hot gradient, thin orange keyline, navy outline, black drop.
    size = 184
    _, w = word("TURBO", 0, 0, size)
    top, _ = word("TURBO", 500 - w / 2 - 22, 318, size)
    k = size / 100
    body.append('<g transform="rotate(-5 500 240)">')
    body += [layer(top, k, black, black, 46, 10, 14), layer(top, k, navy, navy, 46),
             layer(top, k, "#ff6a00", "#ff6a00", 15), layer(top, k, "url(#hot)"), "</g>"]

    # SLICE: chrome with a solid extrusion.
    size = 190
    _, w = word("SLICE", 0, 0, size)
    low, _ = word("SLICE", 500 - w / 2 - 6, 526, size)
    k = size / 100
    body.append('<g transform="rotate(-5 500 450)">')
    body += [layer(low, k, black, black, 40, s, s * 1.4) for s in (14, 10, 5)]
    body += [layer(low, k, navy, navy, 34), layer(low, k, "#fff", "#fff", 10),
             layer(low, k, "url(#chrome)"), "</g>"]
    return svg(1000, 680, defs, "".join(body))


def flame(x0, y0, length, half, tongues, grow):
    """A backwards-sweeping flame from (x0, y0) with hooked tongues above and below."""
    step = length / tongues
    top, bottom = y0 - half, y0 + half
    d = [f"M{x0} {top}"]
    for i in range(tongues):
        a, tip = x0 + i * step, top - grow - (i % 2) * 12
        d.append(f"C{a + step * .7} {top + 14} {a + step * 1.05} {tip + 8} {a + step * 1.85} {tip}")
        d.append(f"C{a + step * 1.45} {tip + grow * .35} {a + step * 1.5} {top - 4} {a + step} {top + 6}")
    end = x0 + length
    d.append(f"C{end + 70} {top + 4} {end + 80} {y0 - 30} {end + 150} {y0 - 36}")
    d.append(f"C{end + 90} {y0 - 4} {end + 90} {bottom - 8} {end} {bottom - 6}")
    for i in reversed(range(tongues)):
        a = x0 + i * step
        d.append(f"C{a + step * 1.3} {bottom + 2} {a + step * 1.4} {bottom + grow * .45} {a + step * 1.6} {bottom + grow * .6}")
        d.append(f"C{a + step * .95} {bottom + grow * .55} {a + step * .7} {bottom - 14} {a} {bottom}")
    return "".join(d) + "Z"


def logo_b(background):
    black = "#140508"
    defs = gradient("fire", [(0, "#ffb000"), (.5, "#ff5a00"), (1, "#d8150c")])
    body = []
    if background:
        body.append('<rect width="1200" height="520" fill="#ffd61f"/>')
    body.append('<g transform="rotate(-6 600 270)">')
    body.append(f'<path d="{flame(215, 270, 760, 94, 5, 48)}" fill="#64040a" stroke="{black}" '
                'stroke-width="10" stroke-linejoin="round"/>')
    body.append(f'<path d="{flame(205, 270, 300, 78, 3, 20)}" fill="url(#fire)"/>')
    body.append(f'<path d="{flame(200, 270, 160, 50, 2, 14)}" fill="#ffd61f"/>')

    size = 128
    text, _ = word("TURBO SLICE", 380, 334, size, squeeze=.63, gap=9, lean=15)
    k = size / 100 * .85
    body += [layer(text, k, black, black, 22, 10, 11), layer(text, k, "#64040a", "#64040a", 18),
             layer(text, k, "#fff8e8")]

    # Tyre with tread blocks, then the pizza as its hub.
    cx, cy = 208, 272
    body.append(f'<circle cx="{cx}" cy="{cy}" r="168" fill="{black}"/>')
    for i in range(30):
        body.append(f'<rect x="{cx - 11}" y="{cy - 184}" width="22" height="24" rx="3" fill="{black}" '
                    f'transform="rotate({i * 12} {cx} {cy})"/>')
    body.append(f'<circle cx="{cx}" cy="{cy}" r="146" fill="none" stroke="#4a3b40" stroke-width="12"/>')
    body.append(f'<circle cx="{cx}" cy="{cy}" r="129" fill="#d9761a" stroke="{black}" stroke-width="6"/>')
    body.append(f'<circle cx="{cx}" cy="{cy}" r="108" fill="#d9201c"/>')
    body.append(f'<circle cx="{cx}" cy="{cy}" r="100" fill="#ffd23c"/>')
    for i in range(6):
        a = math.radians(i * 60 + 12)
        body.append(f'<path d="M{cx} {cy}L{cx + 126 * math.cos(a):.1f} {cy + 126 * math.sin(a):.1f}" '
                    'stroke="#8f3d0c" stroke-width="5"/>')
        b = a + math.radians(30)
        body.append(pepperoni(round(cx + 66 * math.cos(b), 1), round(cy + 66 * math.sin(b), 1), 22))
    body.append(f'<circle cx="{cx}" cy="{cy}" r="17" fill="#e9eef5" stroke="{black}" stroke-width="7"/>')
    body.append("</g>")
    return svg(1200, 520, defs, "".join(body))


if __name__ == "__main__":
    (HERE / "vector-a-oval.svg").write_text(logo_a(), encoding="utf-8")
    (HERE / "vector-b-flame.svg").write_text(logo_b(False), encoding="utf-8")
    (HERE / "vector-b-flame-yellow.svg").write_text(logo_b(True), encoding="utf-8")
