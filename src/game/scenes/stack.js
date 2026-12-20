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
 * - A 7px alignment window earns a perfect. Three perfects arm a combo:
 *   the next and later consecutive perfects restore 8% of foundation
 *   width, capped at 300px.
 * - Three complete misses end the run. The 34px minimum floor prevents
 *   a single rough landing from making the remaining timing impossible.
 * - A 75s run limit ends an inactive session. It does not gate resume
 *   content: the results shell still exposes every beat.
 * - Score: 100 per placed floor; a perfect adds 50 plus 25 per prior
 *   consecutive perfect (capped at four); each combo perfect adds 200.
 *
 * The scene owns timing and drawing, never resume copy: only beat labels
 * are read here, while beat text stays in the DOM reveal card.
 */

const BLOCK_H = 44;
const BLOCK_DEPTH = 10;
const START_W = 300;
const BASE_SPEED = 190;
const SPEED_PER_FLOOR = 14;
const MIN_W = 34;
const PERFECT_PX = 7;
const FAIL_LIMIT = 3;
const RUN_LIMIT = 75;
const CAMERA_EASE = 4.5;
const SKY_BANDS = 22;
const SKY_STEPS = 33;
const COMBO_GROWTH = START_W * 0.08;

export function createStack(config) {
  const { beats = [], onDone = () => {} } = config;

  /** Bottom-up floors; each owns its deterministic window pattern. */
  let tower = [];
  let moving = null;
  let debris = [];
  let ripples = [];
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
    moving.speed = BASE_SPEED + landed * SPEED_PER_FLOOR;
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
      stat: `${landed} of ${total} placed`,
      score,
    });
    onDone(outcome, score);
  }

  function createSkyline(ctx) {
    const rand = rng(1177);
    skyline = [];
    for (let i = 0; i < 20; i += 1) {
      const w = 42 + rand() * 86;
      const h = 62 + rand() * 142;
      const x = rand() * (ctx.W + 140) - 70;
      const columns = Math.max(2, Math.floor(w / 17));
      const rows = Math.max(3, Math.floor(h / 22));
      const windows = Array.from({ length: columns * rows }, () => rand() > 0.48);
      skyline.push({ x, w, h, columns, rows, windows, seed: i });
    }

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
      landed = 0;
      misses = 0;
      streak = 0;
      score = 0;
      elapsed = 0;
      cameraY = 0;
      cameraTargetY = 0;
      flash = 0;
      scoreFlash = 0;
      finished = false;
      createSkyline(ctx);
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

      for (const piece of debris) {
        piece.vy += 920 * dt;
        piece.x += piece.vx * dt;
        piece.y += piece.vy * dt;
        piece.rot += piece.spin * dt;
      }
      debris = debris.filter((piece) => piece.y < ctx.H + 360);

      for (const ripple of ripples) ripple.life -= dt;
      ripples = ripples.filter((ripple) => ripple.life > 0);

      if (finished) return;
      if (elapsed >= RUN_LIMIT) {
        ctx.sound('fail');
        finish(ctx, 'end');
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
        ctx.sound('miss');
        ctx.shake?.(6, 260);
        addFallingPiece(moving.x, blockTop, moving.w, dropSeed, moving.dir * 2.4);
        if (misses >= FAIL_LIMIT) {
          ctx.sound('fail');
          finish(ctx, 'end');
          return;
        }
        spawnBlock();
        return;
      }

      if (moving.x < left) {
        addFallingPiece(moving.x, blockTop, left - moving.x, dropSeed + 1, -2.1);
      }
      if (moving.x + moving.w > right) {
        addFallingPiece(right, blockTop, moving.x + moving.w - right, dropSeed + 2, 2.1);
      }

      const isPerfect = Math.abs(moving.x - below.x) <= PERFECT_PX;
      const combo = isPerfect && streak >= 3;
      let blockW = Math.max(MIN_W, overlap);
      let blockX = left;

      score += 100;
      if (isPerfect) {
        score += 50 + Math.min(streak, 4) * 25;
        if (combo) {
          blockW = Math.min(START_W, overlap + COMBO_GROWTH);
          const center = left + overlap / 2;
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
      ctx.sound('land');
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
        ctx.sound('perfect', streak);
        streak += 1;
        ctx.hitstop?.(58);
        if (!ctx.reducedMotion) {
          ripples.push({ x: blockX, y: blockTop, w: blockW, life: 0.62, maxLife: 0.62 });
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
      ctx.emit('progress', { value: clamp(landed / total, 0, 1) });

      if (landed >= total) {
        ctx.sound('win');
        finish(ctx, 'win');
        return;
      }
      spawnBlock();
    },

    draw(g, ctx) {
      const { W, H, palette } = ctx;
      const rise = clamp(cameraTargetY / Math.max(1, total * BLOCK_H * 0.48), 0, 1);
      drawSky(g, W, H, skyColors, rise);
      drawBackdrop(g, ctx, skyline, cameraY);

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
        drawFloorBlock(g, palette, block, y, i, i === tower.length - 1 ? flash : 0);
      }

      for (const ripple of ripples) {
        const t = 1 - ripple.life / ripple.maxLife;
        const expand = 3 + t * 34;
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
        drawFloorBlock(g, palette, moving, y, tower.length, 0, true);
        g.strokeStyle = rgba(palette.signal, 0.48);
        g.lineWidth = 1.25;
        g.setLineDash([6, 8]);
        g.beginPath();
        g.moveTo(moving.x + moving.w / 2, y + BLOCK_H + 2);
        g.lineTo(moving.x + moving.w / 2, groundY - tower.length * BLOCK_H);
        g.stroke();
        g.setLineDash([]);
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
      text(g, `${landed} / ${total}`, W - 34, 43, {
        size: 20,
        face: DISPLAY,
        color: rgba(palette.bone, 0.88),
        align: 'right',
      });
      const status = streak >= 3 ? `COMBO x${streak}` : `${FAIL_LIMIT - misses} misses left`;
      text(g, status, W - 34, 65, {
        size: 12,
        face: BODY,
        color: streak >= 3 ? palette.signal : rgba(palette.bone, 0.55),
        align: 'right',
        tracking: 1,
      });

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

function drawFloorBlock(g, palette, block, y, index, flash = 0, ghost = false, drawX = block.x) {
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
  g.strokeRect(x, y, w, BLOCK_H);
  if (flash > 0) {
    g.fillStyle = rgba(palette.bone, 0.16 * flash);
    g.fillRect(x, y, w, BLOCK_H);
  }
}

function drawBackdrop(g, ctx, buildings, cameraY) {
  const { H, palette } = ctx;
  const ground = H - 62 + cameraY * 0.44;
  for (const building of buildings) {
    const y = ground - building.h;
    g.fillStyle = rgba(palette.ink, 0.86);
    g.fillRect(building.x, y, building.w, building.h);
    for (let row = 0; row < building.rows; row += 1) {
      for (let col = 0; col < building.columns; col += 1) {
        const cell = row * building.columns + col;
        if (!building.windows[cell]) continue;
        const wx = building.x + 7 + col * 16;
        const wy = y + 10 + row * 21;
        if (wx + 5 < building.x + building.w && wy + 7 < ground) {
          g.fillStyle = rgba(palette.bone, 0.28 + ((cell + building.seed) % 3) * 0.08);
          g.fillRect(wx, wy, 5, 7);
        }
      }
    }
  }
}
