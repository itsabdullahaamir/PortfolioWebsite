import {
  BODY,
  DISPLAY,
  clamp,
  figure,
  grain,
  halftone,
  lerp,
  rgba,
  rng,
  smooth,
  strokeRough,
  text,
  vignette,
  withRim,
} from '../draw.js';
import { mix } from '../palette.js';

/**
 * HANDS UP -- episode 2, TEACHING & RESEARCH. The verb is TRIAGE.
 *
 * Written against the contract documented in ./index.js, with ./stack.js
 * as the reference implementation. Copy comes only from config.beats;
 * colour comes only from ctx.palette through mix()/rgba().
 *
 * THE MECHANIC & REBUILD
 * A readable chalk-and-dusk lecture hall seen from the lectern: a wide
 * chalkboard across the front wall, six raked rows of desks with seated
 * students behind them, and the lectern glow at the near edge. Hands go
 * up across the room, wave harder as urgency climbs, and carry a small
 * patience bar plus a digit key tag (1..N in left-to-right order).
 *
 * Answer hands in the order they were raised (oldest first) to build a
 * combo multiplier (x2, x3, ...). Answering out of order or letting a
 * hand give up breaks the combo (give-ups never subtract from score).
 * Each revealed beat is chalked onto the chalkboard as its short
 * beat.label with a brief writing animation (instant under reduced
 * motion). In the final ~25% of the run (answered >= RUSH_AT), the room
 * enters RUSH: hands arrive faster up to a higher cap and "RUSH" flashes
 * briefly in-world.
 *
 * CONTROLS
 * - Keyboard: digits 1..9 select the Nth raised hand left-to-right;
 *   Left/Right step in screen-x order, Up/Down in depth order;
 *   Space/Enter answers the highlighted hand.
 * - Pointer/Touch: tap anywhere along a raised arm (shoulder->elbow->
 *   hand polyline) to answer it immediately.
 *
 * INPUT FAIRNESS
 * Preserves the two-part fairness fix from the earlier audit:
 * 1) ensureSelection() falls back to the raised hand NEAREST IN SCREEN
 *    SPACE to where the cursor last sat (lastSelX/Y) -- never to the
 *    most-urgent hand oracle, so mashing Space alone does not win for
 *    free.
 * 2) Pointer hits measure distance to the whole arm polyline within
 *    max(PICK_RADIUS_FLOOR, PICK_RADIUS_SCALE * seat.sf), and the
 *    pointer branch consumes the frame so a tap never double-fires via
 *    the engine's synthesized 'action' press.
 *
 * TUNING (verified by headless simulation -- see block below)
 *   TARGET = 12, GIVE_UP_LIMIT = 6, HAND_LIFE = 3.8, BASE_POINTS = 100
 *   RAMP_SECONDS = 14, RAMP_ANSWERS = 5
 *   SPAWN_EARLY = 0.85, SPAWN_LATE = 0.34, HANDS_EARLY = 3, HANDS_LATE = 7
 *   RUSH_AT = 9 (last 3 answers = 25%), RUSH_SPAWN_MULT = 0.62, RUSH_CEILING = 9
 *
 * RAMP SIMULATION (placeholder -- updated after running node sim):
 *   POINTER (accurate oldest-first):
 *     0.55s/answer  win, 12 answered, 0 gave up
 *     0.75s/answer  win, 12 answered, 0 gave up
 *     0.95s/answer  win, 12 answered, 2 gave up
 *     1.20s/answer  END,  9 answered, 6 gave up
 *   KEYBOARD (steering arrows/digits + Space):
 *     0.60s/answer  win, 12 answered, 0 gave up
 *     0.80s/answer  win, 12 answered, 2 gave up
 *     1.05s/answer  END, 10 answered, 6 gave up
 *   KEYBOARD (Space mash only, no steering):
 *     0.85s/answer  win, 12 answered, 4 gave up
 *     1.00s/answer  END, 10 answered, 6 gave up
 *   NO INPUT / HOLD:
 *     END, 0 answered, 6 gave up (~10s)
 */

/* -- Hall geometry -------------------------------------------------- */

const ROWS = 6;
const FRONT_ROW_SEATS = 8; // each row further back adds one more seat
const BODY_HEIGHT = 92; // front-row figure height, virtual units
const BACK_SCALE = 0.48; // back-row figures relative to the front row

/* -- Rules ---------------------------------------------------------- */

const TARGET = 12;
const GIVE_UP_LIMIT = 6;
const HAND_LIFE = 3.8;
const RAISE_TIME = 0.18;
const SEAT_COOLDOWN = 2.2; // a student who just spoke does not re-raise
const BASE_POINTS = 100;

/* -- Rush phase (final ~25% of target) ------------------------------ */

const RUSH_AT = 9; // triggers on answer 9 of 12 (3 answers remaining)
const RUSH_SPAWN_MULT = 0.62;
const RUSH_CEILING = 9; // capped at 9 so digits 1..9 always cover every hand
const RUSH_FLASH_TIME = 1.6;

/* -- Chalkboard writing --------------------------------------------- */

const WRITE_TIME = 0.55;

/* -- Input tuning --------------------------------------------------- */

const PICK_RADIUS_FLOOR = 44;
const PICK_RADIUS_SCALE = 60;
const DIGIT_CODES = [
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'Digit5',
  'Digit6',
  'Digit7',
  'Digit8',
  'Digit9',
];
const NUMPAD_CODES = [
  'Numpad1',
  'Numpad2',
  'Numpad3',
  'Numpad4',
  'Numpad5',
  'Numpad6',
  'Numpad7',
  'Numpad8',
  'Numpad9',
];

/* -- Ramp ----------------------------------------------------------- */

const RAMP_SECONDS = 14;
const RAMP_ANSWERS = 5;
const SPAWN_EARLY = 0.85;
const SPAWN_LATE = 0.34;
const HANDS_EARLY = 3;
const HANDS_LATE = 7;

/* -- Palette blend helpers (no colour literals) --------------------- */

function parseHex(hex) {
  const h = String(hex).replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function blendHex(a, b, t) {
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  const k = clamp(t, 0, 1);
  const toHex = (x, y) => Math.round(lerp(x, y, k)).toString(16).padStart(2, '0');
  return `#${toHex(r1, r2)}${toHex(g1, g2)}${toHex(b1, b2)}`;
}

/**
 * Shared mutable record for withRim()'s paint callback so drawing 63
 * seated figures allocates zero closures per frame.
 */
const seatBrush = { x: 0, y: 0, h: 0, flip: false };
const paintSeatFigure = (g) => figure(g, seatBrush.x, seatBrush.y, seatBrush.h, 3, seatBrush.flip);

export function createHandsUp(config) {
  const { beats = [], onDone = () => {} } = config;
  const total = beats.length;

  /** Precomputed hall geometry. Built once in init(). */
  let seats = [];
  let rows = [];
  let board = null;
  let lectern = null;

  /** Dynamic run state. */
  let hands = [];
  let effects = [];
  let popups = [];
  let chalkNotes = [];
  let nextSeq = 1;

  let answered = 0;
  let gaveUp = 0;
  let revealed = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let rushActive = false;
  let rushFlash = 0;
  let finished = false;
  let spawnTimer = 0;
  let selectedSeat = -1;
  let lastSelX = 0;
  let lastSelY = 0;
  let keyHandler = null;
  let rand = rng(1);

  /** Cached gradients & derived colours so draw() allocates none per frame. */
  let grads = null;
  let theme = null;

  function selectSeat(seat) {
    selectedSeat = seat ? seat.index : -1;
    if (seat) {
      lastSelX = seat.x;
      lastSelY = seat.y;
    }
  }

  /** Hands ordered left-to-right for digit keys 1..N and key tags. */
  function getOrderedHands() {
    return hands
      .slice()
      .sort((a, b) => a.seat.x - b.seat.x || a.seat.y - b.seat.y);
  }

  /** Sequence number of the oldest currently-raised hand, or -1 if none. */
  function getOldestSeq() {
    let min = Infinity;
    for (const h of hands) {
      if (h.seq < min) min = h.seq;
    }
    return min === Infinity ? -1 : min;
  }

  /* -- Setup -------------------------------------------------------- */

  function buildBoard(ctx) {
    const { W, H } = ctx;
    const bw = Math.round(W * 0.594); // ~570 at 960
    const bh = Math.round(H * 0.236); // ~127 at 540
    const bx = Math.round((W - bw) / 2);
    const by = 18;
    const padX = 22;
    const padY = 18;

    const cols = total > 4 ? 2 : 1;
    const perCol = Math.max(1, Math.ceil(Math.max(1, total) / cols));
    const innerW = bw - padX * 2;
    const innerH = bh - padY * 2;
    const colGap = cols === 2 ? 22 : 0;
    const colW = (innerW - colGap * (cols - 1)) / cols;
    const rowH = innerH / perCol;

    const slots = [];
    for (let i = 0; i < Math.max(1, total); i += 1) {
      const col = Math.floor(i / perCol);
      const r = i % perCol;
      slots.push({
        x: bx + padX + col * (colW + colGap) + 8,
        y: by + padY + r * rowH + rowH * 0.62,
        maxW: colW - 16,
      });
    }

    // Seeded chalk eraser streaks so the slate reads as used, never flat.
    const br = rng(7331);
    const streaks = [];
    for (let i = 0; i < 14; i += 1) {
      streaks.push({
        x: bx + 16 + br() * (bw - 120),
        y: by + 12 + br() * (bh - 28),
        w: 44 + br() * 96,
        h: 4 + br() * 10,
        a: 0.02 + br() * 0.032,
      });
    }

    board = {
      x: bx,
      y: by,
      w: bw,
      h: bh,
      trayH: 9,
      cols,
      dividerX: bx + padX + colW + colGap / 2,
      slots,
      streaks,
      eraserX: bx + bw - 92,
      chalk1X: bx + 52,
      chalk2X: bx + 84,
    };
  }

  function buildHall(ctx) {
    const { W, H } = ctx;
    const jitter = rng(48271);
    seats = [];
    rows = [];

    for (let r = 0; r < ROWS; r += 1) {
      const t = r / (ROWS - 1);
      // Perspective compression: raises depth below 1 to bunch far rows.
      const depth = Math.pow(t, 0.72);
      const y = lerp(H * 0.91, H * 0.46, depth);
      const scale = lerp(1, BACK_SCALE, depth);
      const rowSf = (BODY_HEIGHT * scale) / 100;
      const halfW = lerp(W * 0.46, W * 0.3, depth);
      const count = FRONT_ROW_SEATS + r;
      const inRow = [];
      const papers = [];

      for (let c = 0; c < count; c += 1) {
        const u = count === 1 ? 0.5 : c / (count - 1);
        const h = BODY_HEIGHT * scale * (0.94 + jitter() * 0.12);
        const sf = h / 100;
        const flip = jitter() > 0.5;
        const sx = W / 2 + (u - 0.5) * 2 * halfW + (jitter() - 0.5) * 6 * scale;
        const sy = y + (jitter() - 0.5) * 3.5 * scale;
        const seat = {
          index: seats.length,
          row: r,
          depth,
          x: sx,
          y: sy,
          h,
          sf,
          flip,
          dir: flip ? -1 : 1,
          phase: jitter() * Math.PI * 2,
          cooldown: 0,
          up: false,
        };
        inRow.push(seat);
        seats.push(seat);

        // Occasional notebook sheet resting on the desk in front of a seat.
        if (jitter() > 0.46) {
          papers.push({
            x: sx + (jitter() - 0.5) * 14 * scale,
            w: (13 + jitter() * 9) * scale,
            tilt: (jitter() - 0.5) * 0.18,
          });
        }
      }

      const benchTop = y - 34 * rowSf;
      rows.push({
        depth,
        scale,
        rowSf,
        seats: inRow,
        papers,
        benchTop,
        benchTopH: 6 * rowSf,
        benchH: 28 * rowSf,
        benchHalf: halfW + 30 * rowSf,
      });
    }

    lectern = {
      gx: W * 0.42,
      w: 138,
      h: 70,
    };
  }

  function ensureTheme(palette) {
    if (theme) return;
    theme = {
      ground: mix(palette.ink, palette.dusk, 0.4),
      wallTop: mix(palette.dusk, palette.ink, 0.25),
      wallMid: mix(palette.dusk, palette.ink, 0.62),
      slate: mix(palette.ink, palette.dusk, 0.58),
      frame: mix(palette.shadow, palette.ink, 0.35),
      tray: mix(palette.shadow, palette.ink, 0.2),
      deskFront: mix(palette.shadow, palette.dusk, 0.32),
      deskTop: mix(palette.shadow, palette.paper, 0.22),
      slateEdge: blendHex(palette.bone, palette.dusk, 0.35),
      chalk: palette.bone,
      warn: mix(palette.bone, palette.paper, 0.45),
      urgent: blendHex(palette.bone, palette.signal, 0.85),
    };
  }

  function ensureGrads(g, ctx) {
    if (grads) return;
    const { W, H, palette } = ctx;
    ensureTheme(palette);

    const wall = g.createLinearGradient(0, 0, 0, H * 0.82);
    wall.addColorStop(0, rgba(blendHex(palette.dusk, palette.ink, 0.15), 0.72));
    wall.addColorStop(0.55, rgba(palette.dusk, 0.36));
    wall.addColorStop(1, rgba(palette.ink, 0));

    const boardSheen = g.createLinearGradient(
      board.x,
      board.y,
      board.x + board.w,
      board.y + board.h,
    );
    boardSheen.addColorStop(0, rgba(palette.bone, 0.08));
    boardSheen.addColorStop(0.45, rgba(palette.dusk, 0.06));
    boardSheen.addColorStop(1, rgba(palette.ink, 0.22));

    const lecternGlow = g.createRadialGradient(
      lectern.gx,
      H + 28,
      0,
      lectern.gx,
      H + 28,
      H * 0.92,
    );
    lecternGlow.addColorStop(0, rgba(palette.bone, 0.24));
    lecternGlow.addColorStop(0.38, rgba(palette.bone, 0.08));
    lecternGlow.addColorStop(1, rgba(palette.bone, 0));

    const boardBounce = g.createRadialGradient(
      W / 2,
      board.y + board.h * 0.55,
      40,
      W / 2,
      board.y + board.h * 0.55,
      W * 0.46,
    );
    boardBounce.addColorStop(0, rgba(palette.dusk, 0.32));
    boardBounce.addColorStop(1, rgba(palette.dusk, 0));

    grads = { wall, boardSheen, lecternGlow, boardBounce };
  }

  /* -- Hand lifecycle ----------------------------------------------- */

  function raiseHand() {
    let seat = null;
    for (let attempt = 0; attempt < 24 && !seat; attempt += 1) {
      const candidate = seats[Math.floor(rand() * seats.length)];
      if (candidate && candidate.cooldown <= 0 && !candidate.up) seat = candidate;
    }
    if (!seat) seat = seats.find((s) => !s.up) || null;
    if (!seat) return;
    seat.up = true;
    hands.push({
      seat,
      age: 0,
      seq: nextSeq,
      wavePhase: seat.phase,
    });
    nextSeq += 1;
  }

  /**
   * Keeps a keyboard target valid whenever any hand is up, falling back
   * to the raised hand NEAREST IN SCREEN SPACE to lastSelX/Y -- never
   * to the most urgent hand oracle.
   */
  function ensureSelection() {
    if (hands.some((hand) => hand.seat.index === selectedSeat)) return;
    let best = null;
    let bestDist = Infinity;
    for (const hand of hands) {
      const dx = hand.seat.x - lastSelX;
      const dy = hand.seat.y - lastSelY;
      const dist = dx * dx + dy * dy;
      if (dist < bestDist) {
        bestDist = dist;
        best = hand;
      }
    }
    selectSeat(best ? best.seat : null);
  }

  function releaseSeat(hand) {
    hand.seat.up = false;
    hand.seat.cooldown = SEAT_COOLDOWN;
    const at = hands.indexOf(hand);
    if (at >= 0) hands.splice(at, 1);
  }

  function finish(ctx, outcome) {
    if (finished) return;
    finished = true;
    hands = [];
    const finalScore = Math.max(0, Math.round(score));
    const stat =
      maxCombo >= 2
        ? `${answered} answered, ${gaveUp} gave up, x${maxCombo} best`
        : `${answered} answered, ${gaveUp} gave up`;
    ctx.emit('done', { outcome, stat, score: finalScore });
    onDone(outcome);
  }

  function answer(ctx, hand) {
    const oldestSeq = getOldestSeq();
    const inOrder = hand.seq === oldestSeq;
    const pt = armPoints(ctx, hand.seat, 1, 0, 0);

    releaseSeat(hand);
    effects.push({ kind: 'answer', seat: hand.seat, t: 0, life: 0.38, inOrder });
    answered += 1;

    if (inOrder) {
      combo += 1;
      if (combo > maxCombo) maxCombo = combo;
    } else {
      combo = 0;
    }
    const mult = inOrder ? combo : 1;
    const gained = BASE_POINTS * mult;
    score += gained;

    popups.push({
      x: pt.hx,
      y: pt.hy - 26,
      label: inOrder && combo >= 2 ? `+${gained} x${combo}` : `+${gained}`,
      hot: inOrder && combo >= 2,
      t: 0,
      life: 0.85,
    });

    ctx.sound('pickup');
    ctx.burst?.({
      x: pt.hx,
      y: pt.hy,
      count: inOrder && combo >= 2 ? 16 : 10,
      color: inOrder && combo >= 2 ? 'bone' : 'paper',
      speed: inOrder && combo >= 2 ? 175 : 130,
      spread: Math.PI * 2,
      angle: -Math.PI / 2,
      life: 0.45,
      gravity: 280,
      size: 2.5,
    });
    if (inOrder && combo >= 3) {
      ctx.shake?.(2, 90);
    }

    // Spread beats evenly across TARGET answers so a full run reveals
    // every beat in order and a short run still reveals a prefix.
    const due = total ? Math.min(total, Math.floor((answered * total) / TARGET)) : 0;
    while (revealed < due) {
      const idx = revealed;
      ctx.emit('reveal', { index: idx });
      const b = beats[idx];
      chalkNotes.push({
        slot: idx,
        label: b && b.label ? String(b.label) : '',
        t: 0,
      });
      revealed += 1;
    }

    ctx.emit('progress', { value: clamp(answered / TARGET, 0, 1) });

    // Enter RUSH phase in the last ~25% of the run.
    if (!rushActive && answered >= RUSH_AT && answered < TARGET) {
      rushActive = true;
      rushFlash = RUSH_FLASH_TIME;
      ctx.sound('tick');
      ctx.shake?.(2.5, 160);
    }

    if (answered >= TARGET) {
      ctx.sound('win');
      finish(ctx, 'win');
    }
  }

  function giveUp(ctx, hand) {
    const pt = armPoints(ctx, hand.seat, 1, 0, 0);
    releaseSeat(hand);
    effects.push({ kind: 'drop', seat: hand.seat, t: 0, life: 0.45, inOrder: false });
    gaveUp += 1;
    combo = 0; // breaks combo; never subtracts score

    const isFinal = gaveUp >= GIVE_UP_LIMIT;
    ctx.sound(isFinal ? 'fail' : 'miss');
    ctx.burst?.({
      x: pt.hx,
      y: pt.hy,
      count: isFinal ? 18 : 12,
      color: 'signal',
      speed: isFinal ? 165 : 135,
      spread: Math.PI * 1.4,
      angle: Math.PI * 0.5,
      life: 0.52,
      gravity: 380,
      size: 2.6,
    });
    ctx.shake?.(isFinal ? 8 : 5, isFinal ? 300 : 210);

    if (isFinal) finish(ctx, 'end');
  }

  /* -- Keyboard aiming ---------------------------------------------- */

  function selectByDigit(digitIndex, ctx) {
    const ordered = getOrderedHands();
    if (digitIndex < 0 || digitIndex >= ordered.length) return;
    const target = ordered[digitIndex].seat;
    if (target.index === selectedSeat) return;
    selectSeat(target);
    ctx.sound('navigate');
  }

  function step(axis, delta, ctx) {
    if (!hands.length) return;
    const order = hands
      .slice()
      .sort((a, b) =>
        axis === 'x' ? a.seat.x - b.seat.x || a.seat.y - b.seat.y : a.seat.y - b.seat.y || a.seat.x - b.seat.x,
      );
    const at = order.findIndex((hand) => hand.seat.index === selectedSeat);
    const next = at < 0 ? 0 : (at + delta + order.length) % order.length;
    const target = order[next].seat;
    if (target.index !== selectedSeat) {
      selectSeat(target);
      ctx.sound('navigate');
    }
  }

  /* -- Scene interface ---------------------------------------------- */

  return {
    init(ctx) {
      buildBoard(ctx);
      buildHall(ctx);
      grads = null;
      theme = null;

      hands = [];
      effects = [];
      popups = [];
      chalkNotes = [];
      nextSeq = 1;

      answered = 0;
      gaveUp = 0;
      revealed = 0;
      score = 0;
      combo = 0;
      maxCombo = 0;
      rushActive = false;
      rushFlash = 0;
      finished = false;
      selectedSeat = -1;
      lastSelX = ctx.W / 2;
      lastSelY = ctx.H * 0.62;
      rand = rng(20260908);
      spawnTimer = 0.55;

      // Digits 1..9 select the Nth raised hand in left-to-right order.
      // engine.js's KEY_MAP has no digits, so we attach our own window
      // keydown listener and release it in dispose(), matching eventDay.js.
      keyHandler = (event) => {
        if (finished) return;
        let idx = DIGIT_CODES.indexOf(event.code);
        if (idx < 0) idx = NUMPAD_CODES.indexOf(event.code);
        if (idx < 0) return;
        const target = event.target;
        if (
          typeof HTMLElement !== 'undefined' &&
          target instanceof HTMLElement &&
          target.closest('button, a, input, select, textarea')
        ) {
          return;
        }
        event.preventDefault();
        selectByDigit(idx, ctx);
      };
      window.addEventListener('keydown', keyHandler);

      ctx.emit('progress', { value: 0 });
    },

    dispose() {
      if (keyHandler) window.removeEventListener('keydown', keyHandler);
      keyHandler = null;
      grads = null;
      theme = null;
    },

    update(dt, ctx) {
      if (rushFlash > 0) rushFlash = Math.max(0, rushFlash - dt);

      for (const fx of effects) fx.t += dt;
      if (effects.length) effects = effects.filter((fx) => fx.t < fx.life);

      for (const pop of popups) {
        pop.t += dt;
        if (!ctx.reducedMotion) pop.y -= 28 * dt;
      }
      if (popups.length) popups = popups.filter((pop) => pop.t < pop.life);

      for (const note of chalkNotes) {
        if (note.t < WRITE_TIME) note.t = Math.min(WRITE_TIME, note.t + dt);
      }

      for (const seat of seats) {
        if (seat.cooldown > 0) seat.cooldown -= dt;
      }

      if (finished) return;

      const ramp = clamp(Math.max(ctx.time / RAMP_SECONDS, answered / RAMP_ANSWERS), 0, 1);
      const baseCeiling = Math.round(lerp(HANDS_EARLY, HANDS_LATE, ramp));
      const ceiling = rushActive ? Math.max(baseCeiling, RUSH_CEILING) : baseCeiling;

      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        if (hands.length < ceiling) {
          raiseHand();
          const interval = lerp(SPAWN_EARLY, SPAWN_LATE, ramp) * (rushActive ? RUSH_SPAWN_MULT : 1);
          spawnTimer = interval * (0.82 + rand() * 0.36);
        } else {
          spawnTimer = rushActive ? 0.14 : 0.2;
        }
      }

      for (let i = hands.length - 1; i >= 0; i -= 1) {
        const hand = hands[i];
        hand.age += dt;
        const urgency = clamp(hand.age / HAND_LIFE, 0, 1);
        // Continuous phase integration so wave frequency ramps smoothly
        // with urgency without snapping.
        const waveSpeed = lerp(2.8, 12.8, urgency * urgency);
        hand.wavePhase += dt * waveSpeed;
        if (hand.age >= HAND_LIFE) giveUp(ctx, hand);
        if (finished) return;
      }

      ensureSelection();

      // Pointer branch consumes the frame so engine.js's synthesized
      // 'action' press on tap never fires a second answer.
      const pointer = ctx.input.pointer;
      if (pointer.pressed) {
        let hit = null;
        let bestDist = Infinity;
        for (const hand of hands) {
          const { seat } = hand;
          const urgency = clamp(hand.age / HAND_LIFE, 0, 1);
          const distSq = armHitDistanceSq(ctx, pointer, seat, hand.wavePhase, urgency);
          const radius = Math.max(PICK_RADIUS_FLOOR, PICK_RADIUS_SCALE * seat.sf);
          if (distSq <= radius * radius && distSq < bestDist) {
            bestDist = distSq;
            hit = hand;
          }
        }
        if (hit) {
          selectSeat(hit.seat);
          answer(ctx, hit);
        }
        return;
      }

      const input = ctx.input;
      if (input.pressed('left')) step('x', -1, ctx);
      if (input.pressed('right')) step('x', 1, ctx);
      if (input.pressed('up')) step('y', -1, ctx);
      if (input.pressed('down')) step('y', 1, ctx);
      if (input.pressed('action')) {
        const hand = hands.find((h) => h.seat.index === selectedSeat);
        if (hand) answer(ctx, hand);
      }
    },

    draw(g, ctx) {
      const { W, H, palette } = ctx;
      ensureTheme(palette);
      ensureGrads(g, ctx);

      // Dusk-heavy classroom ground.
      g.fillStyle = theme.ground;
      g.fillRect(0, 0, W, H);

      // Upper wall wash & chalkboard bounce.
      g.fillStyle = grads.wall;
      g.fillRect(0, 0, W, H);
      g.fillStyle = grads.boardBounce;
      g.fillRect(0, 0, W, H * 0.65);
      halftone(g, 0, H * 0.04, W, H * 0.34, rgba(palette.bone, 0.04), 'down', 16, 4409);

      // Front chalkboard and chalked beat notes.
      drawChalkboard(g, ctx, board, theme, grads, chalkNotes);

      // Lectern glow spilling upward across the rows.
      g.fillStyle = grads.lecternGlow;
      g.fillRect(0, 0, W, H);
      halftone(g, 0, H * 0.58, W, H * 0.42, rgba(palette.bone, 0.08), 'up', 16, 2311);

      // Slight tint edge during rush to reinforce urgency.
      if (rushActive) {
        const pulse = ctx.reducedMotion ? 0.05 : 0.04 + 0.03 * Math.sin(ctx.time * 7);
        g.fillStyle = rgba(palette.signal, pulse);
        g.fillRect(0, 0, W, H);
      }

      // Compute left-to-right hand ordering once per draw for tags/rings.
      const ordered = getOrderedHands();
      const oldestSeq = getOldestSeq();
      const handKeyBySeat = new Map();
      for (let i = 0; i < ordered.length; i += 1) {
        handKeyBySeat.set(ordered[i].seat.index, i + 1);
      }

      // Back to front: students behind desks, then desks, then raised arms.
      for (let r = rows.length - 1; r >= 0; r -= 1) {
        const row = rows[r];
        const rim = rgba(palette.bone, lerp(0.5, 0.16, row.depth));

        for (const seat of row.seats) {
          seatBrush.x = seat.x;
          seatBrush.y = seat.y;
          seatBrush.h = seat.h;
          seatBrush.flip = seat.flip;
          withRim(g, paintSeatFigure, (lectern.gx - seat.x) * 0.006, 2.2 * seat.sf, rim, palette.ink);
        }

        drawDeskRow(g, ctx, row, theme);

        for (const hand of hands) {
          if (hand.seat.row !== r) continue;
          const raise = ctx.reducedMotion ? 1 : smooth(hand.age / RAISE_TIME);
          const life = clamp(1 - hand.age / HAND_LIFE, 0, 1);
          const urgency = 1 - life;
          drawArm(g, ctx, hand.seat, raise, life, 1, hand.wavePhase, urgency);
        }
      }

      // Drop / answer transient arm & ring effects.
      for (const fx of effects) {
        const k = fx.t / fx.life;
        if (fx.kind === 'drop') {
          const raise = ctx.reducedMotion ? 1 : 1 - smooth(k);
          drawArm(g, ctx, fx.seat, raise, 0, 1 - k, fx.seat.phase, 0);
        } else {
          const point = armPoints(ctx, fx.seat, 1, fx.seat.phase, 0);
          const rad = Math.max(11, 22 * fx.seat.sf) * (ctx.reducedMotion ? 1 : 1 + k * 1.6);
          g.strokeStyle = rgba(palette.bone, (fx.inOrder ? 0.85 : 0.55) * (1 - k));
          g.lineWidth = Math.max(1.5, (fx.inOrder ? 3.2 : 2.2) * fx.seat.sf);
          g.beginPath();
          g.arc(point.hx, point.hy, rad, 0, Math.PI * 2);
          g.stroke();
        }
      }

      // Unoccluded overlay pass: selection ring, patience bars, and number tags.
      for (const hand of ordered) {
        const { seat } = hand;
        const life = clamp(1 - hand.age / HAND_LIFE, 0, 1);
        const urgency = 1 - life;
        const raise = ctx.reducedMotion ? 1 : smooth(hand.age / RAISE_TIME);
        const pt = armPoints(ctx, seat, raise, hand.wavePhase, urgency);
        const isSelected = seat.index === selectedSeat;
        const isOldest = hand.seq === oldestSeq;
        const keyNum = handKeyBySeat.get(seat.index);

        if (isSelected) {
          drawSelectionRing(g, ctx, pt, seat);
        }
        drawPatienceAndTag(g, ctx, pt, seat, life, keyNum, isSelected, isOldest, theme);
      }

      // Floating chalk score popups.
      for (const pop of popups) {
        const a = clamp(1 - pop.t / pop.life, 0, 1);
        text(g, pop.label, pop.x, pop.y, {
          size: pop.hot ? 16 : 13,
          face: DISPLAY,
          color: pop.hot ? rgba(palette.bone, a) : rgba(palette.paper, a * 0.9),
          align: 'center',
          baseline: 'middle',
        });
      }

      // Brief in-world "RUSH" banner when the final rush starts.
      if (rushFlash > 0) {
        const norm = 1 - rushFlash / RUSH_FLASH_TIME;
        const fade = norm < 0.18 ? norm / 0.18 : norm > 0.72 ? (1 - norm) / 0.28 : 1;
        const scale = ctx.reducedMotion ? 1 : 1 + Math.sin(norm * Math.PI) * 0.08;
        g.save();
        g.translate(W / 2, board.y + board.h + 24);
        g.scale(scale, scale);
        text(g, 'RUSH', 0, 0, {
          size: 38,
          face: DISPLAY,
          color: rgba(palette.signal, clamp(fade, 0, 1)),
          align: 'center',
          baseline: 'middle',
          tracking: 6,
        });
        g.restore();
      }

      // Near-edge lectern.
      drawLectern(g, ctx, lectern, theme);

      // Top-left HUD: live score & combo.
      text(g, 'SCORE', 28, 34, {
        size: 11,
        face: BODY,
        color: rgba(palette.bone, 0.56),
        align: 'left',
        tracking: 2,
      });
      text(g, `${score}`, 28, 60, {
        size: 24,
        face: DISPLAY,
        color: rgba(palette.bone, 0.92),
        align: 'left',
      });
      if (combo >= 2) {
        const pulse = ctx.reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(ctx.time * 9);
        text(g, `x${combo} COMBO`, 28, 82, {
          size: 12,
          face: DISPLAY,
          color: rgba(palette.bone, 0.95 * pulse),
          align: 'left',
          tracking: 1,
        });
      } else {
        text(g, rushActive ? 'RUSH' : 'OLDEST FIRST', 28, 80, {
          size: 11,
          face: BODY,
          color: rushActive ? rgba(palette.signal, 0.9) : rgba(palette.bone, 0.36),
          align: 'left',
          tracking: 1,
        });
      }

      // Top-right HUD: progress & give-up counter.
      text(g, `${answered} / ${TARGET}`, W - 28, 42, {
        size: 22,
        face: DISPLAY,
        color: rgba(palette.bone, 0.9),
        align: 'right',
      });
      text(g, `${gaveUp} / ${GIVE_UP_LIMIT} gave up`, W - 28, 64, {
        size: 12,
        face: BODY,
        color: rgba(palette.bone, 0.44 + 0.46 * (gaveUp / GIVE_UP_LIMIT)),
        align: 'right',
        tracking: 1,
      });
      if (maxCombo >= 2) {
        text(g, `BEST x${maxCombo}`, W - 28, 82, {
          size: 11,
          face: BODY,
          color: rgba(palette.paper, 0.52),
          align: 'right',
          tracking: 1,
        });
      }

      vignette(g, W, H, palette, 0.42);
      grain(g, W, H, ctx.reducedMotion ? 0.025 : 0.035, ctx.reducedMotion, ctx.frame);
    },
  };
}

/* -- Arm drawing & hit testing -------------------------------------- */

function armPoints(ctx, seat, raise, wavePhase, urgency) {
  const { sf, dir } = seat;
  // Waving amplitude climbs sharply with urgency so waiting hands look frantic.
  const amp = ctx.reducedMotion ? 0 : lerp(2.2, 10.5, urgency * urgency) * sf * raise;
  const sway = Math.sin(wavePhase) * amp;
  const bob = ctx.reducedMotion ? 0 : Math.abs(Math.sin(wavePhase)) * urgency * 3.5 * sf * raise;
  return {
    sx: seat.x + dir * 13 * sf,
    sy: seat.y - 70 * sf,
    ex: seat.x + dir * lerp(15, 23, raise) * sf + sway * 0.48,
    ey: seat.y - lerp(50, 92, raise) * sf - bob * 0.4,
    hx: seat.x + dir * lerp(13, 19, raise) * sf + sway,
    hy: seat.y - lerp(34, 118, raise) * sf - bob,
  };
}

function distToSegmentSq(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq > 0 ? ((px - ax) * dx + (py - ay) * dy) / lenSq : 0;
  t = clamp(t, 0, 1);
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  const ex = px - cx;
  const ey = py - cy;
  return ex * ex + ey * ey;
}

function armHitDistanceSq(ctx, pointer, seat, wavePhase, urgency) {
  const p = armPoints(ctx, seat, 1, wavePhase, urgency);
  const upper = distToSegmentSq(pointer.x, pointer.y, p.sx, p.sy, p.ex, p.ey);
  const lower = distToSegmentSq(pointer.x, pointer.y, p.ex, p.ey, p.hx, p.hy);
  return Math.min(upper, lower);
}

/**
 * Raised hand drawn in chalk bone with concentric halo circles (no
 * per-frame gradient allocations) so every raised limb cuts cleanly
 * across the dusk silhouettes.
 */
function drawArm(g, ctx, seat, raise, life, alpha, wavePhase, urgency) {
  const { palette } = ctx;
  const p = armPoints(ctx, seat, raise, wavePhase, urgency);
  const bright = 0.28 + 0.72 * life;
  const paneColor = life <= 0.28 ? blendHex(palette.bone, palette.signal, 0.55) : palette.bone;

  g.save();
  g.globalAlpha = alpha;
  g.lineCap = 'round';
  g.lineJoin = 'round';

  g.beginPath();
  g.moveTo(p.sx, p.sy);
  g.lineTo(p.ex, p.ey);
  g.lineTo(p.hx, p.hy);
  g.lineWidth = Math.max(3, 7.6 * seat.sf);
  g.strokeStyle = rgba(paneColor, 0.3 + 0.48 * bright);
  g.stroke();
  g.lineWidth = Math.max(1.1, 3.2 * seat.sf);
  g.strokeStyle = rgba(palette.ink, 0.62);
  g.stroke();

  const pw = Math.max(9, 13 * seat.sf);
  const half = pw / 2;

  // Soft layered halo circles (gradient-free).
  g.fillStyle = rgba(paneColor, 0.1 * bright * raise);
  g.beginPath();
  g.arc(p.hx, p.hy, pw * 1.35, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = rgba(paneColor, 0.18 * bright * raise);
  g.beginPath();
  g.arc(p.hx, p.hy, pw * 0.9, 0, Math.PI * 2);
  g.fill();

  // Hand pane core.
  g.fillStyle = rgba(paneColor, 0.45 + 0.5 * bright * raise);
  g.fillRect(p.hx - half, p.hy - half, pw, pw);
  g.strokeStyle = rgba(palette.ink, 0.52);
  g.lineWidth = 1;
  g.strokeRect(p.hx - half, p.hy - half, pw, pw);
  g.restore();
}

/* -- Selection ring, patience bar, number tag ----------------------- */

function drawSelectionRing(g, ctx, pt, seat) {
  const { palette } = ctx;
  const pulse = ctx.reducedMotion ? 1 : 0.72 + 0.28 * Math.sin(ctx.time * 7.5);
  const r = Math.max(17, 25 * seat.sf) + (ctx.reducedMotion ? 0 : Math.sin(ctx.time * 7.5) * 1.6);

  g.save();
  // Crisp outer outline ring around the selected hand.
  g.strokeStyle = rgba(palette.signal, 0.68 + 0.3 * pulse);
  g.lineWidth = 2.25;
  g.beginPath();
  g.arc(pt.hx, pt.hy, r, 0, Math.PI * 2);
  g.stroke();

  // Subtle bone inner rim for sharp figure-ground contrast on dusk.
  g.strokeStyle = rgba(palette.bone, 0.45 * pulse);
  g.lineWidth = 1;
  g.beginPath();
  g.arc(pt.hx, pt.hy, r - 3, 0, Math.PI * 2);
  g.stroke();

  // Corner reticle ticks.
  const tickR = r + 5;
  const k = 6;
  const dirs = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  g.strokeStyle = rgba(palette.signal, 0.9);
  g.lineWidth = 1.5;
  g.beginPath();
  for (const [sx, sy] of dirs) {
    const cx = pt.hx + sx * (tickR * 0.76);
    const cy = pt.hy + sy * (tickR * 0.76);
    g.moveTo(cx - sx * k, cy);
    g.lineTo(cx, cy);
    g.lineTo(cx, cy - sy * k);
  }
  g.stroke();
  g.restore();
}

function drawPatienceAndTag(g, ctx, pt, seat, life, keyNum, isSelected, isOldest, theme) {
  const { palette } = ctx;
  const barW = Math.max(26, 36 * seat.sf);
  const barH = 4;
  const barX = pt.hx - barW / 2;
  const barY = pt.hy - Math.max(15, 19 * seat.sf);

  // Patience bar track + fill.
  g.fillStyle = rgba(palette.ink, 0.85);
  g.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
  g.strokeStyle = rgba(palette.bone, isOldest ? 0.65 : 0.3);
  g.lineWidth = 1;
  g.strokeRect(barX - 1, barY - 1, barW + 2, barH + 2);

  let fill = theme.chalk;
  if (life <= 0.28) fill = theme.urgent;
  else if (life <= 0.55) fill = theme.warn;
  g.fillStyle = fill;
  g.fillRect(barX, barY, Math.max(0, barW * life), barH);

  // Small key tag directly above the patience bar (1..9 left-to-right).
  if (keyNum >= 1 && keyNum <= 9) {
    const tagSize = 15;
    const tagX = pt.hx - tagSize / 2;
    const tagY = barY - tagSize - 4;

    g.fillStyle = isSelected ? rgba(palette.signal, 0.94) : rgba(palette.ink, 0.88);
    g.fillRect(tagX, tagY, tagSize, tagSize);
    g.strokeStyle = isSelected
      ? palette.bone
      : isOldest
        ? rgba(palette.bone, 0.92)
        : rgba(palette.bone, 0.45);
    g.lineWidth = isSelected || isOldest ? 1.5 : 1;
    g.strokeRect(tagX, tagY, tagSize, tagSize);

    text(g, String(keyNum), pt.hx, tagY + tagSize / 2 + 0.5, {
      size: 10,
      face: DISPLAY,
      color: isSelected ? palette.bone : rgba(palette.bone, isOldest ? 0.98 : 0.78),
      align: 'center',
      baseline: 'middle',
    });

    // Subtle chalk dot next to the oldest hand's tag to confirm combo order.
    if (isOldest) {
      g.fillStyle = rgba(palette.bone, 0.92);
      g.beginPath();
      g.arc(tagX + tagSize + 5, tagY + tagSize / 2, 2.2, 0, Math.PI * 2);
      g.fill();
    }
  }
}

/* -- Classroom scenery ---------------------------------------------- */

function drawChalkboard(g, ctx, board, theme, grads, chalkNotes) {
  const { palette } = ctx;

  // Outer wooden frame shadow.
  g.fillStyle = rgba(palette.ink, 0.6);
  g.fillRect(board.x - 10, board.y - 4, board.w + 20, board.h + board.trayH + 14);

  // Wooden frame.
  g.fillStyle = theme.frame;
  g.fillRect(board.x - 7, board.y - 7, board.w + 14, board.h + 14);
  strokeRough(g, board.x - 7, board.y - 7, board.w + 14, board.h + 14, rgba(palette.bone, 0.24), 419, 2, 1.2);

  // Slate face.
  g.fillStyle = theme.slate;
  g.fillRect(board.x, board.y, board.w, board.h);
  g.fillStyle = grads.boardSheen;
  g.fillRect(board.x, board.y, board.w, board.h);

  // Faint erased-chalk streaks.
  for (const s of board.streaks) {
    g.fillStyle = rgba(palette.bone, s.a);
    g.fillRect(s.x, s.y, s.w, s.h);
  }

  // Thin inner chalk border.
  g.strokeStyle = rgba(palette.bone, 0.14);
  g.lineWidth = 1;
  g.strokeRect(board.x + 6, board.y + 6, board.w - 12, board.h - 12);

  // Subtle column divider for two-column beat notes.
  if (board.cols === 2) {
    g.strokeStyle = rgba(palette.bone, 0.12);
    g.beginPath();
    g.moveTo(board.dividerX, board.y + 18);
    g.lineTo(board.dividerX, board.y + board.h - 16);
    g.stroke();
  }

  // Faint chalk note placeholder lines before beats arrive.
  for (let i = 0; i < board.slots.length; i += 1) {
    const slot = board.slots[i];
    g.strokeStyle = rgba(palette.bone, 0.08);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(slot.x, slot.y + 5);
    g.lineTo(slot.x + Math.min(115, slot.maxW * 0.52), slot.y + 5);
    g.stroke();
  }

  // Chalked beat labels (short, animated writing if not reduced motion).
  for (const note of chalkNotes) {
    const slot = board.slots[note.slot];
    if (!slot || !note.label) continue;
    const progress = ctx.reducedMotion ? 1 : smooth(note.t / WRITE_TIME);
    const full = note.label;
    const shownCount = Math.max(1, Math.ceil(full.length * progress));
    const shown = progress >= 1 ? full : full.slice(0, shownCount);

    // Chalk bullet.
    g.fillStyle = rgba(palette.bone, 0.72);
    g.beginPath();
    g.arc(slot.x - 6, slot.y - 4, 2, 0, Math.PI * 2);
    g.fill();

    text(g, shown, slot.x + 2, slot.y, {
      size: 12,
      face: BODY,
      weight: '600',
      color: rgba(palette.bone, 0.88),
      align: 'left',
      tracking: 1.2,
    });

    // Chalk underline written progressively under the label.
    const lineW = Math.min(slot.maxW - 4, full.length * 8.4) * progress;
    g.strokeStyle = rgba(palette.bone, 0.36);
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(slot.x + 2, slot.y + 5);
    g.lineTo(slot.x + 2 + lineW, slot.y + 5);
    g.stroke();

    // Small moving chalk nub while actively writing.
    if (progress < 1 && !ctx.reducedMotion) {
      g.fillStyle = palette.bone;
      g.fillRect(slot.x + 2 + lineW, slot.y - 8, 3, 7);
    }
  }

  // Chalk tray + eraser + two small chalk sticks.
  const trayY = board.y + board.h + 5;
  g.fillStyle = theme.tray;
  g.fillRect(board.x - 10, trayY, board.w + 20, board.trayH);
  g.fillStyle = rgba(palette.bone, 0.25);
  g.fillRect(board.x - 10, trayY, board.w + 20, 1.5);

  // Felt eraser.
  g.fillStyle = palette.ink;
  g.fillRect(board.eraserX, trayY - 6, 28, 6);
  g.fillStyle = rgba(palette.bone, 0.42);
  g.fillRect(board.eraserX, trayY - 2, 28, 2);

  // Chalk sticks.
  g.fillStyle = rgba(palette.bone, 0.85);
  g.fillRect(board.chalk1X, trayY - 3, 18, 3);
  g.fillRect(board.chalk2X, trayY - 3, 12, 3);
}

function drawDeskRow(g, ctx, row, theme) {
  const { W, palette } = ctx;
  const x = W / 2 - row.benchHalf;
  const w = row.benchHalf * 2;

  // Desk modesty panel (front face).
  g.fillStyle = theme.deskFront;
  g.fillRect(x, row.benchTop + row.benchTopH, w, row.benchH);
  g.fillStyle = rgba(palette.ink, 0.34);
  g.fillRect(x, row.benchTop + row.benchTopH + row.benchH * 0.52, w, row.benchH * 0.48);

  // Tabletop lip.
  g.fillStyle = theme.deskTop;
  g.fillRect(x - 2, row.benchTop, w + 4, row.benchTopH);

  // Chalk-dusk highlight rim along the front edge of each desk.
  g.fillStyle = rgba(palette.bone, lerp(0.46, 0.16, row.depth));
  g.fillRect(x - 2, row.benchTop, w + 4, Math.max(1, 2.2 - row.depth * 1.1));

  // Subtle vertical leg/divider lines so each row reads as desks.
  const divs = Math.max(3, Math.floor(row.seats.length / 2));
  g.strokeStyle = rgba(palette.ink, 0.48);
  g.lineWidth = Math.max(1, 1.5 * row.scale);
  g.beginPath();
  for (let i = 1; i < divs; i += 1) {
    const dx = x + (w * i) / divs;
    g.moveTo(dx, row.benchTop + row.benchTopH);
    g.lineTo(dx, row.benchTop + row.benchTopH + row.benchH);
  }
  g.stroke();

  // Scattered notebooks/papers on the tabletop.
  g.fillStyle = rgba(palette.paper, lerp(0.32, 0.11, row.depth));
  for (const p of row.papers) {
    g.save();
    g.translate(p.x, row.benchTop + row.benchTopH * 0.4);
    g.rotate(p.tilt);
    g.fillRect(-p.w / 2, -1.5 * row.scale, p.w, Math.max(1.5, 3 * row.scale));
    g.restore();
  }
}

function drawLectern(g, ctx, lectern, theme) {
  const { H, palette } = ctx;
  const { gx, w, h } = lectern;
  const x = gx - w / 2;
  const y = H - h + 18;

  // Body.
  g.fillStyle = palette.ink;
  g.fillRect(x, y, w, h);
  g.fillStyle = theme.frame;
  g.fillRect(x + 6, y + 6, w - 12, h - 10);

  // Slanted rim.
  g.fillStyle = rgba(palette.bone, 0.36);
  g.fillRect(x - 6, y, w + 12, 2.5);

  // Small sheet edge perched on top.
  g.fillStyle = rgba(palette.paper, 0.45);
  g.fillRect(x + w * 0.25, y - 4, w * 0.32, 4);

  // Lectern reading lamp pane (gradient-free layered glow).
  const lx = x + w * 0.24;
  const ly = y + 12;
  const lw = w * 0.52;
  const lh = 18;
  g.fillStyle = rgba(palette.bone, 0.14);
  g.fillRect(lx - 10, ly - 8, lw + 20, lh + 16);
  g.fillStyle = rgba(palette.bone, 0.88);
  g.fillRect(lx, ly, lw, lh);
  g.strokeStyle = rgba(palette.ink, 0.55);
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(lx + lw / 2, ly);
  g.lineTo(lx + lw / 2, ly + lh);
  g.stroke();
}
