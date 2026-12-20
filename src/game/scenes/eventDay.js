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
  roughRect,
  strokeRough,
  text,
  vignette,
  withRim,
} from '../draw.js';
import { mix } from '../palette.js';

/**
 * EVENT DAY -- episode 3, LEADERSHIP & COMMUNITY.
 *
 * Written against the contract in ./index.js; ./stack.js is the
 * reference implementation (factory returning { init, update, draw,
 * dispose }, beats as the only copy, reveal by index, drawing through
 * ../draw.js and ctx.palette only, honouring ctx.reducedMotion).
 *
 * THE MECHANIC
 * Four venue stations -- VOLUNTEERS (registration desk), SPONSORS
 * (exhibition stall), SCHEDULE (stage lectern & rundown board), and
 * THE ROOM (crowd floor zone) -- drain continuously, each at its own
 * coprime sine rhythm (17 / 23 / 13 / 29s), and you can work exactly
 * ONE at a time. That single constraint IS the game: you cannot hold
 * all four full, so running the night means deciding which station can
 * slip for the next few seconds.
 *
 * COLLAPSE IS FINAL (AND CONTENT IS NEVER GATED)
 * A meter reaching zero is DEAD: it stays at 0, stops draining, goes
 * physically dark with falling debris, and can no longer be selected or
 * worked. Digits 1-4, left/right arrows, and pointer hits all skip dead
 * stations, and selection auto-advances if the active station dies
 * under you. If every station dies, the run ends immediately and flushes
 * every not-yet-revealed beat in order first, so a total wipe still
 * delivers the entire episode. Reaching 75s with all four standing is
 * 'win'; anything else is 'end'.
 *
 * PRESENTATION -- A NIGHT VENUE IN WARM TAPE-AND-SHADOW
 * Rebuilt from abstract columns into a physical event hall at night:
 *   - Back wall in a warm shadow/paper/bone grade with a subtle dusk
 *     ceiling recess, overhead truss rigging, a recessed stage with a
 *     lit banner frame, draped festoon string lights rendered as small
 *     litWindow points, and a foreground crowd of silhouette heads that
 *     bob (and thin/slump as THE ROOM drops).
 *   - Each meter is a physical station in the room whose state shows up
 *     in the world: lamps dim, a registration queue grows, sponsor
 *     display tiles switch off, schedule slots go dark, and the crowd
 *     zone empties. The player figure glides between stations and
 *     physically works whichever one is held, throwing small rising
 *     sparks. A compact horizontal gauge with a 20% danger notch sits
 *     above every station so the numbers stay crisp to scan.
 *   - Static gradients (sky/wall/floor/spot cones/vignette band) are
 *     cached lazily on first draw and invalidated on init, avoiding
 *     per-frame gradient allocation. All scenery uses seeded rng().
 *
 * JUICE (via engine.js feel toolkit with optional chaining)
 *   - Working a meter: gentle rising sparks from the active station.
 *   - Save (pulling a station from below DANGER_AT = 0.20 back up to
 *     >= SAVE_CLEAR_AT = 0.32): `pickup`, upward bone burst, short
 *     55ms hitstop, subtle bump shake, and an in-world +250 pop.
 *   - Collapse (hitting 0): `fail`, heavy shake (9px / 320ms), falling
 *     signal/shadow/paper debris, and the station going dark.
 *   - End of day with all alive: `win`.
 *
 * SCORE (comparable across runs, non-negative integer in `done.score`)
 *   - Keeping stations alive above SCORE_THRESHOLD (0.20): +10 pts per
 *     meter-second (max ~3,000 across a 75s day with all four above 0.20).
 *   - Save bonus: +250 per rescue from the danger zone (< 0.20 -> >= 0.32).
 *   - Survival bonus: +500 per station still alive when the run ends
 *     (up to +2,000 for finishing with all four standing).
 *
 * THE TUNING (kept intact from the documented balance)
 *   DAY      75s
 *   START    0.80 x 4                        = 3.20 units on the board
 *   drain    0.0515 avg/sec/meter, x a 0.85 -> 1.35 ramp across the day
 *            (1.10 mean), x 4 meters, x 75s  = ~17.0 units lost
 *   refill   0.24/sec, one meter only, x 75s = 18.0 units gained
 *
 *   Because refill above 1.0 is wasted and switching costs attention,
 *   a good run ends with all four stations low rather than full --
 *   earning the outro line "Nothing here ran on a full tank."
 *
 *   Simulated policy table (60Hz step, final-death model, unchanged
 *   START_VALUE / REFILL / METER_SPECS bases):
 *     superhuman  4479 switches, 0.00s loss -> 3.06 / 4, 0 lost, win
 *     sharp         50 switches, 0.15s loss -> 1.56 / 4, 0 lost, win
 *     good          30 switches, 0.25s loss -> 1.26 / 4, 0 lost, win
 *     casual        19 switches, 0.40s loss -> 1.23 / 4, 2 lost (68s), end
 *     sloppy        13 switches, 0.60s loss -> 1.68 / 4, 2 lost (34s), end
 *     fixed rotation (never reading board)  -> 1.87 / 4, 2 lost (63s), end
 *
 *   Over one 75s day the fastest-draining meter changes hands 14 times
 *   (~every 5s), so a fixed rotation breaks down. Re-run the simulation
 *   before changing START_VALUE, REFILL, or METER_SPECS bases.
 *
 *   Scoring constants:
 *     SCORE_THRESHOLD = 0.20, SCORE_PER_METER_SEC = 10,
 *     SAVE_BONUS = 250, SURVIVAL_BONUS = 500,
 *     DANGER_AT = 0.20, SAVE_CLEAR_AT = 0.32 (hysteresis prevents
 *     oscillation spamming `pickup` right on the 20% line).
 */

const DAY = 75;
const REFILL = 0.24;
const START_VALUE = 0.8;
const CRITICAL_AT = 0.55; // below this, the lowest living meter wears --signal
const DANGER_AT = 0.2; // entering below this arms a save
const SAVE_CLEAR_AT = 0.32; // climbing back here triggers a save burst + bonus

const SCORE_THRESHOLD = 0.2;
const SCORE_PER_METER_SEC = 10;
const SAVE_BONUS = 250;
const SURVIVAL_BONUS = 500;

const WORK_PARTICLE_INTERVAL = 0.075;

/**
 * Base drain in units/sec, plus each station's coprime sine rhythm:
 * `amp` is a fraction of base, `period` is in seconds, `phase` offsets
 * the wave so all four never peak together.
 */
const METER_SPECS = [
  { name: 'VOLUNTEERS', keyLabel: '1', kind: 'desk', base: 0.048, period: 17, amp: 0.55, phase: 0 },
  { name: 'SPONSORS', keyLabel: '2', kind: 'stall', base: 0.043, period: 23, amp: 0.7, phase: 2.1 },
  { name: 'SCHEDULE', keyLabel: '3', kind: 'stage', base: 0.058, period: 13, amp: 0.4, phase: 4.0 },
  { name: 'THE ROOM', keyLabel: '4', kind: 'crowd', base: 0.057, period: 29, amp: 0.6, phase: 1.1 },
];

const DIGIT_CODES = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];

export function createEventDay(config) {
  const { beats = [], onDone = () => {} } = config;
  const total = beats.length;

  /** @type {{name:string,keyLabel:string,kind:string,value:number,dead:boolean,inDanger:boolean}[]} */
  let meters = [];
  let geo = null;
  let fgCrowd = [];
  let zoneCrowd = [];
  let queueGuests = [];
  let bunting = [];
  let stringLights = [];
  let backProps = [];
  let pops = [];
  let gradCache = null;

  let elapsed = 0;
  let selected = 0;
  let working = -1;
  let deaths = 0;
  let saves = 0;
  let meterSecScore = 0;
  let finalScore = null;
  let revealed = 0;
  let lastProgress = -1;
  let finished = false;
  let workParticleTimer = 0;
  let playerX = 0;
  let keyHandler = null;

  // Evenly spaced milestones so every beat lands before DAY expires.
  const milestones = [];
  for (let i = 0; i < total; i += 1) milestones.push((i + 1) / (total + 1));

  function nextAlive(from, dir) {
    const n = METER_SPECS.length;
    for (let step = 1; step <= n; step += 1) {
      const idx = (from + dir * step + n * step) % n;
      if (!meters[idx].dead) return idx;
    }
    return -1;
  }

  function selectExact(index, ctx) {
    if (index < 0 || index >= meters.length || meters[index].dead) return;
    if (index === selected) return;
    selected = index;
    ctx.sound('navigate');
  }

  function selectDirection(dir, ctx) {
    const idx = nextAlive(selected, dir);
    if (idx < 0 || idx === selected) return;
    selected = idx;
    ctx.sound('navigate');
  }

  function drainRate(meter, spec, t) {
    if (meter.dead) return 0;
    const wave = 1 + spec.amp * Math.sin((t / spec.period) * Math.PI * 2 + spec.phase);
    const ramp = 0.85 + 0.5 * clamp(t / DAY, 0, 1);
    return spec.base * wave * ramp;
  }

  function currentScore() {
    if (finalScore !== null) return finalScore;
    return Math.max(0, Math.round(meterSecScore + saves * SAVE_BONUS));
  }

  function addPop(x, y, label, colorKey, life = 1.0) {
    pops.push({ x, y, label, colorKey, life, maxLife: life });
  }

  function finish(ctx, outcome) {
    if (finished) return;
    finished = true;
    const alive = meters.filter((m) => !m.dead).length;
    const score = Math.max(
      0,
      Math.round(meterSecScore + saves * SAVE_BONUS + alive * SURVIVAL_BONUS),
    );
    finalScore = score;
    const stat = deaths
      ? `${alive}/4 standing, ${saves} save${saves === 1 ? '' : 's'}, ${score} pts`
      : `All 4 standing, ${saves} save${saves === 1 ? '' : 's'}, ${score} pts`;
    ctx.emit('done', { outcome, stat, score });
    onDone(outcome);
  }

  function layout(ctx) {
    const { W, H } = ctx;
    const cellW = W * 0.194; // ~186px at 960
    const gap = W * 0.027; // ~26px at 960
    const totalW = cellW * 4 + gap * 3;
    const x0 = (W - totalW) / 2;
    const floorY = H * 0.818; // ~442px
    const labelY = floorY + H * 0.048; // ~468px
    const gaugeY = H * 0.456; // ~246px (bar sits right above the physical object)
    const barW = Math.round(cellW * 0.74);
    const barH = 10;

    const columns = METER_SPECS.map((spec, i) => {
      const cellX = x0 + i * (cellW + gap);
      const cx = cellX + cellW / 2;
      // Offset where the player stands when working each station.
      const workOffset = i === 0 ? 46 : i === 1 ? -46 : i === 2 ? -54 : -38;
      return {
        index: i,
        cellX,
        cellW,
        cx,
        barX: cx - barW / 2,
        barY: gaugeY,
        barW,
        barH,
        floorY,
        labelY,
        workX: cx + workOffset,
        workY: floorY - 58,
        hitTop: gaugeY - 38,
        hitBottom: labelY + 14,
        seed: 401 + i * 113,
      };
    });

    return {
      W,
      H,
      columns,
      x0,
      x1: x0 + totalW,
      floorY,
      labelY,
      clockY: H * 0.068,
      clockX0: W * 0.24,
      clockX1: W * 0.76,
      trussY: H * 0.15,
      stageX: W * 0.265,
      stageY: H * 0.205,
      stageW: W * 0.47,
      stageH: H * 0.165,
      labelSize: Math.round(H * 0.024),
    };
  }

  function buildScenery(ctx) {
    const { W, H } = ctx;
    const rand = rng(50807);

    // Overhead draped string lights across the hall ceiling (two gentle
    // catenary arcs). Each bulb renders as a small litWindow point.
    stringLights = [];
    const arcs = [
      { xA: W * 0.02, xB: W * 0.51, yA: H * 0.145, yB: H * 0.155, sag: H * 0.072, count: 6 },
      { xA: W * 0.49, xB: W * 0.98, yA: H * 0.155, yB: H * 0.142, sag: H * 0.068, count: 6 },
    ];
    for (const arc of arcs) {
      for (let i = 1; i < arc.count; i += 1) {
        const t = i / arc.count;
        const x = lerp(arc.xA, arc.xB, t);
        const y = lerp(arc.yA, arc.yB, t) + Math.sin(t * Math.PI) * arc.sag;
        stringLights.push({
          x,
          y,
          w: i % 2 === 0 ? 5 : 4,
          h: i % 2 === 0 ? 6 : 5,
          phase: rand() * Math.PI * 2,
          base: 0.72 + rand() * 0.24,
        });
      }
    }

    // Paper/tape pennants hanging beneath the truss flanking the banner.
    bunting = [];
    for (let i = 0; i < 16; i += 1) {
      const t = i / 15;
      const x = W * 0.03 + t * W * 0.94;
      if (x > geo.stageX - 18 && x < geo.stageX + geo.stageW + 18) continue;
      bunting.push({
        x,
        y: geo.trussY + 12 + Math.sin(t * Math.PI * 2) * 4,
        w: 16,
        h: 14 + (i % 2) * 5,
        tone: 0.28 + rand() * 0.34,
        phase: rand() * Math.PI * 2,
      });
    }

    // Quiet low hall props (stacked chairs / speaker crates) along the back wall.
    backProps = [];
    for (let i = 0; i < 8; i += 1) {
      backProps.push({
        x: W * 0.02 + (i / 7.5) * W * 0.9 + (rand() - 0.5) * 28,
        w: 34 + rand() * 34,
        h: 18 + rand() * 22,
      });
    }

    // Queue attendees for Station 0 (VOLUNTEERS registration desk).
    queueGuests = [];
    for (let i = 0; i < 5; i += 1) {
      queueGuests.push({
        dx: -48 - i * 16,
        dy: i % 2 === 0 ? 0 : -2,
        h: 50 + (rand() - 0.5) * 8,
        phase: rand() * Math.PI * 2,
        flip: false,
      });
    }

    // Local crowd inside Station 3 (THE ROOM crowd zone).
    zoneCrowd = [];
    const zoneSlots = [
      { dx: -52, dy: -6, h: 48 },
      { dx: -26, dy: -1, h: 52 },
      { dx: -4, dy: -8, h: 46 },
      { dx: 18, dy: 0, h: 53 },
      { dx: 38, dy: -5, h: 47 },
      { dx: 54, dy: 2, h: 50 },
      { dx: -38, dy: 3, h: 51 },
    ];
    for (const s of zoneSlots) {
      zoneCrowd.push({
        dx: s.dx + (rand() - 0.5) * 4,
        dy: s.dy,
        h: s.h + (rand() - 0.5) * 4,
        phase: rand() * Math.PI * 2,
        flip: s.dx > 0,
      });
    }

    // Foreground silhouette heads/shoulders along the very bottom frame edge.
    // Seated strictly below labelY so labels always read cleanly.
    fgCrowd = [];
    const count = 26;
    for (let i = 0; i < count; i += 1) {
      const far = i % 2 === 0;
      const x = (i + 0.35 + rand() * 0.4) * (W / count);
      fgCrowd.push({
        x,
        baseY: far ? H * 0.945 + rand() * H * 0.015 : H * 0.985 + rand() * H * 0.02,
        r: far ? 11 + rand() * 3.5 : 14 + rand() * 4.5,
        far,
        phase: rand() * Math.PI * 2,
        speed: 1.8 + rand() * 1.6,
        keepRank: rand(), // higher ranks leave first when THE ROOM thins
      });
    }
    fgCrowd.sort((a, b) => a.baseY - b.baseY);
  }

  function ensureGradients(g, ctx) {
    const { W, H, palette } = ctx;
    if (gradCache && gradCache.W === W && gradCache.H === H) return gradCache;

    // Warm tape-and-shadow hall grade: deep ink-dusk upper ceiling into
    // warm shadow/paper hall air.
    const wall = g.createLinearGradient(0, 0, 0, geo.floorY);
    wall.addColorStop(0, mix(palette.ink, palette.dusk, 0.34));
    wall.addColorStop(0.32, mix(palette.ink, palette.shadow, 0.52));
    wall.addColorStop(0.76, mix(palette.shadow, palette.paper, 0.09));
    wall.addColorStop(1, mix(palette.ink, palette.shadow, 0.65));

    const floor = g.createLinearGradient(0, geo.floorY, 0, H);
    floor.addColorStop(0, mix(palette.shadow, palette.paper, 0.14));
    floor.addColorStop(0.18, mix(palette.ink, palette.shadow, 0.42));
    floor.addColorStop(1, palette.ink);

    // Stage banner ambient light spill on the back wall.
    const bannerHalo = g.createRadialGradient(
      W / 2,
      geo.stageY + geo.stageH * 0.55,
      geo.stageW * 0.08,
      W / 2,
      geo.stageY + geo.stageH * 0.55,
      geo.stageW * 0.9,
    );
    bannerHalo.addColorStop(0, rgba(palette.bone, 0.22));
    bannerHalo.addColorStop(0.45, rgba(palette.paper, 0.08));
    bannerHalo.addColorStop(1, rgba(palette.ink, 0));

    // Top HUD dark scrim so score/clock stay razor-readable over the rig.
    const hudScrim = g.createLinearGradient(0, 0, 0, H * 0.15);
    hudScrim.addColorStop(0, rgba(palette.ink, 0.88));
    hudScrim.addColorStop(0.7, rgba(palette.ink, 0.42));
    hudScrim.addColorStop(1, rgba(palette.ink, 0));

    gradCache = { W, H, wall, floor, bannerHalo, hudScrim };
    return gradCache;
  }

  return {
    init(ctx) {
      meters = METER_SPECS.map((spec) => ({
        name: spec.name,
        keyLabel: spec.keyLabel,
        kind: spec.kind,
        value: START_VALUE,
        dead: false,
        inDanger: false,
      }));
      geo = layout(ctx);
      gradCache = null;
      pops = [];
      elapsed = 0;
      selected = 0;
      working = -1;
      deaths = 0;
      saves = 0;
      meterSecScore = 0;
      finalScore = null;
      revealed = 0;
      lastProgress = -1;
      finished = false;
      workParticleTimer = 0;
      playerX = geo.columns[0].workX;

      buildScenery(ctx);

      keyHandler = (event) => {
        const index = DIGIT_CODES.indexOf(event.code);
        if (index < 0) return;
        const target = event.target;
        if (
          typeof HTMLElement !== 'undefined' &&
          target instanceof HTMLElement &&
          target.closest('button, a, input, select, textarea')
        ) {
          return;
        }
        event.preventDefault();
        selectExact(index, ctx);
      };
      window.addEventListener('keydown', keyHandler);

      ctx.emit('progress', { value: 0 });
    },

    dispose() {
      if (keyHandler) window.removeEventListener('keydown', keyHandler);
      keyHandler = null;
    },

    update(dt, ctx) {
      // Update floating popups even during brief end frames.
      for (const pop of pops) {
        pop.life -= dt;
        if (!ctx.reducedMotion) pop.y -= 26 * dt;
      }
      pops = pops.filter((p) => p.life > 0);

      if (finished) return;

      elapsed += dt;

      if (ctx.input.pressed('left')) selectDirection(-1, ctx);
      if (ctx.input.pressed('right')) selectDirection(1, ctx);

      // Pointer hit on a living station beats keyboard selection.
      working = -1;
      const pointer = ctx.input.pointer;
      const hit = pointer.down
        ? geo.columns.findIndex(
            (col, i) =>
              !meters[i].dead &&
              pointer.x >= col.cellX &&
              pointer.x <= col.cellX + col.cellW &&
              pointer.y >= col.hitTop &&
              pointer.y <= col.hitBottom,
          )
        : -1;
      if (hit >= 0) {
        selectExact(hit, ctx);
        working = hit;
      } else if (ctx.input.held('action') && !meters[selected].dead) {
        working = selected;
      }

      // Smoothly move the organizer figure toward the selected station.
      const targetCol = geo.columns[selected];
      if (targetCol) {
        playerX = ctx.reducedMotion
          ? targetCol.workX
          : lerp(playerX, targetCol.workX, clamp(dt * 12, 0, 1));
      }

      // Rising particles while actively working a station.
      if (working >= 0) {
        workParticleTimer += dt;
        if (workParticleTimer >= WORK_PARTICLE_INTERVAL) {
          workParticleTimer -= WORK_PARTICLE_INTERVAL;
          const col = geo.columns[working];
          const tintKey = meters[working].value < DANGER_AT ? 'signal' : 'bone';
          ctx.burst?.({
            x: col.cx + Math.sin(elapsed * 29) * 18,
            y: col.floorY - 46,
            count: 2,
            color: tintKey,
            speed: 55,
            spread: 0.9,
            angle: -Math.PI / 2,
            life: 0.55,
            gravity: -65,
            size: 2.2,
          });
        }
      } else {
        workParticleTimer = 0;
      }

      let anyDied = false;
      for (let i = 0; i < meters.length; i += 1) {
        const meter = meters[i];
        if (meter.dead) continue;

        const prev = meter.value;
        let value = prev - drainRate(meter, METER_SPECS[i], elapsed) * dt;
        if (i === working) value += REFILL * dt;

        // Score accrues for every living meter kept above threshold.
        if (prev > SCORE_THRESHOLD) {
          meterSecScore += SCORE_PER_METER_SEC * dt;
        }

        if (value <= 0) {
          value = 0;
          meter.dead = true;
          meter.inDanger = false;
          deaths += 1;
          anyDied = true;
          const col = geo.columns[i];
          ctx.sound('fail');
          ctx.shake?.(9, 320);
          ctx.burst?.({
            x: col.cx,
            y: col.floorY - 66,
            count: 22,
            color: 'signal',
            speed: 140,
            spread: Math.PI * 0.85,
            angle: Math.PI / 2,
            life: 0.85,
            gravity: 620,
            size: 3.5,
          });
          ctx.burst?.({
            x: col.cx,
            y: col.floorY - 82,
            count: 14,
            color: 'paper',
            speed: 110,
            spread: Math.PI * 1.1,
            angle: Math.PI / 2,
            life: 0.95,
            gravity: 480,
            size: 2.5,
          });
          addPop(col.cx, col.barY - 12, 'OUT', 'signal', 1.1);
        } else {
          value = clamp(value, 0, 1);
          if (value < DANGER_AT) {
            meter.inDanger = true;
          } else if (meter.inDanger && value >= SAVE_CLEAR_AT) {
            meter.inDanger = false;
            saves += 1;
            const col = geo.columns[i];
            ctx.sound('pickup');
            ctx.hitstop?.(55);
            ctx.shake?.(2.5, 110);
            ctx.burst?.({
              x: col.cx,
              y: col.barY + 4,
              count: 16,
              color: 'bone',
              speed: 165,
              spread: Math.PI * 1.1,
              angle: -Math.PI / 2,
              life: 0.6,
              gravity: 340,
              size: 3,
            });
            addPop(col.cx, col.barY - 14, `SAVED +${SAVE_BONUS}`, 'bone', 1.0);
          }
        }
        meter.value = value;
      }

      // Auto-advance selection off a dead station.
      if (meters[selected].dead) {
        const idx = nextAlive(selected, 1);
        if (idx >= 0) selected = idx;
      }

      // Total wipe: flush remaining beats in order before ending.
      if (!finished && meters.every((m) => m.dead)) {
        while (revealed < total) {
          ctx.emit('reveal', { index: revealed });
          revealed += 1;
        }
        finish(ctx, 'end');
        return;
      }

      // Time-based beat reveals across the day.
      const day = clamp(elapsed / DAY, 0, 1);
      while (revealed < total && day >= milestones[revealed]) {
        ctx.emit('reveal', { index: revealed });
        revealed += 1;
        ctx.sound('select');
      }

      if (day - lastProgress >= 0.01 || day >= 1) {
        ctx.emit('progress', { value: day });
        lastProgress = day;
      }

      if (elapsed >= DAY) {
        const allAlive = meters.every((m) => !m.dead && m.value > 0);
        if (allAlive) ctx.sound('win');
        else if (!anyDied) ctx.sound('select');
        finish(ctx, allAlive ? 'win' : 'end');
      }
    },

    draw(g, ctx) {
      const { W, H, palette } = ctx;
      const grads = ensureGradients(g, ctx);

      // Base room brightness dims subtly if stations die, staying legible.
      const aliveSum = meters.reduce((s, m) => s + (m.dead ? 0 : m.value), 0) / meters.length;
      const roomPower = 0.25 + 0.75 * clamp(aliveSum * 1.15, 0, 1);

      // Lowest living meter below CRITICAL_AT gets --signal.
      let criticalIndex = -1;
      let lowest = CRITICAL_AT;
      for (let i = 0; i < meters.length; i += 1) {
        if (!meters[i].dead && meters[i].value < lowest) {
          lowest = meters[i].value;
          criticalIndex = i;
        }
      }

      const pulse = ctx.reducedMotion ? 0.5 : Math.sin(ctx.time * 6.5) * 0.5 + 0.5;
      const dangerPulse = ctx.reducedMotion ? 0.7 : Math.sin(ctx.time * 13) * 0.5 + 0.5;

      drawVenue(g, ctx, geo, grads, {
        stringLights,
        bunting,
        backProps,
        roomPower,
        pulse,
      });

      // Floor baseline highlight tape.
      g.fillStyle = rgba(palette.bone, 0.14);
      g.fillRect(0, geo.floorY, W, 1.5);

      // Station art + gauges.
      for (let i = 0; i < meters.length; i += 1) {
        const col = geo.columns[i];
        const meter = meters[i];
        drawStation(g, ctx, col, meter, {
          working: i === working,
          selected: i === selected,
          critical: i === criticalIndex,
          pulse: meter.value < DANGER_AT ? dangerPulse : pulse,
          queueGuests,
          zoneCrowd,
        });
      }

      // Draw the organizer figure (the player) right in the venue.
      if (!meters[selected]?.dead) {
        drawPlayer(g, ctx, geo, playerX, working >= 0, pulse);
      }

      // Station labels sit on a crisp dark tape strip below the floor line
      // so foreground crowd heads never overlap them.
      g.fillStyle = rgba(palette.ink, 0.88);
      g.fillRect(0, geo.floorY + 2, W, 42);
      g.fillStyle = rgba(palette.paper, 0.1);
      g.fillRect(0, geo.floorY + 43, W, 1);

      for (let i = 0; i < meters.length; i += 1) {
        const col = geo.columns[i];
        const meter = meters[i];
        drawGaugeAndLabel(g, ctx, col, meter, {
          working: i === working,
          selected: i === selected,
          critical: i === criticalIndex,
          rate: drainRate(meter, METER_SPECS[i], elapsed),
          pulse: meter.value < DANGER_AT ? dangerPulse : pulse,
          labelSize: geo.labelSize,
        });
      }

      // Foreground crowd silhouettes along the bottom edge, reacting to THE ROOM.
      drawForegroundCrowd(g, ctx, fgCrowd, meters[3] ? meters[3].value : 1, meters[3]?.dead);

      // Floating feedback popups (SAVED +250, OUT).
      for (const pop of pops) {
        const a = clamp(pop.life / pop.maxLife, 0, 1);
        text(g, pop.label, pop.x, pop.y, {
          size: 13,
          face: DISPLAY,
          color: palette[pop.colorKey] || palette.bone,
          align: 'center',
          tracking: 1.4,
          alpha: a,
        });
      }

      // Top HUD scrim + clock + alive count + live score.
      drawHud(g, ctx, geo, grads, elapsed, milestones, meters, saves, currentScore());

      vignette(g, W, H, palette, 0.42);
      grain(g, W, H, ctx.reducedMotion ? 0.025 : 0.035, ctx.reducedMotion, ctx.frame);
    },
  };
}

/* -- Helpers --------------------------------------------------------- */

function withAlpha(g, a, fn) {
  if (a <= 0) return;
  g.save();
  g.globalAlpha *= clamp(a, 0, 1);
  fn();
  g.restore();
}

/* -- Venue Backdrop -------------------------------------------------- */

function drawVenue(g, ctx, geo, grads, state) {
  const { W, H, palette } = ctx;
  const { stringLights, bunting, backProps, roomPower } = state;

  // Wall & floor cached gradients.
  g.fillStyle = grads.wall;
  g.fillRect(0, 0, W, geo.floorY);

  g.fillStyle = grads.floor;
  g.fillRect(0, geo.floorY, W, H - geo.floorY);

  // Subtle architectural wall panels behind the stations.
  g.strokeStyle = rgba(palette.bone, 0.045);
  g.lineWidth = 1;
  const panelCount = 12;
  for (let i = 1; i < panelCount; i += 1) {
    const px = (W / panelCount) * i;
    g.beginPath();
    g.moveTo(px, geo.trussY + 12);
    g.lineTo(px, geo.floorY);
    g.stroke();
  }

  // Stage banner ambient light spill (cached radial gradient).
  withAlpha(g, roomPower, () => {
    g.fillStyle = grads.bannerHalo;
    g.fillRect(0, 0, W, geo.floorY);
  });

  // Back wall halftone fade rising from the floor line.
  halftone(
    g,
    0,
    geo.floorY - H * 0.16,
    W,
    H * 0.16,
    rgba(palette.paper, 0.065 * roomPower),
    'up',
    8,
    271,
  );

  // Floor light spill under the center stage.
  halftone(
    g,
    geo.stageX - 40,
    geo.floorY,
    geo.stageW + 80,
    H - geo.floorY,
    rgba(palette.bone, 0.1 * roomPower),
    'down',
    8,
    613,
  );

  // Low back-wall venue props (chair stacks / speaker crates).
  for (const prop of backProps) {
    const paint = (gg) => gg.fillRect(prop.x, geo.floorY - prop.h, prop.w, prop.h);
    withRim(g, paint, -1.5, -1, rgba(palette.bone, 0.1 * roomPower), rgba(palette.ink, 0.85));
  }

  // Recessed main stage backdrop with a lit banner frame.
  const sx = geo.stageX;
  const sy = geo.stageY;
  const sw = geo.stageW;
  const sh = geo.stageH;

  // Stage curtains flanking the banner frame.
  g.fillStyle = mix(palette.ink, palette.shadow, 0.25);
  g.fillRect(sx - 26, sy - 6, 26, sh + 16);
  g.fillRect(sx + sw, sy - 6, 26, sh + 16);
  g.fillStyle = rgba(palette.bone, 0.06 * roomPower);
  for (let i = 0; i < 3; i += 1) {
    g.fillRect(sx - 22 + i * 8, sy - 4, 2, sh + 12);
    g.fillRect(sx + sw + 4 + i * 8, sy - 4, 2, sh + 12);
  }

  // Banner frame body (warm taped marquee slab).
  const frameBg = mix(palette.shadow, palette.paper, 0.18 * roomPower);
  g.fillStyle = frameBg;
  g.fillRect(sx, sy, sw, sh);

  // Inner backlit banner window -- geometric light bars suggesting a live
  // event backdrop without inventing any resume text.
  const pad = 10;
  const bx = sx + pad;
  const by = sy + pad;
  const bw = sw - pad * 2;
  const bh = sh - pad * 2;
  litWindow(g, bx, by, bw, bh, palette, 0.22 + 0.38 * roomPower);

  // Banner diagonal tape corners + decorative light horizon strip.
  withAlpha(g, 0.55 * roomPower + 0.15, () => {
    g.fillStyle = mix(palette.ink, palette.shadow, 0.45);
    g.fillRect(bx + 18, by + bh * 0.62, bw - 36, 4);
    g.fillStyle = rgba(palette.bone, 0.38);
    g.fillRect(bx + 42, by + bh * 0.3, bw - 84, 2);
    g.fillRect(bx + 76, by + bh * 0.44, bw - 152, 2);
  });

  strokeRough(g, sx, sy, sw, sh, rgba(palette.bone, 0.32 * roomPower + 0.1), 901, 2.5, 1.5);

  // Masking-tape tabs holding the banner frame corners.
  withAlpha(g, 0.55, () => {
    g.fillStyle = mix(palette.paper, palette.bone, 0.2);
    g.fillRect(sx - 6, sy + 6, 14, 5);
    g.fillRect(sx + sw - 8, sy + 6, 14, 5);
    g.fillRect(sx - 6, sy + sh - 11, 14, 5);
    g.fillRect(sx + sw - 8, sy + sh - 11, 14, 5);
  });

  // Overhead truss rigging.
  g.strokeStyle = rgba(palette.paper, 0.16);
  g.lineWidth = 1.25;
  g.beginPath();
  g.moveTo(0, geo.trussY);
  g.lineTo(W, geo.trussY);
  g.moveTo(0, geo.trussY + 12);
  g.lineTo(W, geo.trussY + 12);
  for (let x = 24; x < W; x += 38) {
    g.moveTo(x, geo.trussY);
    g.lineTo(x + 19, geo.trussY + 12);
    g.lineTo(x + 38, geo.trussY);
  }
  g.stroke();

  // Pennant bunting hanging from the truss wings.
  for (const flag of bunting) {
    const sway = ctx.reducedMotion ? 0 : Math.sin(ctx.time * 1.4 + flag.phase) * 1.8;
    withAlpha(g, flag.tone * (0.45 + 0.55 * roomPower), () => {
      g.fillStyle = mix(palette.paper, palette.shadow, 0.4);
      g.beginPath();
      g.moveTo(flag.x - flag.w / 2, flag.y);
      g.lineTo(flag.x + flag.w / 2, flag.y);
      g.lineTo(flag.x + sway, flag.y + flag.h);
      g.closePath();
      g.fill();
    });
  }

  // Draped string light cords.
  g.strokeStyle = rgba(palette.bone, 0.14);
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(W * 0.02, H * 0.145);
  g.quadraticCurveTo(W * 0.265, H * 0.295, W * 0.51, H * 0.155);
  g.quadraticCurveTo(W * 0.745, H * 0.285, W * 0.98, H * 0.142);
  g.stroke();

  // String light bulbs as small litWindow points (gentle twinkle unless reducedMotion).
  for (const bulb of stringLights) {
    const twinkle = ctx.reducedMotion ? 1 : 0.85 + Math.sin(ctx.time * 2.2 + bulb.phase) * 0.15;
    const intensity = clamp(bulb.base * twinkle * (0.3 + 0.7 * roomPower), 0, 1);
    litWindow(g, bulb.x - bulb.w / 2, bulb.y - bulb.h / 2, bulb.w, bulb.h, palette, intensity);
  }
}

/* -- Physical Stations ----------------------------------------------- */

function drawStation(g, ctx, col, meter, opts) {
  const { palette } = ctx;
  const { working, selected, critical, pulse, queueGuests, zoneCrowd } = opts;
  const power = meter.dead ? 0 : meter.value;
  const flicker =
    !meter.dead && meter.value < 0.24 && !ctx.reducedMotion
      ? 0.55 + 0.45 * Math.sin(ctx.time * 23 + col.index * 3.1)
      : 1;
  const lampPower = power * flicker;

  // Subtle vertical framing aura when selected or actively worked.
  if (selected && !meter.dead) {
    g.fillStyle = rgba(
      critical ? palette.signal : palette.bone,
      working ? 0.09 + pulse * 0.05 : 0.04,
    );
    g.fillRect(col.cellX + 6, col.barY - 6, col.cellW - 12, col.floorY - col.barY + 6);
  }

  if (meter.kind === 'desk') {
    drawRegistrationDesk(g, ctx, col, meter, lampPower, working, queueGuests);
  } else if (meter.kind === 'stall') {
    drawSponsorStall(g, ctx, col, meter, lampPower, working);
  } else if (meter.kind === 'stage') {
    drawScheduleStage(g, ctx, col, meter, lampPower, working);
  } else {
    drawCrowdZone(g, ctx, col, meter, lampPower, working, zoneCrowd);
  }

  // Collapsed cross-tape mark over the physical station so death is
  // unmistakably visible inside the world itself, not only on the bar.
  if (meter.dead) {
    g.strokeStyle = rgba(palette.bone, 0.24);
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(col.cx - 46, col.floorY - 96);
    g.lineTo(col.cx + 46, col.floorY - 14);
    g.moveTo(col.cx + 46, col.floorY - 96);
    g.lineTo(col.cx - 46, col.floorY - 14);
    g.stroke();
  }
}

function drawRegistrationDesk(g, ctx, col, meter, power, working, queueGuests) {
  const { palette } = ctx;
  const { cx, floorY } = col;

  // Standing check-in sign pole behind desk.
  g.fillStyle = mix(palette.ink, palette.shadow, 0.35);
  g.fillRect(cx + 38, floorY - 118, 4, 118);
  g.fillStyle = meter.dead ? palette.ink : mix(palette.shadow, palette.paper, 0.22 * power);
  g.fillRect(cx + 16, floorY - 122, 48, 22);
  if (!meter.dead) {
    litWindow(g, cx + 21, floorY - 118, 38, 14, palette, clamp(0.18 + power * 0.72, 0, 1));
  }
  strokeRough(g, cx + 16, floorY - 122, 48, 22, rgba(palette.bone, meter.dead ? 0.14 : 0.36), col.seed + 5, 1.5, 1.25);

  // Volunteer seated behind the table (slumps / disappears when dead).
  if (!meter.dead) {
    const slumpY = power < 0.35 ? 6 : 0;
    const vBob = ctx.reducedMotion ? 0 : Math.sin(ctx.time * 2.1 + 0.4) * (power > 0.3 ? 1.5 : 0.5);
    withRim(
      g,
      (gg) => figure(gg, cx - 2, floorY - 34 + slumpY + vBob, 56, power < 0.35 ? 3 : 0, false),
      -1.5,
      -1,
      rgba(palette.bone, 0.2 + 0.25 * power),
      mix(palette.ink, palette.shadow, 0.15),
    );
  }

  // Queue of waiting attendees grows as the meter drops.
  const queueLen = meter.dead ? 0 : Math.min(queueGuests.length, Math.floor((1 - meter.value) * 6.2));
  for (let i = 0; i < queueLen; i += 1) {
    const q = queueGuests[i];
    const shift = ctx.reducedMotion ? 0 : Math.sin(ctx.time * 3.1 + q.phase) * 1.4;
    const qx = cx + q.dx;
    const qy = floorY + q.dy + shift;
    withRim(
      g,
      (gg) => figure(gg, qx, qy, q.h, i % 2 === 0 ? 0 : 1, q.flip),
      -1.2,
      -0.8,
      rgba(palette.bone, 0.12 + 0.16 * power),
      rgba(palette.ink, 0.92),
    );
  }

  // Desk body & taped front drape.
  const dw = 104;
  const dh = 46;
  const dx = cx - 44;
  const dy = floorY - dh;
  g.fillStyle = meter.dead
    ? mix(palette.ink, palette.shadow, 0.16)
    : mix(palette.shadow, palette.paper, 0.14 * power + (working ? 0.08 : 0));
  g.fillRect(dx, dy, dw, dh);
  // Tabletop edge.
  g.fillStyle = rgba(palette.paper, meter.dead ? 0.1 : 0.34);
  g.fillRect(dx - 3, dy, dw + 6, 4);
  // Tape stripe across front.
  g.fillStyle = rgba(palette.bone, meter.dead ? 0.06 : 0.16 + 0.1 * power);
  g.fillRect(dx + 10, dy + 14, dw - 20, 3);
  strokeRough(g, dx, dy, dw, dh, rgba(palette.bone, meter.dead ? 0.14 : working ? 0.55 : 0.28), col.seed, 1.5, 1.25);

  // Desk lamp + glowing check-in laptop.
  g.fillStyle = mix(palette.ink, palette.shadow, 0.4);
  g.fillRect(dx + 16, dy - 26, 3, 26);
  g.fillRect(dx + 10, dy - 29, 16, 5);
  if (!meter.dead) {
    litWindow(g, dx + 13, dy - 24, 10, 6, palette, clamp(power * (working ? 1 : 0.82), 0, 1));
    // Laptop screen silhouette.
    g.fillStyle = palette.ink;
    g.fillRect(dx + 48, dy - 16, 22, 16);
    litWindow(g, dx + 50, dy - 14, 18, 12, palette, clamp(0.16 + power * 0.75, 0, 1));
  }
}

function drawSponsorStall(g, ctx, col, meter, power, working) {
  const { palette } = ctx;
  const { cx, floorY } = col;
  const bw = 122;
  const bx = cx - bw / 2;
  const topY = floorY - 122;

  // Frame posts.
  g.fillStyle = mix(palette.ink, palette.shadow, 0.35);
  g.fillRect(bx, topY, 4, 122);
  g.fillRect(bx + bw - 4, topY, 4, 122);

  // Back showcase board.
  const boardX = bx + 8;
  const boardY = topY + 26;
  const boardW = bw - 16;
  const boardH = 58;
  g.fillStyle = meter.dead ? mix(palette.ink, palette.shadow, 0.12) : mix(palette.ink, palette.shadow, 0.42);
  g.fillRect(boardX, boardY, boardW, boardH);

  // 4 display light tiles that extinguish one by one as meter drops.
  const thresholds = [0.15, 0.38, 0.62, 0.82];
  const tileW = (boardW - 18) / 2;
  const tileH = (boardH - 16) / 2;
  for (let i = 0; i < 4; i += 1) {
    const tx = boardX + 6 + (i % 2) * (tileW + 6);
    const ty = boardY + 5 + Math.floor(i / 2) * (tileH + 6);
    const lit = !meter.dead && meter.value >= thresholds[i];
    if (lit) {
      litWindow(g, tx, ty, tileW, tileH, palette, clamp(0.28 + power * 0.68, 0, 1));
    } else {
      g.fillStyle = rgba(palette.ink, 0.85);
      g.fillRect(tx, ty, tileW, tileH);
      g.strokeStyle = rgba(palette.bone, 0.1);
      g.lineWidth = 1;
      g.strokeRect(tx, ty, tileW, tileH);
    }
  }

  // Awning canopy.
  g.fillStyle = meter.dead
    ? mix(palette.ink, palette.shadow, 0.18)
    : mix(palette.shadow, palette.paper, 0.16 + power * 0.14);
  g.beginPath();
  g.moveTo(bx - 6, topY + 18);
  g.lineTo(bx + 4, topY);
  g.lineTo(bx + bw - 4, topY);
  g.lineTo(bx + bw + 6, topY + 18);
  g.closePath();
  g.fill();
  strokeRough(g, bx - 4, topY + 2, bw + 8, 16, rgba(palette.bone, meter.dead ? 0.14 : working ? 0.52 : 0.28), col.seed + 9, 1.5, 1.25);

  // Hanging awning bulbs.
  if (!meter.dead) {
    for (let i = 0; i < 3; i += 1) {
      const lx = bx + 22 + i * 39;
      litWindow(g, lx - 3, topY + 18, 6, 6, palette, clamp(power * (working ? 1 : 0.85), 0, 1));
    }
  }

  // Rep silhouette lingering beside the stall when getting low.
  if (!meter.dead && meter.value < 0.5) {
    const bob = ctx.reducedMotion ? 0 : Math.sin(ctx.time * 2.4) * 1.3;
    withRim(
      g,
      (gg) => figure(gg, cx + 44, floorY + bob, 52, meter.value < 0.25 ? 2 : 0, true),
      -1.5,
      -1,
      rgba(palette.bone, 0.18),
      rgba(palette.ink, 0.94),
    );
  }

  // Front booth counter & sample boxes.
  const cw = 82;
  const ch = 36;
  const cx0 = cx - cw / 2 - 4;
  g.fillStyle = meter.dead ? mix(palette.ink, palette.shadow, 0.14) : mix(palette.shadow, palette.paper, 0.16 * power);
  g.fillRect(cx0, floorY - ch, cw, ch);
  g.fillStyle = rgba(palette.paper, meter.dead ? 0.08 : 0.28);
  g.fillRect(cx0 - 2, floorY - ch, cw + 4, 3);
  strokeRough(g, cx0, floorY - ch, cw, ch, rgba(palette.bone, meter.dead ? 0.12 : 0.26), col.seed + 11, 1.5, 1.2);
}

function drawScheduleStage(g, ctx, col, meter, power, working) {
  const { palette } = ctx;
  const { cx, floorY } = col;

  // Mini overhead lighting bar.
  const rigY = floorY - 126;
  g.strokeStyle = rgba(palette.paper, meter.dead ? 0.12 : 0.28);
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(cx - 56, rigY);
  g.lineTo(cx + 56, rigY);
  g.moveTo(cx - 48, rigY);
  g.lineTo(cx - 48, floorY - 16);
  g.moveTo(cx + 48, rigY);
  g.lineTo(cx + 48, floorY - 16);
  g.stroke();

  if (!meter.dead) {
    litWindow(g, cx - 34, rigY + 2, 8, 7, palette, clamp(power * (working ? 1 : 0.8), 0, 1));
    litWindow(g, cx + 26, rigY + 2, 8, 7, palette, clamp(power * (working ? 1 : 0.8), 0, 1));
  }

  // Vertical schedule rundown board behind the lectern (6 time-slot lights).
  const rw = 58;
  const rh = 88;
  const rx = cx - rw / 2 + 12;
  const ry = floorY - 16 - rh - 6;
  g.fillStyle = meter.dead ? mix(palette.ink, palette.shadow, 0.12) : mix(palette.ink, palette.shadow, 0.38);
  g.fillRect(rx, ry, rw, rh);
  strokeRough(g, rx, ry, rw, rh, rgba(palette.bone, meter.dead ? 0.14 : working ? 0.5 : 0.26), col.seed + 17, 1.5, 1.2);

  const slots = 6;
  const slotGap = 4;
  const slotH = (rh - slotGap * (slots + 1)) / slots;
  const litSlots = meter.dead ? 0 : Math.ceil(meter.value * slots);
  for (let i = 0; i < slots; i += 1) {
    const sy = ry + rh - slotGap - (i + 1) * slotH - i * slotGap;
    if (i < litSlots) {
      litWindow(g, rx + 7, sy, rw - 14, slotH, palette, clamp(0.28 + power * 0.65, 0, 1));
    } else {
      g.fillStyle = rgba(palette.ink, 0.85);
      g.fillRect(rx + 7, sy, rw - 14, slotH);
    }
  }

  // Lectern & microphone stand on left side of platform.
  const lx = cx - 30;
  const ly = floorY - 16;
  g.fillStyle = mix(palette.ink, palette.shadow, 0.3);
  g.fillRect(lx - 10, ly - 44, 20, 44);
  g.fillRect(lx - 15, ly - 47, 30, 5);
  // Mic boom.
  g.strokeStyle = rgba(palette.bone, meter.dead ? 0.14 : 0.38);
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(lx + 4, ly - 47);
  g.lineTo(lx + 11, ly - 60);
  g.stroke();
  if (!meter.dead) {
    litWindow(g, lx - 6, ly - 51, 12, 4, palette, clamp(0.2 + power * 0.75, 0, 1));
  }

  // Raised stage deck + footlights.
  const sw = 128;
  const sh = 16;
  const sx = cx - sw / 2;
  const sy = floorY - sh;
  g.fillStyle = meter.dead ? mix(palette.ink, palette.shadow, 0.18) : mix(palette.shadow, palette.paper, 0.18);
  g.fillRect(sx, sy, sw, sh);
  g.fillStyle = rgba(palette.bone, meter.dead ? 0.08 : 0.25);
  g.fillRect(sx, sy, sw, 2);
  if (!meter.dead) {
    for (let i = 0; i < 4; i += 1) {
      const fx = sx + 18 + i * 30;
      g.fillStyle = rgba(palette.bone, 0.25 + 0.55 * power);
      g.fillRect(fx, sy + 5, 6, 3);
    }
  }
}

function drawCrowdZone(g, ctx, col, meter, power, working, zoneCrowd) {
  const { palette } = ctx;
  const { cx, floorY } = col;

  // Standing lantern / ambient sound beacon pole in the center of the zone.
  g.fillStyle = mix(palette.ink, palette.shadow, 0.34);
  g.fillRect(cx - 2, floorY - 122, 4, 122);
  g.fillRect(cx - 14, floorY - 4, 28, 4);
  if (!meter.dead) {
    litWindow(g, cx - 10, floorY - 126, 20, 14, palette, clamp(0.18 + power * (working ? 0.92 : 0.76), 0, 1));
  } else {
    g.fillStyle = palette.ink;
    g.fillRect(cx - 10, floorY - 126, 20, 14);
    g.strokeStyle = rgba(palette.bone, 0.16);
    g.lineWidth = 1;
    g.strokeRect(cx - 10, floorY - 126, 20, 14);
  }

  // Side high-top table.
  g.fillStyle = mix(palette.ink, palette.shadow, 0.28);
  g.fillRect(cx + 38, floorY - 38, 22, 3);
  g.fillRect(cx + 47, floorY - 35, 3, 35);

  // Crowd thins out and slumps as THE ROOM drains.
  const activeCount = meter.dead ? 0 : Math.max(1, Math.round(meter.value * 7.2));
  const slump = meter.value < 0.28;
  for (let i = 0; i < activeCount && i < zoneCrowd.length; i += 1) {
    const p = zoneCrowd[i];
    const amp = slump ? 0.5 : 1.4 + power * 1.4;
    const bob = ctx.reducedMotion ? 0 : Math.sin(ctx.time * 2.5 + p.phase) * amp;
    const pose = slump ? 3 : i % 3 === 0 ? 1 : i % 3 === 1 ? 2 : 0;
    withRim(
      g,
      (gg) => figure(gg, cx + p.dx, floorY + p.dy + bob, p.h, pose, p.flip),
      -1.3,
      -0.8,
      rgba(palette.bone, 0.14 + 0.22 * power),
      rgba(palette.ink, 0.94),
    );
  }

  // Stanchion posts & taped barrier cord framing the zone.
  g.fillStyle = mix(palette.ink, palette.shadow, 0.42);
  g.fillRect(cx - 64, floorY - 32, 3, 32);
  g.fillRect(cx + 62, floorY - 32, 3, 32);
  g.strokeStyle = rgba(palette.paper, meter.dead ? 0.12 : 0.28);
  g.lineWidth = 1.25;
  g.beginPath();
  g.moveTo(cx - 62, floorY - 26);
  g.quadraticCurveTo(cx, floorY - (meter.dead ? 8 : 16), cx + 63, floorY - 26);
  g.stroke();
}

function drawPlayer(g, ctx, geo, px, isWorking, pulse) {
  const { palette } = ctx;
  const bob = ctx.reducedMotion ? 0 : Math.sin(ctx.time * (isWorking ? 9 : 2.2)) * (isWorking ? 2 : 1);
  const pose = isWorking ? (Math.floor(ctx.time * 6) % 2 === 0 ? 1 : 2) : 0;

  // Soft foot pool beneath the player so they always read clearly on the floor.
  g.fillStyle = rgba(palette.bone, isWorking ? 0.18 + pulse * 0.1 : 0.08);
  g.beginPath();
  g.ellipse(px, geo.floorY, isWorking ? 20 : 14, 4, 0, 0, Math.PI * 2);
  g.fill();

  withRim(
    g,
    (gg) => figure(gg, px, geo.floorY + bob, 66, pose, false),
    -2,
    -1.2,
    rgba(palette.bone, isWorking ? 0.85 : 0.55),
    palette.ink,
  );
}

/* -- Compact Readable Gauge + Floor Label ---------------------------- */

function drawGaugeAndLabel(g, ctx, col, meter, opts) {
  const { palette } = ctx;
  const { working, selected, critical, rate, pulse, labelSize } = opts;
  const { barX: x, barY: y, barW: w, barH: h, cx, labelY } = col;

  // Key badge (1-4) left of readout.
  const kx = x;
  const ky = y - 21;
  g.fillStyle = meter.dead
    ? rgba(palette.ink, 0.7)
    : selected
      ? rgba(palette.bone, working ? 0.9 : 0.34)
      : rgba(palette.shadow, 0.65);
  g.fillRect(kx, ky, 15, 14);
  text(g, meter.keyLabel, kx + 7.5, ky + 10.5, {
    size: 10,
    face: BODY,
    weight: '700',
    color: meter.dead
      ? rgba(palette.bone, 0.25)
      : selected && working
        ? palette.ink
        : rgba(palette.bone, 0.82),
    align: 'center',
  });

  if (meter.dead) {
    // Blacked-out bar with heavy strike mark.
    g.fillStyle = rgba(palette.ink, 0.88);
    g.fillRect(x, y, w, h);
    g.strokeStyle = rgba(palette.bone, 0.26);
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x + 2, y + h - 1);
    g.lineTo(x + w - 2, y + 1);
    g.stroke();
    strokeRough(g, x, y, w, h, rgba(palette.bone, 0.16), col.seed + 31, 1.2, 1.1);

    text(g, 'OUT', cx, y - 8, {
      size: 12,
      face: BODY,
      weight: '700',
      color: rgba(palette.bone, 0.3),
      align: 'center',
      tracking: 1,
    });

    text(g, meter.name, cx, labelY, {
      size: labelSize,
      face: DISPLAY,
      color: rgba(palette.bone, 0.28),
      align: 'center',
      tracking: 1.4,
    });
    return;
  }

  // Selection caret directly above numeric readout.
  if (selected) {
    g.beginPath();
    g.moveTo(cx - 6, y - 31);
    g.lineTo(cx + 6, y - 31);
    g.lineTo(cx, y - 23);
    g.closePath();
    g.fillStyle = rgba(critical ? palette.signal : palette.bone, working ? 0.96 : 0.62);
    g.fill();
  }

  const tint = critical ? palette.signal : palette.bone;
  const pct = Math.round(meter.value * 100);
  text(g, `${pct}`, cx, y - 7, {
    size: 14,
    face: BODY,
    weight: '700',
    color: critical ? palette.signal : rgba(palette.bone, working ? 0.98 : 0.7),
    align: 'center',
  });

  // Drain rate pips (1-3 chevrons) right of readout.
  const pips = rate > 0.07 ? 3 : rate > 0.043 ? 2 : 1;
  g.fillStyle = rgba(critical ? palette.signal : palette.bone, 0.5);
  for (let i = 0; i < pips; i += 1) {
    const px = x + w - 4 - (pips - 1 - i) * 9;
    const py = y - 12;
    g.beginPath();
    g.moveTo(px - 3, py - 2.5);
    g.lineTo(px + 3, py - 2.5);
    g.lineTo(px, py + 2.5);
    g.closePath();
    g.fill();
  }

  // Compact horizontal bar recess + danger zone marker + fill.
  g.fillStyle = rgba(palette.ink, 0.8);
  g.fillRect(x, y, w, h);

  const fillW = Math.max(0, meter.value * (w - 2));
  if (fillW > 0) {
    const alphaBoost = working ? 0.86 + pulse * 0.14 : meter.value < DANGER_AT ? 0.72 + pulse * 0.24 : 0.72;
    g.fillStyle = rgba(tint, alphaBoost);
    g.fillRect(x + 1, y + 1, fillW, h - 2);
    // Leading bright edge.
    g.fillStyle = rgba(palette.bone, 0.95);
    g.fillRect(x + fillW - 1, y + 1, 2, h - 2);
  }

  // 20% danger/save threshold notch.
  const notchX = x + Math.round(DANGER_AT * w);
  g.fillStyle = rgba(palette.ink, 0.85);
  g.fillRect(notchX - 0.5, y - 1, 2, h + 2);
  g.fillStyle = rgba(palette.bone, 0.5);
  g.fillRect(notchX, y - 1, 1, h + 2);

  roughRect(g, x, y, w, h, col.seed + 31, 1.1);
  g.strokeStyle = rgba(palette.bone, working ? 0.75 : selected ? 0.48 : 0.28);
  g.lineWidth = working ? 1.5 : 1.1;
  g.stroke();

  // Floor strip label.
  text(g, meter.name, cx, labelY, {
    size: labelSize,
    face: DISPLAY,
    color: critical ? palette.signal : rgba(palette.bone, working ? 0.98 : selected ? 0.82 : 0.56),
    align: 'center',
    tracking: 1.4,
  });
}

/* -- Foreground Crowd Silhouettes ------------------------------------ */

function drawForegroundCrowd(g, ctx, crowd, roomValue, roomDead) {
  const { palette } = ctx;
  const keepRatio = roomDead ? 0.18 : 0.28 + clamp(roomValue, 0, 1) * 0.72;
  const slump = roomDead || roomValue < 0.28;

  for (const person of crowd) {
    if (person.keepRank > keepRatio) continue;
    const bobAmp = ctx.reducedMotion ? 0 : slump ? 0.7 : 1.8 + roomValue * 2.2;
    const bob = ctx.reducedMotion ? 0 : Math.sin(ctx.time * person.speed + person.phase) * bobAmp;
    const drop = slump ? 7 : 0;
    const y = person.baseY + bob + drop;

    const paint = (gg) => {
      gg.beginPath();
      // Shoulders arc + head silhouette so the bottom row reads as a crowd of heads.
      gg.ellipse(person.x, y + person.r * 1.4, person.r * 1.65, person.r * 1.35, 0, Math.PI, Math.PI * 2);
      gg.fill();
      gg.beginPath();
      gg.arc(person.x, y - person.r * 0.15, person.r * 0.85, 0, Math.PI * 2);
      gg.fill();
    };

    withRim(
      g,
      paint,
      0,
      -1.2,
      rgba(palette.bone, person.far ? 0.14 : 0.2),
      person.far ? mix(palette.ink, palette.shadow, 0.2) : palette.ink,
    );
  }
}

/* -- Top HUD (Clock, Alive Count, Live Score) ------------------------ */

function drawHud(g, ctx, geo, grads, seconds, milestones, meters, saves, score) {
  const { W, palette } = ctx;

  g.fillStyle = grads.hudScrim;
  g.fillRect(0, 0, W, geo.H * 0.15);

  const alive = meters.filter((m) => !m.dead).length;

  // Top-left: alive stations + saves counter.
  text(g, 'ALIVE', 32, 24, {
    size: 10,
    face: BODY,
    weight: '600',
    color: rgba(palette.paper, 0.62),
    tracking: 1.8,
  });
  text(g, `${alive}/4`, 32, 46, {
    size: 20,
    face: DISPLAY,
    color: alive < 4 ? palette.signal : palette.bone,
    tracking: 1,
  });
  if (saves > 0) {
    text(g, `SAVED ${saves}`, 92, 43, {
      size: 10,
      face: BODY,
      weight: '600',
      color: rgba(palette.bone, 0.68),
      tracking: 1.2,
    });
  }

  // Top-center: day timeline with beat milestone notches.
  const y = geo.clockY;
  const x0 = geo.clockX0;
  const span = geo.clockX1 - x0;
  const k = clamp(seconds / DAY, 0, 1);

  g.fillStyle = rgba(palette.bone, 0.14);
  g.fillRect(x0, y, span, 3);
  g.fillStyle = rgba(palette.bone, 0.62);
  g.fillRect(x0, y, span * k, 3);

  for (const m of milestones) {
    const passed = k >= m;
    g.fillStyle = rgba(palette.bone, passed ? 0.85 : 0.28);
    g.fillRect(x0 + span * m - 1, y - 5, 2, 7);
  }

  const hx = x0 + span * k;
  g.beginPath();
  g.moveTo(hx, y - 10);
  g.lineTo(hx + 5, y - 2);
  g.lineTo(hx - 5, y - 2);
  g.closePath();
  g.fillStyle = rgba(palette.bone, 0.92);
  g.fill();

  const remaining = Math.max(0, Math.ceil(DAY - seconds));
  const mins = Math.floor(remaining / 60);
  const secs = String(remaining % 60).padStart(2, '0');
  text(g, `DAY ${mins}:${secs}`, W / 2, y + 18, {
    size: 10,
    face: BODY,
    weight: '600',
    color: rgba(palette.paper, 0.62),
    align: 'center',
    tracking: 1.8,
  });

  // Top-right: live score.
  text(g, 'SCORE', W - 32, 24, {
    size: 10,
    face: BODY,
    weight: '600',
    color: rgba(palette.paper, 0.62),
    align: 'right',
    tracking: 1.8,
  });
  text(g, `${score}`, W - 32, 46, {
    size: 20,
    face: DISPLAY,
    color: palette.bone,
    align: 'right',
    tracking: 1,
  });
}
