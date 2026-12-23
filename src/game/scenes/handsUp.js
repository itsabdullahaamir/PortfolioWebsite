import { BODY, DISPLAY, clamp, lerp, rgba, rng, smooth, text } from '../draw.js';
import { mix } from '../palette.js';
import { drawSprite, loadSheets, spriteSize } from '../sprites.js';

/**
 * HANDS UP -- select a raised hand, then identify the course it is asking
 * about. Facts and chalk labels come only from config.beats.
 */

const ROWS = [
  { y: 244, count: 7, scale: 2 },
  { y: 310, count: 8, scale: 2 },
  { y: 382, count: 7, scale: 3 },
];
const TARGET = 12;
const GIVE_UP_LIMIT = 6;
const HAND_LIFE_BASE = 7.2;
const SEAT_COOLDOWN = 2.4;
const BASE_POINTS = 100;
const RUSH_AT = 9;
const RUSH_FLASH_TIME = 1.5;
const RUN_LIMIT = 58;
const SPAWN_EARLY = 1.55;
const SPAWN_LATE = 1.02;
const HANDS_EARLY = 2;
const HANDS_LATE = 5;
const RUSH_SPAWN_MULT = 0.82;
const WRITE_TIME = 0.5;
const COURSE_KEYS = ['KeyQ', 'KeyW', 'KeyE', 'KeyR'];
const COURSE_LABELS = ['LA', 'PF', 'OOP', 'OS'];
const COURSE_COLORS = ['bone', 'paper', 'dusk', 'signal'];
const STUDENTS = ['student1', 'student2', 'student3', 'student4', 'student5', 'student6', 'student7'];

const COURSE_BUTTONS = [
  { x: 217, y: 456, w: 122, h: 48 },
  { x: 347, y: 456, w: 122, h: 48 },
  { x: 477, y: 456, w: 122, h: 48 },
  { x: 607, y: 456, w: 122, h: 48 },
];

export function createHandsUp(config) {
  const { beats = [], onDone = () => {} } = config;
  const total = beats.length;

  let seats = [];
  let board = null;
  let hands = [];
  let effects = [];
  let popups = [];
  let chalkNotes = [];
  let selectedSeat = -1;
  let lastSelX = 480;
  let lastSelY = 320;
  let nextSeq = 1;
  let answered = 0;
  let gaveUp = 0;
  let revealed = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let rushActive = false;
  let rushFlash = 0;
  let elapsed = 0;
  let finished = false;
  let spawnTimer = 0;
  let pendingCourse = -1;
  let keyHandler = null;
  let rand = rng(1);
  let colors = null;
  let endless = false;
  let handLife = HAND_LIFE_BASE;

  function selectSeat(seat) {
    selectedSeat = seat ? seat.index : -1;
    if (seat) {
      lastSelX = seat.x;
      lastSelY = seat.y;
    }
  }

  function orderedHands() {
    return hands.slice().sort((a, b) => a.seat.x - b.seat.x || a.seat.y - b.seat.y);
  }

  function oldestSeq() {
    let oldest = Infinity;
    for (const hand of hands) oldest = Math.min(oldest, hand.seq);
    return oldest === Infinity ? -1 : oldest;
  }

  function buildBoard() {
    const bw = 548;
    const bh = 128;
    const bx = 218;
    const by = 18;
    const cols = total > 4 ? 2 : 1;
    const perCol = Math.max(1, Math.ceil(Math.max(1, total) / cols));
    const padX = 20;
    const padY = 17;
    const gap = cols === 2 ? 18 : 0;
    const colW = (bw - padX * 2 - gap * (cols - 1)) / cols;
    const rowH = (bh - padY * 2) / perCol;
    const slots = [];

    for (let i = 0; i < Math.max(1, total); i += 1) {
      const col = Math.floor(i / perCol);
      const row = i % perCol;
      slots.push({
        x: bx + padX + col * (colW + gap) + 6,
        y: by + padY + row * rowH + rowH * 0.65,
        maxW: colW - 12,
      });
    }

    board = {
      x: bx,
      y: by,
      w: bw,
      h: bh,
      slots,
      cols,
      dividerX: bx + padX + colW + gap / 2,
    };
  }

  function buildSeats(ctx) {
    seats = [];
    const { W } = ctx;
    const random = rng(48271);

    ROWS.forEach((row, rowIndex) => {
      const span = Math.min(W - 130, row.count * (row.scale === 3 ? 122 : 112));
      const left = (W - span) / 2;
      for (let i = 0; i < row.count; i += 1) {
        const x = row.count === 1 ? W / 2 : left + (span * i) / (row.count - 1);
        const scale = row.scale;
        seats.push({
          index: seats.length,
          row: rowIndex,
          x,
          y: row.y + (random() - 0.5) * 4,
          scale,
          flip: random() > 0.5,
          sprite: STUDENTS[Math.floor(random() * STUDENTS.length)],
          phase: random() * Math.PI * 2,
          cooldown: 0,
          up: false,
          frown: 0,
        });
      }
    });
  }

  function ensureSelection() {
    if (hands.some((hand) => hand.seat.index === selectedSeat)) return;
    let nearest = null;
    let distance = Infinity;
    for (const hand of hands) {
      const dx = hand.seat.x - lastSelX;
      const dy = hand.seat.y - lastSelY;
      const candidate = dx * dx + dy * dy;
      if (candidate < distance) {
        distance = candidate;
        nearest = hand;
      }
    }
    selectSeat(nearest ? nearest.seat : null);
  }

  function raiseHand() {
    let seat = null;
    for (let attempt = 0; attempt < 30 && !seat; attempt += 1) {
      const candidate = seats[Math.floor(rand() * seats.length)];
      if (candidate && candidate.cooldown <= 0 && !candidate.up) seat = candidate;
    }
    if (!seat) seat = seats.find((candidate) => !candidate.up && candidate.cooldown <= 0) || null;
    if (!seat) return;

    seat.up = true;
    const tutorial = nextSeq === 1;
    hands.push({
      seat,
      age: 0,
      life: handLife,
      seq: nextSeq,
      course: Math.floor(rand() * COURSE_LABELS.length),
      tutorial,
      wave: seat.phase,
    });
    nextSeq += 1;
  }

  function releaseHand(hand) {
    hand.seat.up = false;
    hand.seat.cooldown = SEAT_COOLDOWN;
    const index = hands.indexOf(hand);
    if (index >= 0) hands.splice(index, 1);
  }

  function run() {
    return {
      score: Math.max(0, Math.round(score)),
      stat: maxCombo >= 2 ? `${answered} answered, x${maxCombo} best` : `${answered} answered, ${gaveUp} gave up`,
    };
  }

  function finish(ctx, outcome) {
    if (finished) return;
    finished = true;
    hands = [];
    ctx.emit('done', { outcome, ...run() });
    onDone(outcome);
  }

  function revealBeats(ctx) {
    const due = total ? Math.min(total, Math.ceil((answered * total) / TARGET)) : 0;
    while (revealed < due) {
      const index = revealed;
      const beat = beats[index];
      chalkNotes.push({ slot: index, label: beat?.label ? String(beat.label) : '', time: 0 });
      ctx.emit('reveal', { index });
      revealed += 1;
    }
  }

  function answer(ctx, hand) {
    const inOrder = hand.seq === oldestSeq();
    const handPoint = handPoints(ctx, hand.seat, hand.wave, 1);
    releaseHand(hand);
    effects.push({ kind: 'answer', seat: handPoint.seat, point: handPoint.point, time: 0, life: 0.34 });
    answered += 1;

    if (inOrder) {
      combo += 1;
      maxCombo = Math.max(maxCombo, combo);
    } else {
      combo = 0;
    }
    const gained = BASE_POINTS * (inOrder ? combo : 1);
    score += gained;
    popups.push({
      x: handPoint.point.x,
      y: handPoint.point.y - 22,
      label: inOrder && combo >= 2 ? `+${gained} x${combo}` : `+${gained}`,
      time: 0,
      life: 0.8,
      hot: inOrder && combo >= 2,
    });
    ctx.sound?.('pickup');
    ctx.burst?.({
      x: handPoint.point.x,
      y: handPoint.point.y,
      count: combo >= 2 && inOrder ? 14 : 9,
      color: inOrder ? 'bone' : 'paper',
      speed: inOrder ? 150 : 115,
      spread: Math.PI * 2,
      angle: -Math.PI / 2,
      life: 0.42,
      gravity: 260,
      size: 2.4,
    });

    revealBeats(ctx);
    ctx.emit('progress', { value: clamp(answered / TARGET, 0, 1), ...run() });
    if (!rushActive && answered >= RUSH_AT && answered < TARGET) {
      rushActive = true;
      rushFlash = RUSH_FLASH_TIME;
      ctx.sound?.('tick');
      ctx.shake?.(2.5, 150);
    }
    if (answered === TARGET) {
      ctx.sound?.('win');
      endless = true;
      gaveUp = 0;
      ctx.emit('complete', run());
    }
  }

  function wrongCourse(ctx, hand) {
    hand.age = Math.min(hand.life - 0.05, hand.age + hand.life * 0.4);
    hand.seat.frown = 0.75;
    combo = 0;
    popups.push({
      x: hand.seat.x,
      y: hand.seat.y - 76,
      label: 'WRONG',
      time: 0,
      life: 0.58,
      hot: false,
    });
    ctx.sound?.('miss');
    ctx.shake?.(2.4, 115);
  }

  function chooseCourse(ctx, courseIndex) {
    const hand = hands.find((candidate) => candidate.seat.index === selectedSeat);
    if (!hand) return;
    if (hand.tutorial || hand.course === courseIndex) {
      answer(ctx, hand);
    } else {
      wrongCourse(ctx, hand);
    }
  }

  function giveUp(ctx, hand) {
    const point = handPoints(ctx, hand.seat, hand.wave, 1).point;
    releaseHand(hand);
    effects.push({ kind: 'drop', seat: hand.seat, point, time: 0, life: 0.42 });
    gaveUp += 1;
    combo = 0;
    const final = gaveUp >= GIVE_UP_LIMIT;
    ctx.sound?.(final ? 'fail' : 'miss');
    ctx.burst?.({
      x: point.x,
      y: point.y,
      count: final ? 16 : 10,
      color: 'signal',
      speed: 130,
      spread: Math.PI * 1.5,
      angle: Math.PI / 2,
      life: 0.48,
      gravity: 320,
      size: 2.5,
    });
    ctx.shake?.(final ? 7 : 4, final ? 260 : 175);
    if (final) finish(ctx, endless ? 'win' : 'end');
  }

  function stepSelection(delta, ctx) {
    if (!hands.length) return;
    const ordered = orderedHands();
    const at = ordered.findIndex((hand) => hand.seat.index === selectedSeat);
    const next = at < 0 ? 0 : (at + delta + ordered.length) % ordered.length;
    const seat = ordered[next].seat;
    if (seat.index !== selectedSeat) {
      selectSeat(seat);
      ctx.sound?.('navigate');
    }
  }

  function pointerHand(ctx, pointer) {
    let nearest = null;
    let nearestDistance = Infinity;
    for (const hand of hands) {
      const distance = handDistanceSq(ctx, pointer, hand);
      const radius = hand.seat.scale === 3 ? 76 : 61;
      if (distance <= radius * radius && distance < nearestDistance) {
        nearest = hand;
        nearestDistance = distance;
      }
    }
    return nearest;
  }

  function buttonAt(x, y) {
    return COURSE_BUTTONS.findIndex(
      (button) => x >= button.x && x <= button.x + button.w && y >= button.y && y <= button.y + button.h,
    );
  }

  function initKeyHandler(ctx) {
    keyHandler = (event) => {
      if (finished || event.repeat) return;
      const target = event.target;
      if (
        typeof HTMLElement !== 'undefined' &&
        target instanceof HTMLElement &&
        target.closest('input, select, textarea') // Q W E R never activate a button, so a focused START button must not swallow them
      ) {
        return;
      }
      const courseIndex = COURSE_KEYS.indexOf(event.code);
      if (courseIndex < 0) return;
      event.preventDefault();
      pendingCourse = courseIndex;
      ctx.sound?.('select');
    };
    window.addEventListener('keydown', keyHandler);
  }

  return {
    init(ctx) {
      void loadSheets();
      buildBoard();
      buildSeats(ctx);
      colors = {
        floor: mix(ctx.palette.ink, ctx.palette.shadow, 0.35),
        board: mix(ctx.palette.ink, ctx.palette.dusk, 0.18),
        wood: mix(ctx.palette.shadow, ctx.palette.paper, 0.28),
        woodDark: mix(ctx.palette.shadow, ctx.palette.ink, 0.35),
      };
      hands = [];
      effects = [];
      popups = [];
      chalkNotes = [];
      selectedSeat = -1;
      lastSelX = ctx.W / 2;
      lastSelY = ctx.H * 0.64;
      nextSeq = 1;
      answered = 0;
      gaveUp = 0;
      revealed = 0;
      score = 0;
      combo = 0;
      maxCombo = 0;
      rushActive = false;
      rushFlash = 0;
      elapsed = 0;
      finished = false;
      pendingCourse = -1;
      spawnTimer = 0.25;
      rand = rng(20261220);
      endless = false;
      handLife = HAND_LIFE_BASE;
      initKeyHandler(ctx);
      ctx.emit('progress', { value: 0 });
    },

    dispose() {
      if (keyHandler) window.removeEventListener('keydown', keyHandler);
      keyHandler = null;
      colors = null;
    },

    update(dt, ctx) {
      elapsed += dt;
      if (rushFlash > 0) rushFlash = Math.max(0, rushFlash - dt);
      for (const effect of effects) effect.time += dt;
      effects = effects.filter((effect) => effect.time < effect.life);
      for (const popup of popups) {
        popup.time += dt;
        if (!ctx.reducedMotion) popup.y -= 24 * dt;
      }
      popups = popups.filter((popup) => popup.time < popup.life);
      for (const note of chalkNotes) note.time = Math.min(WRITE_TIME, note.time + dt);
      for (const seat of seats) {
        seat.cooldown = Math.max(0, seat.cooldown - dt);
        seat.frown = Math.max(0, seat.frown - dt);
      }
      if (finished) return;
      if (!endless && elapsed >= RUN_LIMIT) {
        finish(ctx, 'end');
        return;
      }

      // Past the last beat every six answers bring in a new, less patient class.
      const level = endless ? 1 + Math.floor((answered - TARGET) / 6) : 0;
      handLife = Math.max(2, HAND_LIFE_BASE * 0.94 ** level);

      const ramp = endless ? 1 : clamp(Math.max(elapsed / 24, answered / 7), 0, 1);
      const ceiling = rushActive ? 7 : Math.round(lerp(HANDS_EARLY, HANDS_LATE, ramp));
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        if (hands.length < ceiling) {
          raiseHand();
          const interval = lerp(SPAWN_EARLY, SPAWN_LATE, ramp) * (rushActive ? RUSH_SPAWN_MULT : 1) * Math.max(0.45, 0.95 ** level);
          spawnTimer = interval * (0.84 + rand() * 0.32);
        } else {
          spawnTimer = 0.24;
        }
      }

      for (let i = hands.length - 1; i >= 0; i -= 1) {
        const hand = hands[i];
        hand.age += dt;
        hand.wave += dt * lerp(3, 10, (hand.age / hand.life) ** 2);
        if (hand.age >= hand.life) giveUp(ctx, hand);
        if (finished) return;
      }
      ensureSelection();

      const pointer = ctx.input.pointer;
      if (pointer.pressed) {
        const courseIndex = buttonAt(pointer.x, pointer.y);
        if (courseIndex >= 0) {
          chooseCourse(ctx, courseIndex);
        } else {
          const hit = pointerHand(ctx, pointer);
          if (hit) {
            selectSeat(hit.seat);
            ctx.sound?.('navigate');
          }
        }
        return;
      }

      const input = ctx.input;
      if (input.pressed('left')) stepSelection(-1, ctx);
      if (input.pressed('right')) stepSelection(1, ctx);
      if (pendingCourse >= 0) {
        const course = pendingCourse;
        pendingCourse = -1;
        chooseCourse(ctx, course);
      }
    },

    draw(g, ctx) {
      const { W, H, palette } = ctx;
      if (!colors) {
        colors = {
          floor: mix(palette.ink, palette.shadow, 0.35),
          board: mix(palette.ink, palette.dusk, 0.18),
          wood: mix(palette.shadow, palette.paper, 0.28),
          woodDark: mix(palette.shadow, palette.ink, 0.35),
        };
      }
      g.imageSmoothingEnabled = false;
      g.fillStyle = palette.ink;
      g.fillRect(0, 0, W, H);

      drawClassroomFloor(g, ctx, colors);
      drawBlackboard(g, ctx, board, colors, chalkNotes);
      drawTeacher(g, ctx, palette);

      for (let rowIndex = 0; rowIndex < ROWS.length; rowIndex += 1) {
        const rowSeats = seats.filter((seat) => seat.row === rowIndex);
        for (const seat of rowSeats) {
          drawSeat(g, ctx, seat, palette, selectedSeat);
        }
        for (const hand of hands) {
          if (hand.seat.row === rowIndex) drawRaisedArm(g, ctx, hand);
        }
      }

      drawEffects(g, ctx, effects);
      drawHandBadges(g, ctx, hands, selectedSeat);
      drawCourseButtons(g, ctx, hands, selectedSeat);
      drawHud(g, ctx, {
        score,
        combo,
        answered,
        gaveUp,
        maxCombo,
        rushActive,
        rushFlash,
        popups,
      });
    },
  };
}

function drawClassroomFloor(g, ctx, colors) {
  const { W, H, palette } = ctx;
  g.fillStyle = colors.floor;
  g.fillRect(0, 214, W, H - 214);
  for (let y = 214, row = 0; y < H; y += 32, row += 1) {
    for (let x = (row % 2) * 16; x < W; x += 32) {
      const frame = row % 2 ? 'floorPlank' : 'floorSand';
      if (!drawSprite(g, frame, x, y, 2)) {
        g.fillStyle = (Math.floor(x / 32) + row) % 2 ? palette.shadow : colors.floor;
        g.fillRect(x, y, 32, 32);
      }
    }
  }
  g.fillStyle = palette.ink;
  g.fillRect(0, 214, W, 8);
}

function drawBlackboard(g, ctx, board, colors, chalkNotes) {
  const { palette } = ctx;
  g.fillStyle = palette.ink;
  g.fillRect(board.x - 12, board.y - 8, board.w + 24, board.h + 24);
  g.fillStyle = colors.woodDark;
  g.fillRect(board.x - 8, board.y - 8, board.w + 16, board.h + 18);
  g.fillStyle = colors.wood;
  g.fillRect(board.x - 5, board.y - 5, board.w + 10, board.h + 12);
  g.fillStyle = colors.board;
  g.fillRect(board.x, board.y, board.w, board.h);
  g.fillStyle = rgba(palette.bone, 0.08);
  g.fillRect(board.x + 8, board.y + 8, board.w - 16, 2);
  if (board.cols > 1) {
    g.fillStyle = rgba(palette.bone, 0.2);
    g.fillRect(board.dividerX, board.y + 13, 1, board.h - 26);
  }

  for (let i = 0; i < board.slots.length; i += 1) {
    const slot = board.slots[i];
    g.fillStyle = rgba(palette.bone, 0.13);
    g.fillRect(slot.x, slot.y + 4, Math.min(slot.maxW * 0.55, 112), 2);
  }
  for (const note of chalkNotes) {
    const slot = board.slots[note.slot];
    if (!slot || !note.label) continue;
    const progress = ctx.reducedMotion ? 1 : smooth(note.time / WRITE_TIME);
    const shown = progress >= 1 ? note.label : note.label.slice(0, Math.max(1, Math.ceil(note.label.length * progress)));
    g.fillStyle = palette.bone;
    g.fillRect(slot.x - 5, slot.y - 6, 3, 3);
    text(g, shown, slot.x + 2, slot.y, {
      size: 11,
      face: BODY,
      weight: '600',
      color: rgba(palette.bone, 0.94),
      align: 'left',
      tracking: 0.4,
    });
  }
}

function drawTeacher(g, ctx, palette) {
  const drawn = drawSprite(g, 'teacher', 802, 104, 3);
  if (!drawn) drawPixelPerson(g, 802, 104, 3, palette, false);
  g.fillStyle = palette.bone;
  g.fillRect(800, 153, 54, 2);
  g.fillStyle = palette.ink;
  g.fillRect(794, 155, 66, 12);
}

function drawSeat(g, ctx, seat, palette, selectedSeat) {
  const scale = seat.scale;
  const charSize = spriteSize(seat.sprite, scale);
  const tableSize = spriteSize('tableWide', scale);
  const chairSize = spriteSize('chair', scale);
  const charX = Math.round(seat.x - charSize.w / 2);
  const charY = Math.round(seat.y - charSize.h + scale * 5);
  const chairX = Math.round(seat.x - chairSize.w / 2);
  const chairY = Math.round(seat.y - scale * 7);
  const tableX = Math.round(seat.x - tableSize.w / 2);
  const tableY = Math.round(seat.y + scale * 5);

  if (!drawSprite(g, 'chair', chairX, chairY, scale)) {
    g.fillStyle = palette.shadow;
    g.fillRect(chairX + scale * 3, chairY, chairSize.w - scale * 6, chairSize.h);
  }
  if (!drawSprite(g, seat.sprite, charX, charY, scale, seat.flip)) {
    drawPixelPerson(g, charX, charY, scale, palette, seat.frown > 0);
  } else if (seat.frown > 0) {
    drawFrown(g, seat.x, charY + scale * 7, scale, palette);
  }
  if (!drawSprite(g, 'tableWide', tableX, tableY, scale)) {
    g.fillStyle = palette.shadow;
    g.fillRect(tableX, tableY, tableSize.w, scale * 5);
    g.fillStyle = palette.paper;
    g.fillRect(tableX, tableY, tableSize.w, scale);
    g.fillStyle = palette.ink;
    g.fillRect(tableX + scale * 5, tableY + scale * 5, scale * 2, scale * 8);
  }
  if (seat.index === selectedSeat) {
    g.strokeStyle = palette.signal;
    g.lineWidth = 2;
    g.strokeRect(tableX - 3, charY - 3, tableSize.w + 6, tableY - charY + scale * 3);
  }
}

function drawPixelPerson(g, x, y, scale, palette, frown) {
  g.fillStyle = palette.paper;
  g.fillRect(x + scale * 3, y, scale * 10, scale * 9);
  g.fillStyle = palette.ink;
  g.fillRect(x + scale * 5, y + scale * 3, scale * 2, scale * 2);
  g.fillRect(x + scale * 10, y + scale * 3, scale * 2, scale * 2);
  if (frown) drawFrown(g, x + scale * 8, y + scale * 7, scale, palette);
  else g.fillRect(x + scale * 7, y + scale * 7, scale * 4, scale);
  g.fillStyle = palette.dusk;
  g.fillRect(x + scale * 2, y + scale * 10, scale * 12, scale * 6);
  g.fillStyle = palette.paper;
  g.fillRect(x + scale * 2, y + scale * 15, scale * 4, scale);
  g.fillRect(x + scale * 10, y + scale * 15, scale * 4, scale);
}

function drawFrown(g, x, y, scale, palette) {
  g.fillStyle = palette.ink;
  g.fillRect(Math.round(x - scale * 3), Math.round(y), scale, scale);
  g.fillRect(Math.round(x - scale * 2), Math.round(y + scale), scale * 4, scale);
  g.fillRect(Math.round(x + scale), Math.round(y), scale, scale);
}

function raisedHandPoints(ctx, seat, wave, raised) {
  const lift = raised ? 1 : 0;
  const side = seat.flip ? -1 : 1;
  const sway = ctx.reducedMotion ? 0 : Math.round(Math.sin(wave) * 3 * seat.scale);
  const unit = seat.scale;
  return {
    shoulder: { x: seat.x + side * 7 * unit, y: seat.y - 12 * unit },
    elbow: { x: seat.x + side * 12 * unit + sway / 2, y: seat.y - (24 + lift * 9) * unit },
    hand: { x: seat.x + side * 10 * unit + sway, y: seat.y - (29 + lift * 14) * unit },
  };
}

function handPoints(ctx, seat, wave, raised) {
  return { seat, point: raisedHandPoints(ctx, seat, wave, raised).hand };
}

function distanceToLineSq(x, y, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length ? clamp(((x - a.x) * dx + (y - a.y) * dy) / length, 0, 1) : 0;
  const px = a.x + dx * t;
  const py = a.y + dy * t;
  return (x - px) ** 2 + (y - py) ** 2;
}

function handDistanceSq(ctx, pointer, hand) {
  const p = raisedHandPoints(ctx, hand.seat, hand.wave, 1);
  return Math.min(
    distanceToLineSq(pointer.x, pointer.y, p.shoulder, p.elbow),
    distanceToLineSq(pointer.x, pointer.y, p.elbow, p.hand),
    (pointer.x - hand.seat.x) ** 2 + (pointer.y - hand.seat.y + 12 * hand.seat.scale) ** 2,
  );
}

function drawRaisedArm(g, ctx, hand) {
  const { palette } = ctx;
  const life = clamp(1 - hand.age / hand.life, 0, 1);
  const raised = ctx.reducedMotion ? 1 : smooth(hand.age / 0.16);
  const p = raisedHandPoints(ctx, hand.seat, hand.wave, raised);
  const size = hand.seat.scale * 3;
  drawPixelLimb(g, p.shoulder, p.elbow, size, palette);
  drawPixelLimb(g, p.elbow, p.hand, size, palette);
  g.fillStyle = palette.bone;
  g.fillRect(Math.round(p.hand.x - size), Math.round(p.hand.y - size), size * 2, size * 2);
  g.fillRect(Math.round(p.hand.x - size), Math.round(p.hand.y - size * 3), size, size * 2);
  g.fillRect(Math.round(p.hand.x), Math.round(p.hand.y - size * 3), size, size * 2);
  g.fillStyle = palette.ink;
  g.fillRect(Math.round(p.hand.x - size), Math.round(p.hand.y - size), size * 2, Math.max(1, hand.seat.scale));
  if (life < 0.3) {
    g.fillStyle = palette.signal;
    g.fillRect(Math.round(p.hand.x - size), Math.round(p.hand.y - size * 4), size * 2, Math.max(2, hand.seat.scale));
  }
}

function drawPixelLimb(g, start, end, size, palette) {
  const steps = Math.max(2, Math.ceil(Math.max(Math.abs(end.x - start.x), Math.abs(end.y - start.y)) / size));
  g.fillStyle = palette.ink;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = Math.round(start.x + (end.x - start.x) * t);
    const y = Math.round(start.y + (end.y - start.y) * t);
    g.fillRect(x - size, y - size, size * 2, size * 2);
  }
  g.fillStyle = palette.bone;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = Math.round(start.x + (end.x - start.x) * t);
    const y = Math.round(start.y + (end.y - start.y) * t);
    g.fillRect(x - Math.max(1, size - 1), y - Math.max(1, size - 1), Math.max(2, size * 2 - 2), Math.max(2, size * 2 - 2));
  }
}

function drawHandBadges(g, ctx, hands, selectedSeat) {
  const { palette } = ctx;
  for (const hand of hands.slice().sort((a, b) => a.seat.y - b.seat.y || a.seat.x - b.seat.x)) {
    const { seat } = hand;
    const life = clamp(1 - hand.age / hand.life, 0, 1);
    const point = raisedHandPoints(ctx, seat, hand.wave, 1).hand;
    const label = hand.tutorial ? 'ANY KEY' : COURSE_LABELS[hand.course];
    const width = hand.tutorial ? 68 : 40;
    const x = Math.round(point.x - width / 2);
    const y = Math.round(point.y - 33 * seat.scale);
    const selectedHand = seat.index === selectedSeat;
    const tagColor = hand.tutorial ? palette.signal : palette[COURSE_COLORS[hand.course]];
    g.fillStyle = palette.ink;
    g.fillRect(x - 2, y - 2, width + 4, 23);
    g.fillStyle = tagColor;
    g.fillRect(x, y, width, 19);
    g.strokeStyle = selectedHand ? palette.bone : rgba(palette.ink, 0.9);
    g.lineWidth = selectedHand ? 2 : 1;
    g.strokeRect(x, y, width, 19);
    text(g, label, point.x, y + 10, {
      size: hand.tutorial ? 10 : 12,
      face: DISPLAY,
      color: hand.tutorial && !selectedHand ? palette.bone : palette.ink,
      align: 'center',
      baseline: 'middle',
      tracking: hand.tutorial ? 0.4 : 0,
    });

    const barW = hand.tutorial ? 62 : 38;
    const barX = point.x - barW / 2;
    const barY = y + 21;
    g.fillStyle = palette.ink;
    g.fillRect(barX - 1, barY - 1, barW + 2, 6);
    g.fillStyle = life < 0.3 ? palette.signal : life < 0.55 ? palette.paper : palette.bone;
    g.fillRect(barX, barY, Math.max(1, barW * life), 4);
    if (selectedHand) {
      g.strokeStyle = palette.signal;
      g.lineWidth = 2;
      g.strokeRect(x - 4, y - 4, width + 8, 33);
    }
  }
}

function drawCourseButtons(g, ctx, hands, selectedSeat) {
  const { palette } = ctx;
  for (let i = 0; i < COURSE_BUTTONS.length; i += 1) {
    const button = COURSE_BUTTONS[i];
    const selected = hands.some((hand) => hand.seat.index === selectedSeat);
    g.fillStyle = palette.ink;
    g.fillRect(button.x - 3, button.y - 3, button.w + 6, button.h + 6);
    g.fillStyle = selected ? palette.shadow : mix(palette.ink, palette.shadow, 0.52);
    g.fillRect(button.x, button.y, button.w, button.h);
    g.strokeStyle = palette[COURSE_COLORS[i]];
    g.lineWidth = 2;
    g.strokeRect(button.x, button.y, button.w, button.h);
    g.fillStyle = palette[COURSE_COLORS[i]];
    g.fillRect(button.x + 7, button.y + 7, 27, 30);
    text(g, ['Q', 'W', 'E', 'R'][i], button.x + 20.5, button.y + 22, {
      size: 16,
      face: DISPLAY,
      color: palette.ink,
      align: 'center',
      baseline: 'middle',
    });
    text(g, COURSE_LABELS[i], button.x + 46, button.y + 23, {
      size: 13,
      face: DISPLAY,
      color: palette.bone,
      align: 'left',
      baseline: 'middle',
    });
  }
}

function drawEffects(g, ctx, effects) {
  const { palette } = ctx;
  for (const effect of effects) {
    const progress = clamp(effect.time / effect.life, 0, 1);
    const point = effect.point;
    const cell = effect.seat.scale;
    const radius = Math.max(5, cell * 3) + progress * 12;
    const color = effect.kind === 'answer' ? palette.bone : palette.signal;
    g.strokeStyle = rgba(color, 1 - progress);
    g.lineWidth = Math.max(1, cell * (1 - progress));
    g.strokeRect(point.x - radius, point.y - radius, radius * 2, radius * 2);
  }
}

function drawHud(g, ctx, state) {
  const { W, palette } = ctx;
  const { score, combo, answered, gaveUp, maxCombo, rushActive, rushFlash, popups } = state;
  text(g, `${score}`, 28, 36, {
    size: 22,
    face: DISPLAY,
    color: palette.bone,
    align: 'left',
  });
  text(g, combo >= 2 ? `x${combo} COMBO` : 'SCORE', 28, 56, {
    size: 10,
    face: BODY,
    color: combo >= 2 ? palette.signal : rgba(palette.bone, 0.66),
    align: 'left',
    tracking: 1,
  });
  text(g, answered >= TARGET ? `${answered}` : `${answered} / ${TARGET}`, W - 26, 34, {
    size: 18,
    face: DISPLAY,
    color: palette.bone,
    align: 'right',
  });
  text(g, `${gaveUp} / ${GIVE_UP_LIMIT} GIVE UP`, W - 26, 54, {
    size: 10,
    face: BODY,
    color: gaveUp >= GIVE_UP_LIMIT - 2 ? palette.signal : rgba(palette.bone, 0.72),
    align: 'right',
    tracking: 0.5,
  });
  if (maxCombo >= 2) {
    text(g, `BEST x${maxCombo}`, W - 26, 72, {
      size: 9,
      face: BODY,
      color: rgba(palette.bone, 0.7),
      align: 'right',
    });
  }
  if (rushActive) {
    const alpha = rushFlash > 0 && !ctx.reducedMotion ? 0.65 + 0.35 * Math.sin(ctx.time * 12) : 1;
    text(g, 'RUSH', W / 2, 174, {
      size: 18,
      face: DISPLAY,
      color: rgba(palette.signal, alpha),
      align: 'center',
      tracking: 2,
    });
  }

  for (const popup of popups) {
    const alpha = clamp(1 - popup.time / popup.life, 0, 1);
    text(g, popup.label, popup.x, popup.y, {
      size: popup.hot ? 15 : 12,
      face: DISPLAY,
      color: rgba(popup.hot ? palette.bone : palette.signal, alpha),
      align: 'center',
      baseline: 'middle',
    });
  }

  text(g, 'ARROWS SELECT     Q LA   W PF   E OOP   R OS', W / 2, 523, {
    size: 11,
    face: BODY,
    color: rgba(palette.bone, 0.84),
    align: 'center',
    baseline: 'middle',
    tracking: 0.25,
  });
}
