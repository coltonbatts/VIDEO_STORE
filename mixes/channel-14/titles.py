"""Draw the program titles as transparent 512x384 overlays. usage: titles.py OUTDIR"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
out = Path(sys.argv[1])
F = "/System/Library/Fonts/Supplemental/Arial Bold Italic.ttf"
B = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
shows = [("Local Conditions", "8:00 AM"), ("Supper for One", "11:30 AM"), ("Chair Aerobics", "1:00 PM"),
         ("The Garden Line", "4:30 PM"), ("Evening Recital", "11:45 PM")]
for i, (name, time) in enumerate(shows, 1):
    im = Image.new("RGBA", (1024, 768))
    d = ImageDraw.Draw(im)
    for xy, text, font, fill in [((72, 604), name, ImageFont.truetype(F, 58), "#ffe980"),
                                 ((74, 672), f"{time}  /  COMMUNITY CABLE", ImageFont.truetype(B, 27), "#ffffff"),
                                 ((884, 52), "14", ImageFont.truetype(F, 62), "#ffe980")]:
        d.text((xy[0] + 4, xy[1] + 4), text, font=font, fill="#14102a")
        d.text(xy, text, font=font, fill=fill)
    im.resize((512, 384), Image.LANCZOS).save(out / f"title-{i}.png")
