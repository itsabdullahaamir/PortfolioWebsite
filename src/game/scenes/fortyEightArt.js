import { DISPLAY, rgba } from '../draw.js';
import { mix } from '../palette.js';

/**
 * Pixel art for FORTY-EIGHT HOURS. Everything sits on a 4px grid, except that
 * moving things are placed on whole pixels: snapping a slow parallax layer to
 * 4px makes it stutter. Building edges are exact because collisions use them.
 */
const P = 4;
const px = (v) => Math.round(v / P) * P;
const BUILDING_W = 96;

/**
 * Deterministic hash for coordinate-based selection.
 */
function hash(x, y = 0, z = 0) {
  let h = (x | 0) ^ (y | 0) ^ (z | 0);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

let playerSprite = null;
if (typeof Image !== 'undefined') {
  playerSprite = new Image();
  playerSprite.src = `${import.meta.env?.BASE_URL ?? '/'}sprites/player.png`;
}

const SKY_BANDS = 9;

/** Flat bands from night ink down to the horizon, dithered where they meet. */
export function drawSky(g, ctx, groundY, dawn) {
  const { W, H, palette } = ctx;
  g.fillStyle = palette.ink;
  g.fillRect(0, 0, W, H);

  const horizon = mix(palette.dusk, palette.paper, dawn * 0.6);
  const bandH = px(groundY / SKY_BANDS);
  for (let i = 1; i < SKY_BANDS; i += 1) {
    const t = i / (SKY_BANDS - 1);
    g.fillStyle = mix(palette.ink, horizon, t * (0.85 + 0.15 * dawn));
    const y = i * bandH;
    g.fillRect(0, y, W, groundY - y);
    for (let x = 0; x < W; x += P * 2) {
      g.fillRect(x, y - P, P, P);
      if (x % (P * 4) === 0) g.fillRect(x + P, y - P * 2, P, P);
    }
  }

  const fade = Math.max(0, 1 - dawn * 1.5);
  if (fade > 0) {
    const x = px(W * 0.72);
    const y = px(H * 0.15 + dawn * H * 0.4);
    g.fillStyle = rgba(palette.bone, fade * 0.85);
    g.fillRect(x + 8, y, 32, 48);
    g.fillRect(x, y + 8, 8, 32);
    g.fillRect(x + 40, y + 8, 8, 32);
    g.fillStyle = rgba(palette.dusk, fade * 0.35);
    g.fillRect(x + 12, y + 12, 8, 8);
    g.fillRect(x + 28, y + 24, 12, 8);
    g.fillRect(x + 16, y + 32, 4, 4);
  }
}

/**
 * drawStars(g, palette, stars, dawn): stars are {x, y, r, a},
 * drawn as 2 or 4px squares fading with dawn.
 */
export function drawStars(g, palette, stars, dawn) {
  const fade = Math.max(0, 1 - dawn * 2);
  if (fade <= 0) return;
  stars.forEach(s => {
    const size = s.r > 1.2 ? 4 : 2;
    g.fillStyle = rgba(palette.bone, s.a * fade);
    g.fillRect(px(s.x), px(s.y), size, size);
  });
}

/** One parallax row of buildings, a few windows still lit. */
export function drawBand(g, band, factor, worldX, groundY, color, palette, W) {
  const offset = -((worldX * factor) % band.span);
  for (let base = offset - band.span; base < W + band.span; base += band.span) {
    for (let i = 0; i < band.items.length; i += 1) {
      const b = band.items[i];
      const x = Math.round(base + b.x);
      const w = px(b.w);
      const h = px(b.h);
      if (x + w < -40 || x > W + 40) continue;
      const y = groundY - h;
      g.fillStyle = color;
      g.fillRect(x, y, w, h);
      if (i % 2 === 0 && w > 32) g.fillRect(x + 8, y - 8, w - 24, 8);
      if (b.antenna) g.fillRect(x + px(w * 0.5), y - px(b.antenna) - 8, P, px(b.antenna) + 8);
      g.fillStyle = rgba(palette.bone, 0.28);
      for (let row = 0; row < 5; row += 1) {
        for (let wx = 8; wx < w - 8; wx += 12) {
          if (row * 16 + 16 < h && hash(i * 31 + wx, row * 57) % 5 === 0) g.fillRect(x + wx, y + 12 + row * 16, P, P);
        }
      }
    }
  }
}

function drawBuilding(g, palette, x, y, h, win, wall, dawn) {
  const w = BUILDING_W;
  g.fillStyle = wall;
  g.fillRect(x, y, w, h);
  // Staggered brick flecks and a lit left edge.
  g.fillStyle = rgba(palette.bone, 0.05);
  for (let by = 12; by < h - 4; by += 16) {
    for (let bx = by % 32 === 12 ? 16 : 28; bx < w - 8; bx += 24) g.fillRect(x + bx, y + by, 8, P);
  }
  g.fillRect(x, y, 8, h);
  g.fillStyle = rgba(palette.ink, 0.35);
  g.fillRect(x + w - 8, y, 8, h);

  if (!win) return;
  const cw = w / win.cols;
  const ch = h / win.rows;
  if (cw < 16 || ch < 20) return;
  for (let r = 0; r < win.rows; r += 1) {
    for (let c = 0; c < win.cols; c += 1) {
      const wx = x + px(c * cw + (cw - 8) / 2);
      const wy = y + px(r * ch + (ch - 12) / 2);
      if (wy < y + 12 || wy + 16 > y + h - 12) continue;
      const lit = win.lit[r * win.cols + c];
      g.fillStyle = lit ? mix(palette.paper, wall, 0.15 + dawn * 0.45) : rgba(palette.ink, 0.55);
      g.fillRect(wx, wy, 8, 12);
      g.fillStyle = rgba(palette.ink, 0.6);
      g.fillRect(wx - 2, wy + 12, 12, P);
    }
  }
}

export function drawObstacle(g, ctx, o, sx, dawn) {
  const { palette } = ctx;
  const x = Math.round(sx);
  const tone = hash(Math.round(o.x)) % 3;
  const wall = tone === 0 ? palette.shadow
    : mix(palette.shadow, tone === 1 ? palette.ink : palette.dusk, tone === 1 ? 0.4 : 0.6);

  drawBuilding(g, palette, x, o.gapBottom, o.bottomH, o.bottomWin, wall, dawn);
  g.fillStyle = mix(palette.paper, wall, 0.35);
  g.fillRect(x, o.gapBottom, BUILDING_W, P);

  if (o.topH > 0) {
    drawBuilding(g, palette, x, 0, o.topH, o.topWin, wall, dawn);
    g.fillStyle = mix(palette.paper, wall, 0.35);
    g.fillRect(x, o.topH - P, BUILDING_W, P);
  }

  if (o.mastH > 0) {
    const mx = x + Math.round(o.mastX);
    const my = o.gapBottom - o.mastH;
    g.fillStyle = mix(palette.paper, palette.shadow, 0.5);
    g.fillRect(mx + P, my, P, o.mastH);
    for (let y = my + 8; y < o.gapBottom - 4; y += 16) g.fillRect(mx, y, 12, P);
    g.fillStyle = palette.bone;
    g.fillRect(mx + P, my, P, P);
  }
}

/**
 * drawCoffee(g, ctx, x, y)
 */
export function drawCoffee(g, ctx, x, y) {
  const { palette, time, reducedMotion } = ctx;
  const cx = Math.round(x);
  const cy = Math.round(y);
  
  // Cup: 24x28
  g.fillStyle = palette.bone;
  g.fillRect(cx - 10, cy - 8, 20, 24); // Body
  g.fillStyle = palette.shadow;
  g.fillRect(cx - 12, cy - 12, 24, 6); // Lid
  g.fillStyle = palette.ink;
  g.fillRect(cx - 8, cy + 2, 16, 8); // Sleeve

  // Steam
  if (!reducedMotion) {
    const frame = Math.floor(time * 4) % 2;
    g.fillStyle = rgba(palette.bone, 0.6);
    if (frame === 0) {
      g.fillRect(cx - 4, cy - 20, 4, 4);
      g.fillRect(cx + 2, cy - 24, 4, 4);
    } else {
      g.fillRect(cx - 2, cy - 24, 4, 4);
      g.fillRect(cx + 4, cy - 20, 4, 4);
    }
  }
}

// o outline, b body, s shell, e eye. Faces left, toward the player.
const BUG = [
  'o.o.......',
  '.o.ooooo..',
  '.oosssbso.',
  'oeobssbsso',
  'obobssbsso',
  '.oosssbso.',
  '..ooooooo.',
  '..o..o..o.',
];

/** Pixel beetle centred on x, y, with a bone outline so it reads on dark walls. */
export function drawBug(g, ctx, x, y) {
  const { palette } = ctx;
  const flap = !ctx.reducedMotion && Math.floor(ctx.time * 12) % 2;
  const tones = { o: palette.bone, b: palette.ink, s: palette.shadow, e: palette.paper };
  const left = Math.round(x) - 20;
  const top = Math.round(y) - 16;
  g.fillStyle = rgba(palette.paper, 0.6);
  g.fillRect(left + 20, top + (flap ? -8 : -4), 16, flap ? 12 : 8);
  for (let r = 0; r < BUG.length; r += 1) {
    for (let c = 0; c < BUG[r].length; c += 1) {
      const tone = tones[BUG[r][c]];
      if (!tone) continue;
      g.fillStyle = tone;
      g.fillRect(left + c * P, top + r * P, P, P);
    }
  }
}

/**
 * drawTowers(g, ctx, t)
 */
export function drawTowers(g, ctx, t) {
  const { palette, time, reducedMotion } = ctx;
  
  const drawT = (cx, cy, cw, label, color) => {
    const tx = Math.round(cx - cw / 2);
    const ty = px(cy);
    const tw = px(cw);
    const th = px(t.groundY - cy);
    
    g.fillStyle = palette.ink;
    g.fillRect(tx, ty, tw, th);
    g.fillStyle = rgba(palette.shadow, 0.3);
    g.fillRect(tx, ty, px(tw * 0.3), th);
    g.fillStyle = palette.bone;
    g.fillRect(tx - 8, ty, tw + 16, P);

    // Label 3x5 block font, 8px cells, 40px below roof
    const lx = Math.round(cx);
    const ly = px(cy + 40);
    const drawChar = (char, ox) => {
      const glyphs = {
        '1': [1,0, 0,1, 1,1, 1,2, 1,3, 0,4, 1,4, 2,4],
        '2': [0,0, 1,0, 2,0, 2,1, 0,2, 1,2, 2,2, 0,3, 0,4, 1,4, 2,4],
        'S': [0,0, 1,0, 2,0, 0,1, 0,2, 1,2, 2,2, 2,3, 2,4, 1,4, 0,4],
        'T': [0,0, 1,0, 2,0, 1,1, 1,2, 1,3, 1,4],
        'N': [0,0, 3,0, 0,1, 1,1, 3,1, 0,2, 2,2, 3,2, 0,3, 3,3, 0,4, 3,4],
        'D': [0,0, 1,0, 0,1, 2,1, 0,2, 2,2, 0,3, 2,3, 0,4, 1,4]
      };
      const pts = glyphs[char] || [];
      g.fillStyle = color;
      for (let i = 0; i < pts.length; i += 2) {
        g.fillRect(ox + pts[i] * 8, ly + pts[i + 1] * 8, 8, 8);
      }
    };

    if (label === '1ST') {
      drawChar('1', lx - 44);
      drawChar('S', lx - 12);
      drawChar('T', lx + 20);
    } else {
      drawChar('2', lx - 48);
      drawChar('N', lx - 16);
      drawChar('D', lx + 24);
    }
  };

  drawT(t.secondCx, t.secondY, t.secondW, '2ND', palette.bone);
  drawT(t.firstCx, t.firstY, t.firstW, '1ST', palette.signal);

  // Flag on first tower
  const fx = Math.round(t.firstCx);
  const fy = px(t.firstY - 44);
  g.fillStyle = palette.bone;
  g.fillRect(fx, fy, 4, 44);
  const frame = reducedMotion ? 0 : Math.floor(time * 6) % 2;
  g.fillStyle = palette.signal;
  if (frame === 0) {
    g.fillRect(fx + 4, fy, 24, 16);
  } else {
    g.fillRect(fx + 4, fy - 4, 24, 16);
  }

  // Finale path
  if (t.finale) {
    const x1 = px(t.secondCx + t.secondW / 2);
    const y1 = px(t.secondY);
    const x2 = px(t.firstCx - t.firstW / 2);
    const y2 = px(t.firstY);
    g.fillStyle = palette.bone;
    const steps = 5;
    for (let i = 0; i <= steps; i++) {
      const tx = px(x1 + (x2 - x1) * (i / steps));
      const ty = px(y1 + (y2 - y1) * (i / steps));
      g.fillRect(tx - 4, ty - 4, 8, 8);
    }
  }
}

/**
 * drawTrail(g, palette, xs, ys, head, fill, size)
 */
export function drawTrail(g, palette, xs, ys, head, fill, size) {
  for (let i = 0; i < fill; i++) {
    const idx = (head - 1 - i + size * 2) % size;
    const age = i / size;
    const s = px(8 * (1 - age * 0.5));
    if (s < 4) continue;
    g.fillStyle = rgba(palette.bone, 0.3 * (1 - age));
    g.fillRect(px(xs[idx] - i * 1.6 - s / 2), px(ys[idx] - s / 2), s, s);
  }
}

/**
 * drawPlayer(g, ctx, x, y, velocity)
 */
export function drawPlayer(g, ctx, x, y, velocity) {
  const { palette, reducedMotion } = ctx;
  const time = reducedMotion ? 0 : ctx.time;
  const px_x = Math.round(x);
  const px_y = Math.round(y);

  // Jetpack behind
  g.fillStyle = palette.shadow;
  g.fillRect(px_x - 16, px_y - 8, 8, 16);
  if (velocity < 0) {
    const frame = Math.floor(time * 10) % 2;
    g.fillStyle = frame === 0 ? palette.bone : palette.paper;
    g.fillRect(px_x - 16, px_y + 8, 8, 12);
  }

  if (playerSprite?.naturalWidth) {
    g.imageSmoothingEnabled = false;
    const row = 3; // Right
    const col = velocity < 0 ? (Math.floor(time * 8) % 2 === 0 ? 1 : 2) : 0;
    g.drawImage(playerSprite, col * 16, row * 16, 16, 16, px_x - 20, px_y - 20, 40, 40);
  } else {
    // Simple blocky figure
    g.fillStyle = palette.ink;
    g.fillRect(px_x - 12, px_y - 20, 24, 40);
    g.fillStyle = palette.bone;
    g.fillRect(px_x + 4, px_y - 16, 4, 4); // Eye
  }
}

/** Slow pixel clouds, brighter toward morning. */
export function drawClouds(g, ctx, worldX, dawn) {
  const drift = ctx.reducedMotion ? 0 : worldX * 0.07 + ctx.time * 4;
  g.fillStyle = rgba(ctx.palette.paper, 0.07 + dawn * 0.13);
  for (let i = 0; i < 7; i += 1) {
    const h = hash(i * 97, 11);
    const x = Math.round(((((i * 210 + (h % 90) - drift) % 1470) + 1470) % 1470) - 220);
    const y = px(44 + (h % 150));
    const w = 96 + (h % 5) * 20;
    g.fillRect(x, y, w, 12);
    g.fillRect(x + 20, y - 8, w - 52, 8);
    g.fillRect(x + 12, y + 12, w - 40, 4);
  }
}

const SIGNS = ['SHIP IT', 'NO WIFI', 'SLEEP?', 'CTRL + S', 'GIT PUSH', '24/7 CHAI'];

/** Neon signs on posts between the far rooftops. They flicker now and then. */
export function drawSigns(g, ctx, worldX, groundY) {
  const { W, palette } = ctx;
  const offset = ctx.reducedMotion ? 0 : worldX * 0.55;
  const gap = 620;
  for (let i = Math.floor(offset / gap); i * gap - offset < W + 200; i += 1) {
    const x = Math.round(i * gap - offset + 260);
    if (x < -200) continue;
    const n = ((i % SIGNS.length) + SIGNS.length) % SIGNS.length;
    const y = px(groundY - 170 - (hash(i, 5) % 90));
    const on = ctx.reducedMotion || Math.floor(ctx.time * 9 + i * 13) % 37 > 1;
    g.fillStyle = mix(palette.ink, palette.shadow, 0.5);
    g.fillRect(x + 16, y + 40, 6, groundY - y - 40);
    g.fillRect(x + 118, y + 40, 6, groundY - y - 40);
    g.fillStyle = palette.ink;
    g.fillRect(x, y, 140, 40);
    g.fillStyle = rgba(palette.paper, on ? 0.6 : 0.15);
    g.fillRect(x, y, 140, 3);
    g.fillRect(x, y + 37, 140, 3);
    g.fillRect(x, y, 3, 40);
    g.fillRect(x + 137, y, 3, 40);
    g.font = `18px ${DISPLAY}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = rgba(palette.bone, on ? 0.8 : 0.2);
    g.fillText(SIGNS[n], x + 70, y + 21);
  }
}

/** Street life along the bottom: lamps, trees, stalls and passing cars. */
export function drawStreet(g, ctx, worldX, groundY, dawn) {
  const { W, palette, reducedMotion } = ctx;
  const gap = 150;
  const start = Math.floor(worldX / gap) - 2;
  for (let i = start; (i - start) * gap < W + gap * 4; i += 1) {
    const x = Math.round(i * gap - worldX + 210);
    const kind = hash(i, 3) % 4;
    if (kind < 2) {
      g.fillStyle = mix(palette.shadow, palette.paper, 0.25);
      g.fillRect(x, groundY - 60, 4, 60);
      g.fillRect(x, groundY - 60, 20, 4);
      g.fillStyle = palette.bone;
      g.fillRect(x + 12, groundY - 56, 12, 4);
      g.fillStyle = rgba(palette.bone, 0.09 * (1 - dawn * 0.7));
      for (let s = 0; s < 4; s += 1) g.fillRect(x + 8 - s * 6, groundY - 52 + s * 13, 20 + s * 12, 13);
    } else if (kind === 2) {
      g.fillStyle = palette.shadow;
      g.fillRect(x + 12, groundY - 20, 8, 20);
      g.fillStyle = mix(palette.dusk, palette.paper, 0.18 + dawn * 0.14);
      g.fillRect(x, groundY - 44, 32, 24);
      g.fillRect(x + 6, groundY - 52, 20, 8);
    } else {
      // A tea stall with a striped awning and someone waiting.
      for (let s = 0; s < 6; s += 1) {
        g.fillStyle = s % 2 ? palette.paper : palette.shadow;
        g.fillRect(x + s * 10, groundY - 44, 10, 10);
      }
      g.fillStyle = rgba(palette.bone, 0.55);
      g.fillRect(x + 4, groundY - 34, 52, 14);
      g.fillStyle = mix(palette.shadow, palette.paper, 0.2);
      g.fillRect(x + 2, groundY - 20, 56, 20);
      g.fillStyle = palette.ink;
      g.fillRect(x + 24, groundY - 32, 8, 12);
      g.fillStyle = mix(palette.paper, palette.shadow, 0.4);
      g.fillRect(x + 68, groundY - 28, 8, 8);
      g.fillStyle = palette.dusk;
      g.fillRect(x + 66, groundY - 20, 12, 20);
    }
  }
  if (reducedMotion) return;
  for (let i = 0; i < 3; i += 1) {
    const span = W + 500;
    const x = Math.round((((i * 480 - worldX * 1.25 - ctx.time * (40 + i * 22)) % span) + span) % span) - 200;
    g.fillStyle = mix(palette.dusk, palette.paper, 0.12 + i * 0.12);
    g.fillRect(x, groundY - 16, 60, 12);
    g.fillRect(x + 14, groundY - 26, 32, 10);
    g.fillStyle = rgba(palette.bone, 0.5);
    g.fillRect(x + 18, groundY - 23, 10, 7);
    g.fillRect(x + 32, groundY - 23, 10, 7);
    g.fillStyle = palette.ink;
    g.fillRect(x + 8, groundY - 6, 10, 6);
    g.fillRect(x + 42, groundY - 6, 10, 6);
    g.fillStyle = palette.bone;
    g.fillRect(x - 3, groundY - 14, 4, 4);
    g.fillStyle = rgba(palette.bone, 0.12);
    g.fillRect(x - 43, groundY - 14, 40, 8);
  }
}

/** Collectible commits, joined like a git history. */
export function drawCommits(g, ctx, commits, left) {
  const { W, palette } = ctx;
  for (let i = 0; i < commits.length; i += 1) {
    const c = commits[i];
    const x = Math.round(c.x - left);
    if (x < -90) continue;
    if (x > W + 90) break;
    const y = Math.round(c.y);
    const before = commits[i - 1];
    if (c.linked && !c.collected && before && !before.collected) {
      g.fillStyle = rgba(palette.paper, 0.35);
      const dx = c.x - before.x;
      for (let s = 12; s < dx - 8; s += 8) {
        g.fillRect(Math.round(x - dx + s), Math.round(before.y + (c.y - before.y) * (s / dx)) - 1, 4, 3);
      }
    }
    if (c.collected) continue;
    g.fillStyle = palette.bone;
    g.fillRect(x - 4, y - 8, 8, 16);
    g.fillRect(x - 8, y - 4, 16, 8);
    g.fillStyle = palette.ink;
    g.fillRect(x - 4, y - 4, 8, 8);
    g.fillStyle = palette.paper;
    g.fillRect(x - 2, y - 2, 4, 4);
  }
}
