"""Pixel-art city for the opening screen, in the same style as the rooms.

Usage: python scripts/make-title-art.py

Writes four 340x180 layers to public/title/. TitleBackdrop.jsx shows them in a
320x180 box, so each layer has 10px spare on both sides for the parallax. A
phone only shows the right-hand 83px of that box: keep the lit window there.
"""
from pathlib import Path
import random

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public/title'
W, H = 340, 180
BAYER = ((0, 8, 2, 10), (12, 4, 14, 6), (3, 11, 1, 9), (15, 7, 13, 5))
LIT = ('#f2c46d', '#ffdf9a', '#e8a552')


def rgb(c):
    return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))


def layer():
    im = Image.new('RGBA', (W, H))
    return im, ImageDraw.Draw(im)


def save(im, name):
    OUT.mkdir(exist_ok=True)
    im.save(OUT / f'{name}.webp', lossless=True, quality=100, method=6)


def sky():
    im, d = layer()
    stops = ((0, '#0c1222'), (34, '#14203a'), (60, '#24304f'), (78, '#43395a'), (92, '#7a4650'), (106, '#b8623f'), (124, '#d98a4a'))
    px = im.load()
    for y in range(H):
        k = max(i for i, (at, _) in enumerate(stops) if y >= at)
        a = rgb(stops[k][1]); b = rgb(stops[min(k + 1, len(stops) - 1)][1])
        end = stops[k + 1][0] if k + 1 < len(stops) else H
        t = (y - stops[k][0]) / (end - stops[k][0]) * 1.8 - .4  # calm bands, dither only where they meet
        for x in range(W):  # ordered dither between flat bands
            px[x, y] = (b if t > (BAYER[y % 4][x % 4] + .5) / 16 else a) + (255,)
    rnd = random.Random(7)
    for _ in range(110):
        x, y = rnd.randrange(W), int(rnd.random() ** 1.6 * 88)
        d.point((x, y), fill=rnd.choice(('#efe7d8', '#9fb3d6', '#6f82a8')))
    d.ellipse((186, 18, 210, 42), fill='#efe7d8')
    d.ellipse((186, 18, 207, 41), fill='#fbf5e6')
    for x, y, r in ((193, 25, 2), (201, 33, 3), (197, 22, 1), (192, 34, 1)):
        d.ellipse((x - r, y - r, x + r, y + r), fill='#ddd0b8')
    for x, y, w in ((30, 58, 56), (150, 47, 44), (228, 70, 70), (92, 84, 64)):  # flat clouds
        d.rectangle((x, y, x + w, y + 1), fill='#4d4a6b')
        d.rectangle((x + 8, y - 2, x + w - 14, y - 1), fill='#4d4a6b')
        d.rectangle((x + 4, y + 2, x + w - 20, y + 2), fill='#8a5562')
    save(im, 'sky')


def city(name, seed, base, edge, heights, widths, rate, step):
    im, d = layer()
    rnd = random.Random(seed)
    x = -4
    while x < W:
        w, h = rnd.randint(*widths), rnd.randint(*heights)
        top = H - h
        d.rectangle((x, top, x + w, H), fill=base)
        d.line((x + w, top, x + w, H), fill=edge); d.line((x, top, x + w, top), fill=edge)
        roof = rnd.random()
        if roof < .3:  # setback
            d.rectangle((x + w // 4, top - 7, x + w * 3 // 4, top), fill=base); d.line((x + w // 4, top - 7, x + w * 3 // 4, top - 7), fill=edge)
        elif roof < .5:  # mast
            d.line((x + w // 2, top - 13, x + w // 2, top), fill=base); d.point((x + w // 2, top - 14), fill='#c4321e')
        elif roof < .68:  # water tank
            d.rectangle((x + 4, top - 8, x + 11, top - 3), fill=base); d.polygon([(x + 3, top - 9), (x + 12, top - 9), (x + 7, top - 12)], fill=base)
            d.line((x + 5, top - 3, x + 5, top), fill=base); d.line((x + 10, top - 3, x + 10, top), fill=base)
        for wy in range(top + 4, H, step + 1):
            for wx in range(x + 3, x + w - 2, step):
                if rnd.random() < rate:
                    d.rectangle((wx, wy, wx + step - 4, wy + step - 4 + 1), fill=rnd.choice(LIT))
                else:
                    d.rectangle((wx, wy, wx + step - 4, wy + step - 4 + 1), fill=edge)
        x += w + rnd.randint(0, 2)
    save(im, name)


def near():
    im, d = layer()
    rnd = random.Random(21)
    # rooftops along the bottom, with a string of bulbs across them
    for x0, x1, top in ((-2, 58, 150), (59, 118, 160), (119, 176, 146), (177, 246, 158)):
        d.rectangle((x0, top, x1, H), fill='#0d101a'); d.rectangle((x0, top, x1, top + 2), fill='#1d2233')
        for wx in range(x0 + 6, x1 - 6, 9):
            for wy in range(top + 8, H, 10):
                d.rectangle((wx, wy, wx + 3, wy + 4), fill=rnd.choice(LIT) if rnd.random() < .16 else '#171b29')
    d.rectangle((132, 138, 146, 145), fill='#0d101a'); d.rectangle((132, 138, 146, 139), fill='#1d2233')
    d.rectangle((20, 141, 21, 149), fill='#1d2233'); d.rectangle((52, 141, 53, 149), fill='#1d2233')
    for i in range(33):
        y = 142 + round(4 * (1 - ((i - 16) / 16) ** 2))
        d.point((21 + i, y), fill='#2b3146')
        if i % 5 == 2: d.rectangle((21 + i, y + 1, 22 + i, y + 2), fill='#ffdf9a')
    # his building
    L, R, T = 247, W, 40
    d.rectangle((L, T, R, H), fill='#241d2b')
    for y in range(T + 4, H, 4):
        d.line((L, y, R, y), fill='#1d1723')
        for x in range(L + (y // 4 % 2) * 4, R, 8): d.line((x, y, x, y + 3), fill='#1d1723')
    d.rectangle((L - 3, T - 3, R, T), fill='#3a2f42'); d.rectangle((L - 3, T + 1, R, T + 2), fill='#17121c')
    d.rectangle((L, T, L + 1, H), fill='#4a3340')  # last of the sunset on the corner
    d.rectangle((300, 22, 317, 34), fill='#1b1620'); d.polygon([(298, 22), (319, 22), (309, 15)], fill='#1b1620')
    for x in (302, 314): d.rectangle((x, 34, x + 1, 37), fill='#1b1620')
    for y in (26, 30): d.line((300, y, 317, y), fill='#2c2433')
    for x, y, w, h in ((279, 32, 8, 5), (277, 28, 4, 5), (287, 27, 1, 6)): d.rectangle((x, y, x + w - 1, y + h - 1), fill='#594a5e')  # a cat
    for x, c in ((277, '#594a5e'), (280, '#594a5e')): d.point((x, 27), fill=c)
    d.point((278, 30), fill='#f2c46d')
    d.line((262, 14, 262, 37), fill='#1b1620'); d.line((257, 19, 267, 19), fill='#1b1620'); d.line((259, 24, 265, 24), fill='#1b1620')
    # dark flats around the one that is lit
    for wy in (108, 134, 160):
        for wx in (256, 281, 306):
            d.rectangle((wx - 1, wy - 1, wx + 16, wy + 16), fill='#382c3c'); d.rectangle((wx, wy, wx + 15, wy + 15), fill='#11131f')
            d.line((wx + 8, wy, wx + 8, wy + 15), fill='#382c3c'); d.line((wx + 2, wy + 6, wx + 5, wy + 3), fill='#26304a')
            d.rectangle((wx - 2, wy + 17, wx + 17, wy + 18), fill='#4a3b4c')
    # the lit flat: x 258 to 317, y 54 to 91
    for grow, tone in ((5, '#33252c'), (3, '#4b3230'), (1, '#8a5c3c')):
        d.rectangle((258 - grow, 54 - grow, 317 + grow, 91 + grow), fill=tone)
    d.rectangle((258, 54, 317, 91), fill='#e0a052'); d.rectangle((258, 54, 317, 60), fill='#c98842')
    d.rectangle((258, 85, 317, 91), fill='#8a5637')
    d.rectangle((260, 62, 270, 84), fill='#6b4030')  # shelf
    for sy in (68, 75, 82):
        bx = 262
        while bx < 269:
            h = rnd.randint(3, 5); d.rectangle((bx, sy - h, bx + 1, sy), fill=rnd.choice(('#b5483a', '#4f8a8b', '#f1e8d2', '#5a4a72'))); bx += 2
    d.rectangle((304, 60, 313, 69), fill='#f1e8d2'); d.rectangle((305, 61, 312, 68), fill='#4f8a8b')  # poster
    d.rectangle((308, 77, 309, 86), fill='#6b4030'); d.rectangle((305, 72, 312, 76), fill='#fff1c4')  # lamp
    d.rectangle((273, 77, 303, 79), fill='#a8683f'); d.rectangle((275, 80, 276, 86), fill='#6b4030'); d.rectangle((299, 80, 300, 86), fill='#6b4030')
    for x, c in ((275, '#7fe0d0'), (290, '#8fb6ff')): d.rectangle((x, 66, x + 12, 75), fill='#141821'); d.rectangle((x + 1, 67, x + 11, 74), fill=c); d.rectangle((x + 5, 76, x + 7, 76), fill='#141821')
    for x in (258, 314): d.rectangle((x, 54, x + 3, 91), fill='#a63a2a')  # curtains
    d.rectangle((254, 95, 321, 97), fill='#5b4654')
    d.rectangle((262, 90, 270, 94), fill='#b5653f'); d.rectangle((263, 86, 269, 89), fill='#5f8f4e'); d.point((265, 85), fill='#7fae62')
    save(im, 'near')


sky()
city('far', 3, '#39365a', '#474069', (50, 92), (16, 30), .12, 5)
city('mid', 11, '#1c2036', '#272c47', (34, 76), (22, 40), .2, 6)
near()


def share_card():
    """public/share-card.png, the 1200x630 picture LinkedIn and WhatsApp show."""
    from io import BytesIO
    from fontTools.ttLib import TTFont
    from PIL import ImageFont

    def font(name, size):  # PIL cannot read woff2
        ttf = TTFont(ROOT / 'src/assets/fonts' / name)
        ttf.flavor = None
        out = BytesIO(); ttf.save(out); out.seek(0)
        return ImageFont.truetype(out, size)

    im = Image.new('RGBA', (W, H))
    for name in ('sky', 'far', 'mid', 'near'):
        im.alpha_composite(Image.open(OUT / f'{name}.webp').convert('RGBA'))
    him = Image.open(ROOT / 'public/sprites/player.png').convert('RGBA').crop((0, 0, 16, 16))
    im.alpha_composite(him, (281, 70))
    im = im.crop((40, 8, 340, 166)).resize((1200, 632), Image.NEAREST).crop((0, 0, 1200, 630))
    shade = Image.new('L', (1200, 1))
    shade.putdata([max(0, int(190 * (1 - x / 860))) for x in range(1200)])
    im.paste(Image.new('RGBA', im.size, '#141210'), (0, 0), shade.resize(im.size))
    d = ImageDraw.Draw(im)
    slab = font('alfa-slab-one-latin-400.woff2', 104)
    for i, line in enumerate(('ABDULLAH', 'AAMIR')):
        d.text((69, 215 + i * 112), line, font=slab, fill='#141210')
        d.text((64, 210 + i * 112), line, font=slab, fill='#efe7d8')
    d.rectangle((66, 466, 146, 473), fill='#c4321e')
    d.text((64, 496), 'A resume you can play', font=font('inter-latin-var.woff2', 42), fill='#efe7d8')
    im.convert('RGB').save(ROOT / 'public/share-card.png', optimize=True)


share_card()
