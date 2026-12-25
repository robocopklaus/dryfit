"""Writes ruler.tex, the print on each segment of the folding ruler model.c lays: python3 rulertex.py <fonts dir>. Needs Pillow."""
import struct, sys
from PIL import Image, ImageDraw, ImageFont
PX, W, INK, RED = 400, .42, (29, 33, 36), (196, 32, 29)
font = ImageFont.truetype(f'{sys.argv[1]}/Barlow-SemiBold.ttf', 92)
def print_on(length): # from one rounded end's centre to the other's, a tick each 100 mm and a number each 500
    w, h = round((length+W)*PX), round(W*PX); i = Image.new('RGB', (w, h), (250, 249, 246)); d = ImageDraw.Draw(i)
    for k in range(0, int(length*10+1e-6)+1):
        x = round((W/2+k/10)*PX); d.rectangle((x-3, 0, x+3, 66 if k % 5 == 0 else 38), fill=INK)
        if k % 5 == 0 and k and k/10 < length-.12: d.text((x, h-14), str(k*10), font=font, fill=RED if k % 10 == 0 else INK, anchor='ms')
    return i
SEGS = [1.5, 3.42, 2.5, 2.0, .5, 1.8, 5.42, 3.6]
with open('ruler.tex', 'wb') as f:
    for s in SEGS:
        i = print_on(s); f.write(struct.pack('ii', *i.size)); f.write(i.tobytes())
