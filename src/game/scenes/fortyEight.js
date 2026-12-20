import {
  BODY,
  DISPLAY,
  clamp,
  figure,
  grain,
  halftone,
  lerp,
  litWindow,
  rgba,
  rng,
  smooth,
  text,
  vignette,
  withRim,
} from '../draw.js';

/**
 * FORTY-EIGHT HOURS -- episode 4, COMPETITIONS. The verb is ENDURANCE.
 *
 * Written against the contract in ./index.js; ./stack.js is the
 * reference implementation and this file follows its shape.
 *
 * THE MECHANIC
 * One button. Hold to rise, release to fall, the world scrolls itself.
 * Distance is measured in HOURS -- 0 to 48 -- so the number on the HUD is
 * a clock, and the obstacles are the night skyline the rest of this site
 * is drawn in. You are flying a hackathon night.
 *
 * REBUILT CHALLENGE ("too easy and too boring")
 * The earlier retune solved "too hard" by widening gaps to 280/215px on
 * an eased front-loaded curve (GAP_EASE 2.2), halving density, and
 * scaling the flight model to 0.4x. The flight model was the real win
 * (preserving 1:-2 gravity-to-lift symmetry so hovering by tapping still
 * works), so it stays untouched. What made the course boring was that
 * scroll speed stayed flat at 210px/s, the last third of the night went
 * flat, and there were no pickups, airborne hazards, or risk-reward.
 *
 * This pass keeps the 0.4x flight model intact and rebuilds the run:
 *   1. Progressive difficulty curve over hours 0..48:
 *      - Scroll speed rises linearly from SCROLL_START (210) to
 *        SCROLL_END (320) px/s (~1.52x by dawn). Finale approach stays
 *        at SCROLL_START (210) so the closing landing keeps its exact
 *        original tempo inside FINALE_TIME (4.2s).
 *      - Gaps tighten from GAP_OPEN (280) to GAP_TIGHT (152) px along
 *        GAP_EASE (1.15) -- gentle opening hours, steady tension right
 *        into hour 48. GAP_STEP eases from 108 to 88 px so high-speed
 *        late transitions stay physically traversable.
 *      - Top-slab density climbs 0.18 -> 0.76 (up from 0.40) and mast
 *        density climbs 0.12 -> 0.56 (up from 0.28), capped at 22% of
 *        the gap so the centre lane remains flyable.
 *   2. Coffee cups (pickups):
 *      - Placed in clear air roughly every 5-7 hours. Collecting one
 *        slows world scroll to 0.55x for 2.1s (player physics stay full
 *        speed for bullet-time control), plays `pickup`, spawns a bone
 *        burst, and awards SCORE_COFFEE (150).
 *   3. Bugs (airborne hazards):
 *      - Placed in the open lanes between buildings (starting after
 *        hour 5, rising in probability across the night). Small bobbing
 *        ink silhouettes with sharp legs and bone eyes; hitting one costs
 *        a stumble (rewind + `miss` + shake + hitstop + burst).
 *   4. Near-miss bonus:
 *      - Passing within NEAR_MISS_PX (24px) of a building edge, mast, or
 *        bug without touching adds NEAR_MISS_SCORE (60) /
 *        NEAR_MISS_BUG_SCORE (80), plays `tick`, spawns a small spark
 *        burst, and pops a brief floating callout. Awarded at most once
 *        per obstacle/bug so stumbles and rewinds never double-score.
 *   5. Score:
 *      - maxHourReached * SCORE_PER_HOUR (25) + coffee * 150 + near-miss
 *        bonuses. Monotonic (rewinding on a stumble pauses distance gain
 *        until you catch back up). Shown live top-left and emitted on
 *        `done` as a non-negative integer `score`.
 *   6. Daily-seed run:
 *      - Obstacle, coffee, and bug layout seed is derived from local
 *        YYYYMMDD (hashed for xorshift32 independence across adjacent
 *        days) so everyone flies the same course today and a fresh one
 *        tomorrow. Tagged in-world as "DAILY RUN dd/mm".
 *
 * WHY IT IS STILL SOFTER THAN FLAPPY BIRD
 * A hit is a STUMBLE, not a death: you lose STUMBLE_HOURS (1h), take a
 * knock with shake + hitstop, and get INVULN (1.4s) while the world
 * rewinds under you. MAX_STUMBLES (5) ends the run early (`outcome:
 * 'end'`), still revealing every beat reached so far. Beat hours stay
 * free of buildings so reveals stay readable.
 *
 * FLIGHT MODEL SYMMETRY (kept intact from previous retune)
 * GRAVITY 460, LIFT -920, MAX_FALL 208, MAX_RISE 188 preserve the exact
 * 1:-2 gravity-to-lift symmetry (net -460 up vs +460 down) and the
 * fall-to-rise ratio so hovering by tapping still feels identical.
 * Lag tolerance and climbing headroom were verified under a minimum-time
 * switching-curve pilot (never a position-only bang-bang relay, which is
 * unstable on a symmetric double integrator).
 *
 * ============================================================
 * THE ENDING, AND WHY IT CHANGED
 * ============================================================
 * For several batches this scene ENDED ON SECOND PLACE on purpose. The
 * player settled onto the SECOND-PLACE roof at hour 48 and the
 * FIRST-PLACE tower stood 476px further on, lit, visible and frozen out
 * of reach, because the record this episode carried was three second
 * places and a national top ten. A game that handed you gold the man had
 * not taken would have been a better toy and a dishonest resume.
 *
 * The record changed. The national final of atomcamp's National AI
 * Hackathon '26 was won outright (see the beats in src/data/games.js --
 * this file still never states a fact of its own), so an ending frozen
 * short of first place now understates the record instead of protecting
 * it. The finale therefore keeps scrolling the last FIRST_PLACE_LEAD
 * hours after the clock stops: the player passes over the second-place
 * roof, climbs, and lands on the lit tower.
 *
 * THE RULE THAT DID NOT CHANGE, and the one worth guarding: the ending
 * states exactly the result that happened, no more. It was never "the
 * player must lose." If the record is ever re-cut shorter, cut the
 * ending back with it rather than leaving a win on screen that nobody
 * earned.
 *
 * Reaching hour 48 STILL emits outcome 'win' regardless, and always did.
 * Clearing the door depends on finishing the night, never on the shape
 * of the closing image.
 */

/* -- The world ------------------------------------------------------
   HOUR_PX stays 340. Scroll ramps from 210 to 320 px/s across the 48
   hours (~62s clean run + 4.2s finale = ~66s), brisker and more urgent
   than the flat 210 (~80s) while keeping the opening hours welcoming. */
const HOUR_PX = 340;
const SCROLL_START = 210;
const SCROLL_END = 320;
const FALLBACK_END_HOUR = 48;
/** How far past hour 48 the first-place tower stands, in hours. During
 *  the run it sits at screen x ~686 of 960 -- unmistakably ahead, and
 *  unmistakably not here. */
const FIRST_PLACE_LEAD = 1.4;
/** How far BEFORE the first-place tower the second-place roof sits, in
 *  hours, and how wide that roof is. Both are pinned by the REST FRAME:
 *  0.5 with a 110px roof lands secondCx at 40 (spanning -15..95), leaving
 *  a 30px gap before the first tower and keeping '2ND' on screen. */
const SECOND_PLACE_BACK = 0.5;
const SECOND_PLACE_W = 110;

const PLAYER_X = 210;
const GROUND_INSET = 52;
const CEILING_Y = 14;

/* -- Flight ---------------------------------------------------------
   Hold-to-thrust: net acceleration is -460 up against +460 down, keeping
   the exact 1:-2 gravity-to-lift symmetry and fall-to-rise ratio. */
const GRAVITY = 460;
const LIFT = -920;
const MAX_FALL = 208;
const MAX_RISE = 188;

const HALF_W = 9;
const HALF_H = 15;

const MAX_STUMBLES = 5;
const STUMBLE_HOURS = 1;
const REWIND_SPEED = 900;
const INVULN = 1.4;

/* -- Pickups & Hazards ---------------------------------------------- */
const COFFEE_SLOW_DURATION = 2.1;
const COFFEE_SLOW_FACTOR = 0.55;
const COFFEE_HIT_R = 22;

const BUG_HALF_W = 9;
const BUG_HALF_H = 7;

/* -- Scoring & Near-Miss -------------------------------------------- */
const SCORE_PER_HOUR = 25;
const SCORE_COFFEE = 150;
const NEAR_MISS_PX = 24;
const NEAR_MISS_SCORE = 60;
const NEAR_MISS_BUG_SCORE = 80;

/* -- Obstacles ------------------------------------------------------ */
const BUILDING_W = 96;
const MAST_W = 12;
const GAP_OPEN = 280;
const GAP_TIGHT = 152;
const GAP_TOP_PAD = 104;
const GAP_BOTTOM_PAD = 70;
const GAP_EASE = 1.15;
const GAP_STEP_OPEN = 108;
const GAP_STEP_TIGHT = 88;
const WINDOW_ROW = 34;

const FINALE_TIME = 4.2;
const TRAIL = 14;
const MAX_POPUPS = 12;

/** Local YYYYMMDD daily seed so everyone shares today's course. */
function getDailySeedInfo(now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  const seed = year * 10000 + month * 100 + day;
  const dd = String(day).padStart(2, '0');
  const mm = String(month).padStart(2, '0');
  return { seed, tag: `DAILY RUN ${dd}/${mm}` };
}

/** Avalanche-mix an integer seed so adjacent dates diverge immediately. */
function hashSeed(n) {
  let h = n >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0 || 1;
}

/**
 * Beat hours come from the beat LABELS, not from a table in this file.
 * games.js labels them HOUR 0 / HOUR 6 / ... / HOUR 48, and reading the
 * number back out of the label is what keeps "reveal each beat exactly
 * when the player passes that hour" true if the copy is ever re-cut. If a
 * label ever stops carrying a number, fall back to an even spread rather
 * than silently revealing nothing.
 */
function readBeatHours(beats) {
  const parsed = beats.map((beat) => {
    const found = /(\d+)/.exec(String(beat?.label ?? ''));
    return found ? Number(found[1]) : Number.NaN;
  });
  const usable =
    parsed.length > 1 &&
    parsed.every((h) => Number.isFinite(h)) &&
    parsed.every((h, i) => i === 0 || h >= parsed[i - 1]) &&
    parsed[parsed.length - 1] > 0;
  if (usable) return parsed;
  const last = Math.max(1, beats.length - 1);
  return beats.map((_, i) => (i / last) * FALLBACK_END_HOUR);
}

/** Lit/unlit pane layout for one building face, decided once at init. */
function makeWindows(rand, w, h) {
  const cols = Math.max(1, Math.round(w / 32));
  const rows = Math.max(1, Math.floor(h / WINDOW_ROW));
  const lit = new Uint8Array(cols * rows);
  let litCount = 0;
  for (let i = 0; i < lit.length; i += 1) {
    lit[i] = rand() > 0.46 ? 1 : 0;
    litCount += lit[i];
  }
  let brightA = -1;
  let brightB = -1;
  if (litCount > 0) {
    const pick = () => {
      for (let tries = 0; tries < 14; tries += 1) {
        const i = Math.floor(rand() * lit.length);
        if (lit[i]) return i;
      }
      return -1;
    };
    brightA = pick();
    brightB = pick();
  }
  return { cols, rows, lit, brightA, brightB };
}

/**
 * Generates the entire 48-hour course (buildings, coffee cups, and bugs)
 * ONCE at init from the daily seed. Pre-building the array keeps the
 * per-frame loop allocation-free and guarantees rewinds on stumble
 * always replay the exact same geometry.
 */
function buildCourse(H, endHour, beatHourSet, dailySeed) {
  const rand = rng(hashSeed(dailySeed));
  const cupRand = rng(hashSeed(dailySeed + 4099));
  const bugRand = rng(hashSeed(dailySeed + 8191));
  const groundY = H - GROUND_INSET;
  const obstacles = [];
  const coffees = [];
  const bugs = [];

  let center = groundY * 0.5;
  const first = 3;
  const last = Math.max(first, Math.round(endHour) - 3);
  let nextCupHour = 6 + Math.floor(cupRand() * 2);

  for (let hour = first; hour <= last; hour += 1) {
    const tRaw = clamp((hour - first) / Math.max(1, last - first), 0, 1);

    if (beatHourSet.has(hour)) {
      // Beat hours stay clear of buildings; occasionally reward a beat
      // hour with a coffee cup floating in open sky.
      if (hour >= nextCupHour && hour <= last - 2) {
        coffees.push({
          x: hour * HOUR_PX,
          baseY: clamp(center + lerp(-48, 48, cupRand()), CEILING_Y + 76, groundY - 90),
          phase: cupRand() * Math.PI * 2,
          collected: false,
        });
        nextCupHour = hour + 5 + Math.floor(cupRand() * 3);
      }
      continue;
    }

    const tGap = tRaw ** GAP_EASE;
    const gap = lerp(GAP_OPEN, GAP_TIGHT, tGap);
    const step = lerp(GAP_STEP_OPEN, GAP_STEP_TIGHT, tRaw);
    const minY = GAP_TOP_PAD + gap / 2;
    const maxY = groundY - GAP_BOTTOM_PAD - gap / 2;
    const wanted = lerp(minY, maxY, rand());
    center = clamp(clamp(wanted, center - step, center + step), minY, maxY);

    const gapTop = center - gap / 2;
    const gapBottom = center + gap / 2;

    const hasTop = rand() < 0.18 + 0.58 * tRaw && gapTop > 40;
    const hasMast = rand() < 0.12 + 0.44 * tRaw;
    const mastH = hasMast ? Math.min(gap * 0.22, lerp(22, 56, rand())) : 0;
    const bottomH = groundY - gapBottom;
    const ox = hour * HOUR_PX - BUILDING_W / 2;

    obstacles.push({
      x: ox,
      gapTop,
      gapBottom,
      bottomH,
      bottomWin: makeWindows(rand, BUILDING_W, bottomH),
      topH: hasTop ? gapTop : 0,
      topWin: hasTop ? makeWindows(rand, BUILDING_W, gapTop) : null,
      mastX: hasMast ? lerp(14, BUILDING_W - MAST_W - 14, rand()) : 0,
      mastH,
      nearTracked: false,
      nearAwarded: false,
      nearMinDist: Infinity,
      nearY: center,
    });

    // Coffee cup placed slightly off-centre inside a gap for risk/reward.
    if (hour >= nextCupHour && hour <= last - 2) {
      const safeTop = gapTop + 28;
      const safeBot = gapBottom - mastH - 30;
      const cupY = safeBot > safeTop ? lerp(safeTop, safeBot, cupRand()) : center;
      coffees.push({
        x: hour * HOUR_PX,
        baseY: clamp(cupY, CEILING_Y + 60, groundY - 76),
        phase: cupRand() * Math.PI * 2,
        collected: false,
      });
      nextCupHour = hour + 5 + Math.floor(cupRand() * 3);
    }

    // Bugs patrol the open lane halfway to the next hour, keeping
    // clear of buildings and coffee cups.
    if (hour >= 5 && hour < last) {
      const nextHour = hour + 1;
      const bugChance = 0.2 + 0.48 * tRaw;
      if (bugRand() < bugChance && !beatHourSet.has(nextHour)) {
        const laneX = (hour + 0.5) * HOUR_PX;
        const laneCenter = clamp(center + lerp(-84, 84, bugRand()), CEILING_Y + 58, groundY - 82);
        const amp = lerp(12, 26, bugRand());
        bugs.push({
          x: laneX,
          baseY: laneCenter,
          y: laneCenter,
          amp,
          freq: lerp(2.2, 3.6, bugRand()),
          phase: bugRand() * Math.PI * 2,
          hit: false,
          nearTracked: false,
          nearAwarded: false,
          nearMinDist: Infinity,
          nearY: laneCenter,
        });

        // Late-night second bug on a clearly separate altitude so the
        // player always has a clean lane through.
        if (tRaw > 0.55 && bugRand() < 0.28) {
          const offset = laneCenter > groundY * 0.52 ? -lerp(95, 130, bugRand()) : lerp(95, 130, bugRand());
          const altY = clamp(laneCenter + offset, CEILING_Y + 54, groundY - 78);
          if (Math.abs(altY - laneCenter) > 84) {
            bugs.push({
              x: laneX + lerp(-14, 14, bugRand()),
              baseY: altY,
              y: altY,
              amp: lerp(10, 22, bugRand()),
              freq: lerp(2.4, 3.8, bugRand()),
              phase: bugRand() * Math.PI * 2,
              hit: false,
              nearTracked: false,
              nearAwarded: false,
              nearMinDist: Infinity,
              nearY: altY,
            });
          }
        }
      }
    }
  }

  return { obstacles, coffees, bugs };
}

/** One parallax band of distant rooftops, tiled by `span`. */
function buildBand(seed, span, count, minH, maxH) {
  const rand = rng(seed);
  const items = [];
  for (let i = 0; i < count; i += 1) {
    items.push({
      x: (i / count) * span + rand() * 40,
      w: lerp(46, 128, rand()),
      h: lerp(minH, maxH, rand()),
      antenna: rand() > 0.68 ? lerp(14, 40, rand()) : 0,
    });
  }
  return { span, items };
}

/** Build cached gradients once per init so draw() allocates none. */
function makeGradients(g, H, palette) {
  const groundY = H - GROUND_INSET;

  const skyBase = g.createLinearGradient(0, 0, 0, groundY);
  skyBase.addColorStop(0, rgba(palette.dusk, 0.3));
  skyBase.addColorStop(0.55, rgba(palette.dusk, 0.16));
  skyBase.addColorStop(1, rgba(palette.dusk, 0.06));

  const skyDawn = g.createLinearGradient(0, 0, 0, groundY);
  skyDawn.addColorStop(0, rgba(palette.dusk, 0.34));
  skyDawn.addColorStop(0.55, rgba(palette.dusk, 0.26));
  skyDawn.addColorStop(1, rgba(palette.dusk, 0.14));

  const horizonGlow = g.createLinearGradient(0, groundY - 240, 0, groundY);
  horizonGlow.addColorStop(0, rgba(palette.paper, 0));
  horizonGlow.addColorStop(1, rgba(palette.paper, 0.29));

  const beaconHalo = g.createRadialGradient(0, 0, 0, 0, 0, 62);
  beaconHalo.addColorStop(0, rgba(palette.signal, 0.5));
  beaconHalo.addColorStop(1, rgba(palette.signal, 0));

  const cupHalo = g.createRadialGradient(0, 0, 0, 0, 0, 28);
  cupHalo.addColorStop(0, rgba(palette.bone, 0.32));
  cupHalo.addColorStop(0.55, rgba(palette.bone, 0.1));
  cupHalo.addColorStop(1, rgba(palette.bone, 0));

  return { skyBase, skyDawn, horizonGlow, beaconHalo, cupHalo };
}

export function createFortyEight(config) {
  const { beats = [], onDone = () => {} } = config;

  const beatHours = readBeatHours(beats);
  const endHour = beatHours.length ? beatHours[beatHours.length - 1] : FALLBACK_END_HOUR;
  /** World x the camera comes to rest at: the first-place tower, not the
   *  end of the clock. The finale scrolls from endHour * HOUR_PX to here. */
  const finishWorldX = (endHour + FIRST_PLACE_LEAD) * HOUR_PX;
  const beatHourSet = new Set(beatHours.map((h) => Math.round(h)));

  let dailyTag = '';
  let obstacles = [];
  let coffees = [];
  let bugs = [];
  let far = null;
  let mid = null;
  let stars = [];
  let grads = null;

  let worldX = 0;
  let maxHourReached = 0;
  let rewind = 0;
  let playerY = 0;
  let vy = 0;
  let stumbles = 0;
  let coffeeCount = 0;
  let nearMisses = 0;
  let nearMissPoints = 0;
  let slowTimer = 0;
  let invuln = 0;
  let flash = 0;
  let nextBeat = 0;
  let lastProgress = -1;
  let phase = 'run';
  let finaleT = 0;
  let landed = false;
  let finished = false;

  // Preallocated ring buffer for the light trail.
  const trailX = new Float32Array(TRAIL);
  const trailY = new Float32Array(TRAIL);
  let trailHead = 0;
  let trailFill = 0;

  // Fixed pool of floating score popups (+60, +150, etc.).
  const popups = Array.from({ length: MAX_POPUPS }, () => ({
    active: false,
    x: 0,
    y: 0,
    text: '',
    life: 0,
    maxLife: 0.75,
  }));
  let popupCursor = 0;

  const hoursNow = () => worldX / HOUR_PX;
  const currentScore = () =>
    Math.max(
      0,
      Math.floor(maxHourReached * SCORE_PER_HOUR + coffeeCount * SCORE_COFFEE + nearMissPoints),
    );

  function spawnPopup(x, y, label, duration = 0.75) {
    const p = popups[popupCursor];
    popupCursor = (popupCursor + 1) % MAX_POPUPS;
    p.active = true;
    p.x = x;
    p.y = y;
    p.text = label;
    p.life = duration;
    p.maxLife = duration;
  }

  function finish(ctx, outcome) {
    if (finished) return;
    finished = true;
    const hour = Math.floor(clamp(hoursNow(), 0, endHour));
    const score = currentScore();
    const plural = stumbles === 1 ? '' : 's';
    ctx.sound(outcome === 'win' ? 'win' : 'fail');
    ctx.emit('done', {
      outcome,
      stat: `Hour ${hour} of ${Math.round(endHour)}, ${stumbles} stumble${plural}, ${score} pts`,
      score,
    });
    onDone(outcome);
  }

  function stumble(ctx, x, y) {
    stumbles += 1;
    invuln = INVULN;
    flash = 1;
    vy = -250;
    ctx.sound('miss');
    ctx.shake?.(9, 260);
    ctx.hitstop?.(70);
    ctx.burst?.({
      x,
      y,
      count: 14,
      color: 'bone',
      speed: 190,
      spread: Math.PI * 2,
      life: 0.5,
      gravity: 380,
      size: 2.5,
    });
    if (stumbles >= MAX_STUMBLES) {
      finish(ctx, 'end');
      return;
    }
    rewind += STUMBLE_HOURS * HOUR_PX;
  }

  function awardNearMiss(ctx, x, y, points) {
    nearMisses += 1;
    nearMissPoints += points;
    ctx.sound('tick');
    ctx.burst?.({
      x,
      y,
      count: 7,
      color: 'bone',
      speed: 120,
      spread: Math.PI * 1.4,
      angle: -Math.PI * 0.5,
      life: 0.35,
      gravity: 160,
      size: 2,
    });
    spawnPopup(x + 8, y - 10, `+${points}`, 0.7);
  }

  const overlaps = (x0, x1, y0, y1, rx, ry, rw, rh) =>
    x1 > rx && x0 < rx + rw && y1 > ry && y0 < ry + rh;

  return {
    init(ctx) {
      const { H } = ctx;
      const daily = getDailySeedInfo();
      dailyTag = daily.tag;
      const course = buildCourse(H, endHour, beatHourSet, daily.seed);
      obstacles = course.obstacles;
      coffees = course.coffees;
      bugs = course.bugs;

      far = buildBand(1177, 1500, 26, 70, 190);
      mid = buildBand(3311, 1180, 20, 110, 265);
      grads = null;

      const rand = rng(9007);
      stars = [];
      for (let i = 0; i < 46; i += 1) {
        stars.push({
          x: rand() * ctx.W,
          y: rand() * (H * 0.55),
          r: 0.6 + rand() * 1.1,
          a: 0.25 + rand() * 0.5,
        });
      }

      worldX = 0;
      maxHourReached = 0;
      rewind = 0;
      playerY = H * 0.42;
      vy = 0;
      stumbles = 0;
      coffeeCount = 0;
      nearMisses = 0;
      nearMissPoints = 0;
      slowTimer = 0;
      invuln = 0;
      flash = 0;
      nextBeat = 0;
      lastProgress = -1;
      phase = 'run';
      finaleT = 0;
      landed = false;
      finished = false;
      trailHead = 0;
      trailFill = 0;
      for (let i = 0; i < popups.length; i += 1) popups[i].active = false;

      ctx.emit('progress', { value: 0 });
    },

    update(dt, ctx) {
      const { H } = ctx;
      const groundY = H - GROUND_INSET;

      flash = Math.max(0, flash - dt * 2.6);
      invuln = Math.max(0, invuln - dt);
      slowTimer = Math.max(0, slowTimer - dt);

      for (let i = 0; i < popups.length; i += 1) {
        const p = popups[i];
        if (!p.active) continue;
        p.life -= dt;
        if (!ctx.reducedMotion) p.y -= 28 * dt;
        if (p.life <= 0) p.active = false;
      }

      if (finished) return;

      const tProg = clamp(hoursNow() / Math.max(1, endHour), 0, 1);
      const baseScroll = lerp(SCROLL_START, SCROLL_END, tProg);
      // Coffee smoothly eases back to full speed over the last 0.4s.
      const slowBlend =
        slowTimer > 0
          ? slowTimer > 0.4
            ? 1
            : slowTimer / 0.4
          : 0;
      const scrollMult = lerp(1, COFFEE_SLOW_FACTOR, slowBlend);

      if (phase === 'run') {
        worldX += baseScroll * scrollMult * dt;
        if (rewind > 0) {
          const back = Math.min(rewind, REWIND_SPEED * dt);
          worldX = Math.max(0, worldX - back);
          rewind -= back;
        }
      }

      // Flight. During the finale controls go quiet on purpose so the
      // closing tower landing reads cleanly.
      const thrusting = phase === 'run' && ctx.input.held('action');
      vy = clamp(vy + (GRAVITY + (thrusting ? LIFT : 0)) * dt, -MAX_RISE, MAX_FALL);
      playerY += vy * dt;

      // Ceiling is soft, never a stumble.
      if (playerY - HALF_H < CEILING_Y) {
        playerY = CEILING_Y + HALF_H;
        if (vy < 0) vy = 0;
      }

      trailX[trailHead] = PLAYER_X;
      trailY[trailHead] = playerY;
      trailHead = (trailHead + 1) % TRAIL;
      if (trailFill < TRAIL) trailFill += 1;

      if (phase === 'finale') {
        // Keep scrolling the last FIRST_PLACE_LEAD hours at the original
        // pace so the closing landing keeps its exact tempo.
        if (worldX < finishWorldX) {
          worldX = Math.min(finishWorldX, worldX + SCROLL_START * dt);
        }

        const restY = firstRoofY(H) - HALF_H;
        if (playerY >= restY) {
          if (landed || playerY <= restY + 4) {
            landed = true;
            playerY = restY;
          } else {
            playerY += (restY - playerY) * Math.min(1, dt * 2.6);
          }
          vy = 0;
        }
        finaleT += dt;
        if (finaleT >= FINALE_TIME) finish(ctx, 'win');
        return;
      }

      // Update live bug bobbing (frozen at baseY under reduced motion).
      for (let i = 0; i < bugs.length; i += 1) {
        const b = bugs[i];
        if (b.hit) continue;
        b.y = ctx.reducedMotion
          ? b.baseY
          : b.baseY + Math.sin(ctx.time * b.freq + b.phase) * b.amp;
      }

      const px0 = PLAYER_X - HALF_W;
      const px1 = PLAYER_X + HALF_W;
      const py0 = playerY - HALF_H;
      const py1 = playerY + HALF_H;

      // Street counts as a stumble.
      if (playerY + HALF_H > groundY) {
        playerY = groundY - HALF_H;
        if (invuln <= 0) stumble(ctx, PLAYER_X, groundY - 4);
        vy = -280;
        if (finished) return;
      }

      // Coffee pickups.
      for (let i = 0; i < coffees.length; i += 1) {
        const c = coffees[i];
        if (c.collected) continue;
        const sx = c.x - worldX + PLAYER_X;
        if (sx < px0 - COFFEE_HIT_R) continue;
        if (sx > px1 + COFFEE_HIT_R) break;
        const cy = ctx.reducedMotion ? c.baseY : c.baseY + Math.sin(ctx.time * 3.1 + c.phase) * 5;
        const dx = sx - PLAYER_X;
        const dy = cy - playerY;
        if (dx * dx + dy * dy <= (COFFEE_HIT_R + HALF_W) * (COFFEE_HIT_R + HALF_W)) {
          c.collected = true;
          coffeeCount += 1;
          slowTimer = COFFEE_SLOW_DURATION;
          ctx.sound('pickup');
          ctx.burst?.({
            x: sx,
            y: cy,
            count: 14,
            color: 'bone',
            speed: 145,
            spread: Math.PI * 2,
            life: 0.55,
            gravity: 160,
            size: 2.5,
          });
          spawnPopup(PLAYER_X + 14, cy - 12, `+${SCORE_COFFEE}`, 0.85);
        }
      }

      // Bug collisions & near-misses.
      for (let i = 0; i < bugs.length; i += 1) {
        const b = bugs[i];
        if (b.hit) continue;
        const sx = b.x - worldX + PLAYER_X;
        const bx0 = sx - BUG_HALF_W;
        const bx1 = sx + BUG_HALF_W;
        const by0 = b.y - BUG_HALF_H;
        const by1 = b.y + BUG_HALF_H;

        if (bx1 < px0) {
          if (b.nearTracked && !b.nearAwarded) {
            b.nearAwarded = true;
            if (invuln <= 0 && b.nearMinDist <= NEAR_MISS_PX) {
              awardNearMiss(ctx, PLAYER_X, b.nearY, NEAR_MISS_BUG_SCORE);
            }
          }
          continue;
        }
        if (bx0 > px1) break;

        if (invuln <= 0 && overlaps(px0, px1, py0, py1, bx0, by0, BUG_HALF_W * 2, BUG_HALF_H * 2)) {
          b.hit = true;
          b.nearAwarded = true;
          stumble(ctx, sx, b.y);
          if (finished) return;
          break;
        }

        if (invuln <= 0) {
          b.nearTracked = true;
          const vDist = py1 < by0 ? by0 - py1 : py0 > by1 ? py0 - by1 : 0;
          if (vDist < b.nearMinDist) {
            b.nearMinDist = vDist;
            b.nearY = py1 < by0 ? py1 : py0;
          }
        }
      }

      // Building collisions & near-misses.
      for (let i = 0; i < obstacles.length; i += 1) {
        const o = obstacles[i];
        const sx = o.x - worldX + PLAYER_X;
        if (sx + BUILDING_W < px0) {
          if (o.nearTracked && !o.nearAwarded) {
            o.nearAwarded = true;
            if (invuln <= 0 && o.nearMinDist <= NEAR_MISS_PX) {
              awardNearMiss(ctx, PLAYER_X, o.nearY, NEAR_MISS_SCORE);
            }
          }
          continue;
        }
        if (sx > px1) break;

        const hitBottom = overlaps(px0, px1, py0, py1, sx, o.gapBottom, BUILDING_W, o.bottomH);
        const hitTop = o.topH > 0 && overlaps(px0, px1, py0, py1, sx, 0, BUILDING_W, o.topH);
        const hitMast =
          o.mastH > 0 &&
          overlaps(px0, px1, py0, py1, sx + o.mastX, o.gapBottom - o.mastH, MAST_W, o.mastH);

        if (invuln <= 0 && (hitBottom || hitTop || hitMast)) {
          o.nearAwarded = true;
          stumble(ctx, PLAYER_X + HALF_W, playerY);
          if (finished) return;
          break;
        }

        if (invuln <= 0) {
          o.nearTracked = true;
          let minD = o.gapBottom - py1;
          let edgeY = py1;
          if (o.topH > 0) {
            const topD = py0 - o.topH;
            if (topD < minD) {
              minD = topD;
              edgeY = py0;
            }
          }
          if (o.mastH > 0 && px1 > sx + o.mastX && px0 < sx + o.mastX + MAST_W) {
            const mastD = o.gapBottom - o.mastH - py1;
            if (mastD < minD) {
              minD = mastD;
              edgeY = py1;
            }
          }
          if (minD >= 0 && minD < o.nearMinDist) {
            o.nearMinDist = minD;
            o.nearY = edgeY;
          }
        }
      }

      // Beat reveals: one-way, in order.
      const hours = hoursNow();
      if (hours > maxHourReached) maxHourReached = Math.min(endHour, hours);
      while (nextBeat < beats.length && hours >= beatHours[nextBeat]) {
        ctx.emit('reveal', { index: nextBeat });
        ctx.sound('select');
        nextBeat += 1;
      }

      const value = clamp(hours / endHour, 0, 1);
      if (Math.round(value * 100) !== lastProgress) {
        lastProgress = Math.round(value * 100);
        ctx.emit('progress', { value });
      }

      if (hours >= endHour) {
        worldX = endHour * HOUR_PX;
        maxHourReached = endHour;
        rewind = 0;
        phase = 'finale';
        finaleT = 0;
        ctx.sound('select');
      }
    },

    draw(g, ctx) {
      const { W, H, palette } = ctx;
      const groundY = H - GROUND_INSET;
      if (!grads) grads = makeGradients(g, H, palette);

      const hours = clamp(hoursNow(), 0, endHour);
      const dawn = smooth(clamp((hours / endHour - 0.16) / 0.84, 0, 1));
      const still = ctx.reducedMotion;

      drawSky(g, ctx, groundY, dawn, grads);
      drawStars(g, palette, stars, dawn);
      drawBand(g, far, still ? 0 : 0.18, worldX, groundY, rgba(palette.shadow, 0.5), W);
      halftone(g, 0, groundY - 210, W, 210, rgba(palette.bone, 0.09 + 0.06 * dawn), 'up', 13, 91);
      drawBand(g, mid, still ? 0 : 0.42, worldX, groundY, rgba(palette.shadow, 0.9), W);

      drawFinishTowers(g, ctx, worldX, endHour, groundY, phase === 'finale', grads);

      for (let i = 0; i < obstacles.length; i += 1) {
        const o = obstacles[i];
        const sx = o.x - worldX + PLAYER_X;
        if (sx + BUILDING_W < -30) continue;
        if (sx > W + 30) break;
        drawObstacle(g, ctx, o, sx, dawn);
      }

      // Street.
      g.fillStyle = palette.ink;
      g.fillRect(0, groundY, W, H - groundY);
      g.fillStyle = rgba(palette.bone, 0.13);
      g.fillRect(0, groundY, W, 2);

      // Coffee pickups.
      for (let i = 0; i < coffees.length; i += 1) {
        const c = coffees[i];
        if (c.collected) continue;
        const sx = c.x - worldX + PLAYER_X;
        if (sx < -40) continue;
        if (sx > W + 40) break;
        const cy = still ? c.baseY : c.baseY + Math.sin(ctx.time * 3.1 + c.phase) * 5;
        drawCoffee(g, ctx, sx, cy, grads, still);
      }

      // Bugs.
      for (let i = 0; i < bugs.length; i += 1) {
        const b = bugs[i];
        if (b.hit) continue;
        const sx = b.x - worldX + PLAYER_X;
        if (sx < -40) continue;
        if (sx > W + 40) break;
        drawBug(g, ctx, sx, b.y, still);
      }

      if (!still) drawTrail(g, palette, trailX, trailY, trailHead, trailFill);
      drawPlayer(g, ctx, playerY, vy, invuln, still);
      drawPopups(g, palette, popups);

      vignette(g, W, H, palette, 0.52);
      drawHud(g, ctx, hours, stumbles, currentScore(), dailyTag, slowTimer, flash);

      grain(g, W, H, still ? 0.03 : 0.05, still, ctx.frame);
    },
  };
}

/* -- The city ------------------------------------------------------- */

function drawSky(g, ctx, groundY, dawn, grads) {
  const { W, H, palette } = ctx;
  g.fillStyle = palette.ink;
  g.fillRect(0, 0, W, H);

  g.fillStyle = grads.skyBase;
  g.fillRect(0, 0, W, groundY);

  if (dawn > 0.01) {
    g.save();
    g.globalAlpha = dawn;
    g.fillStyle = grads.skyDawn;
    g.fillRect(0, 0, W, groundY);
    g.restore();
  }

  g.save();
  g.globalAlpha = 0.17 + 0.83 * dawn;
  g.fillStyle = grads.horizonGlow;
  g.fillRect(0, groundY - 240, W, 240);
  g.restore();
}

function drawStars(g, palette, stars, dawn) {
  const fade = 1 - dawn;
  if (fade <= 0.02) return;
  for (let i = 0; i < stars.length; i += 1) {
    const s = stars[i];
    g.fillStyle = rgba(palette.bone, s.a * fade * 0.7);
    g.beginPath();
    g.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    g.fill();
  }
}

function drawBand(g, band, factor, worldX, groundY, color, W) {
  g.fillStyle = color;
  const offset = -((worldX * factor) % band.span);
  for (let base = offset - band.span; base < W + band.span; base += band.span) {
    for (let i = 0; i < band.items.length; i += 1) {
      const b = band.items[i];
      const x = base + b.x;
      if (x + b.w < -40 || x > W + 40) continue;
      g.fillRect(x, groundY - b.h, b.w, b.h);
      if (b.antenna) g.fillRect(x + b.w * 0.5 - 1, groundY - b.h - b.antenna, 2, b.antenna);
    }
  }
}

function drawWindows(g, palette, x, y, w, h, win, brightness) {
  const cw = w / win.cols;
  const ch = h / win.rows;
  if (cw < 7 || ch < 7) return;
  for (let r = 0; r < win.rows; r += 1) {
    for (let c = 0; c < win.cols; c += 1) {
      const i = r * win.cols + c;
      if (!win.lit[i]) continue;
      const wx = x + c * cw + cw * 0.26;
      const wy = y + r * ch + ch * 0.24;
      const ww = cw * 0.48;
      const wh = ch * 0.46;
      if (i === win.brightA || i === win.brightB) {
        litWindow(g, wx, wy, ww, wh, palette, brightness);
      } else {
        g.fillStyle = rgba(palette.bone, 0.26 + 0.3 * brightness);
        g.fillRect(wx, wy, ww, wh);
      }
    }
  }
}

function drawObstacle(g, ctx, o, sx, dawn) {
  const { palette } = ctx;
  const brightness = clamp(1 - dawn * 0.55, 0, 1);

  g.fillStyle = palette.ink;
  g.fillRect(sx, o.gapBottom, BUILDING_W, o.bottomH);
  g.fillStyle = rgba(palette.shadow, 0.45);
  g.fillRect(sx, o.gapBottom, BUILDING_W * 0.22, o.bottomH);
  drawWindows(g, palette, sx, o.gapBottom, BUILDING_W, o.bottomH, o.bottomWin, brightness);
  g.fillStyle = rgba(palette.bone, 0.3);
  g.fillRect(sx, o.gapBottom, BUILDING_W, 2);

  if (o.mastH > 0) {
    const mx = sx + o.mastX;
    const my = o.gapBottom - o.mastH;
    g.fillStyle = palette.ink;
    g.fillRect(mx + MAST_W * 0.34, my, MAST_W * 0.32, o.mastH);
    g.fillRect(mx, my + o.mastH * 0.3, MAST_W, 2);
    g.fillRect(mx + MAST_W * 0.16, my + o.mastH * 0.55, MAST_W * 0.68, 2);
    g.fillStyle = rgba(palette.bone, 0.34);
    g.fillRect(mx + MAST_W * 0.34, my, 1.5, o.mastH);
  }

  if (o.topH > 0) {
    g.fillStyle = palette.ink;
    g.fillRect(sx, 0, BUILDING_W, o.topH);
    g.fillStyle = rgba(palette.shadow, 0.45);
    g.fillRect(sx, 0, BUILDING_W * 0.22, o.topH);
    drawWindows(g, palette, sx, 0, BUILDING_W, o.topH, o.topWin, brightness);
    g.fillStyle = rgba(palette.bone, 0.3);
    g.fillRect(sx, o.topH - 2, BUILDING_W, 2);
  }
}

/* -- Pickups & Hazards ---------------------------------------------- */

function drawCoffee(g, ctx, x, y, grads, still) {
  const { palette } = ctx;
  g.save();
  g.translate(x, y);

  // Soft bone halo so the cup pops clearly against dusk and ink.
  g.fillStyle = grads.cupHalo;
  g.fillRect(-28, -28, 56, 56);

  // Steam wisps (held still under reduced motion).
  const s = still ? 0 : Math.sin(ctx.time * 4.5 + x * 0.05) * 2.2;
  g.strokeStyle = rgba(palette.bone, 0.55);
  g.lineWidth = 1.25;
  g.beginPath();
  g.moveTo(-4, -13);
  g.quadraticCurveTo(-7 + s, -18, -3 - s * 0.5, -23);
  g.moveTo(4, -13);
  g.quadraticCurveTo(7 - s, -18, 3 + s * 0.5, -22);
  g.stroke();

  // Cup body: tapered bone trapezoid with ink rim & cardboard sleeve.
  g.fillStyle = palette.bone;
  g.beginPath();
  g.moveTo(-8, -7);
  g.lineTo(8, -7);
  g.lineTo(6, 11);
  g.lineTo(-6, 11);
  g.closePath();
  g.fill();

  g.strokeStyle = palette.ink;
  g.lineWidth = 1.25;
  g.stroke();

  // Sleeve band in shadow/ink.
  g.fillStyle = palette.shadow;
  g.fillRect(-7, -1, 14, 7);

  // Lid.
  g.fillStyle = palette.ink;
  g.fillRect(-9.5, -10.5, 19, 3.5);
  g.fillStyle = rgba(palette.bone, 0.85);
  g.fillRect(-8.5, -9.5, 17, 1.5);

  g.restore();
}

function drawBug(g, ctx, x, y, still) {
  const { palette } = ctx;
  const flutter = still ? 0 : Math.sin(ctx.time * 28 + x) * 3.5;

  g.save();
  g.translate(x, y);

  // Thin wings fluttering behind the shell.
  g.strokeStyle = rgba(palette.bone, 0.55);
  g.fillStyle = rgba(palette.paper, 0.25);
  g.lineWidth = 1;
  g.beginPath();
  g.ellipse(2, -7 + flutter * 0.3, 6, 3.5, -0.35, 0, Math.PI * 2);
  g.fill();
  g.stroke();

  // Legs (sharp ink strokes with subtle bone rim so they read on dusk).
  g.strokeStyle = rgba(palette.bone, 0.5);
  g.lineWidth = 1.25;
  g.beginPath();
  g.moveTo(-4, 3);
  g.lineTo(-8, 9);
  g.moveTo(0, 4);
  g.lineTo(0, 10);
  g.moveTo(5, 3);
  g.lineTo(9, 9);
  // Antennae facing left (towards the incoming player).
  g.moveTo(-7, -3);
  g.lineTo(-13, -9 - flutter * 0.2);
  g.moveTo(-6, -5);
  g.lineTo(-11, -12 + flutter * 0.2);
  g.stroke();

  // Shell silhouette with bone rim offset up-right.
  g.fillStyle = rgba(palette.bone, 0.72);
  g.beginPath();
  g.ellipse(1.5, -1, 9.5, 6.5, 0, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = palette.ink;
  g.beginPath();
  g.ellipse(0, 0, 9.5, 6.5, 0, 0, Math.PI * 2);
  g.fill();

  // Bright shell seam & eyes so the bug pops as a threat.
  g.fillStyle = palette.paper;
  g.fillRect(-5, -2.5, 3, 2.5);
  g.strokeStyle = rgba(palette.bone, 0.55);
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(-1, -6);
  g.lineTo(8, 0);
  g.stroke();

  g.restore();
}

function drawPopups(g, palette, popups) {
  for (let i = 0; i < popups.length; i += 1) {
    const p = popups[i];
    if (!p.active) continue;
    const a = clamp(p.life / p.maxLife, 0, 1);
    text(g, p.text, p.x, p.y, {
      size: 13,
      face: DISPLAY,
      color: palette.bone,
      align: 'center',
      alpha: a * 0.92,
    });
  }
}

/* -- The finish ------------------------------------------------------ */

const secondRoofY = (H) => H * 0.665;
const firstRoofY = (H) => H * 0.48;

function drawFinishTowers(g, ctx, worldX, endHour, groundY, finale, grads) {
  const { W, H, palette } = ctx;
  const firstCx = (endHour + FIRST_PLACE_LEAD) * HOUR_PX - worldX + PLAYER_X;
  const secondCx = firstCx - SECOND_PLACE_BACK * HOUR_PX;
  if (secondCx > W + 260) return;

  const secondW = SECOND_PLACE_W;
  const secondY = secondRoofY(H);
  const firstW = 170;
  const firstY = firstRoofY(H);

  // Second place.
  const sx = secondCx - secondW / 2;
  g.fillStyle = palette.ink;
  g.fillRect(sx, secondY, secondW, groundY - secondY);
  g.fillStyle = rgba(palette.shadow, 0.45);
  g.fillRect(sx, secondY, secondW * 0.2, groundY - secondY);
  g.fillStyle = rgba(palette.bone, 0.34);
  g.fillRect(sx - 8, secondY, secondW + 16, 3);
  text(g, '2ND', secondCx, secondY + 42, {
    size: 24,
    face: DISPLAY,
    color: rgba(palette.bone, 0.5),
    align: 'center',
  });

  // First place: the only --signal on this screen.
  const fx = firstCx - firstW / 2;
  if (fx < W + 60) {
    g.fillStyle = palette.ink;
    g.fillRect(fx, firstY, firstW, groundY - firstY);
    g.fillStyle = rgba(palette.shadow, 0.45);
    g.fillRect(fx, firstY, firstW * 0.2, groundY - firstY);
    g.fillStyle = rgba(palette.bone, 0.34);
    g.fillRect(fx - 8, firstY, firstW + 16, 3);

    const beaconY = firstY - 44;
    g.fillStyle = rgba(palette.ink, 0.9);
    g.fillRect(firstCx - 2, beaconY, 4, 44);
    const pulse = ctx.reducedMotion ? 0.8 : 0.66 + 0.34 * Math.sin(ctx.time * 3.1);

    g.save();
    g.translate(firstCx, beaconY);
    g.globalAlpha = pulse;
    g.fillStyle = grads.beaconHalo;
    g.fillRect(-62, -62, 124, 124);
    g.restore();

    g.fillStyle = rgba(palette.signal, 0.6 + 0.4 * pulse);
    g.beginPath();
    g.arc(firstCx, beaconY, 7, 0, Math.PI * 2);
    g.fill();
    text(g, '1ST', firstCx, firstY + 42, {
      size: 26,
      face: DISPLAY,
      color: rgba(palette.signal, 0.92),
      align: 'center',
    });
  }

  if (finale) {
    g.strokeStyle = rgba(palette.bone, 0.26);
    g.lineWidth = 1.25;
    g.setLineDash([8, 12]);
    g.beginPath();
    g.moveTo(secondCx + secondW / 2, secondY);
    g.lineTo(firstCx - firstW / 2, firstY);
    g.stroke();
    g.setLineDash([]);
  }
}

/* -- The player ------------------------------------------------------ */

function drawTrail(g, palette, xs, ys, head, fill) {
  for (let i = 0; i < fill; i += 1) {
    const idx = (head - 1 - i + TRAIL * 2) % TRAIL;
    const age = i / TRAIL;
    g.fillStyle = rgba(palette.bone, 0.16 * (1 - age));
    g.beginPath();
    g.arc(xs[idx] - i * 1.6, ys[idx], 2.4 * (1 - age * 0.7), 0, Math.PI * 2);
    g.fill();
  }
}

function drawPlayer(g, ctx, y, velocity, invuln, still) {
  const { palette } = ctx;
  if (invuln > 0 && Math.floor(ctx.frame / 4) % 2 === 0) return;

  g.save();
  g.translate(PLAYER_X, y);
  if (!still) g.rotate(clamp(velocity / 1100, -0.34, 0.44));

  litWindow(g, 2, -3, 15, 11, palette, 0.9);
  withRim(
    g,
    (gg) => figure(gg, -3, HALF_H + 2, 34, 3, false),
    2.4,
    0.8,
    rgba(palette.bone, 0.62),
    palette.ink,
  );

  g.restore();
}

/* -- HUD ------------------------------------------------------------- */

function drawHud(g, ctx, hours, stumbles, score, dailyTag, slowTimer, flash) {
  const { W, H, palette } = ctx;

  // Live score and daily seed tag (top-left).
  text(g, `SCORE ${score}`, 34, 46, {
    size: 20,
    face: DISPLAY,
    color: rgba(palette.bone, 0.88),
    align: 'left',
  });
  text(g, dailyTag, 34, 68, {
    size: 11,
    face: BODY,
    color: rgba(palette.bone, 0.54),
    align: 'left',
    tracking: 1.2,
  });
  if (slowTimer > 0) {
    const frac = clamp(slowTimer / COFFEE_SLOW_DURATION, 0, 1);
    text(g, 'COFFEE SLOW', 34, 88, {
      size: 10,
      face: BODY,
      color: rgba(palette.bone, 0.78),
      align: 'left',
      tracking: 1,
    });
    g.fillStyle = rgba(palette.bone, 0.22);
    g.fillRect(34, 94, 88, 3);
    g.fillStyle = rgba(palette.bone, 0.85);
    g.fillRect(34, 94, 88 * frac, 3);
  }

  // Clock and stumbles (top-right).
  text(g, `HOUR ${Math.floor(hours)}`, W - 34, 46, {
    size: 22,
    face: DISPLAY,
    color: rgba(palette.bone, 0.84),
    align: 'right',
  });
  text(g, stumbles ? `${MAX_STUMBLES - stumbles} stumbles left` : 'Hold steady', W - 34, 70, {
    size: 12,
    face: BODY,
    color: rgba(palette.bone, stumbles ? 0.78 : 0.42),
    align: 'right',
    tracking: 1,
  });

  if (flash > 0) {
    g.fillStyle = rgba(palette.bone, 0.1 * flash);
    g.fillRect(0, 0, W, H);
  }
}
