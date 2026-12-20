import { BODY, DISPLAY, clamp, grain, rgba, smooth, text } from '../draw.js';
import { drawSprite, loadSheets } from '../sprites.js';
import { alpha, mix } from '../palette.js';
import { drawIso, loadIsoAtlas, prepareIsoTint } from '../iso.js';

/**
 * RUN IT -- a tiny Scratch-like script running through a Kenney isometric city.
 * REPEAT is a convenience block: its two child instructions count individually
 * for scoring, while par stays the shortest STEP/HOP-only route.
 */

const STEP = 0;
const HOP = 1;
const REPEAT = 2;
const SPAN = [1, 2];

const ROAD = 'cityTiles_087.png';
const ROAD_ALT = 'cityTiles_079.png';
const GAP_TILE = 'cityTiles_001.png';
const WALL_TILE = 'cityTiles_025.png';
const GOAL_TILE = 'cityTiles_043.png';
const SCENERY_TILES = [
  'cityTiles_036.png',
  'cityTiles_044.png',
  'cityTiles_067.png',
  'cityTiles_074.png',
  'cityTiles_080.png',
  'cityTiles_093.png',
];

const ISO_SCALE = 0.62;
const ISO_X = 66 * ISO_SCALE;
const ISO_Y = 33 * ISO_SCALE;
const COURSE_X = 220;
const COURSE_Y = 238;
const RUNNER_X = COURSE_X + 66 * ISO_SCALE;
const SCRIPT_X = [278, 548];
const SCRIPT_Y = 344;
const SCRIPT_ROWS = 6;
const SCRIPT_STEP = 32;
const SCRIPT_W = 190;
const PALETTE_X = 44;
const PALETTE_Y = 348;
const PALETTE_W = 184;
const PALETTE_H = 32;
const HAT_X = SCRIPT_X[0];
const HAT_Y = 310;
const HAT_W = SCRIPT_W;
const HAT_H = 26;
const RUN_X = 822;
const RUN_Y = 306;
const RUN_W = 92;
const RUN_H = 43;
const SPEEDS = [
  { id: '1x', label: '1x', key: '4' },
  { id: '2x', label: '2x', key: '5' },
  { id: 'step', label: 'STEP', key: 'S / TAB' },
];
const SPEED_X = 580;
const SPEED_Y = 306;
const SPEED_W = 70;
const SPEED_GAP = 7;
const SPEED_H = 34;

const RUN_BUDGET = 16;
const SESSION_SECONDS = 80;
const STEP_TIME = 0.44;
const HOP_TIME = 0.44;
const FAIL_TIME = 0.6;
const FAIL_HOLD = 0.35;
const CLEAR_HOLD = 1.05;
const SQUASH_TIME = 0.16;
const MAX_CELLS = 11;
const MAX_PROGRAM = 11;
const STATUS_BOX = { x: 350, y: 267, w: 360, h: 26 };

function makeBlock(type) {
  return type === REPEAT ? { type, child: STEP } : { type };
}

function shortestProgram(level) {
  const queue = [{ pos: 0, ops: [] }];
  const seen = new Set([0]);
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    if (current.pos === level.length) return current.ops;
    for (const op of [STEP, HOP]) {
      const next = current.pos + SPAN[op];
      if (next > level.length || level.cells[next] !== 0 || seen.has(next)) continue;
      seen.add(next);
      queue.push({ pos: next, ops: [...current.ops, op] });
    }
  }
  return null;
}

function buildLevel(number) {
  const length = Math.min(4 + number, MAX_CELLS);
  const cells = new Array(length + 1).fill(0);
  if (number === 1) return { cells, length };

  const obstacleCount = Math.min(number - 1, 4);
  let seed = (0x4d595df4 ^ (number * 0x9e3779b9)) >>> 0;
  for (let attempt = 0; attempt < 96; attempt += 1) {
    const random = () => {
      seed ^= seed << 13;
      seed >>>= 0;
      seed ^= seed >> 17;
      seed >>>= 0;
      seed ^= seed << 5;
      seed >>>= 0;
      return seed / 4294967296;
    };
    const candidate = new Array(length + 1).fill(0);
    const positions = [];
    while (positions.length < obstacleCount) {
      const pos = 2 + Math.floor(random() * Math.max(1, length - 2));
      if (pos >= length || positions.includes(pos)) continue;
      if (positions.some((other) => Math.abs(other - pos) < 2)) continue;
      positions.push(pos);
      candidate[pos] = random() < 0.5 ? 1 : 2;
    }
    const level = { cells: candidate, length };
    if (shortestProgram(level)) return level;
  }
  return { cells, length };
}

function blockLayout(program) {
  return program.map((block, index) => {
    const column = Math.floor(index / SCRIPT_ROWS);
    const row = index % SCRIPT_ROWS;
    return {
      index,
      block,
      x: SCRIPT_X[Math.min(column, SCRIPT_X.length - 1)],
      y: SCRIPT_Y + row * SCRIPT_STEP,
      w: SCRIPT_W,
      h: block.type === REPEAT ? 31 : 25,
    };
  });
}

function makeCityTiles(level) {
  const tiles = [];
  for (let i = -3; i <= level.length + 3; i += 1) {
    for (const lane of [-2, -1, 1, 2]) {
      const seed = Math.abs((i + 11) * 31 + lane * 17);
      if ((seed % 5) === 0 && Math.abs(lane) === 1) continue;
      tiles.push({
        i,
        lane,
        seed,
        name: SCENERY_TILES[seed % SCENERY_TILES.length],
        scenery: true,
        z: i + lane,
      });
    }
  }
  for (let i = 0; i <= level.length; i += 1) {
    tiles.push({ i, lane: 0, scenery: false, z: i });
  }
  return tiles.sort((a, b) => b.z - a.z || a.lane - b.lane);
}

function hitRect(x, y, rect) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

function makeTextureCanvases(palette) {
  if (typeof document === 'undefined') return {};
  const createTile = (size, paint) => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const g = canvas.getContext('2d');
    if (!g) return null;
    paint(g, size);
    return canvas;
  };
  const hud = createTile(64, (g) => {
    for (let i = 0; i < 144; i += 1) {
      const x = (i * 17 + 3) % 64;
      const y = (i * 29 + 11) % 64;
      g.fillStyle = alpha(i % 3 ? palette.bone : palette.dusk, i % 3 ? 0.19 : 0.24);
      g.fillRect(x, y, 1, 1);
    }
  });
  const paper = createTile(48, (g) => {
    g.strokeStyle = alpha(palette.ink, 0.11);
    g.lineWidth = 1;
    for (let y = 5; y < 48; y += 9) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(48, y + 1);
      g.stroke();
    }
    for (let i = 0; i < 20; i += 1) {
      g.fillStyle = alpha(palette.bone, 0.32);
      g.fillRect((i * 19 + 5) % 48, (i * 13 + 7) % 48, 1, 1);
    }
  });
  const vignette = document.createElement('canvas');
  vignette.width = 960;
  vignette.height = 540;
  const vg = vignette.getContext('2d');
  if (vg) {
    const gradient = vg.createRadialGradient(480, 252, 92, 480, 270, 570);
    gradient.addColorStop(0, alpha(palette.ink, 0));
    gradient.addColorStop(1, alpha(palette.ink, 0.48));
    vg.fillStyle = gradient;
    vg.fillRect(0, 0, 960, 540);
  }
  return { hud, paper, vignette };
}

function preparePatterns(g, colors) {
  if (!colors.hudPattern && colors.textureCanvases.hud && g.createPattern) {
    colors.hudPattern = g.createPattern(colors.textureCanvases.hud, 'repeat');
  }
  if (!colors.paperPattern && colors.textureCanvases.paper && g.createPattern) {
    colors.paperPattern = g.createPattern(colors.textureCanvases.paper, 'repeat');
  }
}

function drawTexturedPanel(g, x, y, w, h, fill, edge, pattern) {
  g.fillStyle = fill;
  g.fillRect(x, y, w, h);
  if (pattern) {
    g.save();
    g.globalAlpha = 0.13;
    g.fillStyle = pattern;
    g.fillRect(x, y, w, h);
    g.restore();
  }
  g.strokeStyle = edge;
  g.lineWidth = 1;
  g.strokeRect(x, y, w, h);
}

function drawIsoFallback(g, x, y, palette, kind = 'road', scale = ISO_SCALE) {
  const top = kind === 'water'
    ? mix(palette.dusk, palette.bone, 0.28)
    : kind === 'wall'
      ? mix(palette.shadow, palette.paper, 0.42)
      : mix(palette.dusk, palette.shadow, 0.6);
  const side = mix(top, palette.ink, 0.42);
  g.beginPath();
  g.moveTo(x + 66 * scale, y + 34 * scale);
  g.lineTo(x + 132 * scale, y + 67 * scale);
  g.lineTo(x + 66 * scale, y + 101 * scale);
  g.lineTo(x, y + 67 * scale);
  g.closePath();
  g.fillStyle = side;
  g.fill();
  g.beginPath();
  g.moveTo(x + 66 * scale, y);
  g.lineTo(x + 132 * scale, y + 34 * scale);
  g.lineTo(x + 66 * scale, y + 67 * scale);
  g.lineTo(x, y + 34 * scale);
  g.closePath();
  g.fillStyle = top;
  g.fill();
  g.strokeStyle = alpha(palette.bone, 0.18);
  g.lineWidth = 1;
  g.stroke();
}

function drawPuzzleShape(
  g,
  x,
  y,
  w,
  h,
  fill,
  edge,
  {
    tab = true,
    notch = true,
    texture = null,
    highlight = null,
    shade = null,
    lineWidth = 1.5,
  } = {},
) {
  const radius = 5;
  const center = x + w * 0.38;
  const puzzle = 15;
  const tabHeight = 5;
  g.beginPath();
  g.moveTo(x + radius, y);
  g.lineTo(notch ? center - puzzle / 2 : x + w - radius, y);
  if (notch) {
    g.lineTo(center - puzzle / 2 + 3, y + 2);
    g.quadraticCurveTo(center - puzzle / 2, y + 7, center, y + 7);
    g.quadraticCurveTo(center + puzzle / 2, y + 7, center + puzzle / 2 - 3, y + 2);
    g.lineTo(center + puzzle / 2, y);
  }
  g.lineTo(x + w - radius, y);
  g.quadraticCurveTo(x + w, y, x + w, y + radius);
  g.lineTo(x + w, y + h - radius);
  g.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  if (tab) {
    g.lineTo(center + puzzle / 2, y + h);
    g.quadraticCurveTo(center + puzzle / 2 - 2, y + h + tabHeight, center, y + h + tabHeight);
    g.quadraticCurveTo(center - puzzle / 2 + 2, y + h + tabHeight, center - puzzle / 2, y + h);
  }
  g.lineTo(x + radius, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - radius);
  g.lineTo(x, y + radius);
  g.quadraticCurveTo(x, y, x + radius, y);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (texture || highlight || shade) {
    g.save();
    g.clip();
    if (texture) {
      g.globalAlpha = 0.1;
      g.fillStyle = texture;
      g.fillRect(x, y, w, h + tabHeight);
    }
    if (highlight) {
      g.globalAlpha = 1;
      g.fillStyle = highlight;
      g.fillRect(x + radius, y + 1, Math.max(0, w - radius * 2), 1);
    }
    if (shade) {
      g.fillStyle = shade;
      g.fillRect(x + radius, y + h - 1, Math.max(0, w - radius * 2), 1);
    }
    g.restore();
  }
  g.strokeStyle = edge;
  g.lineWidth = lineWidth;
  g.stroke();
}

function drawIsoTile(g, name, x, y, palette, fallbackKind = 'road', scale = ISO_SCALE, tint = null) {
  if (!drawIso(g, name, x, y, scale, tint)) drawIsoFallback(g, x, y, palette, fallbackKind, scale);
}

function drawTileTexture(g, x, y, palette, scale, route = false) {
  const top = alpha(palette.bone, route ? 0.19 : 0.12);
  const shade = alpha(palette.ink, 0.22);
  g.save();
  g.lineWidth = Math.max(0.55, scale);
  g.strokeStyle = top;
  for (let i = 0; i < 3; i += 1) {
    const offset = (17 + i * 15) * scale;
    g.beginPath();
    g.moveTo(x + offset, y + (9 + i * 8) * scale);
    g.lineTo(x + (66 - (i * 3)) * scale, y + (34 + i * 5) * scale);
    g.lineTo(x + (112 - i * 12) * scale, y + (11 + i * 8) * scale);
    g.stroke();
  }
  g.strokeStyle = shade;
  for (let i = 1; i <= 2; i += 1) {
    const sideY = y + (67 + i * 9) * scale;
    g.beginPath();
    g.moveTo(x + 7 * scale, sideY - 5 * scale);
    g.lineTo(x + 62 * scale, sideY + 22 * scale);
    g.moveTo(x + 70 * scale, sideY + 22 * scale);
    g.lineTo(x + 125 * scale, sideY - 5 * scale);
    g.stroke();
  }
  g.restore();
}

function drawDiamond(g, x1, y1, x2, y2, x3, y3, x4, y4, fill, stroke, width = 1) {
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.lineTo(x3, y3);
  g.lineTo(x4, y4);
  g.closePath();
  if (fill) {
    g.fillStyle = fill;
    g.fill();
  }
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = width;
    g.stroke();
  }
}

function drawWall(g, x, y, palette, scale) {
  const top = mix(palette.shadow, palette.paper, 0.35);
  const left = mix(palette.dusk, palette.ink, 0.45);
  const right = mix(palette.shadow, palette.ink, 0.36);
  const cx = x + 66 * scale;
  const topY = y - 28 * scale;
  const halfX = 47 * scale;
  const halfY = 24 * scale;

  drawDiamond(
    g, cx, topY, cx + halfX, topY + halfY, cx, topY + halfY * 2,
    cx - halfX, topY + halfY, left, alpha(palette.bone, 0.25), 1,
  );
  g.beginPath();
  g.moveTo(cx - halfX, topY + halfY);
  g.lineTo(cx, topY + halfY * 2);
  g.lineTo(cx, y + 35 * scale);
  g.lineTo(cx - halfX, y + 11 * scale);
  g.closePath();
  g.fillStyle = left;
  g.fill();
  g.beginPath();
  g.moveTo(cx, topY + halfY * 2);
  g.lineTo(cx + halfX, topY + halfY);
  g.lineTo(cx + halfX, y + 11 * scale);
  g.lineTo(cx, y + 35 * scale);
  g.closePath();
  g.fillStyle = right;
  g.fill();
  drawDiamond(
    g, cx, topY, cx + halfX, topY + halfY, cx, topY + halfY * 2,
    cx - halfX, topY + halfY, top, alpha(palette.bone, 0.48), 1.2,
  );
  g.strokeStyle = alpha(palette.bone, 0.18);
  g.lineWidth = Math.max(0.5, scale);
  g.beginPath();
  g.moveTo(cx - halfX + 8 * scale, topY + halfY);
  g.lineTo(cx, topY + halfY * 2 - 4 * scale);
  g.lineTo(cx + halfX - 8 * scale, topY + halfY);
  g.stroke();
}

function drawRouteCell(g, x, y, index, level, palette, scale) {
  const cx = x + 66 * scale;
  const cy = y + 34 * scale;
  const isGap = level.cells[index] === 1;
  const isWallCell = level.cells[index] === 2;
  const isGoal = index === level.length;

  if (isGap) {
    drawDiamond(
      g,
      x + 66 * scale, y + 5 * scale,
      x + 125 * scale, y + 34 * scale,
      x + 66 * scale, y + 63 * scale,
      x + 7 * scale, y + 34 * scale,
      mix(palette.ink, palette.dusk, 0.24),
      mix(palette.ink, palette.shadow, 0.35),
      4 * scale,
    );
    drawDiamond(
      g,
      x + 66 * scale, y + 15 * scale,
      x + 108 * scale, y + 35 * scale,
      x + 66 * scale, y + 56 * scale,
      x + 24 * scale, y + 35 * scale,
      mix(palette.ink, palette.dusk, 0.42),
      alpha(palette.bone, 0.23),
      Math.max(0.6, scale),
    );
    g.strokeStyle = alpha(palette.dusk, 0.7);
    g.lineWidth = Math.max(0.6, scale);
    g.beginPath();
    g.moveTo(x + 43 * scale, y + 31 * scale);
    g.lineTo(x + 66 * scale, y + 40 * scale);
    g.lineTo(x + 87 * scale, y + 30 * scale);
    g.stroke();
  } else {
    drawDiamond(
      g,
      x + 66 * scale, y + 3 * scale,
      x + 129 * scale, y + 34 * scale,
      x + 66 * scale, y + 65 * scale,
      x + 3 * scale, y + 34 * scale,
      null,
      isGoal ? alpha(palette.bone, 0.72) : alpha(palette.paper, 0.42),
      isWallCell ? 1.8 * scale : 1.15 * scale,
    );
    g.strokeStyle = alpha(palette.bone, isGoal ? 0.32 : 0.17);
    g.lineWidth = Math.max(0.55, scale);
    g.beginPath();
    g.moveTo(x + 66 * scale, y + 10 * scale);
    g.lineTo(x + 115 * scale, y + 34 * scale);
    g.stroke();
  }

  if (isWallCell) drawWall(g, x, y, palette, scale);
  if (isGoal) {
    for (let ring = 3; ring >= 1; ring -= 1) {
      g.fillStyle = alpha(palette.bone, 0.045 + ring * 0.018);
      g.beginPath();
      g.arc(cx + 16 * scale, cy - 22 * scale, (12 + ring * 5) * scale, 0, Math.PI * 2);
      g.fill();
    }
  }

  text(g, String(index), cx, cy + 2 * scale, {
    size: 8 * scale,
    face: BODY,
    weight: '600',
    align: 'center',
    color: alpha(palette.bone, isGap ? 0.62 : 0.52),
  });
}

function drawCity(g, ctx, { level, cameraCell, tiles, colors }) {
  const { W, H, palette } = ctx;
  g.fillStyle = colors.sky;
  g.fillRect(0, 0, W, H);
  for (const tile of tiles) {
    if (!tile.scenery) continue;
    const x = COURSE_X + (tile.i - cameraCell) * ISO_X - tile.lane * ISO_X;
    const y = COURSE_Y + (tile.i - cameraCell) * -ISO_Y - tile.lane * ISO_Y;
    if (x < -132 * ISO_SCALE || x > W || y < -105 * ISO_SCALE || y > H) continue;
    drawIsoTile(
      g,
      tile.name,
      x,
      y,
      palette,
      'road',
      ISO_SCALE,
      colors.sceneryTint,
    );
    if (tile.scenery && tile.seed % 4 === 1) {
      drawIso(g, 'cityDetails_010.png', x + 47 * ISO_SCALE, y - 7 * ISO_SCALE, ISO_SCALE, colors.sceneryTint);
    }
    drawTileTexture(g, x, y, palette, ISO_SCALE);
  }

  for (let i = level.length; i >= 0; i -= 1) {
    const x = COURSE_X + (i - cameraCell) * ISO_X;
    const y = COURSE_Y + (i - cameraCell) * -ISO_Y;
    const isGoal = i === level.length;
    const name = isGoal
      ? GOAL_TILE
      : level.cells[i] === 1
        ? GAP_TILE
        : level.cells[i] === 2
          ? WALL_TILE
          : i % 3
            ? ROAD
            : ROAD_ALT;
    const kind = level.cells[i] === 1 ? 'water' : level.cells[i] === 2 ? 'wall' : 'road';
    drawIsoTile(g, name, x, y, palette, kind, ISO_SCALE);
    drawTileTexture(g, x, y, palette, ISO_SCALE, true);
    drawRouteCell(g, x, y, i, level, palette, ISO_SCALE);
  }

  const goalX = COURSE_X + (level.length - cameraCell) * ISO_X;
  const goalY = COURSE_Y + (level.length - cameraCell) * -ISO_Y;
  const flagX = goalX + 79 * ISO_SCALE;
  const flagY = goalY + 4 * ISO_SCALE;
  g.strokeStyle = palette.bone;
  g.lineWidth = 2 * ISO_SCALE;
  g.beginPath();
  g.moveTo(flagX, flagY + 28 * ISO_SCALE);
  g.lineTo(flagX, flagY - 5 * ISO_SCALE);
  g.stroke();
  g.fillStyle = palette.signal;
  g.beginPath();
  g.moveTo(flagX, flagY - 5 * ISO_SCALE);
  g.lineTo(flagX + 21 * ISO_SCALE, flagY + 2 * ISO_SCALE);
  g.lineTo(flagX, flagY + 9 * ISO_SCALE);
  g.closePath();
  g.fill();
}

function drawRunner(g, ctx, { level, motion, runnerPos, phase, squash, holdClock, cameraCell, colors }) {
  if (!level) return;
  let cell = runnerPos;
  let lift = 0;
  let sink = 0;
  let opacity = 1;

  if (motion) {
    const t = clamp(motion.elapsed / motion.duration, 0, 1);
    const eased = smooth(t);
    cell = motion.from + (motion.to - motion.from) * eased;
    if (motion.type === HOP) lift = Math.sin(t * Math.PI) * 45;
    else if (motion.type === STEP && !ctx.reducedMotion) lift = Math.sin(t * Math.PI) * 3;
    else if (motion.type === 'fall') {
      sink = t * t * 94;
      opacity = 1 - t * 0.88;
    } else if (motion.type === 'bump') {
      cell = motion.from - Math.sin(t * Math.PI) * 0.22;
      sink = Math.sin(t * Math.PI) * 5;
    }
  } else if (phase === 'fail') {
    sink = Math.min(9, holdClock * 18);
  } else if (!ctx.reducedMotion && phase === 'edit') {
    lift = Math.sin(ctx.time * 3.1) * 1.5;
  }

  const groundX = RUNNER_X + (cell - cameraCell) * ISO_X;
  const groundY = COURSE_Y + 33 * ISO_SCALE + (cell - cameraCell) * -ISO_Y;
  const squashAmount = squash > 0 && !ctx.reducedMotion ? squash / SQUASH_TIME : 0;
  g.fillStyle = colors.shadow;
  g.beginPath();
  g.ellipse(groundX, groundY + 1, 17 - lift * 0.08, 7 - lift * 0.025, 0, 0, Math.PI * 2);
  g.fill();

  g.save();
  g.globalAlpha = opacity;
  g.translate(groundX, groundY - lift + sink - 27);
  g.scale(1 + squashAmount * 0.12, 1 - squashAmount * 0.16);
  if (!drawSprite(g, 'player', -16, -16, 2)) {
    g.fillStyle = ctx.palette.bone;
    g.fillRect(-6, -23, 12, 11);
    g.fillRect(-9, -12, 18, 19);
    g.fillRect(-9, 5, 6, 8);
    g.fillRect(3, 5, 6, 8);
  }
  g.restore();
}

function drawSpeedControls(g, ctx, speedMode, colors) {
  const { palette } = ctx;
  for (let i = 0; i < SPEEDS.length; i += 1) {
    const speed = SPEEDS[i];
    const x = SPEED_X + i * (SPEED_W + SPEED_GAP);
    const active = speedMode === speed.id;
    g.fillStyle = active ? colors.hat : colors.panel;
    g.fillRect(x, SPEED_Y, SPEED_W, SPEED_H);
    g.strokeStyle = active ? colors.hatEdge : colors.edge;
    g.lineWidth = active ? 1.5 : 1;
    g.strokeRect(x, SPEED_Y, SPEED_W, SPEED_H);
    text(g, speed.label, x + SPEED_W / 2, SPEED_Y + 15, {
      size: 10, face: DISPLAY, align: 'center',
      color: active ? palette.ink : rgba(palette.bone, 0.7),
    });
    text(g, speed.key, x + SPEED_W / 2, SPEED_Y + 28, {
      size: 7, face: BODY, weight: '600', align: 'center',
      color: active ? rgba(palette.ink, 0.68) : rgba(palette.bone, 0.42),
    });
  }
}

function drawRunButton(g, ctx, phase, runsLeft, colors) {
  const { palette } = ctx;
  const active = phase === 'edit' && runsLeft > 0;
  const fill = active ? colors.hat : colors.panel;
  drawPuzzleShape(
    g,
    RUN_X,
    RUN_Y,
    RUN_W,
    RUN_H - 5,
    fill,
    active ? colors.hatEdge : colors.edge,
    {
      notch: false,
      texture: colors.paperPattern,
      highlight: alpha(palette.bone, 0.24),
      shade: alpha(palette.ink, 0.2),
    },
  );
  text(g, 'RUN', RUN_X + RUN_W / 2, RUN_Y + 25, {
    size: 17, face: DISPLAY, align: 'center',
    color: active ? palette.ink : rgba(palette.bone, 0.42),
  });
}

function drawHat(g, ctx, colors) {
  drawPuzzleShape(g, HAT_X, HAT_Y, HAT_W, HAT_H - 4, colors.hat, colors.hatEdge, {
    notch: false,
    texture: colors.paperPattern,
    highlight: alpha(ctx.palette.bone, 0.24),
    shade: alpha(ctx.palette.ink, 0.2),
  });
  text(g, 'WHEN RUN CLICKED', HAT_X + 16, HAT_Y + 17, {
    size: 11, face: DISPLAY, color: ctx.palette.ink, tracking: 0.25,
  });
  g.fillStyle = colors.hatEdge;
  g.beginPath();
  g.arc(HAT_X + HAT_W - 15, HAT_Y + 10, 4, 0, Math.PI * 2);
  g.fill();
}

function drawBlock(g, ctx, rect, colors, { selected, active, broken, cursor, impact = false }) {
  const block = rect.block;
  const baseColor = block.type === STEP ? colors.step : block.type === HOP ? colors.hop : colors.repeat;
  const edge = mix(baseColor, ctx.palette.ink, 0.57);
  const shaking = impact && !ctx.reducedMotion ? Math.sin(ctx.time * 42) * 2 : 0;
  g.save();
  if (shaking) g.translate(shaking, 0);
  if (active || broken || selected) {
    if (broken) {
      g.strokeStyle = alpha(ctx.palette.signal, impact
        ? 0.48 + (Math.sin(ctx.time * 18) + 1) * 0.24
        : 0.8);
      drawPuzzleShape(
        g,
        rect.x - 4,
        rect.y - 3,
        rect.w + 8,
        rect.h + 6,
        alpha(ctx.palette.ink, 0),
        g.strokeStyle,
        { lineWidth: 4 },
      );
    } else {
      g.strokeStyle = active ? ctx.palette.bone : alpha(ctx.palette.bone, 0.72);
      g.lineWidth = active ? 3 : 2;
      drawPuzzleShape(g, rect.x - 3, rect.y - 2, rect.w + 6, rect.h + 4, alpha(baseColor, 0.3), g.strokeStyle);
    }
  }
  drawPuzzleShape(g, rect.x, rect.y, rect.w, rect.h - 4, baseColor, edge, {
    texture: colors.paperPattern,
    highlight: alpha(ctx.palette.bone, 0.27),
    shade: alpha(ctx.palette.ink, 0.23),
  });
  if (block.type === REPEAT) {
    text(g, 'REPEAT 2', rect.x + 12, rect.y + 15, {
      size: 10, face: DISPLAY, color: ctx.palette.ink,
    });
    drawPuzzleShape(
      g,
      rect.x + 87,
      rect.y + 5,
      rect.w - 99,
      18,
      block.child === STEP ? colors.step : colors.hop,
      mix(block.child === STEP ? colors.step : colors.hop, ctx.palette.ink, 0.56),
      {
        notch: false,
        tab: false,
        texture: colors.paperPattern,
        highlight: alpha(ctx.palette.bone, 0.2),
        shade: alpha(ctx.palette.ink, 0.18),
      },
    );
    text(g, block.child === STEP ? 'STEP' : 'HOP', rect.x + rect.w - 18, rect.y + 18, {
      size: 9, face: DISPLAY, align: 'center', color: ctx.palette.ink,
    });
    g.strokeStyle = mix(colors.repeat, ctx.palette.ink, 0.35);
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(rect.x + 76, rect.y + 6);
    g.lineTo(rect.x + 76, rect.y + rect.h - 6);
    g.lineTo(rect.x + 83, rect.y + rect.h - 6);
    g.stroke();
  } else {
    text(g, block.type === STEP ? 'STEP' : 'HOP', rect.x + 20, rect.y + 17, {
      size: 11, face: DISPLAY, color: ctx.palette.ink,
    });
    text(g, block.type === STEP ? '1 TILE' : '2 TILES', rect.x + rect.w - 13, rect.y + 17, {
      size: 8, face: BODY, weight: '600', align: 'right', color: alpha(ctx.palette.ink, 0.72),
    });
  }
  if (cursor && !selected) {
    g.fillStyle = alpha(ctx.palette.bone, 0.55);
    g.fillRect(rect.x - 9, rect.y + rect.h / 2 - 1, 5, 2);
  }
  if (broken) {
    text(g, 'X', rect.x + rect.w - 13, rect.y + 13, {
      size: 12,
      face: DISPLAY,
      align: 'center',
      color: ctx.palette.signal,
    });
  }
  g.restore();
}

function drawPalette(g, ctx, { level, program, colors }) {
  const { palette } = ctx;
  drawTexturedPanel(g, 32, 305, 218, 228, colors.panel, colors.edge, colors.hudPattern);
  text(g, 'BLOCKS', PALETTE_X, 328, {
    size: 10, face: DISPLAY, color: rgba(palette.bone, 0.75), tracking: 1.1,
  });
  const full = program.length >= level.length;
  const options = [
    { type: STEP, label: 'STEP', fill: colors.step },
    { type: HOP, label: 'HOP', fill: colors.hop },
    { type: REPEAT, label: 'REPEAT 2', fill: colors.repeat },
  ];
  options.forEach((item, index) => {
    const x = PALETTE_X;
    const y = PALETTE_Y + index * 44;
    const fill = full ? colors.disabled : item.fill;
    drawPuzzleShape(g, x, y, PALETTE_W, PALETTE_H - 3, fill, mix(fill, palette.ink, 0.57), {
      texture: colors.paperPattern,
      highlight: alpha(palette.bone, 0.24),
      shade: alpha(palette.ink, 0.2),
    });
    text(g, item.label, x + 17, y + 20, {
      size: 11, face: DISPLAY,
      color: full ? rgba(palette.bone, 0.48) : palette.ink,
    });
  });
  text(g, full ? 'DELETE A BLOCK TO ADD' : 'DRAG A BLOCK TO SCRIPT', PALETTE_X, 503, {
    size: 8, face: BODY, weight: '600', color: rgba(palette.bone, 0.45), tracking: 0.55,
  });
  text(g, '1 STEP  2 HOP  3 REPEAT', PALETTE_X, 519, {
    size: 8, face: BODY, weight: '600', color: rgba(palette.bone, 0.35),
  });
}

function drawScript(g, ctx, { level, program, cursor, pc, phase, failedSlot, colors, drag }) {
  const { palette } = ctx;
  drawTexturedPanel(g, 263, 302, 668, 231, colors.panel, colors.edge, colors.hudPattern);
  text(g, 'SCRIPT', HAT_X, 300, {
    size: 9, face: BODY, weight: '600', color: rgba(palette.bone, 0.55), tracking: 1.2,
  });
  text(g, `PAR ${level.par}  ·  ${program.length}/${level.length} BLOCKS`, 908, 300, {
    size: 8, face: BODY, weight: '600', align: 'right', color: rgba(palette.bone, 0.58), tracking: 0.45,
  });
  drawHat(g, ctx, colors);

  const layout = blockLayout(program);
  const runningBlock = phase === 'running' ? pc : -1;
  const activeSource = phase === 'running' ? ctx.state.runProgram?.[runningBlock]?.source : -1;
  const selectedIndex = cursor < program.length ? cursor : -1;

  layout.forEach((rect) => {
    if (drag?.kind === 'script' && drag.index === rect.index) return;
    const broken = (phase === 'fail' || phase === 'falling' || phase === 'bumping' || phase === 'edit')
      && rect.index === failedSlot;
    drawBlock(g, ctx, rect, colors, {
      selected: rect.index === selectedIndex && phase === 'edit',
      active: rect.index === activeSource,
      broken,
      cursor: rect.index === cursor && phase === 'edit',
      impact: broken && (phase === 'falling' || phase === 'bumping' || phase === 'fail'),
    });
  });

  if (phase === 'edit' && cursor === program.length) {
    const column = Math.floor(cursor / SCRIPT_ROWS);
    const row = cursor % SCRIPT_ROWS;
    const x = SCRIPT_X[Math.min(column, SCRIPT_X.length - 1)];
    const y = SCRIPT_Y + row * SCRIPT_STEP;
    g.fillStyle = alpha(palette.bone, 0.7);
    g.fillRect(x, y + 8, 8, 2);
    g.fillRect(x + 12, y + 4, 2, 10);
  }

  if (drag?.kind === 'palette' && drag.targetIndex >= 0 && program.length < level.length) {
    const insertion = drag.targetIndex;
      const column = Math.min(SCRIPT_X.length - 1, Math.floor(insertion / SCRIPT_ROWS));
      const row = insertion % SCRIPT_ROWS;
      const lineY = SCRIPT_Y + row * SCRIPT_STEP - 3;
      g.fillStyle = palette.bone;
      g.fillRect(SCRIPT_X[column], lineY, SCRIPT_W, 2);
      g.fillRect(SCRIPT_X[column] - 4, lineY - 2, 4, 6);
      g.fillRect(SCRIPT_X[column] + SCRIPT_W, lineY - 2, 4, 6);
  }
}

function drawDragPreview(g, ctx, drag, program, colors) {
  if (!drag) return;
  const block = drag.kind === 'palette' ? makeBlock(drag.type) : program[drag.index];
  if (!block) return;
  const { x, y } = ctx.input.pointer;
  const rect = {
    block,
    index: -1,
    x: x - 82,
    y: y - 14,
    w: 164,
    h: block.type === REPEAT ? 31 : 25,
  };
  g.save();
  g.globalAlpha = 0.88;
  drawBlock(g, ctx, rect, colors, { selected: true, active: false, broken: false, cursor: false });
  g.restore();
}

function drawStatus(g, ctx, { phase, level, levelIndex, total, score, runsLeft, elapsed, speedMode, waitingStep, colors }) {
  const { palette } = ctx;
  drawTexturedPanel(g, 36, 24, 226, 70, colors.panel, colors.edge, colors.hudPattern);
  text(g, `LEVEL ${levelIndex + 1} / ${total}`, 54, 45, {
    size: 13, face: BODY, weight: '600', color: rgba(palette.bone, 0.9), tracking: 1.4,
  });
  text(g, `${runsLeft} RUNS  ·  ${Math.max(0, Math.ceil(SESSION_SECONDS - elapsed))} SEC`, 54, 68, {
    size: 10, face: BODY, weight: '600', color: rgba(palette.bone, 0.68), tracking: 1,
  });
  for (let i = 0; i < total; i += 1) {
    g.fillStyle = i < levelIndex
      ? palette.bone
      : i === levelIndex
        ? palette.paper
        : alpha(palette.bone, 0.24);
    g.beginPath();
    g.arc(55 + i * 18, 83, i === levelIndex ? 4 : 3, 0, Math.PI * 2);
    g.fill();
    if (i === levelIndex) {
      g.strokeStyle = alpha(palette.bone, 0.8);
      g.lineWidth = 1;
      g.beginPath();
      g.arc(55 + i * 18, 83, 6, 0, Math.PI * 2);
      g.stroke();
    }
  }

  drawTexturedPanel(g, 814, 24, 116, 48, colors.panel, colors.edge, colors.hudPattern);
  text(g, `SCORE ${score}`, 872, 53, {
    size: 14, face: DISPLAY, color: rgba(palette.bone, 0.92), align: 'center',
  });
  const status = phase === 'fail' || phase === 'falling' || phase === 'bumping'
    ? 'FAILED BLOCK STAYS SELECTED'
    : phase === 'clear'
      ? `SOLVED IN ${level?.executed ?? 0}, PAR ${level?.par ?? 0}  ·  +${level?.levelScore ?? 0}`
      : phase === 'running'
        ? speedMode === 'step' && waitingStep ? 'STEP READY · PRESS SPACE' : 'RUNNING'
        : 'BUILD THE SCRIPT, THEN RUN';
  drawTexturedPanel(g, STATUS_BOX.x, STATUS_BOX.y, STATUS_BOX.w, STATUS_BOX.h, colors.panel, colors.edge, colors.hudPattern);
  text(g, status, STATUS_BOX.x + STATUS_BOX.w / 2, STATUS_BOX.y + 17, {
    size: 11, face: DISPLAY, align: 'center',
    color: phase === 'fail' || phase === 'falling' || phase === 'bumping'
      ? palette.signal
      : rgba(palette.bone, 0.84),
  });
}

export function createRunIt(config) {
  const { beats = [], onDone = () => {} } = config;
  const total = beats.length;

  let levels = [];
  let level = null;
  let levelIndex = 0;
  let program = [];
  let cursor = 0;
  let phase = 'edit';
  let pc = 0;
  let runProgram = [];
  let executed = 0;
  let runnerPos = 0;
  let cameraCell = 0;
  let motion = null;
  let waitingStep = false;
  let speedMode = '1x';
  let squash = 0;
  let holdClock = 0;
  let failedSlot = -1;
  let runsLeft = RUN_BUDGET;
  let failedRuns = 0;
  let cleared = 0;
  let score = 0;
  let perfectStreak = 0;
  let levelScore = 0;
  let finished = false;
  let elapsed = 0;
  let colors = null;
  let cityTiles = [];
  let keyboardHandler = null;
  let blockKeyPressed = -1;
  let runKeyPressed = false;
  let deleteKeyPressed = false;
  let speedKeyPressed = false;
  let drag = null;
  let pointerWasDown = false;

  function loadLevel(index) {
    level = levels[index];
    levelIndex = index;
    cityTiles = makeCityTiles(level);
    program = index === 0
      ? new Array(level.length).fill(null).map(() => makeBlock(STEP))
      : [makeBlock(STEP)];
    cursor = Math.max(0, program.length - 1);
    pc = 0;
    runProgram = [];
    executed = 0;
    runnerPos = 0;
    cameraCell = 0;
    motion = null;
    waitingStep = false;
    squash = 0;
    holdClock = 0;
    failedSlot = -1;
    failedRuns = 0;
    levelScore = 0;
    phase = 'edit';
  }

  function finish(ctx, outcome) {
    if (finished) return;
    finished = true;
    const payload = {
      outcome,
      stat: `${cleared} of ${total} levels cleared · SCORE ${score}`,
      score: Math.max(0, Math.floor(score)),
    };
    ctx.emit('done', payload);
    onDone(outcome);
  }

  function setSpeed(mode) {
    if (!SPEEDS.some((speed) => speed.id === mode)) return;
    speedMode = mode;
    if (phase === 'running' && !motion) waitingStep = mode === 'step';
  }

  function compileProgram() {
    const compiled = [];
    program.forEach((block, source) => {
      if (block.type === REPEAT) {
        compiled.push({ op: block.child, source }, { op: block.child, source });
      } else {
        compiled.push({ op: block.type, source });
      }
    });
    return compiled;
  }

  function startRun(ctx) {
    if (phase !== 'edit' || runsLeft <= 0) return;
    runsLeft -= 1;
    phase = 'running';
    pc = 0;
    runProgram = compileProgram();
    ctx.state.runProgram = runProgram;
    executed = 0;
    runnerPos = 0;
    motion = null;
    failedSlot = -1;
    waitingStep = speedMode === 'step';
    ctx.sound?.('select');
  }

  function layoutHit(x, y) {
    return blockLayout(program).find((rect) => hitRect(x, y, rect)) || null;
  }

  function paletteTypeAt(x, y) {
    if (x < PALETTE_X || x > PALETTE_X + PALETTE_W) return -1;
    const index = Math.floor((y - PALETTE_Y) / 44);
    return y >= PALETTE_Y && index >= 0 && index <= 2 ? index : -1;
  }

  function speedAt(x, y) {
    if (y < SPEED_Y || y > SPEED_Y + SPEED_H) return -1;
    for (let i = 0; i < SPEEDS.length; i += 1) {
      const left = SPEED_X + i * (SPEED_W + SPEED_GAP);
      if (x >= left && x <= left + SPEED_W) return i;
    }
    return -1;
  }

  function scriptAreaAt(x, y) {
    return x >= 263 && x <= 931 && y >= 302 && y <= 533;
  }

  function insertionIndexAt(x, y) {
    const hit = layoutHit(x, y);
    if (hit) return hit.index;
    const column = x >= SCRIPT_X[1] ? 1 : 0;
    const row = clamp(Math.floor((y - SCRIPT_Y) / SCRIPT_STEP), 0, SCRIPT_ROWS - 1);
    return Math.min(program.length, column * SCRIPT_ROWS + row);
  }

  function addBlock(type, index = program.length) {
    if (!level || program.length >= level.length || program.length >= MAX_PROGRAM) return false;
    const at = clamp(index, 0, program.length);
    program.splice(at, 0, makeBlock(type));
    cursor = at;
    failedSlot = -1;
    return true;
  }

  function removeBlock(index) {
    if (index < 0 || index >= program.length) return false;
    program.splice(index, 1);
    cursor = clamp(index, 0, program.length);
    failedSlot = -1;
    return true;
  }

  function cycleBlock(index) {
    const block = program[index];
    if (!block) return;
    if (block.type === REPEAT) block.child = (block.child + 1) % 2;
    else block.type = block.type === STEP ? HOP : STEP;
    cursor = index;
    failedSlot = -1;
  }

  function moveBlock(from, to) {
    if (from < 0 || from >= program.length) return;
    const [block] = program.splice(from, 1);
    const destination = clamp(to > from ? to - 1 : to, 0, program.length);
    program.splice(destination, 0, block);
    cursor = destination;
    failedSlot = -1;
  }

  function beginFailure(ctx, slot, target) {
    const bump = target <= level.length && level.cells[target] === 2;
    failedSlot = slot;
    phase = bump ? 'bumping' : 'falling';
    holdClock = 0;
    motion = {
      type: bump ? 'bump' : 'fall',
      from: runnerPos,
      to: bump ? runnerPos : Math.min(target, level.length + 1),
      elapsed: 0,
      duration: FAIL_TIME,
    };
    waitingStep = false;
    ctx.shake?.(bump ? 3.2 : 2.4, bump ? 190 : 150);
  }

  function startInstruction(ctx) {
    const instruction = runProgram[pc];
    if (!instruction) {
      const lastSource = runProgram.length ? runProgram[runProgram.length - 1].source : 0;
      beginFailure(ctx, lastSource, runnerPos + 0.6);
      return;
    }
    const { op, source } = instruction;
    ctx.sound?.('tick');
    waitingStep = false;

    const target = runnerPos + SPAN[op];
    if (target > level.length || level.cells[target] !== 0) {
      beginFailure(ctx, source, target);
      return;
    }

    motion = {
      type: op === HOP ? HOP : STEP,
      source,
      from: runnerPos,
      to: target,
      elapsed: 0,
      duration: (op === HOP ? HOP_TIME : STEP_TIME) / (speedMode === '2x' ? 2 : 1),
    };
  }

  function clearLevel(ctx) {
    const atPar = executed === level.par;
    const delta = Math.max(0, executed - level.par);
    levelScore = Math.max(0, 100 + (atPar ? 50 : 0) - delta * 10 - failedRuns * 5);
    score += levelScore;
    if (atPar) {
      ctx.sound?.('perfect', perfectStreak);
      perfectStreak += 1;
    } else {
      perfectStreak = 0;
      ctx.sound?.('select');
    }
    phase = 'clear';
    holdClock = 0;
    if (levelIndex < total) ctx.emit('reveal', { index: levelIndex });
    cleared += 1;
    ctx.emit('progress', { value: clamp(cleared / Math.max(1, total), 0, 1) });
  }

  function land(ctx) {
    runnerPos = motion.to;
    motion = null;
    executed += 1;
    pc += 1;
    squash = SQUASH_TIME;

    const x = RUNNER_X + (runnerPos - cameraCell) * ISO_X;
    const y = COURSE_Y + 33 * ISO_SCALE + (runnerPos - cameraCell) * -ISO_Y;
    ctx.sound?.('land');
    ctx.burst?.({
      x,
      y,
      count: 7,
      color: 'bone',
      speed: 80,
      spread: Math.PI,
      angle: -Math.PI / 2,
      life: 0.34,
      gravity: 300,
      size: 2,
    });

    if (runnerPos === level.length) {
      clearLevel(ctx);
    } else {
      waitingStep = speedMode === 'step';
    }
  }

  function failRun(ctx) {
    phase = 'fail';
    motion = null;
    holdClock = 0;
    failedRuns += 1;
    perfectStreak = 0;
    ctx.sound?.('fail');
    ctx.shake?.(4, 230);
  }

  function finishDrag(ctx, x, y) {
    if (!drag) return;
    if (drag.kind === 'palette') {
      if (scriptAreaAt(x, y) && program.length < level.length) {
        addBlock(drag.type, insertionIndexAt(x, y));
        ctx.sound?.('select');
      } else if (x >= PALETTE_X && x <= PALETTE_X + PALETTE_W && program.length < level.length) {
        addBlock(drag.type);
        ctx.sound?.('select');
      }
    } else {
      const hit = layoutHit(x, y);
      if (!scriptAreaAt(x, y)) {
        removeBlock(drag.index);
        ctx.sound?.('select');
      } else if (hit && hit.index === drag.index) {
        cycleBlock(drag.index);
        ctx.sound?.('navigate');
      } else if (scriptAreaAt(x, y)) {
        moveBlock(drag.index, insertionIndexAt(x, y));
        ctx.sound?.('navigate');
      }
    }
    drag = null;
  }

  return {
    init(ctx) {
      void loadIsoAtlas().then(() => {
        prepareIsoTint(SCENERY_TILES, colors?.sceneryTint);
        prepareIsoTint(['cityDetails_010.png'], colors?.sceneryTint);
      });
      void loadSheets();
      levels = Array.from({ length: total }, (_, index) => {
        const generated = buildLevel(index + 1);
        const solution = shortestProgram(generated);
        return {
          ...generated,
          solution: solution || new Array(generated.length).fill(STEP),
          par: solution ? solution.length : generated.length,
        };
      });
      runsLeft = RUN_BUDGET;
      cleared = 0;
      score = 0;
      perfectStreak = 0;
      elapsed = 0;
      finished = false;
      speedMode = '1x';
      colors = {
        sky: mix(ctx.palette.ink, ctx.palette.dusk, 0.48),
        sceneryTint: mix(ctx.palette.ink, ctx.palette.dusk, 0.68),
        shadow: alpha(ctx.palette.ink, 0.68),
        panel: alpha(ctx.palette.ink, 0.91),
        edge: alpha(ctx.palette.bone, 0.24),
        step: mix(ctx.palette.dusk, ctx.palette.bone, 0.5),
        hop: mix(ctx.palette.dusk, ctx.palette.paper, 0.62),
        repeat: mix(ctx.palette.paper, ctx.palette.bone, 0.62),
        hat: mix(ctx.palette.dusk, ctx.palette.paper, 0.58),
        disabled: mix(ctx.palette.ink, ctx.palette.bone, 0.23),
        textureCanvases: makeTextureCanvases(ctx.palette),
      };
      colors.hatEdge = mix(colors.hat, ctx.palette.ink, 0.57);

      blockKeyPressed = -1;
      runKeyPressed = false;
      deleteKeyPressed = false;
      drag = null;
      pointerWasDown = false;
      keyboardHandler = (event) => {
        const target = event.target;
        if (target?.closest?.('button, a, input, select, textarea')) return;
        if (event.code === 'Digit1' || event.code === 'Numpad1') {
          blockKeyPressed = STEP;
        } else if (event.code === 'Digit2' || event.code === 'Numpad2') {
          blockKeyPressed = HOP;
        } else if (event.code === 'Digit3' || event.code === 'Numpad3') {
          blockKeyPressed = REPEAT;
        } else if (event.code === 'Digit4' || event.code === 'Numpad4') {
          setSpeed('1x');
          speedKeyPressed = true;
        } else if (event.code === 'Digit5' || event.code === 'Numpad5') {
          setSpeed('2x');
          speedKeyPressed = true;
        } else if (event.code === 'KeyS' || event.code === 'Tab') {
          if (event.code === 'Tab') event.preventDefault();
          setSpeed('step');
          speedKeyPressed = true;
        } else if (event.code === 'Backspace' || event.code === 'Delete') {
          event.preventDefault();
          deleteKeyPressed = true;
        } else if (event.code === 'KeyR' || event.code === 'Enter') {
          if (event.code === 'Enter') event.preventDefault();
          runKeyPressed = true;
        }
      };
      window.addEventListener('keydown', keyboardHandler);
      if (total > 0) loadLevel(0);
      ctx.state.runProgram = runProgram;
      ctx.emit('progress', { value: 0 });
      if (total === 0) finish(ctx, 'win');
    },

    update(dt, ctx) {
      if (finished) return;
      elapsed += dt;
      squash = Math.max(0, squash - dt);
      if (elapsed >= SESSION_SECONDS) {
        finish(ctx, cleared >= total ? 'win' : 'end');
        return;
      }

      const input = ctx.input;
      let pointerConsumed = false;
      const blockToInsert = blockKeyPressed;
      const runRequested = runKeyPressed;
      const removeRequested = deleteKeyPressed;
      const hadSpeedKey = speedKeyPressed;
      blockKeyPressed = -1;
      runKeyPressed = false;
      deleteKeyPressed = false;
      speedKeyPressed = false;

      const pointer = input.pointer;
      if (pointer.pressed) {
        const { x, y } = pointer;
        const selectedSpeed = speedAt(x, y);
        const paletteIndex = paletteTypeAt(x, y);
        const block = layoutHit(x, y);
        if (selectedSpeed >= 0) {
          setSpeed(SPEEDS[selectedSpeed].id);
          ctx.sound?.('navigate');
        } else if (phase === 'edit' && hitRect(x, y, { x: RUN_X, y: RUN_Y, w: RUN_W, h: RUN_H })) {
          startRun(ctx);
        } else if (phase === 'edit' && paletteIndex >= 0) {
          if (program.length < level.length) {
            drag = { kind: 'palette', type: paletteIndex, targetIndex: -1 };
          }
        } else if (phase === 'edit' && block) {
          cursor = block.index;
          drag = { kind: 'script', index: block.index };
        } else if (phase === 'edit' && hitRect(x, y, { x: HAT_X, y: HAT_Y, w: HAT_W, h: HAT_H })) {
          startRun(ctx);
        } else if (phase === 'running' && speedMode === 'step' && !motion) {
          waitingStep = false;
        }
        pointerConsumed = true;
      }

      if (drag?.kind === 'palette' && pointer.down) {
        drag.targetIndex = scriptAreaAt(pointer.x, pointer.y)
          ? insertionIndexAt(pointer.x, pointer.y)
          : -1;
      }

      if (drag && (pointer.released || (pointerWasDown && !pointer.down))) {
        finishDrag(ctx, pointer.x, pointer.y);
        pointerConsumed = true;
      }
      pointerWasDown = pointer.down;

      if (phase === 'edit') {
        if (!pointerConsumed) {
          if (input.pressed('left') || (!hadSpeedKey && input.pressed('up'))) {
            cursor = Math.max(0, cursor - 1);
          }
          if (input.pressed('right') || (!hadSpeedKey && input.pressed('down'))) {
            cursor = Math.min(program.length, cursor + 1);
          }
          if (removeRequested) {
            const target = cursor === program.length ? cursor - 1 : cursor;
            if (removeBlock(target)) ctx.sound?.('navigate');
          }
          if (blockToInsert >= 0 && blockToInsert <= REPEAT && program.length < level.length) {
            if (addBlock(blockToInsert, cursor)) cursor = Math.min(program.length, cursor + 1);
            ctx.sound?.('select');
          }
          if (runRequested || input.pressed('action')) startRun(ctx);
        }
        if (runsLeft <= 0) finish(ctx, cleared >= total ? 'win' : 'end');
        return;
      }

      if (phase === 'running') {
        if (motion) {
          motion.elapsed += dt;
          if (motion.elapsed >= motion.duration) {
            if (motion.type === 'fall' || motion.type === 'bump') failRun(ctx);
            else land(ctx);
          }
        } else if (speedMode === 'step') {
          if (!waitingStep || (!pointerConsumed && input.pressed('action'))) startInstruction(ctx);
        } else {
          startInstruction(ctx);
        }
        return;
      }

      if (phase === 'falling') {
        if (motion) motion.elapsed += dt;
        if (motion && motion.elapsed >= motion.duration) failRun(ctx);
        return;
      }

      if (phase === 'bumping') {
        if (motion) motion.elapsed += dt;
        if (motion && motion.elapsed >= motion.duration) failRun(ctx);
        return;
      }

      holdClock += dt;
      if (phase === 'fail' && holdClock >= FAIL_HOLD) {
        motion = null;
        runnerPos = 0;
        cameraCell = 0;
        pc = 0;
        executed = 0;
        cursor = failedSlot >= 0 ? failedSlot : cursor;
        phase = 'edit';
        if (runsLeft <= 0) finish(ctx, cleared >= total ? 'win' : 'end');
      } else if (phase === 'clear' && holdClock >= CLEAR_HOLD) {
        if (levelIndex + 1 >= total) {
          ctx.sound?.('win');
          finish(ctx, 'win');
        } else {
          loadLevel(levelIndex + 1);
        }
      }
    },

    draw(g, ctx) {
      const { W, H, palette } = ctx;
      if (!colors || !level) return;

      preparePatterns(g, colors);
      drawCity(g, ctx, { level, cameraCell, tiles: cityTiles, colors });
      if (colors.textureCanvases.vignette && g.drawImage) {
        g.drawImage(colors.textureCanvases.vignette, 0, 0, W, H);
      }
      drawStatus(g, ctx, {
        phase,
        level: { ...level, executed, levelScore },
        levelIndex,
        total,
        score,
        runsLeft,
        elapsed,
        speedMode,
        waitingStep,
        colors,
      });
      drawRunner(g, ctx, {
        level,
        motion,
        runnerPos,
        phase,
        squash,
        holdClock,
        cameraCell,
        colors,
      });
      drawPalette(g, ctx, { level, program, colors });
      drawScript(g, ctx, { level, program, cursor, pc, phase, failedSlot, colors, drag });
      drawSpeedControls(g, ctx, speedMode, colors);
      drawRunButton(g, ctx, phase, runsLeft, colors);
      drawDragPreview(g, ctx, drag, program, colors);
      text(g, 'ARROWS CURSOR  ·  1 STEP  2 HOP  3 REPEAT  ·  ENTER / R RUN', W / 2, H - 11, {
        size: 9, face: BODY, weight: '600', align: 'center',
        color: rgba(palette.bone, 0.4), tracking: 0.35,
      });
      grain(g, W, H, 0.025, ctx.reducedMotion, ctx.frame);
    },

    dispose() {
      if (keyboardHandler) window.removeEventListener('keydown', keyboardHandler);
      keyboardHandler = null;
    },
  };
}
