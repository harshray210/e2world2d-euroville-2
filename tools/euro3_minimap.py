#!/usr/bin/env python3
"""Paste a full-island game screenshot (7168x3584, 1 px = 1 world px, made by a headless overview run)
into the Euroville part of map.webp.  python3 tools/euro3_minimap.py /tmp/euro-map-full.png"""
import sys
from PIL import Image, ImageDraw
shot = Image.open(sys.argv[1]).convert('RGB')
sea = shot.getpixel((40, 600))
d = ImageDraw.Draw(shot)
for box in [(0, 0, 420, 70), (shot.width - 260, 0, shot.width, 90), (shot.width - 120, shot.height - 120, shot.width, shot.height)]:
    d.rectangle(box, fill=sea)                     # hide the HUD corners
mp = Image.open('map.webp').convert('RGB')
mp.paste(shot.resize((3584, 1792), Image.LANCZOS), (2880, 1664))
mp.save('map.webp', quality=82, method=4)
