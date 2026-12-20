import {
  BODY,
  DISPLAY,
  clamp,
  figure,
  grain,
  rgba,
  smooth,
  text,
} from '../draw.js';
import { alpha, mix } from '../palette.js';

/**
 * RUN IT -- episode 5, PROJECTS.
 *
 * A small STEP/HOP program crosses each course. A bad line carries the
 * runner into a fall, then remains selected so the player can fix it.
 * The courses are generated and their shortest STEP/HOP solutions are
 * found with BFS during init; the par is not the greedy solver's answer.
 *
 * Level one is intentionally flat and prefilled with STEP, so its first
 * run always clears. The eight levels keep the existing sixteen-run
 * budget and 80-second session clock: either can end a no-input run, and
 * neither prevents the results shell from showing every beat.
 *
 * Tuning: 1x instructions take 0.44s, 2x take 0.22s, HOP arcs 48px;
 * landing squash lasts 0.16s, fail-fall 0.48s, clear pause 1.05s.
 * Score is 100 per clear, +50 at par, -10 per extra instruction and -5
 * per failed run on that level. Step-through waits for one press between
 * instructions. Perfect clears play an increasingly pitched cue.
 */

const STEP = 0;
const HOP = 1;
const END = 2;
const COMMANDS = ['STEP', 'HOP', 'END'];
const SPAN = [1, 2];

const FLOOR = 0;
const GAP = 1;
const WALL = 2;

const CELL_W = 68;
const CELL_H = 32;
const COURSE_X = 86;
const COURSE_Y = 282;

const SLOT_X = 82;
const SLOT_Y = 386;
const SLOT_W = 59;
const SLOT_GAP = 5;
const SLOT_H = 43;
const RUN_X = 806;
const RUN_W = 104;

const SPEEDS = [
  { id: '1x', label: '1x', key: '1' },
  { id: '2x', label: '2x', key: '2' },
  { id: 'step', label: 'STEP', key: 'S / TAB' },
];
const SPEED_X = 622;
const SPEED_Y = 112;
const SPEED_W = 78;
const SPEED_GAP = 7;
const SPEED_H = 36;

const RUN_BUDGET = 16;
const SESSION_SECONDS = 80;
const STEP_TIME = 0.44;
const HOP_TIME = 0.44;
const FAIL_TIME = 0.48;
const FAIL_HOLD = 0.82;
const CLEAR_HOLD = 1.05;
const SQUASH_TIME = 0.16;
const MAX_CELLS = 11;

function shortestProgram(level) {
  const queue = [{ pos: 0, ops: [] }];
  const seen = new Set([0]);
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    if (current.pos === level.length) return current.ops;
    for (const op of [STEP, HOP]) {
      const next = current.pos + SPAN[op];
      if (next > level.length || level.cells[next] !== FLOOR || seen.has(next)) continue;
      seen.add(next);
      queue.push({ pos: next, ops: [...current.ops, op] });
    }
  }
  return null;
}

function buildLevel(number) {
  const length = Math.min(4 + number, MAX_CELLS);
  const cells = new Array(length + 1).fill(FLOOR);
  if (number === 1) return { cells, length };

  const obstacleCount = Math.min(number - 1, 4);
  let seed = (0x4d595df4 ^ (number * 0x9e3779b9)) >>> 0;
  for (let attempt = 0; attempt < 96; attempt += 1) {
    const random = () => {
      seed ^= seed << 13;
      seed >>>= 0;
      seed ^= seed >> 17;
      seed ^= seed << 5;
      seed >>>= 0;
      return seed / 4294967296;
    };
    const candidate = new Array(length + 1).fill(FLOOR);
    const positions = [];
    while (positions.length < obstacleCount) {
      const pos = 2 + Math.floor(random() * Math.max(1, length - 2));
      if (pos >= length || positions.includes(pos)) continue;
      if (positions.some((other) => Math.abs(other - pos) < 2)) continue;
      positions.push(pos);
      candidate[pos] = random() < 0.5 ? GAP : WALL;
    }
    const level = { cells: candidate, length };
    if (shortestProgram(level)) return level;
  }
  return { cells, length };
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
  let executed = 0;
  let runnerPos = 0;
  let motion = null;
  let waitingStep = false;
  let speedMode = '1x';
  let speedKeyPressed = false;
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
  let gridLines = [];
  let keyboardHandler = null;

  function loadLevel(index) {
    level = levels[index];
    levelIndex = index;
    program = new Array(level.length).fill(STEP);
    cursor = 0;
    pc = 0;
    executed = 0;
    runnerPos = 0;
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

  function startRun(ctx) {
    if (phase !== 'edit' || runsLeft <= 0) return;
    runsLeft -= 1;
    phase = 'running';
    pc = 0;
    executed = 0;
    runnerPos = 0;
    motion = null;
    failedSlot = -1;
    waitingStep = speedMode === 'step';
    ctx.sound?.('select');
  }

  function slotAt(x, y) {
    if (y < SLOT_Y || y > SLOT_Y + SLOT_H) return -1;
    for (let i = 0; i < program.length; i += 1) {
      const left = SLOT_X + i * (SLOT_W + SLOT_GAP);
      if (x >= left && x <= left + SLOT_W) return i;
    }
    return -1;
  }

  function speedAt(x, y) {
    if (y < SPEED_Y || y > SPEED_Y + SPEED_H) return -1;
    for (let i = 0; i < SPEEDS.length; i += 1) {
      const left = SPEED_X + i * (SPEED_W + SPEED_GAP);
      if (x >= left && x <= left + SPEED_W) return i;
    }
    return -1;
  }

  function beginFall(ctx, slot, target) {
    failedSlot = slot;
    phase = 'falling';
    holdClock = 0;
    motion = {
      type: 'fall',
      from: runnerPos,
      to: Math.min(target, level.length + 1),
      elapsed: 0,
      duration: FAIL_TIME,
    };
    waitingStep = false;
    ctx.shake?.(2.4, 150);
  }

  function startInstruction(ctx) {
    if (pc >= program.length) {
      beginFall(ctx, Math.max(0, program.length - 1), runnerPos + 0.6);
      return;
    }
    const op = program[pc];
    ctx.sound?.('tick');
    waitingStep = false;

    if (op === END) {
      beginFall(ctx, pc, runnerPos + 0.45);
      return;
    }

    const target = runnerPos + SPAN[op];
    if (target > level.length || level.cells[target] !== FLOOR) {
      beginFall(ctx, pc, target);
      return;
    }

    motion = {
      type: op === HOP ? 'hop' : 'step',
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

    const x = COURSE_X + runnerPos * CELL_W + CELL_W / 2;
    ctx.sound?.('land');
    ctx.burst?.({
      x,
      y: COURSE_Y,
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

  return {
    init(ctx) {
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
      speedKeyPressed = false;

      colors = {
        ground: mix(ctx.palette.ink, ctx.palette.dusk, 0.62),
        grid: alpha(ctx.palette.bone, 0.075),
        majorGrid: alpha(ctx.palette.bone, 0.15),
        platform: alpha(ctx.palette.bone, 0.13),
        platformEdge: alpha(ctx.palette.bone, 0.29),
        codeFill: alpha(ctx.palette.ink, 0.62),
        guide: alpha(ctx.palette.bone, 0.31),
      };
      gridLines = [];
      for (let x = 0; x <= ctx.W; x += 32) gridLines.push({ x, major: x % 160 === 0 });
      for (let y = 0; y <= ctx.H; y += 32) gridLines.push({ y, major: y % 160 === 0 });

      keyboardHandler = (event) => {
        const target = event.target;
        if (target?.closest?.('button, a, input, select, textarea')) return;
        if (event.code === 'Digit1' || event.code === 'Numpad1') {
          setSpeed('1x');
          speedKeyPressed = true;
        } else if (event.code === 'Digit2' || event.code === 'Numpad2') {
          setSpeed('2x');
          speedKeyPressed = true;
        } else if (event.code === 'KeyS' || event.code === 'Tab') {
          if (event.code === 'Tab') event.preventDefault();
          setSpeed('step');
          speedKeyPressed = true;
        }
      };
      window.addEventListener('keydown', keyboardHandler);
      if (total > 0) loadLevel(0);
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
      const hadSpeedKey = speedKeyPressed;
      speedKeyPressed = false;

      if (input.pointer.pressed) {
        const { x, y } = input.pointer;
        const selectedSpeed = speedAt(x, y);
        if (selectedSpeed >= 0) {
          setSpeed(SPEEDS[selectedSpeed].id);
          ctx.sound?.('navigate');
          pointerConsumed = true;
        } else if (phase === 'edit') {
          const hit = slotAt(x, y);
          if (hit >= 0) {
            cursor = hit;
            program[hit] = (program[hit] + 1) % COMMANDS.length;
            ctx.sound?.('navigate');
            pointerConsumed = true;
          } else if (x >= RUN_X && x <= RUN_X + RUN_W && y >= SLOT_Y && y <= SLOT_Y + SLOT_H) {
            startRun(ctx);
            pointerConsumed = true;
          } else {
            pointerConsumed = true;
          }
        } else if (phase === 'running' && speedMode === 'step' && !motion) {
          waitingStep = false;
          pointerConsumed = true;
        }
      }

      if (phase === 'edit') {
        if (!pointerConsumed && !input.pointer.pressed) {
          if (input.pressed('left')) cursor = (cursor - 1 + program.length) % program.length;
          if (input.pressed('right')) cursor = (cursor + 1) % program.length;
          if (!hadSpeedKey && (input.pressed('up') || input.pressed('down'))) {
            program[cursor] = (program[cursor] + 1) % COMMANDS.length;
            ctx.sound?.('navigate');
          }
          if (input.pressed('action')) startRun(ctx);
        }
        if (runsLeft <= 0) finish(ctx, cleared >= total ? 'win' : 'end');
        return;
      }

      if (phase === 'running') {
        if (motion) {
          motion.elapsed += dt;
          if (motion.elapsed >= motion.duration) {
            if (motion.type === 'fall') failRun(ctx);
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
        motion.elapsed += dt;
        if (motion.elapsed >= motion.duration) failRun(ctx);
        return;
      }

      holdClock += dt;
      if (phase === 'fail' && holdClock >= FAIL_HOLD) {
        motion = null;
        runnerPos = 0;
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
      if (!colors) return;

      g.fillStyle = colors.ground;
      g.fillRect(0, 0, W, H);
      g.lineWidth = 1;
      for (const line of gridLines) {
        g.strokeStyle = line.major ? colors.majorGrid : colors.grid;
        g.beginPath();
        if (line.x !== undefined) {
          g.moveTo(line.x, 0);
          g.lineTo(line.x, H);
        } else {
          g.moveTo(0, line.y);
          g.lineTo(W, line.y);
        }
        g.stroke();
      }

      text(g, `LEVEL ${levelIndex + 1} / ${total}`, 58, 60, {
        size: 13, face: BODY, weight: '600', color: rgba(palette.bone, 0.62), tracking: 1.8,
      });
      text(g, `SCORE ${score}`, W - 58, 60, {
        size: 16, face: DISPLAY, color: rgba(palette.bone, 0.88), align: 'right',
      });
      text(g, `${runsLeft} RUNS  ·  ${Math.max(0, Math.ceil(SESSION_SECONDS - elapsed))} SEC`, 58, 86, {
        size: 11, face: BODY, weight: '600', color: rgba(palette.bone, 0.43), tracking: 1.4,
      });

      const status = phase === 'fail' || phase === 'falling'
        ? 'FAILED LINE STAYS SELECTED'
        : phase === 'clear'
          ? `SOLVED IN ${executed}, PAR ${level?.par ?? 0}  ·  +${levelScore}`
          : phase === 'running'
            ? speedMode === 'step' && !motion ? 'STEP READY · PRESS SPACE' : 'RUNNING'
            : 'EDIT THE LISTING, THEN RUN';
      text(g, status, W / 2, 150, {
        size: 15, face: DISPLAY, align: 'center',
        color: phase === 'fail' || phase === 'falling' ? palette.signal : rgba(palette.bone, 0.82),
      });

      drawCourse(g, ctx, level, colors);
      drawRunner(g, ctx, { level, motion, runnerPos, phase, squash, holdClock });
      drawProgram(g, ctx, { level, program, cursor, pc, phase, failedSlot, colors });
      drawSpeedControls(g, ctx, speedMode);
      drawRunButton(g, ctx, phase, runsLeft);

      text(g, 'ARROWS SELECT / EDIT   ·   SPACE RUNS OR STEPS', W / 2, H - 25, {
        size: 10, face: BODY, weight: '600', align: 'center',
        color: rgba(palette.bone, 0.38), tracking: 1.1,
      });
      text(g, '1 / 2 / S OR TAB: SPEED', W / 2, H - 9, {
        size: 9, face: BODY, weight: '600', align: 'center',
        color: rgba(palette.bone, 0.28), tracking: 1,
      });
      grain(g, W, H, 0.025, ctx.reducedMotion, ctx.frame);
    },

    dispose() {
      if (keyboardHandler) window.removeEventListener('keydown', keyboardHandler);
      keyboardHandler = null;
    },
  };
}

function drawCourse(g, ctx, level, colors) {
  const { palette } = ctx;
  if (!level) return;
  const courseEnd = COURSE_X + level.length * CELL_W;
  g.strokeStyle = rgba(palette.bone, 0.27);
  g.lineWidth = 1.25;
  g.beginPath();
  g.moveTo(COURSE_X, COURSE_Y + CELL_H + 3);
  g.lineTo(courseEnd + CELL_W, COURSE_Y + CELL_H + 3);
  g.stroke();

  for (let i = 0; i <= level.length; i += 1) {
    const x = COURSE_X + i * CELL_W;
    const kind = level.cells[i];
    if (kind === GAP) {
      g.strokeStyle = rgba(palette.signal, 0.4);
      g.beginPath();
      g.moveTo(x + 12, COURSE_Y + 5);
      g.lineTo(x + CELL_W - 12, COURSE_Y + CELL_H - 3);
      g.moveTo(x + CELL_W - 12, COURSE_Y + 5);
      g.lineTo(x + 12, COURSE_Y + CELL_H - 3);
      g.stroke();
      continue;
    }
    const isFlag = i === level.length;
    const y = kind === WALL ? COURSE_Y - 29 : COURSE_Y;
    const h = kind === WALL ? CELL_H + 29 : CELL_H;
    g.fillStyle = kind === WALL ? rgba(palette.shadow, 0.95) : colors.platform;
    g.fillRect(x + 3, y, CELL_W - 6, h);
    g.strokeStyle = colors.platformEdge;
    g.strokeRect(x + 3, y, CELL_W - 6, h);
    if (isFlag) {
      g.strokeStyle = palette.signal;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(x + CELL_W / 2, y - 2);
      g.lineTo(x + CELL_W / 2, y - 43);
      g.stroke();
      g.fillStyle = palette.signal;
      g.beginPath();
      g.moveTo(x + CELL_W / 2, y - 43);
      g.lineTo(x + CELL_W / 2 + 23, y - 36);
      g.lineTo(x + CELL_W / 2, y - 29);
      g.closePath();
      g.fill();
    }
  }
}

function drawRunner(g, ctx, { level, motion, runnerPos, phase, squash, holdClock }) {
  const { palette } = ctx;
  if (!level) return;
  const base = motion;
  let cell = runnerPos;
  let y = COURSE_Y;
  let opacity = 0.94;
  let pose = 0;

  if (base) {
    const t = clamp(base.elapsed / base.duration, 0, 1);
    const eased = smooth(t);
    cell = base.from + (base.to - base.from) * eased;
    if (base.type === 'hop') y -= Math.sin(t * Math.PI) * 48;
    else if (base.type === 'step' && !ctx.reducedMotion) {
      y -= Math.sin(t * Math.PI) * 4;
      pose = t < 0.5 ? 1 : 2;
    } else if (base.type === 'fall') {
      y += t * t * 108;
      opacity = 1 - t * 0.55;
    }
  } else if (phase === 'fail') {
    y += Math.min(30, holdClock * 65);
  } else if (!ctx.reducedMotion && phase === 'edit') {
    y -= Math.sin(ctx.time * 3.2) * 2;
  }

  const x = COURSE_X + cell * CELL_W + CELL_W / 2;
  const squashAmount = squash > 0 && !ctx.reducedMotion ? squash / SQUASH_TIME : 0;
  g.save();
  g.globalAlpha = opacity;
  g.translate(x, y);
  g.scale(1 + squashAmount * 0.13, 1 - squashAmount * 0.2);
  g.fillStyle = rgba(palette.bone, opacity);
  figure(g, 0, 0, 48, pose, false);
  g.restore();
}

function drawProgram(g, ctx, { level, program, cursor, pc, phase, failedSlot, colors }) {
  const { palette } = ctx;
  if (!level) return;
  text(g, 'PROGRAM LISTING', SLOT_X, SLOT_Y - 14, {
    size: 10, face: BODY, weight: '600', color: rgba(palette.bone, 0.45), tracking: 1.6,
  });
  for (let i = 0; i < program.length; i += 1) {
    const x = SLOT_X + i * (SLOT_W + SLOT_GAP);
    const active = phase === 'running' && i === pc;
    const broken = (phase === 'fail' || phase === 'falling') && i === failedSlot;
    const selected = phase === 'edit' && i === cursor;
    const fill = active ? rgba(palette.bone, 0.18) : colors.codeFill;
    const edge = broken ? palette.signal : rgba(palette.bone, selected ? 0.78 : 0.28);
    g.fillStyle = fill;
    g.fillRect(x, SLOT_Y, SLOT_W, SLOT_H);
    g.strokeStyle = edge;
    g.lineWidth = selected || broken ? 1.5 : 1;
    g.strokeRect(x, SLOT_Y, SLOT_W, SLOT_H);
    text(g, String(i + 1).padStart(2, '0'), x + 5, SLOT_Y + 12, {
      size: 8, face: BODY, weight: '600', color: rgba(palette.bone, 0.38),
    });
    text(g, COMMANDS[program[i]], x + SLOT_W / 2, SLOT_Y + 31, {
      size: 10, face: DISPLAY, align: 'center',
      color: broken ? palette.signal : rgba(palette.bone, active || selected ? 0.98 : 0.66),
    });
  }
  text(g, 'TAP A LINE · UP / DOWN TO CHANGE', SLOT_X, SLOT_Y + SLOT_H + 17, {
    size: 9, face: BODY, weight: '600', color: rgba(palette.bone, 0.35), tracking: 0.8,
  });
}

function drawSpeedControls(g, ctx, speedMode) {
  const { palette } = ctx;
  for (let i = 0; i < SPEEDS.length; i += 1) {
    const speed = SPEEDS[i];
    const x = SPEED_X + i * (SPEED_W + SPEED_GAP);
    const active = speedMode === speed.id;
    g.fillStyle = active ? rgba(palette.bone, 0.17) : rgba(palette.ink, 0.48);
    g.fillRect(x, SPEED_Y, SPEED_W, SPEED_H);
    g.strokeStyle = active ? palette.signal : rgba(palette.bone, 0.29);
    g.lineWidth = active ? 1.5 : 1;
    g.strokeRect(x, SPEED_Y, SPEED_W, SPEED_H);
    text(g, speed.label, x + SPEED_W / 2, SPEED_Y + 16, {
      size: 11, face: DISPLAY, align: 'center',
      color: active ? palette.bone : rgba(palette.bone, 0.58),
    });
    text(g, speed.key, x + SPEED_W / 2, SPEED_Y + 30, {
      size: 8, face: BODY, weight: '600', align: 'center',
      color: rgba(palette.bone, 0.4),
    });
  }
}

function drawRunButton(g, ctx, phase, runsLeft) {
  const { palette } = ctx;
  const active = phase === 'edit' && runsLeft > 0;
  g.fillStyle = active ? rgba(palette.signal, 0.17) : rgba(palette.ink, 0.45);
  g.fillRect(RUN_X, SLOT_Y, RUN_W, SLOT_H);
  g.strokeStyle = rgba(palette.signal, active ? 0.85 : 0.32);
  g.lineWidth = 1.5;
  g.strokeRect(RUN_X, SLOT_Y, RUN_W, SLOT_H);
  text(g, 'RUN', RUN_X + RUN_W / 2, SLOT_Y + 28, {
    size: 18, face: DISPLAY, align: 'center',
    color: rgba(palette.signal, active ? 1 : 0.42),
  });
  text(g, 'SPACE', RUN_X + RUN_W / 2, SLOT_Y + 39, {
    size: 8, face: BODY, weight: '600', align: 'center',
    color: rgba(palette.bone, 0.38),
  });
}
