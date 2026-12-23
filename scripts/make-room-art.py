"""Pixel-art key art for the Episode Menu: the room behind each floor door.

Usage: python scripts/make-room-art.py

Composes the CC0 Kenney sheets and the site's own player sprite (the same
ones /floor uses) into five 256x144 scenes, lights them, and writes lossless
public/rooms/<episode id>.webp. The page scales them up with
image-rendering: pixelated. Keep the subject within x 112..144: that strip is
all a closed panel shows. y > 100 sits under the panel's text.
"""
from pathlib import Path
import random

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SPR = ROOT / 'public/sprites'
W, H, T = 256, 144, 16
SHEETS = {n: (Image.open(SPR / f'kenney/{n}.png').convert('RGBA'), s)
          for n, s in (('indoor', 17), ('dungeon', 16), ('town', 16))}
PLAYER = Image.open(SPR / 'player.png').convert('RGBA')
FACE = {'down': 0, 'up': 1, 'left': 2, 'right': 3}


def tile(sheet, c, r):
    im, step = SHEETS[sheet]
    return im.crop((c * step, r * step, c * step + T, r * step + T))


class Room:
    def __init__(self, wall, floor, horizon=70):
        self.im = Image.new('RGBA', (W, H), wall)
        self.d = ImageDraw.Draw(self.im)
        self.h = horizon
        self.light = Image.new('RGB', (W, H))
        self.d.rectangle((0, horizon, W, H), fill=floor)

    def put(self, sheet, c, r, x, y, w=1, h=1):
        for j in range(h):
            for i in range(w):
                t = tile(sheet, c + i, r + j)
                self.im.alpha_composite(t, (x + i * T, y + j * T))

    def row(self, sheet, cells, x, y):
        for i, (c, r) in enumerate(cells):
            self.im.alpha_composite(tile(sheet, c, r), (x + i * T, y))

    def player(self, face, x, y):
        r = FACE[face] * T
        self.im.alpha_composite(PLAYER.crop((0, r, T, r + T)), (x, y))

    def rect(self, x0, y0, x1, y1, c):
        self.d.rectangle((x0, y0, x1, y1), fill=c)

    def boards(self, line, gap=12):
        """Floorboards: horizontal seams with staggered joints."""
        for k, y in enumerate(range(self.h + gap, H, gap)):
            self.d.line((0, y, W, y), fill=line)
            for x in range((k % 2) * 22 + 8, W, 44):
                self.d.line((x, y - gap, x, y), fill=line)

    def skirting(self, c, top):
        self.rect(0, self.h - 5, W, self.h - 1, c)
        self.d.line((0, self.h - 6, W, self.h - 6), fill=top)

    def shadow(self, x, y, w):
        s = Image.new('RGBA', (W, H))
        ImageDraw.Draw(s).ellipse((x, y - 2, x + w, y + 2), fill=(0, 0, 0, 90))
        self.im.alpha_composite(s)

    def glow(self, x, y, rx, ry, color, steps=6):
        """Stepped pool of light: banded, like the rest of the pixel art."""
        layer = Image.new('RGB', (W, H))
        d = ImageDraw.Draw(layer)
        for i in range(steps):
            k = 1 - i / steps
            f = (i + 1) / steps
            d.ellipse((x - rx * k, y - ry * k, x + rx * k, y + ry * k), fill=tuple(int(v * f) for v in color))
        self.light = ImageChops.add(self.light, layer)

    def beam(self, pts, color):
        layer = Image.new('RGB', (W, H))
        ImageDraw.Draw(layer).polygon(pts, fill=color)
        self.light = ImageChops.add(self.light, layer)

    def save(self, name, ambient):
        amb = Image.new('RGB', (W, H), ambient)
        lit = ImageChops.multiply(self.im.convert('RGB'), ImageChops.add(amb, self.light))
        # a little bloom so the lamps read as sources
        bloom = Image.eval(self.light, lambda v: v // 9)
        out = ImageChops.add(lit, bloom)
        (ROOT / 'public/rooms').mkdir(exist_ok=True)
        out.save(ROOT / f'public/rooms/{name}.webp', lossless=True, quality=100, method=6)


def window(r, x, y, w, h, sky, frame, seed):
    """City at night, the same skyline the title screen shows."""
    rnd = random.Random(seed)
    r.rect(x - 2, y - 2, x + w + 1, y + h + 1, frame)
    r.rect(x, y, x + w - 1, y + h - 1, sky)
    bx = x
    while bx < x + w:
        bw = rnd.randint(6, 11)
        top = y + rnd.randint(h // 3, h * 3 // 4)
        r.rect(bx, top, min(bx + bw, x + w) - 1, y + h - 1, '#0e131b')
        for wy in range(top + 2, y + h - 1, 3):
            for wx in range(bx + 1, min(bx + bw, x + w) - 1, 3):
                if rnd.random() < .35:
                    r.d.point((wx, wy), fill='#f2c46d')
        bx += bw + 1
    r.d.line((x + w // 2, y, x + w // 2, y + h - 1), fill=frame)
    r.rect(x - 3, y + h + 1, x + w + 2, y + h + 2, frame)


def education():
    r = Room('#4b5f80', '#8a5f47')
    for x in range(0, W, 12):
        r.d.line((x, 0, x, 63), fill='#465979')
    r.boards('#754d3a'); r.skirting('#6b4636', '#93664d')
    window(r, 98, 8, 60, 40, '#1b2c4c', '#caa27a', 4)
    r.rect(136, 13, 143, 20, '#f4ead2'); r.rect(138, 12, 141, 21, '#f4ead2')
    for bx in (28, 172):  # bookcases, floor to picture rail
        r.rect(bx, 14, bx + 51, 71, '#5b3527'); r.rect(bx + 2, 16, bx + 49, 69, '#2f1c18')
        rnd = random.Random(bx)
        for sy in (31, 49, 67):
            x = bx + 3
            while x < bx + 45:
                bw, bh = rnd.randint(2, 4), rnd.randint(9, 13)
                if rnd.random() < .88:
                    r.rect(x, sy - bh, x + bw - 1, sy, rnd.choice(['#b5483a', '#d9a441', '#4f8a8b', '#e3d5b8', '#6c5b9c', '#5f8f4e']))
                x += bw + 1
            r.rect(bx + 2, sy + 1, bx + 49, sy + 2, '#7a4a35')
    r.put('indoor', 23, 0, 88, 92, 1, 2); r.put('indoor', 25, 0, 152, 92, 1, 2)
    for x in (104, 120, 136): r.put('indoor', 24, 0, x, 92, 1, 2)
    r.shadow(100, 92, 56)
    r.player('down', 120, 62)
    r.row('indoor', [(0, 0), (1, 0), (2, 0)], 104, 76)
    r.rect(110, 77, 118, 81, '#f1e8d2'); r.rect(121, 78, 130, 82, '#fbf5e6'); r.d.line((125, 78, 125, 82), fill='#b9ad93')
    r.rect(136, 72, 140, 78, '#b5483a'); r.rect(135, 75, 141, 78, '#4f8a8b')
    r.put('indoor', 19, 3, 144, 64)
    r.put('indoor', 16, 0, 84, 62); r.put('indoor', 2, 3, 66, 84); r.put('indoor', 17, 0, 226, 66)
    r.glow(150, 72, 74, 50, (205, 150, 84)); r.glow(128, 26, 60, 40, (40, 62, 98))
    r.save('education', (62, 70, 104))


def teaching():
    r = Room('#7d9a86', '#b98a5e')
    r.boards('#a37750'); r.skirting('#6d5a43', '#94785a')
    r.rect(78, 8, 178, 50, '#8a5a3a'); r.rect(81, 11, 175, 47, '#28503f')
    r.d.line((81, 47, 175, 47), fill='#c99a6a'); r.rect(120, 49, 132, 50, '#f1e8d2')
    c = '#dfe9dc'  # chalk: a small graph, some working, and a sum
    nodes = [(90, 20), (103, 16), (100, 32), (114, 27), (90, 38)]
    for a, b in ((0, 1), (0, 2), (1, 3), (2, 3), (2, 4)): r.d.line(nodes[a] + nodes[b], fill='#8fb39d')
    for x, y in nodes: r.rect(x - 1, y - 1, x + 1, y + 1, c)
    for k, y in enumerate((17, 22, 27, 32)): r.d.line((140, y, 140 + (28, 20, 25, 14)[k], y), fill=c)
    r.d.rectangle((138, 36, 156, 42), outline='#f0cf77')
    for x in (22, 206):
        r.rect(x, 10, x + 27, 45, '#e8dcc4'); r.rect(x + 2, 12, x + 25, 43, '#a9d3d6'); r.d.line((x + 14, 12, x + 14, 43), fill='#e8dcc4'); r.d.line((x, 27, x + 27, 27), fill='#e8dcc4')
    r.put('indoor', 16, 0, 56, 57); r.put('indoor', 20, 17, 184, 55)
    r.shadow(118, 78, 20); r.player('down', 120, 62)
    r.row('indoor', [(0, 0), (2, 0)], 142, 64); r.rect(147, 65, 153, 68, '#f1e8d2'); r.rect(162, 60, 165, 65, '#b5483a')
    kids = [(2, 7), (3, 8), (4, 7), (2, 8), (4, 9), (3, 7), (4, 8), (1, 8), (3, 9)]
    k = 0
    for ry in (88, 114):
        for x in (40, 80, 120, 160, 200):
            r.shadow(x, ry + 15, 16)
            r.put('dungeon', *kids[k % len(kids)], x, ry - 3); k += 1
            r.put('indoor', 6, 3, x, ry + 8)
    for hx, hy in ((92, 80), (173, 80), (134, 106)):  # raised hands
        r.rect(hx, hy, hx + 1, hy + 7, '#e5b88f')
    r.beam([(24, 12), (48, 12), (120, 143), (52, 143)], (62, 56, 30))
    r.beam([(208, 12), (232, 12), (206, 143), (138, 143)], (62, 56, 30))
    r.glow(128, 56, 92, 56, (92, 78, 48))
    r.save('teaching', (142, 146, 132))


def leadership():
    r = Room('#2c1716', '#7d4a30', 84)
    r.boards('#683b26', 9)
    for x in range(0, W, 8):  # back curtain folds
        r.rect(x, 0, x + 3, 83, '#8b2a22'); r.rect(x + 4, 0, x + 7, 83, '#6d1f1a')
    for side in (0, 1):
        for i in range(5):
            x = i * 9 if not side else W - 9 - i * 9
            r.rect(x, 0, x + 8, 98 - i * 5, ('#b8392c', '#93291f')[i % 2])
    for x in range(0, W, 16):
        r.d.pieslice((x - 2, -10, x + 18, 17), 0, 180, fill='#c4422f'); r.d.arc((x - 2, -10, x + 18, 17), 0, 180, fill='#e2a94c')
    r.rect(92, 28, 164, 45, '#e9dcc0'); r.d.rectangle((92, 28, 164, 45), outline='#caa25a')
    for i, c in enumerate(('#c4322a', '#2f6f73', '#d9a441', '#4a5d8a')): r.rect(98 + i * 16, 32, 108 + i * 16, 41, c)
    r.shadow(116, 84, 24); r.player('down', 120, 64)
    r.rect(119, 77, 136, 80, '#c98d5b'); r.rect(121, 80, 134, 92, '#8a5637'); r.rect(125, 83, 130, 88, '#e2a94c')
    r.d.line((128, 77, 128, 73), fill='#222'); r.d.point((128, 73), fill='#ddd')
    crew = [(3, 8), (2, 8), (4, 9), (1, 8)]
    for (c, y), x in zip(crew, (72, 92, 150, 170)):
        r.shadow(x, 88, 16); r.put('dungeon', c, y, x, 73)
    r.put('indoor', 16, 0, 54, 74); r.put('indoor', 17, 0, 190, 74)
    r.rect(0, 103, W, 106, '#c98d5b'); r.rect(0, 107, W, H, '#1c1113')
    rnd = random.Random(9)
    for ry, n in ((112, 17), (122, 15), (133, 13)):  # audience, from behind
        for i in range(n):
            x = int((i + .5) * W / n) + rnd.randint(-2, 2); y = ry + rnd.randint(-1, 1)
            hair = rnd.choice(['#3a2620', '#54362a', '#2a2430', '#6b4630'])
            r.rect(x - 5, y + 5, x + 5, y + 16, rnd.choice(['#4a5d8a', '#7a3b3b', '#3d6b5a', '#8a6a3f', '#5a4a72']))
            r.rect(x - 3, y - 2, x + 3, y + 5, hair); r.rect(x - 4, y, x + 4, y + 3, hair)
    for x, c in ((60, (70, 40, 24)), (196, (70, 40, 24)), (128, (120, 100, 62))):
        r.beam([(x - 5, 0), (x + 5, 0), (128 + 34, 98), (128 - 34, 98)], c)
    r.glow(128, 86, 60, 20, (90, 74, 44)); r.glow(128, 104, 150, 24, (52, 34, 22))
    r.save('leadership', (104, 84, 92))


def laptop(r, x, y, c):
    r.rect(x, y, x + 9, y + 6, '#20242e'); r.rect(x + 1, y + 1, x + 8, y + 5, c); r.rect(x - 1, y + 7, x + 10, y + 8, '#8d93a3')


def competitions():
    r = Room('#4a3a5e', '#4b4157')
    for y in range(0, 64, 8):
        r.d.line((0, y, W, y), fill='#423454')
        for x in range((y // 8 % 2) * 8, W, 16): r.d.line((x, y, x, y + 8), fill='#423454')
    for y in range(70, H, 12):
        for x in range(0, W, 12):
            if (x // 12 + y // 12) % 2: r.rect(x, y, x + 11, y + 11, '#443a50')
    r.skirting('#2f2740', '#6d5a86')
    window(r, 26, 10, 50, 36, '#1c2140', '#8d7aa6', 2); window(r, 180, 10, 50, 36, '#1c2140', '#8d7aa6', 8)
    r.rect(98, 6, 158, 27, '#15131c'); r.d.rectangle((98, 6, 158, 27), outline='#8d7aa6')  # 48 hour clock at zero
    seg = {'0': '1110111', ':': ''}
    def digit(x, ch):
        if ch == ':': r.rect(x + 1, 13, x + 2, 14, '#ff6a4a'); r.rect(x + 1, 19, x + 2, 20, '#ff6a4a'); return 5
        for on, b in zip(seg[ch], ((0, 0, 6, 1), (0, 0, 1, 6), (5, 0, 6, 6), (0, 6, 6, 7), (0, 6, 1, 12), (5, 6, 6, 12), (0, 11, 6, 12))):
            if on == '1': r.rect(x + b[0], 10 + b[1], x + b[2], 10 + b[3], '#ff6a4a')
        return 9
    x = 103
    for ch in '00:00': x += digit(x, ch)
    for i, c in enumerate(('#e2a94c', '#c4322a', '#4f8a8b', '#e9dcc0') * 7):  # bunting
        bx = 4 + i * 9; by = 2 + abs((i % 9) - 4) * -1 + 4
        r.d.polygon([(bx, by), (bx + 6, by), (bx + 3, by + 6)], fill=c)
    # the winner's podium, centre
    r.shadow(98, 103, 60)
    r.rect(118, 80, 137, 102, '#e2a94c'); r.rect(98, 88, 117, 102, '#b9c0cc'); r.rect(138, 92, 157, 102, '#b9744a')
    r.rect(118, 80, 137, 82, '#f7d58a'); r.rect(98, 88, 117, 90, '#dfe5ee'); r.rect(138, 92, 157, 94, '#d99a6d')
    r.rect(127, 87, 128, 96, '#7a4f1c'); r.d.point((126, 88), fill='#7a4f1c')
    r.player('down', 120, 65)
    r.put('dungeon', 2, 8, 100, 73); r.put('dungeon', 4, 7, 140, 77)
    # held well clear of his hair
    r.rect(125, 43, 131, 48, '#f7d058'); r.rect(123, 44, 133, 45, '#f7d058'); r.rect(127, 49, 129, 51, '#d59a2c'); r.rect(125, 52, 131, 54, '#d59a2c')
    r.rect(120, 53, 121, 72, '#e5b88f'); r.rect(135, 53, 136, 72, '#e5b88f'); r.rect(121, 52, 124, 53, '#e5b88f'); r.rect(132, 52, 135, 53, '#e5b88f')
    for tx, people in ((22, ((3, 8), (4, 9))), (176, ((1, 8), (4, 8)))):
        for i, p in enumerate(people): r.put('dungeon', *p, tx + 4 + i * 24, 74)
        r.shadow(tx, 99, 56); r.row('indoor', [(0, 0), (1, 0), (1, 0), (2, 0)], tx - 4, 84)
        laptop(r, tx + 5, 80, '#7fe0d0'); laptop(r, tx + 30, 80, '#8fb6ff')
        r.rect(tx + 20, 84, tx + 23, 88, '#e9dcc0'); r.rect(tx + 47, 85, tx + 50, 89, '#c4322a')
    rnd = random.Random(5)
    for _ in range(80):  # confetti
        x, y = rnd.randint(60, 196), rnd.randint(30, 118)
        tall, tone = rnd.randint(0, 1), rnd.choice(['#f7d058', '#ff6a4a', '#7fe0d0', '#e9dcc0', '#8fb6ff'])
        if not (114 < x < 142 and 38 < y < 84): r.rect(x, y, x + 1, y + tall, tone)  # keep his face and the cup clear
    r.beam([(118, 28), (138, 28), (172, 110), (84, 110)], (92, 74, 34))
    r.glow(128, 78, 66, 48, (110, 84, 44)); r.glow(48, 84, 44, 26, (36, 92, 92)); r.glow(204, 84, 44, 26, (36, 74, 112))
    r.save('competitions', (106, 92, 124))


def projects():
    r = Room('#30405c', '#3b4358')
    for x in range(0, W, 16): r.d.line((x, 0, x, 63), fill='#374966')
    for y in range(0, 64, 16): r.d.line((0, y, W, y), fill='#374966')
    r.boards('#333a4d', 14); r.skirting('#232c40', '#55688c')
    def screen(x, y, w, h, bg):
        r.rect(x - 2, y - 2, x + w + 1, y + h + 1, '#141821'); r.rect(x, y, x + w - 1, y + h - 1, bg)
    # centre monitor: a little platform level of blocks, original
    screen(100, 14, 56, 34, '#6fb7d6')
    r.rect(100, 42, 155, 47, '#8a5637'); r.rect(100, 41, 155, 42, '#69a84f')
    for bx, by in ((112, 31), (118, 31), (124, 31), (142, 26), (148, 26)): r.rect(bx, by, bx + 4, by + 4, '#d98b45'); r.d.point((bx + 2, by + 2), fill='#7a4422')
    r.rect(130, 34, 133, 40, '#f1e8d2'); r.rect(130, 36, 133, 38, '#c4322a'); r.rect(104, 17, 113, 20, '#f1f6f8'); r.rect(136, 19, 146, 21, '#f1f6f8')
    # left: code; right: a graph over a map
    screen(34, 18, 50, 32, '#10151d')
    rnd = random.Random(3)
    for y in range(21, 48, 3):
        x = 37 + rnd.choice((0, 3, 6))
        for _ in range(rnd.randint(1, 3)):
            w = rnd.randint(4, 11)
            if x + w < 81: r.d.line((x, y, x + w, y), fill=rnd.choice(['#7fe0d0', '#f0cf77', '#ff8f6a', '#9fb3d6'])); x += w + 2
    screen(172, 18, 50, 32, '#17252e')
    pts = [(178, 44), (186, 26), (198, 34), (194, 45), (212, 24), (216, 42)]
    for a, b in ((0, 1), (1, 2), (2, 3), (0, 3), (2, 4), (4, 5), (3, 5)): r.d.line(pts[a] + pts[b], fill='#41606e')
    r.d.line([pts[0], pts[1], pts[2], pts[4]], fill='#ffb84a')
    for x, y in pts: r.rect(x - 1, y - 1, x + 1, y + 1, '#7fe0d0')
    r.shadow(118, 78, 20); r.player('up', 120, 62)
    # the model city on the workbench, front and centre
    r.rect(52, 84, 203, 88, '#c98d5b'); r.rect(52, 89, 203, 98, '#8a5637')
    for x in (56, 196): r.rect(x, 99, x + 4, 112, '#6d4229')
    r.rect(58, 80, 197, 84, '#4f7d57'); r.d.line((58, 82, 197, 82), fill='#d9d2bd')
    x = 62; rnd = random.Random(12)
    while x < 190:
        w, h = rnd.randint(7, 12), rnd.randint(6, 18)
        if 112 < x + w and x < 144: h = min(h, 7)
        c = rnd.choice([('#d98b45', '#a7612c'), ('#e3d5b8', '#a99b80'), ('#6ca3a5', '#457375'), ('#c25a45', '#8d3a2c')])
        r.rect(x, 80 - h, x + w, 81, c[0]); r.rect(x + w - 2, 80 - h, x + w, 81, c[1])
        for wy in range(82 - h, 79, 3):
            for wx in range(x + 1, x + w - 3, 3): r.d.point((wx, wy), fill='#ffe9a8' if rnd.random() < .6 else '#3a3340')
        x += w + rnd.randint(2, 4)
    r.put('indoor', 21, 17, 18, 56); r.put('indoor', 16, 0, 226, 58); r.put('indoor', 0, 13, 216, 74); r.put('dungeon', 3, 6, 20, 78)
    for x, c in ((59, (30, 82, 84)), (128, (66, 98, 108)), (197, (44, 80, 88))): r.glow(x, 34, 52, 46, c)
    r.glow(128, 80, 96, 34, (96, 70, 36))
    r.save('projects', (98, 104, 132))


for make in (education, teaching, leadership, competitions, projects):
    make()
