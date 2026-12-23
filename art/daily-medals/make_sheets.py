"""Side-by-side A, B, C sheets from the concepts here. Needs Pillow. The small copies approximate in-game size."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
ITEMS = [("helmet", "Stamp card helmet", 130), ("medals", "Medal set: bronze, silver, gold", 110), ("card", "Stamp card, three of seven stamped", 240)]
BIG, GAP = 480, 14
try:
    font, label = ImageFont.truetype("arialbd.ttf", 26), ImageFont.truetype("arialbd.ttf", 40)
except OSError:
    font = label = ImageFont.load_default()

for item, title, small in ITEMS:
    arts = [Image.open(HERE / f"{item}-{letter}.png").convert("RGB") for letter in "abc"]
    fitted = [art.resize((BIG, round(BIG * art.height / art.width)), Image.LANCZOS) for art in arts]
    tall = max(art.height for art in fitted)
    small_tall = max(round(small * art.height / art.width) for art in arts)
    sheet = Image.new("RGB", (3 * BIG + 4 * GAP, 50 + tall + small_tall + 2 * GAP), "#20222b")
    draw = ImageDraw.Draw(sheet)
    draw.text((GAP, 12), title, fill="white", font=font)
    for i, art in enumerate(arts):
        x = GAP + i * (BIG + GAP)
        sheet.paste(fitted[i], (x, 50 + (tall - fitted[i].height) // 2))
        draw.rectangle((x, 50, x + 56, 106), fill="#20222b")
        draw.text((x + 14, 55), "ABC"[i], fill="#ffd45c", font=label)
        copy = art.resize((small, round(small * art.height / art.width)), Image.BOX)
        sheet.paste(copy, (x + (BIG - small) // 2, 50 + tall + GAP))
    sheet.save(HERE / f"sheet-{item}.png")
