"""Side-by-side A, B, C sheets from the concepts here. Needs Pillow. The small copies approximate gameplay size."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
ITEMS = [("flame", "Rank 1: flame jacket print"), ("bolt", "Rank 2: lightning bolt jacket print"),
         ("helmet", "Rank 3: helmet"), ("crown", "Rank 4: crown jacket print"), ("paint", "Rank 5: scooter paint")]
BIG, SMALL, GAP = 480, 130, 14
try:
    font, label = ImageFont.truetype("arialbd.ttf", 26), ImageFont.truetype("arialbd.ttf", 40)
except OSError:
    font = label = ImageFont.load_default()

for item, title in ITEMS:
    sheet = Image.new("RGB", (3 * BIG + 4 * GAP, 50 + BIG + SMALL + 3 * GAP), "#20222b")
    draw = ImageDraw.Draw(sheet)
    draw.text((GAP, 12), title, fill="white", font=font)
    for i, letter in enumerate("abc"):
        art = Image.open(HERE / f"{item}-{letter}.png").convert("RGB")
        x = GAP + i * (BIG + GAP)
        sheet.paste(art.resize((BIG, BIG), Image.LANCZOS), (x, 50))
        draw.rectangle((x, 50, x + 56, 106), fill="#20222b")
        draw.text((x + 14, 55), letter.upper(), fill="#ffd45c", font=label)
        sheet.paste(art.resize((SMALL, SMALL), Image.BOX), (x + (BIG - SMALL) // 2, 50 + BIG + GAP))
    sheet.save(HERE / f"sheet-{item}.png")
