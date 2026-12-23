import {
  BODY,
  DISPLAY,
  clamp,
  grain,
  rgba,
  rng,
  text,
} from '../draw.js';
import { mix } from '../palette.js';
import { drawSprite, loadSheets } from '../sprites.js';

/**
 * THE STACK -- episode 1, EDUCATION.
 *
 * A one-button Stack tower: moving building floors land on one another,
 * the overhang shears off and tumbles away, and the transcript becomes a
 * lit tower joining the skyline. Each earned beat is stamped onto its
 * floor. The sky grades from ink and dusk toward a bone haze as the
 * eased camera climbs, so height changes the place as well as the view.
 *
 * TUNING
 * - 300px foundation, 44px floors, 190px/s opening speed (+14 per floor).
 * - A 7px alignment window earns a perfect. The third consecutive perfect
 *   grows the new floor by 15% of foundation width, capped at 300px.
 * - A floor is cut to exactly what it rests on, however thin. A perfect keeps
 *   the full width of the floor below.
 * - Three complete misses end the run before all beats are revealed. After
 *   that, play is endless and ends on the first complete miss.
 * - A 75s limit guarantees inactive runs terminate before endless mode.
 * - Score: 100 per placed floor; a perfect adds 50 plus 25 per prior
 *   consecutive perfect (capped at four); each growth adds 200.
 *
 * The scene owns timing and drawing, never resume copy: only beat labels
 * are read here, while beat text stays in the DOM reveal card.
 */

const BLOCK_H = 44;
const BLOCK_DEPTH = 10;
const START_W = 300;
const BASE_SPEED = 190;
const SPEED_PER_FLOOR = 14;
const PERFECT_PX = 7;
const FAIL_LIMIT = 3;
const RUN_LIMIT = 75;
const CAMERA_EASE = 4.5;
const SKY_BANDS = 22;
const SKY_STEPS = 33;
const COMBO_GROWTH = START_W * 0.15;

export function createStack(config) {
  const { beats = [], onDone = () => {} } = config;

  /** Bottom-up floors; each owns its deterministic window pattern. */
  let tower = [];
  let moving = null;
  let debris = [];
  let ripples = [];
  let popTexts = [];
  let skyline = [];
  let skyColors = [];
  let landed = 0;
  let misses = 0;
  let streak = 0;
  let score = 0;
  let elapsed = 0;
  let cameraY = 0;
  let cameraTargetY = 0;
  let flash = 0;
  let scoreFlash = 0;
  let parallaxX = [0, 0, 0];
  let finished = false;

  const total = beats.length;

  function makeBlock(x, w, seed, label = '') {
    const rand = rng(seed);
    const columns = Math.max(1, Math.floor(w / 28));
    const windows = Array.from({ length: columns * 2 }, () => rand() > 0.34);
    return { x, w, seed, label, columns, windows };
  }

  function spawnBlock() {
    const below = tower[tower.length - 1];
    const fromRight = landed % 2 === 1;
    const rawX = fromRight ? below.x + below.w - 24 : below.x - below.w + 24;
    const maxX = Math.max(32, ctxWidth - 32 - below.w);
    moving = makeBlock(
      clamp(rawX, 32, maxX),
      below.w,
      900 + landed * 13,
    );
    moving.dir = fromRight ? -1 : 1;
    moving.speed = BASE_SPEED + Math.min(landed, 38) * SPEED_PER_FLOOR;
    if (landed >= total) moving.speed += (landed - total) * 3;
  }

  let ctxWidth = 960;

  function addFallingPiece(x, y, w, seed, spin) {
    if (w <= 0) return;
    debris.push({
      block: makeBlock(0, w, seed),
      x: x + w / 2,
      y: y + BLOCK_H / 2,
      vx: spin * 10,
      vy: -45,
      rot: 0,
      spin,
    });
  }

  function finish(ctx, outcome) {
    if (finished) return;
    finished = true;
    moving = null;
    ctx.emit('done', {
      outcome,
      stat: landed >= total ? `${landed} floors stacked` : `${landed} of ${total} placed`,
      score,
    });
    onDone(outcome, score);
  }

  function createSkyline(ctx) {
    skyline = [0, 1, 2].map((layer) => {
      const rand = rng(1177 + layer * 137);
      const buildings = [];
      let x = -180;
      let i = 0;
      while (x < ctx.W + 220) {
        const w = (layer === 0 ? 70 : 48) + rand() * (layer === 0 ? 118 : 92);
        const h = (layer === 0 ? 74 : 62) + rand() * (layer === 0 ? 130 : 176);
        const columns = Math.max(2, Math.floor(w / (layer === 0 ? 20 : 16)));
        const rows = Math.max(3, Math.floor(h / 22));
        const windows = Array.from({ length: columns * rows }, () => rand() > 0.48);
        buildings.push({ x, w, h, columns, rows, windows, seed: i, layer });
        x += w * (0.55 + rand() * 0.28);
        i += 1;
      }
      return buildings;
    });

    skyColors = Array.from({ length: SKY_STEPS + 1 }, (_, i) => {
      const t = i / SKY_STEPS;
      return mix(mix(ctx.palette.ink, ctx.palette.dusk, t), ctx.palette.bone, t * 0.42);
    });
  }

  return {
    init(ctx) {
      ctxWidth = ctx.W;
      tower = [makeBlock((ctx.W - START_W) / 2, START_W, 7)];
      moving = null;
      debris = [];
      ripples = [];
      popTexts = [];
      landed = 0;
      misses = 0;
      streak = 0;
      score = 0;
      elapsed = 0;
      cameraY = 0;
      cameraTargetY = 0;
      flash = 0;
      scoreFlash = 0;
      parallaxX = [0, 0, 0];
      finished = false;
      createSkyline(ctx);
      loadSheets();
      spawnBlock();
      ctx.emit('progress', { value: 0 });
    },

    update(dt, ctx) {
      elapsed += dt;
      flash = Math.max(0, flash - dt * 2.8);
      scoreFlash = Math.max(0, scoreFlash - dt * 2.4);

      const cameraBlend = 1 - Math.exp(-CAMERA_EASE * dt);
      cameraY = ctx.reducedMotion
        ? cameraTargetY
        : cameraY + (cameraTargetY - cameraY) * cameraBlend;
      const pointer = ctx.input.pointer;
      const pointerKnown = pointer.x >= 0 && pointer.y >= 0;
      const idleDrift = ctx.reducedMotion ? 0 : Math.sin(elapsed * 0.16) * 0.45;
      const pointerOffset = pointerKnown
        ? clamp((pointer.x - ctx.W / 2) / (ctx.W / 2), -1, 1)
        : idleDrift;
      const parallaxTargets = ctx.reducedMotion
        ? [0, 0, 0]
        : [pointerOffset * 6, pointerOffset * 14, pointerOffset * 26];
      for (let i = 0; i < parallaxX.length; i += 1) {
        parallaxX[i] += (parallaxTargets[i] - parallaxX[i]) * (1 - Math.exp(-5 * dt));
      }

      for (const piece of debris) {
        piece.vy += 920 * dt;
        piece.x += piece.vx * dt;
        piece.y += piece.vy * dt;
        piece.rot += piece.spin * dt;
      }
      debris = debris.filter((piece) => piece.y < ctx.H + 360);

      for (const ripple of ripples) ripple.life -= dt;
      ripples = ripples.filter((ripple) => ripple.life > 0);
      for (const popup of popTexts) popup.life -= dt;
      popTexts = popTexts.filter((popup) => popup.life > 0);

      if (finished) return;
      if (elapsed >= RUN_LIMIT && landed < total) {
        ctx.sound?.(landed >= total ? 'win' : 'fail');
        finish(ctx, landed >= total ? 'win' : 'end');
        return;
      }
      if (!moving) return;

      moving.x += moving.dir * moving.speed * dt;
      const limit = 32;
      if (moving.x < limit) {
        moving.x = limit;
        moving.dir = 1;
      } else if (moving.x + moving.w > ctx.W - limit) {
        moving.x = ctx.W - limit - moving.w;
        moving.dir = -1;
      }

      const input = ctx.input;
      if (!input.pointer.pressed && !input.pressed('action')) return;

      const below = tower[tower.length - 1];
      const left = Math.max(moving.x, below.x);
      const right = Math.min(moving.x + moving.w, below.x + below.w);
      const overlap = right - left;
      const blockTop = ctx.H - 62 - tower.length * BLOCK_H;
      const dropSeed = 40 + landed * 31;

      if (overlap <= 0) {
        misses += 1;
        streak = 0;
        ctx.sound?.('miss');
        ctx.shake?.(6, 260);
        addFallingPiece(moving.x, blockTop, moving.w, dropSeed, moving.dir * 2.4);
        if (landed >= total) {
          finish(ctx, 'win');
          return;
        }
        if (misses >= FAIL_LIMIT) {
          ctx.sound?.('fail');
          finish(ctx, 'end');
          return;
        }
        spawnBlock();
        return;
      }

      const isPerfect = Math.abs(moving.x - below.x) <= Math.min(PERFECT_PX, below.w * 0.25);
      if (!isPerfect && moving.x < left) {
        addFallingPiece(moving.x, blockTop, left - moving.x, dropSeed + 1, -2.1);
      }
      if (!isPerfect && moving.x + moving.w > right) {
        addFallingPiece(right, blockTop, moving.x + moving.w - right, dropSeed + 2, 2.1);
      }

      const combo = isPerfect && streak >= 2;
      let blockW = isPerfect ? below.w : overlap;
      let blockX = isPerfect ? below.x : left;

      score += 100;
      if (isPerfect) {
        score += 50 + Math.min(streak, 4) * 25;
        if (combo) {
          blockW = Math.min(START_W, below.w + COMBO_GROWTH);
          const center = below.x + below.w / 2;
          const foundationX = tower[0].x;
          blockX = clamp(center - blockW / 2, foundationX, foundationX + START_W - blockW);
          score += 200;
        }
      }

      const placed = makeBlock(
        blockX,
        blockW,
        dropSeed,
        beats[landed]?.label || '',
      );
      tower.push(placed);
      landed += 1;
      flash = 1;
      scoreFlash = 1;
      cameraTargetY = Math.max(0, landed * BLOCK_H - ctx.H * 0.34);

      const screenTop = blockTop + cameraY;
      const edgeY = screenTop + BLOCK_H;
      ctx.sound?.('land');
      ctx.shake?.(2, 120);
      ctx.burst?.({
        x: blockX + blockW / 2,
        y: edgeY,
        count: 8,
        color: 'paper',
        speed: 95,
        spread: Math.PI,
        angle: -Math.PI / 2,
        life: 0.42,
        gravity: 340,
        size: 2.5,
      });

      if (isPerfect) {
        ctx.sound?.('perfect', streak + 1);
        streak += 1;
        ctx.hitstop?.(combo ? 120 : 58);
        if (!ctx.reducedMotion) {
          ripples.push({
            x: blockX,
            y: blockTop,
            w: blockW,
            life: combo ? 0.95 : 0.62,
            maxLife: combo ? 0.95 : 0.62,
            expandMax: combo ? 84 : 34,
          });
        }
        ctx.burst?.({
          x: blockX + blockW / 2,
          y: screenTop,
          count: combo ? 15 : 12,
          color: 'bone',
          speed: combo ? 175 : 145,
          spread: Math.PI * 0.9,
          angle: -Math.PI / 2,
          life: 0.58,
          gravity: 390,
          size: 2.6,
        });
        if (combo) {
          popTexts.push({
            label: '+GROW',
            x: blockX + blockW / 2,
            y: blockTop - 8,
            life: 1.05,
            maxLife: 1.05,
          });
          ctx.shake?.(4, 190);
          ctx.burst?.({
            x: blockX + blockW / 2,
            y: screenTop,
            count: 10,
            color: 'signal',
            speed: 115,
            spread: Math.PI * 0.7,
            angle: -Math.PI / 2,
            life: 0.5,
            gravity: 350,
            size: 2.2,
          });
        }
      } else {
        streak = 0;
      }

      if (landed - 1 < total) ctx.emit('reveal', { index: landed - 1 });
      const run = { score, stat: `${landed} floors stacked` };
      ctx.emit('progress', { value: clamp(landed / total, 0, 1), ...run });
      if (landed === total) {
        ctx.sound?.('win');
        ctx.emit('complete', run);
      }
      spawnBlock();
    },

    draw(g, ctx) {
      const { W, H, palette } = ctx;
      const rise = clamp(cameraY / 1100, 0, 1);
      drawSky(g, W, H, skyColors, rise);
      drawNightSky(g, ctx, cameraY);
      drawBackdrop(g, ctx, skyline, cameraY, parallaxX);

      g.save();
      g.translate(0, cameraY);
      const groundY = H - 62;

      g.fillStyle = palette.ink;
      g.fillRect(0, groundY + 1, W, H);
      g.fillStyle = rgba(palette.bone, 0.15);
      g.fillRect(0, groundY, W, 2);

      for (let i = 0; i < tower.length; i += 1) {
        const block = tower[i];
        const y = groundY - (i + 1) * BLOCK_H;
        if (y + cameraY < -BLOCK_H || y + cameraY > H) continue;
        drawFloorBlock(
          g,
          palette,
          block,
          y,
          i,
          i === tower.length - 1 ? flash : 0,
          false,
          block.x,
          i === tower.length - 1 && streak >= 2 ? 1 : 0,
        );
      }

      for (const ripple of ripples) {
        const t = 1 - ripple.life / ripple.maxLife;
        const expand = 3 + t * (ripple.expandMax || 34);
        g.save();
        g.globalAlpha = 1 - t;
        g.strokeStyle = rgba(palette.bone, 0.76);
        g.lineWidth = 1.5;
        g.strokeRect(
          ripple.x - expand,
          ripple.y - BLOCK_DEPTH - expand,
          ripple.w + BLOCK_DEPTH + expand * 2,
          BLOCK_H + BLOCK_DEPTH + expand * 2,
        );
        g.restore();
      }

      for (const piece of debris) {
        g.save();
        g.translate(piece.x, piece.y);
        g.rotate(piece.rot);
        drawFloorBlock(
          g,
          palette,
          piece.block,
          -BLOCK_H / 2,
          piece.block.seed,
          0,
          true,
          -piece.block.w / 2,
        );
        g.restore();
      }

      if (moving && !finished) {
        const y = groundY - (tower.length + 1) * BLOCK_H;
        drawFloorBlock(g, palette, moving, y, tower.length, 0, true, moving.x, streak >= 2 ? 1 : 0);
        g.strokeStyle = rgba(palette.signal, 0.48);
        g.lineWidth = 1.25;
        g.setLineDash([6, 8]);
        g.beginPath();
        g.moveTo(moving.x + moving.w / 2, y + BLOCK_H + 2);
        g.lineTo(moving.x + moving.w / 2, groundY - tower.length * BLOCK_H);
        g.stroke();
        g.setLineDash([]);
      }
      for (const popup of popTexts) {
        const alpha = clamp(popup.life / popup.maxLife, 0, 1);
        text(g, popup.label, popup.x, popup.y - (1 - alpha) * 34, {
          size: 20,
          face: DISPLAY,
          color: rgba(palette.bone, alpha),
          align: 'center',
          tracking: 1.2,
        });
      }
      g.restore();

      text(g, `SCORE ${score}`, 34, 43, {
        size: 18,
        face: DISPLAY,
        color: scoreFlash > 0 ? palette.bone : rgba(palette.bone, 0.84),
      });
      text(g, '+100 FLOOR  +50+ PERFECT  +200 COMBO', 34, 64, {
        size: 10,
        face: BODY,
        color: rgba(palette.bone, 0.58),
        tracking: 0.7,
      });
      text(g, landed >= total ? `FLOORS ${landed}` : `${landed} / ${total}`, W - 34, 43, {
        size: 20,
        face: DISPLAY,
        color: rgba(palette.bone, 0.88),
        align: 'right',
      });
      text(g, `STREAK ${streak}`, W - 34, 65, {
        size: 12,
        face: BODY,
        color: streak >= 2 ? palette.signal : rgba(palette.bone, 0.55),
        align: 'right',
        tracking: 1,
      });
      if (landed < total) {
        text(g, `${FAIL_LIMIT - misses} MISSES LEFT`, W - 34, 82, {
          size: 10,
          face: BODY,
          color: rgba(palette.bone, 0.45),
          align: 'right',
          tracking: 0.8,
        });
      }
      if (landed >= total) {
        g.fillStyle = rgba(palette.signal, 0.92);
        g.fillRect(W / 2 - 54, 25, 108, 25);
        text(g, 'ENDLESS', W / 2, 43, {
          size: 13,
          face: DISPLAY,
          color: palette.bone,
          align: 'center',
          tracking: 1.5,
        });
      }

      grain(g, W, H, ctx.reducedMotion ? 0.025 : 0.04, ctx.reducedMotion, ctx.frame);
    },
  };
}

function drawSky(g, w, h, colors, rise) {
  const bandH = h / SKY_BANDS;
  for (let band = 0; band < SKY_BANDS; band += 1) {
    const y = band * bandH;
    const vertical = 1 - y / h;
    const grade = clamp(0.18 + rise * 0.52 + vertical * 0.3, 0, 1);
    const index = Math.round(grade * SKY_STEPS);
    g.fillStyle = colors[index] || colors[0];
    g.fillRect(0, y, w, bandH + 1);
  }
}

function drawFloorBlock(g, palette, block, y, index, flash = 0, ghost = false, drawX = block.x, glow = 0) {
  const x = drawX;
  const w = block.w;
  const depth = BLOCK_DEPTH;
  const sideDrop = depth * 0.72;

  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + w, y);
  g.lineTo(x + w, y + BLOCK_H);
  g.lineTo(x, y + BLOCK_H);
  g.closePath();
  g.fillStyle = ghost ? rgba(palette.shadow, 0.64) : mix(palette.shadow, palette.dusk, 0.3);
  g.fill();

  g.save();
  g.beginPath();
  g.rect(x, y, w, BLOCK_H);
  g.clip();
  g.globalAlpha = ghost ? 0.28 : 0.46;
  for (let py = y; py < y + BLOCK_H; py += 32) {
    for (let px = x; px < x + w; px += 32) {
      drawSprite(g, 'floorPlank', px, py, 2);
    }
  }
  g.restore();

  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + depth, y - sideDrop);
  g.lineTo(x + w + depth, y - sideDrop);
  g.lineTo(x + w, y);
  g.closePath();
  g.fillStyle = ghost ? rgba(palette.bone, 0.34) : mix(palette.dusk, palette.bone, 0.58);
  g.fill();

  g.beginPath();
  g.moveTo(x + w, y);
  g.lineTo(x + w + depth, y - sideDrop);
  g.lineTo(x + w + depth, y + BLOCK_H - sideDrop);
  g.lineTo(x + w, y + BLOCK_H);
  g.closePath();
  g.fillStyle = ghost ? rgba(palette.ink, 0.78) : mix(palette.ink, palette.dusk, 0.52);
  g.fill();

  const columns = block.columns || Math.max(1, Math.floor(w / 28));
  const cellW = w / columns;
  const windowH = 10;
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < columns; col += 1) {
      const cell = row * columns + col;
      const lit = block.windows?.[cell] ?? ((index + col + row) % 3 !== 0);
      const wx = x + col * cellW + cellW * 0.27;
      const wy = y + 7 + row * 14;
      const ww = cellW * 0.46;
      if (ww < 3.5) continue;
      g.fillStyle = lit
        ? rgba(palette.bone, ghost ? 0.46 : 0.68 + flash * 0.24)
        : rgba(palette.ink, 0.72);
      g.fillRect(wx, wy, ww, windowH);
    }
  }

  if (block.label && w > 14) {
    g.save();
    g.beginPath();
    g.rect(x + 2, y + 24, Math.max(1, w - 4), BLOCK_H - 25);
    g.clip();
    g.fillStyle = ghost ? rgba(palette.bone, 0.45) : rgba(palette.bone, 0.76);
    g.font = `600 8px ${BODY}`;
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.fillText(block.label, x + 7, y + BLOCK_H - 5, Math.max(1, w - 14));
    g.restore();
  }

  g.strokeStyle = ghost ? rgba(palette.bone, 0.32) : rgba(palette.bone, 0.38);
  g.lineWidth = 1;
  if (w > 4) g.strokeRect(x, y, w, BLOCK_H);
  else {
    g.fillStyle = palette.bone;
    g.fillRect(x, y, w, BLOCK_H);
  }
  if (glow > 0) {
    g.strokeStyle = rgba(palette.bone, 0.42 + Math.sin(index + flash) * 0.12);
    g.lineWidth = 2;
    g.strokeRect(x - 2, y - 2, w + 4, BLOCK_H + 4);
    g.strokeStyle = rgba(palette.bone, 0.2);
    g.lineWidth = 1;
    g.strokeRect(x - 5, y - 5, w + 10, BLOCK_H + 10);
  }
  if (flash > 0) {
    g.fillStyle = rgba(palette.bone, 0.16 * flash);
    g.fillRect(x, y, w, BLOCK_H);
  }
}

const STAR_TILE_H = 640;
const STAR_RATE = 0.24;
const STAR_TILES = new Map();

function getStarTile(tileIndex, width) {
  if (STAR_TILES.has(tileIndex)) return STAR_TILES.get(tileIndex);
  const rand = rng(tileIndex + 8421);
  const stars = Array.from({ length: 42 }, () => ({
    x: 16 + rand() * (width - 32),
    y: tileIndex * STAR_TILE_H + rand() * STAR_TILE_H,
    size: rand() > 0.9 ? 3 : rand() > 0.55 ? 2 : 1,
    phase: rand() * Math.PI * 2,
  }));
  STAR_TILES.set(tileIndex, stars);
  return stars;
}

function drawNightSky(g, ctx, cameraY) {
  const { W, H, palette } = ctx;
  const offsetY = cameraY * STAR_RATE;
  const firstTile = Math.floor(-offsetY / STAR_TILE_H) - 1;
  const lastTile = Math.floor((H - offsetY) / STAR_TILE_H) + 1;

  for (let tile = firstTile; tile <= lastTile; tile += 1) {
    for (const star of getStarTile(tile, W)) {
      const screenY = star.y + offsetY;
      if (screenY < -4 || screenY > H + 4) continue;
      const twinkle = ctx.reducedMotion ? 0 : Math.sin(ctx.time * 1.8 + star.phase) * 0.12;
      g.fillStyle = rgba(palette.bone, 0.46 + twinkle);
      g.fillRect(star.x, screenY, star.size, star.size);
    }
  }

  const moonY = H - 62 - 720 + cameraY * 0.32;
  if (moonY < H + 80 && moonY > -80) {
    const moonX = W * 0.79;
    g.fillStyle = rgba(palette.bone, 0.88);
    g.beginPath();
    g.arc(moonX, moonY, 24, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = rgba(palette.dusk, 0.52);
    g.fillRect(moonX - 10, moonY - 5, 7, 4);
    g.fillRect(moonX + 5, moonY + 7, 5, 5);
    g.fillRect(moonX - 2, moonY + 15, 3, 3);
  }
}

function drawBackdrop(g, ctx, layers, cameraY, parallaxX) {
  const { H, palette } = ctx;
  const baseOffsets = [164, 112, 62];
  const cameraRates = [0.16, 0.32, 0.52];
  for (let layer = 0; layer < layers.length; layer += 1) {
    const ground = H - baseOffsets[layer] + cameraY * cameraRates[layer];
    for (const building of layers[layer]) {
      const x = building.x + parallaxX[layer];
      const y = ground - building.h;
      const depthAlpha = [0.8, 0.9, 0.98][layer];
      g.fillStyle = rgba(layer === 0 ? palette.dusk : palette.ink, depthAlpha);
      g.fillRect(x, y, building.w, building.h + 8);
      for (let row = 0; row < building.rows; row += 1) {
        for (let col = 0; col < building.columns; col += 1) {
          const cell = row * building.columns + col;
          if (!building.windows[cell]) continue;
          const wx = x + 7 + col * 16;
          const wy = y + 10 + row * 21;
          if (wx + 5 < x + building.w && wy + 7 < ground) {
            g.fillStyle = rgba(palette.bone, 0.22 + ((cell + building.seed) % 3) * 0.07);
            g.fillRect(wx, wy, 5, 7);
          }
        }
      }
    }
  }

  const hazeY = H - 74 + cameraY * 0.47;
  g.fillStyle = rgba(palette.dusk, 0.18);
  g.fillRect(parallaxX[2] - 30, hazeY, ctx.W + 60, 24);
}
