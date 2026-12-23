import { BODY, DISPLAY, clamp, rgba, rng, text } from '../draw.js';
import { drawFrame, drawSprite, loadSheets } from '../sprites.js';

/**
 * EVENT DAY -- run the floor of a live event.
 *
 * The room is built from the Kenney Tiny Dungeon and Roguelike Indoor
 * pixel sheets. Six stations can develop incidents; walk to one and hold
 * action to fix it, or send an idle volunteer to cover a different one.
 * The clock and reveal schedule are independent of player skill. After the
 * first day the CV is complete and busier days follow until the mood runs out.
 */

const DAY = 75;
const PLAYER_SPEED = 168;
const VOLUNTEER_SPEED = 92;
const PLAYER_FIX_TIME = 0.95;
const VOLUNTEER_FIX_TIME = 1.35;
const REPAIR_RANGE = 84;
const ACTOR_RADIUS = 6;
const INCIDENT_LIFE = 8.6;
const SCRIPTED_TIME = DAY * 0.48;
const MOOD_DAMAGE = 16;
const SAVE_POINTS = 100;
const GRID = 16;
const TILE_SCALE = 2;

const ONEBIT = {
  people: ['onebit', 28, 4],
  warning: ['onebit', 42, 21],
  speaker: ['onebit', 38, 17],
  clock: ['onebit', 36, 3],
  coin: ['onebit', 32, 11],
  food: ['onebit', 34, 17],
};

const STATIONS = [
  {
    name: 'NETWORK DOWN',
    kind: 'network',
    icon: ONEBIT.warning,
    stand: { x: 900, y: 370 },
    bubble: { x: 842, y: 282 },
    object: { x: 820, y: 304, w: 60, h: 56 },
  },
  {
    name: 'QUEUE',
    kind: 'registration',
    icon: ONEBIT.people,
    stand: { x: 190, y: 170 },
    bubble: { x: 116, y: 96 },
    object: { x: 82, y: 126, w: 68, h: 34 },
  },
  {
    name: 'MIC DEAD',
    kind: 'stage',
    icon: ONEBIT.speaker,
    stand: { x: 480, y: 164 },
    bubble: { x: 480, y: 104 },
    object: { x: 378, y: 78, w: 204, h: 54 },
  },
  {
    name: 'JUDGE LATE',
    kind: 'judges',
    icon: ONEBIT.clock,
    stand: { x: 704, y: 176 },
    bubble: { x: 678, y: 104 },
    object: { x: 618, y: 134, w: 68, h: 34 },
  },
  {
    name: 'SPONSOR',
    kind: 'sponsor',
    icon: ONEBIT.coin,
    stand: { x: 756, y: 180 },
    bubble: { x: 850, y: 96 },
    object: { x: 782, y: 122, w: 90, h: 44 },
  },
  {
    name: 'SNACKS OUT',
    kind: 'snacks',
    icon: ONEBIT.food,
    stand: { x: 480, y: 466 },
    bubble: { x: 480, y: 366 },
    object: { x: 444, y: 406, w: 72, h: 36 },
  },
];

const TABLES = [
  { x: 236, y: 224 }, { x: 380, y: 224 }, { x: 524, y: 224 }, { x: 668, y: 224 },
  { x: 236, y: 308 }, { x: 380, y: 308 }, { x: 524, y: 308 }, { x: 668, y: 308 },
];
const TABLE_BLOCKERS = TABLES.map(({ x, y }) => ({ x, y, w: 66, h: 34 }));
const OBSTACLES = [...STATIONS.map((station) => station.object), ...TABLE_BLOCKERS];
const VOLUNTEER_HOME = [
  { x: 158, y: 184 },
  { x: 186, y: 192 },
  { x: 214, y: 184 },
];
const VOLUNTEER_SPRITES = ['teacher', 'student2', 'student5'];
const TEAM_SPRITES = ['student1', 'student3', 'student4', 'student6', 'student7', 'student2', 'student5'];
const FLOOR_FRAMES = [
  ['dungeon', 0, 4],
  ['dungeon', 1, 4],
];
const STAGE_RUG = ['indoor', 16, 10, 3, 2];
const SERVER_RACK = ['indoor', 14, 15, 1, 3];
const SPONSOR_BOARD = ['indoor', 20, 12, 2, 1];

function actorBlocked(x, y, radius = ACTOR_RADIUS) {
  if (x - radius < 20 || x + radius > 940 || y - radius < 66 || y + radius > 524) return true;
  return OBSTACLES.some((box) =>
    x + radius > box.x && x - radius < box.x + box.w
    && y + radius > box.y && y - radius < box.y + box.h,
  );
}

function moveActor(actor, dx, dy) {
  if (dx && !actorBlocked(actor.x + dx, actor.y)) actor.x += dx;
  if (dy && !actorBlocked(actor.x, actor.y + dy)) actor.y += dy;
}

function nearestWalkableCell(x, y) {
  const cols = 60;
  const rows = 34;
  const startCol = clamp(Math.floor(x / GRID), 0, cols - 1);
  const startRow = clamp(Math.floor(y / GRID), 0, rows - 1);
  for (let radius = 0; radius < 12; radius += 1) {
    for (let row = startRow - radius; row <= startRow + radius; row += 1) {
      for (let col = startCol - radius; col <= startCol + radius; col += 1) {
        if (row < 0 || row >= rows || col < 0 || col >= cols) continue;
        if (Math.abs(col - startCol) !== radius && Math.abs(row - startRow) !== radius) continue;
        const px = col * GRID + GRID / 2;
        const py = row * GRID + GRID / 2;
        if (!actorBlocked(px, py)) return { col, row };
      }
    }
  }
  return null;
}

function findPath(from, to) {
  const cols = 60;
  const rows = 34;
  const start = nearestWalkableCell(from.x, from.y);
  const goal = nearestWalkableCell(to.x, to.y);
  if (!start || !goal) return [];
  const startIndex = start.row * cols + start.col;
  const goalIndex = goal.row * cols + goal.col;
  const parent = new Int32Array(cols * rows);
  parent.fill(-2);
  parent[startIndex] = -1;
  const queue = new Int32Array(cols * rows);
  let head = 0;
  let tail = 0;
  queue[tail++] = startIndex;
  const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  while (head < tail && parent[goalIndex] === -2) {
    const current = queue[head++];
    const col = current % cols;
    const row = Math.floor(current / cols);
    for (const [dx, dy] of directions) {
      const nextCol = col + dx;
      const nextRow = row + dy;
      if (nextCol < 0 || nextCol >= cols || nextRow < 0 || nextRow >= rows) continue;
      const nextIndex = nextRow * cols + nextCol;
      if (parent[nextIndex] !== -2) continue;
      const px = nextCol * GRID + GRID / 2;
      const py = nextRow * GRID + GRID / 2;
      if (actorBlocked(px, py)) continue;
      parent[nextIndex] = current;
      queue[tail++] = nextIndex;
    }
  }

  if (parent[goalIndex] === -2) return [];
  const path = [];
  for (let at = goalIndex; at !== startIndex; at = parent[at]) {
    path.push({ x: (at % cols) * GRID + GRID / 2, y: Math.floor(at / cols) * GRID + GRID / 2 });
  }
  path.reverse();
  return path;
}

function followPath(actor, path, dt, speed) {
  while (path.length) {
    const point = path[0];
    const dx = point.x - actor.x;
    const dy = point.y - actor.y;
    const distance = Math.hypot(dx, dy);
    const step = speed * dt;
    if (distance <= step) {
      moveActor(actor, dx, dy);
      if (Math.hypot(point.x - actor.x, point.y - actor.y) < 1) path.shift();
      else return false;
    } else {
      moveActor(actor, (dx / distance) * step, (dy / distance) * step);
      return false;
    }
  }
  return true;
}

export function createEventDay(config) {
  const { beats = [], onDone = () => {} } = config;
  const total = beats.length;
  const milestones = beats.map((_, i) => ((i + 1) / (total + 1)) * DAY);
  const random = rng(20261220);
  let player;
  let volunteers = [];
  let incidents = [];
  let elapsed = 0; // seconds into the current day
  let day = 1;
  let mood = 100;
  let score = 0;
  let saves = 0;
  let revealed = 0;
  let lastProgress = -1;
  let nextSpawnAt = 1.8;
  let spawnIndex = 0;
  let incidentId = 0;
  let networkMomentPlayed = false;
  let networkFlash = 0;
  let selectedVolunteer = -1;
  let delegateRequested = false;
  let walkPath = [];
  let pointerIncidentId = -1;
  let repairId = -1;
  let repairProgress = 0;
  let crowdCheer = 0;
  let crowdSlump = 0;
  let finished = false;
  let keyHandler = null;
  let statusPops = [];
  const stationDarkUntil = STATIONS.map(() => 0);
  const ordinaryOrder = [1, 2, 3, 4, 5, 2, 1, 4, 3, 5];

  function currentIncident(id) {
    return incidents.find((incident) => incident.id === id);
  }

  function incidentAt(x, y) {
    let best = null;
    let bestDistance = Infinity;
    for (const incident of incidents) {
      const station = STATIONS[incident.station];
      const distance = Math.hypot(x - station.bubble.x, y - station.bubble.y);
      const stationDistance = Math.hypot(x - station.stand.x, y - station.stand.y);
      const hitDistance = Math.min(distance, stationDistance);
      if (hitDistance <= 43 && hitDistance < bestDistance) {
        best = incident;
        bestDistance = hitDistance;
      }
    }
    return best;
  }

  /** Distance to the problem itself: its booth, its bubble or the spot in front. */
  function distanceTo(incident) {
    const { stand, bubble, object } = STATIONS[incident.station];
    const booth = Math.hypot(
      Math.max(object.x - player.x, 0, player.x - object.x - object.w),
      Math.max(object.y - player.y, 0, player.y - object.y - object.h),
    );
    return Math.min(booth, Math.hypot(player.x - stand.x, player.y - stand.y), Math.hypot(player.x - bubble.x, player.y - bubble.y));
  }

  function nearestIncidentForPlayer() {
    let nearest = null;
    let distance = REPAIR_RANGE;
    for (const incident of incidents) {
      const nextDistance = distanceTo(incident);
      if (nextDistance <= distance) {
        nearest = incident;
        distance = nextDistance;
      }
    }
    return nearest;
  }

  function addIncident(stationIndex, lifetime = INCIDENT_LIFE) {
    if (incidents.some((incident) => incident.station === stationIndex)) return null;
    const incident = {
      id: incidentId++,
      station: stationIndex,
      remaining: lifetime,
      lifetime,
      assignedVolunteer: -1,
      urgent: false,
    };
    incidents.push(incident);
    return incident;
  }

  function chooseOpenStation(candidates) {
    return candidates.find((index) => !incidents.some((incident) => incident.station === index));
  }

  function makePop(x, y, label, color, life = 1.1) {
    statusPops.push({ x, y, label, color, life, maxLife: life });
  }

  function returnVolunteer(volunteer) {
    volunteer.status = 'returning';
    volunteer.incidentId = -1;
    volunteer.progress = 0;
    volunteer.path = findPath(volunteer, volunteer.home);
  }

  function cancelVolunteerAssignments(incident) {
    for (const volunteer of volunteers) {
      if (volunteer.incidentId === incident.id) returnVolunteer(volunteer);
    }
    if (pointerIncidentId === incident.id) pointerIncidentId = -1;
    if (repairId === incident.id) {
      repairId = -1;
      repairProgress = 0;
    }
  }

  function completeIncident(incident, ctx, source) {
    if (!currentIncident(incident.id)) return;
    incidents = incidents.filter((candidate) => candidate.id !== incident.id);
    cancelVolunteerAssignments(incident);
    saves += 1;
    const bonus = SAVE_POINTS + Math.round((incident.remaining / incident.lifetime) * 50);
    score += bonus;
    mood = Math.min(100, mood + 3);
    crowdCheer = 1.45;
    crowdSlump = 0;
    const station = STATIONS[incident.station];
    makePop(station.stand.x, station.stand.y - 70, `SAVED + ${bonus}`, 'bone', 1.15);
    ctx.sound?.('pickup');
    ctx.hitstop?.(70);
    ctx.shake?.(2.2, 110);
    ctx.burst?.({
      x: station.stand.x,
      y: station.stand.y - 20,
      count: 20,
      color: 'bone',
      speed: 155,
      spread: Math.PI * 2,
      life: 0.65,
      gravity: 260,
      size: 3,
    });
    if (source === 'volunteer') {
      const volunteer = volunteers.find((person) => person.incidentId === incident.id);
      if (volunteer) returnVolunteer(volunteer);
    }
  }

  function blowUp(incident, ctx) {
    if (!currentIncident(incident.id)) return;
    incidents = incidents.filter((candidate) => candidate.id !== incident.id);
    cancelVolunteerAssignments(incident);
    stationDarkUntil[incident.station] = elapsed + 6.2;
    mood = Math.max(0, mood - MOOD_DAMAGE);
    crowdSlump = 2.5;
    crowdCheer = 0;
    const station = STATIONS[incident.station];
    makePop(station.stand.x, station.stand.y - 18, 'BLOW UP', 'signal', 1.25);
    ctx.sound?.('fail');
    ctx.shake?.(7, 280);
    ctx.burst?.({
      x: station.stand.x,
      y: station.stand.y - 18,
      count: 24,
      color: 'signal',
      speed: 125,
      spread: Math.PI * 2,
      life: 0.75,
      gravity: 430,
      size: 3,
    });
  }

  function assignVolunteer(volunteer, incident, ctx) {
    if (!volunteer || volunteer.status !== 'idle' || !incident || incident.assignedVolunteer >= 0) return false;
    volunteer.status = 'moving';
    volunteer.incidentId = incident.id;
    volunteer.progress = 0;
    volunteer.path = findPath(volunteer, STATIONS[incident.station].stand);
    incident.assignedVolunteer = volunteer.id;
    selectedVolunteer = -1;
    ctx.sound?.('select');
    return true;
  }

  function delegateMostUrgent(ctx) {
    const candidateIncidents = incidents
      .filter((incident) => incident.assignedVolunteer < 0)
      .sort((a, b) => a.remaining - b.remaining);
    if (!candidateIncidents.length) return;
    const incident = candidateIncidents[0];
    const station = STATIONS[incident.station];
    const idle = volunteers
      .filter((volunteer) => volunteer.status === 'idle')
      .sort((a, b) =>
        Math.hypot(a.x - station.stand.x, a.y - station.stand.y)
        - Math.hypot(b.x - station.stand.x, b.y - station.stand.y),
      );
    if (idle.length) assignVolunteer(idle[0], incident, ctx);
  }

  function revealThrough(ctx, count) {
    while (revealed < count && revealed < total) {
      ctx.emit('reveal', { index: revealed });
      revealed += 1;
    }
  }

  function finish(ctx, outcome) {
    if (finished) return;
    revealThrough(ctx, total);
    finished = true;
    const finalOutcome = day > 1 ? 'win' : outcome;
    const finalScore = Math.max(0, Math.round(score + mood * 10));
    ctx.emit('done', { outcome: finalOutcome, stat: day > 1 ? `${saves} saves over ${day} days` : `${saves} saves`, score: finalScore });
    onDone(finalOutcome);
  }

  function nextDay(ctx) {
    if (day === 1) {
      revealThrough(ctx, total);
      ctx.emit('complete', { score: Math.round(score + mood * 10), stat: `${saves} saves` });
    }
    day += 1;
    elapsed = 0;
    nextSpawnAt = 1.5;
    networkMomentPlayed = false;
    stationDarkUntil.fill(0);
    mood = Math.min(100, mood + 25);
    makePop(480, 250, `DAY ${day}`, 'bone', 2.2);
  }

  /** The one thing to watch while fixing: a big bar over whoever is doing it. */
  function drawFixBar(g, ctx, x, y, progress, w, label) {
    const { palette } = ctx;
    const left = Math.round(clamp(x - w / 2, 28, 932 - w));
    const h = w > 60 ? 16 : 10;
    g.fillStyle = palette.ink;
    g.fillRect(left - 4, y - 4, w + 8, h + 8);
    g.fillStyle = palette.bone;
    g.fillRect(left - 2, y - 2, w + 4, h + 4);
    g.fillStyle = palette.ink;
    g.fillRect(left, y, w, h);
    g.fillStyle = palette.signal;
    g.fillRect(left, y, Math.round(w * clamp(progress, 0, 1)), h);
    if (label) {
      text(g, label, left + w / 2, y + h / 2 + 1, {
        size: 12, face: DISPLAY, color: palette.bone, align: 'center', baseline: 'middle',
      });
    }
  }

  function drawRepair(g, ctx) {
    for (const volunteer of volunteers) {
      if (volunteer.status === 'fixing') drawFixBar(g, ctx, volunteer.x, volunteer.y - 58, volunteer.progress / VOLUNTEER_FIX_TIME, 44);
    }
    if (repairProgress > 0) {
      drawFixBar(g, ctx, player.x, player.y - 66, repairProgress / PLAYER_FIX_TIME, 104, 'FIXING');
    } else if (nearestIncidentForPlayer()) {
      const bob = ctx.reducedMotion ? 0 : Math.round(Math.sin(ctx.time * 6) * 2);
      const left = Math.round(clamp(player.x - 70, 28, 792));
      g.fillStyle = ctx.palette.ink;
      g.fillRect(left - 2, player.y - 68 + bob, 144, 24);
      g.fillStyle = ctx.palette.bone;
      g.fillRect(left, player.y - 66 + bob, 140, 20);
      text(g, 'PRESS SPACE TO FIX', left + 70, player.y - 55 + bob, {
        size: 12, face: DISPLAY, color: ctx.palette.ink, align: 'center', baseline: 'middle',
      });
    }
  }

  function drawFloor(g, palette) {
    g.fillStyle = palette.ink;
    g.fillRect(0, 0, 960, 540);
    for (let row = 2; row < 17; row += 1) {
      for (let col = 0; col < 30; col += 1) {
        const frame = FLOOR_FRAMES[(col + row) % FLOOR_FRAMES.length];
        const x = col * 32;
        const y = row * 32;
        if (!drawFrame(g, frame, x, y, TILE_SCALE)) {
          g.fillStyle = (col + row) % 2 ? rgba(palette.shadow, 0.58) : rgba(palette.dusk, 0.54);
          g.fillRect(x, y, 32, 32);
          g.fillStyle = rgba(palette.ink, 0.18);
          g.fillRect(x, y, 32, 1);
        }
      }
    }
    g.fillStyle = rgba(palette.ink, 0.7);
    g.fillRect(0, 0, 960, 68);
    g.fillRect(0, 68, 20, 472);
    g.fillRect(940, 68, 20, 472);
    for (let x = 0; x < 960; x += 48) {
      drawSprite(g, 'wallStone', x, 20, 3);
    }
    for (let y = 56; y < 520; y += 48) {
      drawSprite(g, 'wallStone', 0, y, 3);
      drawSprite(g, 'wallStone', 912, y, 3);
    }
    g.fillStyle = rgba(palette.ink, 0.38);
    g.fillRect(20, 68, 920, 456);
  }

  function drawPixelFallback(g, x, y, w, h, palette, tone = 'shadow') {
    g.fillStyle = palette.ink;
    g.fillRect(x, y, w, h);
    g.fillStyle = palette[tone];
    g.fillRect(x + 3, y + 3, w - 6, Math.max(4, h - 9));
    g.fillStyle = rgba(palette.bone, 0.45);
    g.fillRect(x + 5, y + 5, Math.max(3, w - 10), 2);
    g.fillStyle = rgba(palette.ink, 0.6);
    for (let px = x + 7; px < x + w - 5; px += 10) g.fillRect(px, y + h - 5, 3, 3);
  }

  function drawFurniture(g, palette) {
    // Stage riser, curtain strips and the backlit screen.
    g.fillStyle = palette.shadow;
    g.fillRect(358, 72, 244, 72);
    g.fillStyle = rgba(palette.bone, 0.24);
    g.fillRect(366, 76, 228, 3);
    g.fillRect(366, 138, 228, 3);
    g.fillStyle = palette.ink;
    g.fillRect(380, 82, 200, 47);
    if (!drawFrame(g, STAGE_RUG, 408, 87, 2)) {
      drawPixelFallback(g, 406, 87, 148, 40, palette, 'dusk');
    }
    if (!drawSprite(g, 'pinboard', 440, 87, 2)) {
      g.fillStyle = palette.bone;
      g.fillRect(442, 91, 76, 26);
    }
    for (let x = 368; x < 592; x += 16) {
      g.fillStyle = (x % 32) ? rgba(palette.signal, 0.62) : rgba(palette.bone, 0.7);
      g.fillRect(x, 132, 8, 8);
    }

    // Registration, judge and sponsor stations.
    if (!drawSprite(g, 'counter', 82, 126, 2)) drawPixelFallback(g, 82, 126, 68, 34, palette);
    if (!drawSprite(g, 'tableWide', 618, 134, 2)) drawPixelFallback(g, 618, 134, 68, 34, palette);
    if (!drawFrame(g, SPONSOR_BOARD, 798, 103, 2)) drawPixelFallback(g, 798, 103, 64, 32, palette, 'dusk');
    if (!drawSprite(g, 'tableWide', 794, 132, 2)) drawPixelFallback(g, 782, 122, 90, 44, palette);

    // Network rack and snack counter.
    if (!drawFrame(g, SERVER_RACK, 820, 288, 2)) drawPixelFallback(g, 820, 288, 32, 82, palette, 'dusk');
    if (!drawSprite(g, 'cabinet', 852, 320, 2)) drawPixelFallback(g, 852, 320, 32, 32, palette);
    if (!drawSprite(g, 'tableWide', 446, 406, 2)) drawPixelFallback(g, 444, 406, 72, 36, palette);
    if (!drawFrame(g, ONEBIT.food, 472, 390, 2)) {
      g.fillStyle = palette.bone;
      g.fillRect(470, 393, 12, 10);
    }

    for (const [name, x, y] of [
      ['plant', 36, 166], ['plant2', 896, 210], ['plant', 42, 446], ['plant2', 900, 458],
    ]) {
      if (!drawSprite(g, name, x, y, 2)) {
        g.fillStyle = palette.shadow;
        g.fillRect(x + 8, y + 18, 12, 10);
        g.fillStyle = palette.bone;
        g.fillRect(x + 4, y + 4, 8, 14);
        g.fillRect(x + 14, y, 8, 15);
      }
    }
  }

  function drawStringLights(g, ctx) {
    const { palette } = ctx;
    g.fillStyle = rgba(palette.bone, 0.28);
    g.fillRect(24, 48, 912, 2);
    for (let i = 0; i < 29; i += 1) {
      const x = 32 + i * 32;
      const flicker = ctx.reducedMotion
        ? 1
        : networkFlash > 0 && Math.floor(ctx.time * 17 + i * 3) % 4 === 0
          ? 0.18
          : 0.62 + (Math.sin(ctx.time * 2 + i * 1.7) + 1) * 0.17;
      g.fillStyle = rgba(palette.bone, 0.2 * flicker);
      g.fillRect(x - 4, 46, 10, 10);
      g.fillStyle = rgba(palette.paper, 0.86 * flicker);
      g.fillRect(x - 2, 49, 5, 6);
      g.fillStyle = rgba(palette.signal, 0.46 * flicker);
      if (i % 5 === 2) g.fillRect(x - 1, 56, 3, 4);
    }
  }

  function drawTeams(g, ctx) {
    let index = 0;
    for (const table of TABLES) {
      for (let seat = 0; seat < 2; seat += 1) {
        const phase = index * 1.73;
        const bob = ctx.reducedMotion ? 0 : Math.sin(ctx.time * 2.4 + phase) * 2;
        const reaction = ctx.reducedMotion ? 0 : crowdCheer > 0 ? -4 : crowdSlump > 0 ? 3 : 0;
        const name = TEAM_SPRITES[index % TEAM_SPRITES.length];
        const x = table.x + 5 + seat * 31;
        const y = table.y - 20 + bob + reaction;
        if (!drawSprite(g, name, x, y, 2, index % 2 === 1)) {
          g.fillStyle = paletteColor(ctx.palette, index % 2 ? 'bone' : 'paper');
          g.fillRect(x + 10, y + 4, 12, 11);
          g.fillStyle = ctx.palette.ink;
          g.fillRect(x + 8, y + 15, 16, 15);
        }
        index += 1;
      }
      if (!drawSprite(g, 'tableWide', table.x, table.y, 2)) {
        drawPixelFallback(g, table.x, table.y, 66, 34, ctx.palette);
      }
    }
  }

  function paletteColor(palette, key) {
    return palette[key];
  }

  function drawRoomLights(g, ctx) {
    for (let i = 0; i < STATIONS.length; i += 1) {
      const station = STATIONS[i];
      const active = incidents.some((incident) => incident.station === i);
      const dark = stationDarkUntil[i] > elapsed;
      if (dark) continue;
      const intensity = active ? 0.22 : 0.72;
      const pulse = ctx.reducedMotion ? 1 : (Math.sin(ctx.time * (active ? 11 : 2) + i * 2.2) + 1) / 2;
      const brightness = active ? intensity + pulse * 0.5 : intensity;
      g.fillStyle = rgba(ctx.palette.bone, 0.13 * brightness);
      g.fillRect(station.stand.x - 18, station.stand.y - 37, 36, 24);
      g.fillStyle = rgba(active ? ctx.palette.signal : ctx.palette.paper, 0.25 + 0.6 * brightness);
      g.fillRect(station.stand.x - 4, station.stand.y - 34, 8, 7);
    }
  }

  function drawVolunteers(g, ctx) {
    for (const volunteer of volunteers) {
      const walking = volunteer.status === 'moving' || volunteer.status === 'returning';
      const bob = !ctx.reducedMotion && walking ? Math.sin(ctx.time * 12 + volunteer.id) * 2 : 0;
      if (selectedVolunteer === volunteer.id) {
        g.fillStyle = rgba(ctx.palette.signal, 0.32);
        g.fillRect(volunteer.x - 4, volunteer.y - 38, 40, 40);
      }
      if (!drawSprite(g, VOLUNTEER_SPRITES[volunteer.id], volunteer.x - 16, volunteer.y - 36 + bob, 2)) {
        g.fillStyle = ctx.palette.bone;
        g.fillRect(volunteer.x - 6, volunteer.y - 31 + bob, 13, 14);
        g.fillStyle = ctx.palette.shadow;
        g.fillRect(volunteer.x - 9, volunteer.y - 17 + bob, 20, 18);
      }
      text(g, `${volunteer.id + 1}`, volunteer.x + 1, volunteer.y - 39, {
        size: 10, face: DISPLAY, color: ctx.palette.bone, align: 'center', baseline: 'middle',
      });
    }
  }

  function drawPlayer(g, ctx) {
    const bob = !ctx.reducedMotion && player.walking ? Math.sin(ctx.time * 15) * 2 : 0;
    g.fillStyle = rgba(ctx.palette.ink, 0.52);
    g.fillRect(player.x - 13, player.y - 6, 26, 8);
    const frame = player.walking && !ctx.reducedMotion ? 1 + (Math.floor(ctx.time * 8) % 2) : 0;
    const row = player.walking ? (player.facingLeft ? 2 : 3) : 0;
    if (!drawFrame(g, ['hero', frame, row], player.x - 24, player.y - 46 + bob, 3)) {
      g.fillStyle = ctx.palette.paper;
      g.fillRect(player.x - 7, player.y - 32 + bob, 14, 14);
      g.fillStyle = ctx.palette.signal;
      g.fillRect(player.x - 10, player.y - 18 + bob, 20, 15);
      g.fillStyle = ctx.palette.ink;
      g.fillRect(player.x - 8, player.y - 3, 6, 7);
      g.fillRect(player.x + 3, player.y - 3, 6, 7);
    }
  }

  function drawRing(g, x, y, radius, progress, color, width) {
    g.beginPath();
    g.arc(x, y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(progress, 0, 1));
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
  }

  /** Brackets around the thing that is broken, so it is clear where to go. */
  function drawTarget(g, ctx, incident) {
    const { object } = STATIONS[incident.station];
    const near = nearestIncidentForPlayer() === incident;
    const pad = 12 + (ctx.reducedMotion || near ? 0 : Math.round(Math.sin(ctx.time * 6) * 3));
    const left = object.x - pad;
    const top = object.y - pad;
    const right = object.x + object.w + pad;
    const bottom = object.y + object.h + pad;
    g.fillStyle = near ? ctx.palette.bone : ctx.palette.signal;
    for (const [x, dx] of [[left, 0], [right, -1]]) {
      for (const [y, dy] of [[top, 0], [bottom, -1]]) {
        g.fillRect(x + dx * 22, y + dy * 6, 22, 6);
        g.fillRect(x + dx * 6, y + dy * 22, 6, 22);
      }
    }
  }

  /** The two rules, on screen until they have been used twice. */
  function drawLesson(g, ctx) {
    if (day > 1 || saves >= 2 || !incidents.length) return;
    const { palette } = ctx;
    const near = nearestIncidentForPlayer();
    const line = near ? '2. PRESS SPACE, THEN STAY CLOSE' : '1. WALK UP TO A FLASHING PROBLEM';
    g.fillStyle = palette.ink;
    g.fillRect(296, 494, 368, 34);
    g.fillStyle = palette.bone;
    g.fillRect(299, 497, 362, 28);
    text(g, line, 480, 512, { size: 15, face: DISPLAY, color: palette.ink, align: 'center', baseline: 'middle' });
  }

  function drawIncident(g, ctx, incident) {
    const station = STATIONS[incident.station];
    const { x, y } = station.bubble;
    const danger = incident.remaining < incident.lifetime * 0.28;
    const pulse = ctx.reducedMotion ? 0 : Math.sin(ctx.time * 12 + incident.id) * 2;
    const bubbleY = y + pulse;
    g.fillStyle = rgba(ctx.palette.ink, 0.94);
    g.fillRect(x - 52, bubbleY - 30, 104, 60);
    g.fillStyle = danger ? ctx.palette.signal : ctx.palette.bone;
    g.fillRect(x - 52, bubbleY - 30, 104, 2);
    g.fillRect(x - 52, bubbleY + 28, 104, 2);
    g.fillRect(x - 52, bubbleY - 30, 2, 60);
    g.fillRect(x + 50, bubbleY - 30, 2, 60);
    g.fillStyle = rgba(ctx.palette.bone, 0.14);
    g.fillRect(x - 23, bubbleY - 24, 46, 34);
    const iconDrawn = drawFrame(g, station.icon, x - 16, bubbleY - 21, 2);
    if (!iconDrawn) {
      g.fillStyle = danger ? ctx.palette.signal : ctx.palette.bone;
      g.fillRect(x - 5, bubbleY - 18, 10, 18);
      g.fillRect(x - 10, bubbleY - 10, 20, 5);
    }
    g.beginPath();
    g.arc(x, bubbleY - 4, 23, 0, Math.PI * 2);
    g.strokeStyle = rgba(ctx.palette.shadow, 0.9);
    g.lineWidth = 2;
    g.stroke();
    drawRing(g, x, bubbleY - 4, 23, incident.remaining / incident.lifetime, danger ? ctx.palette.signal : ctx.palette.bone, 2);
    text(g, station.name, x, bubbleY + 21, {
      size: 11, face: DISPLAY, color: ctx.palette.paper, align: 'center', baseline: 'middle', tracking: 0.4,
    });
    if (incident.assignedVolunteer >= 0) {
      text(g, `V${incident.assignedVolunteer + 1}`, x + 42, bubbleY - 23, {
        size: 9, face: DISPLAY, color: ctx.palette.signal, align: 'center', baseline: 'middle',
      });
    }
  }

  function drawHud(g, ctx) {
    const minutes = Math.floor(clamp(elapsed / DAY, 0, 1) * 720);
    const hour = 9 + Math.floor(minutes / 60);
    const minute = minutes % 60;
    const clock = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    g.fillStyle = rgba(ctx.palette.ink, 0.95);
    g.fillRect(0, 0, 960, 62);
    g.fillStyle = rgba(ctx.palette.bone, 0.24);
    g.fillRect(24, 60, 912, 2);
    text(g, day > 1 ? `DAY ${day}` : 'EVENT DAY', 28, 31, {
      size: 20, face: DISPLAY, color: ctx.palette.bone, baseline: 'middle', tracking: 1.1,
    });
    text(g, clock, 932, 29, {
      size: 20, face: DISPLAY, color: ctx.palette.paper, align: 'right', baseline: 'middle',
    });
    text(g, `SCORE ${score}`, 932, 49, {
      size: 12, face: BODY, color: ctx.palette.bone, align: 'right', baseline: 'middle',
    });

    text(g, 'MOOD', 273, 20, {
      size: 13, face: DISPLAY, color: ctx.palette.paper, align: 'right', baseline: 'middle', tracking: 0.6,
    });
    const x = 286;
    const y = 12;
    const width = 560;
    const height = 14;
    g.fillStyle = rgba(ctx.palette.shadow, 0.96);
    g.fillRect(x, y, width, height);
    g.fillStyle = mood > 35 ? ctx.palette.bone : ctx.palette.signal;
    g.fillRect(x + 2, y + 2, Math.round((width - 4) * mood / 100), height - 4);
    g.fillStyle = rgba(ctx.palette.ink, 0.65);
    for (let i = 1; i < 10; i += 1) g.fillRect(x + (width / 10) * i, y, 2, height);
    text(g, `SPACE FIXES WHAT IS NEAR YOU  ·  V SENDS A VOLUNTEER  ·  ${saves} SAVED`, 286, 47, {
      size: 13, face: BODY, color: ctx.palette.paper, baseline: 'middle',
    });
  }

  function drawPops(g, ctx) {
    for (const pop of statusPops) {
      const alpha = clamp(pop.life / pop.maxLife, 0, 1);
      text(g, pop.label, pop.x, pop.y, {
        size: 14, face: DISPLAY, color: ctx.palette[pop.color], align: 'center', baseline: 'middle', alpha,
      });
    }
  }

  function revealSchedule(ctx) {
    while (revealed < total && elapsed >= milestones[revealed]) {
      ctx.emit('reveal', { index: revealed });
      revealed += 1;
    }
  }

  function requestPointerWalk(pointer, ctx) {
    const clickedVolunteer = volunteers.find((volunteer) =>
      Math.abs(pointer.x - volunteer.x) <= 23 && Math.abs(pointer.y - (volunteer.y - 20)) <= 25,
    );
    if (clickedVolunteer) {
      selectedVolunteer = clickedVolunteer.status === 'idle' ? clickedVolunteer.id : -1;
      return;
    }
    const targetIncident = incidentAt(pointer.x, pointer.y);
    if (targetIncident && selectedVolunteer >= 0) {
      const volunteer = volunteers[selectedVolunteer];
      if (assignVolunteer(volunteer, targetIncident, ctx)) return;
    }
    if (targetIncident) {
      pointerIncidentId = targetIncident.id;
      walkPath = findPath(player, STATIONS[targetIncident.station].stand);
      return;
    }
    pointerIncidentId = -1;
    selectedVolunteer = -1;
    walkPath = findPath(player, { x: pointer.x, y: pointer.y });
  }

  return {
    init(ctx) {
      loadSheets();
      elapsed = 0;
      day = 1;
      mood = 100;
      score = 0;
      saves = 0;
      revealed = 0;
      lastProgress = -1;
      nextSpawnAt = 1.8;
      spawnIndex = 0;
      incidentId = 0;
      networkMomentPlayed = false;
      networkFlash = 0;
      selectedVolunteer = -1;
      delegateRequested = false;
      walkPath = [];
      pointerIncidentId = -1;
      repairId = -1;
      repairProgress = 0;
      crowdCheer = 0;
      crowdSlump = 0;
      finished = false;
      statusPops = [];
      incidents = [];
      stationDarkUntil.fill(0);
      player = { x: 480, y: 478, walking: false, facingLeft: false };
      volunteers = VOLUNTEER_HOME.map((home, id) => ({
        id,
        x: home.x,
        y: home.y,
        home: { ...home },
        status: 'idle',
        incidentId: -1,
        progress: 0,
        path: [],
      }));
      keyHandler = (event) => {
        if (event.code !== 'KeyV' || event.target?.closest?.('input, select, textarea')) return;
        event.preventDefault();
        delegateRequested = true;
      };
      window.addEventListener('keydown', keyHandler);
      ctx.emit('progress', { value: 0 });
    },

    dispose() {
      if (keyHandler) window.removeEventListener('keydown', keyHandler);
      keyHandler = null;
    },

    update(dt, ctx) {
      if (finished) return;
      elapsed += dt;
      networkFlash = Math.max(0, networkFlash - dt);
      crowdCheer = Math.max(0, crowdCheer - dt);
      crowdSlump = Math.max(0, crowdSlump - dt);
      for (const pop of statusPops) {
        pop.life -= dt;
        if (!ctx.reducedMotion) pop.y -= 25 * dt;
      }
      statusPops = statusPops.filter((pop) => pop.life > 0);
      if (day === 1) revealSchedule(ctx);

      if (delegateRequested) {
        delegateRequested = false;
        delegateMostUrgent(ctx);
      }

      if (!networkMomentPlayed && elapsed >= SCRIPTED_TIME) {
        networkMomentPlayed = true;
        const secondary = chooseOpenStation([2, 3, 1, 4, 5]);
        const outage = addIncident(0, INCIDENT_LIFE + 1.8);
        if (secondary !== undefined) addIncident(secondary, INCIDENT_LIFE + 1.8);
        if (outage) outage.urgent = true;
        networkFlash = 1.5;
        if (!ctx.reducedMotion) ctx.shake?.(4, 220);
        ctx.sound?.('fail');
      }

      if (elapsed >= nextSpawnAt && elapsed < DAY - INCIDENT_LIFE) {
        const start = spawnIndex % ordinaryOrder.length;
        let stationIndex;
        for (let offset = 0; offset < ordinaryOrder.length; offset += 1) {
          const candidate = ordinaryOrder[(start + offset) % ordinaryOrder.length];
          if (!incidents.some((incident) => incident.station === candidate)) {
            stationIndex = candidate;
            spawnIndex = (start + offset + 1) % ordinaryOrder.length;
            break;
          }
        }
        if (stationIndex !== undefined && incidents.length < Math.min(5, 2 + day)) {
          addIncident(stationIndex, Math.max(5, INCIDENT_LIFE - (day - 1) * 0.6));
          nextSpawnAt = elapsed + (4.7 + random() * 1.4) * Math.max(0.4, 1.15 - day * 0.15);
        } else {
          nextSpawnAt = elapsed + 0.7;
        }
      }

      const pointer = ctx.input.pointer;
      if (pointer.pressed) requestPointerWalk(pointer, ctx);

      const input = ctx.input;
      const ax = input.axisX();
      const ay = input.axisY();
      player.walking = false;
      if (ax || ay) {
        pointerIncidentId = -1;
        walkPath = [];
        const length = Math.hypot(ax, ay) || 1;
        const dx = (ax / length) * PLAYER_SPEED * dt;
        const dy = (ay / length) * PLAYER_SPEED * dt;
        if (dx) player.facingLeft = dx < 0;
        moveActor(player, dx, dy);
        player.walking = true;
      } else if (walkPath.length) {
        const beforeX = player.x;
        const beforeY = player.y;
        const arrived = followPath(player, walkPath, dt, PLAYER_SPEED);
        player.walking = Math.hypot(player.x - beforeX, player.y - beforeY) > 0;
        if (player.x !== beforeX) player.facingLeft = player.x < beforeX;
        if (arrived) walkPath = [];
      }

      const expired = [];
      for (const incident of incidents) {
        incident.remaining -= dt;
        if (incident.remaining <= 0) expired.push(incident);
      }
      for (const incident of expired) blowUp(incident, ctx);
      if (mood <= 0) {
        finish(ctx, 'end');
        return;
      }

      for (const volunteer of volunteers) {
        if (volunteer.status === 'moving') {
          const incident = currentIncident(volunteer.incidentId);
          if (!incident) {
            returnVolunteer(volunteer);
            continue;
          }
          const arrived = followPath(volunteer, volunteer.path, dt, VOLUNTEER_SPEED);
          if (arrived) {
            volunteer.status = 'fixing';
            volunteer.progress = 0;
          }
        } else if (volunteer.status === 'fixing') {
          const incident = currentIncident(volunteer.incidentId);
          if (!incident) {
            returnVolunteer(volunteer);
            continue;
          }
          volunteer.progress += dt;
          if (volunteer.progress >= VOLUNTEER_FIX_TIME) completeIncident(incident, ctx, 'volunteer');
        } else if (volunteer.status === 'returning') {
          if (followPath(volunteer, volunteer.path, dt, VOLUNTEER_SPEED)) volunteer.status = 'idle';
        }
      }

      let repairTarget = null;
      // One press starts the job; it runs on its own while you stay close.
      const near = nearestIncidentForPlayer();
      if (!pointer.down && (input.pressed('action') || input.held('action'))) {
        if (near) pointerIncidentId = near.id;
        else if (input.pressed('action') && incidents.length) makePop(player.x, player.y - 46, 'GET CLOSER', 'bone', 0.9);
      }
      if (pointerIncidentId >= 0) repairTarget = currentIncident(pointerIncidentId);
      if (
        repairTarget
        && distanceTo(repairTarget) <= REPAIR_RANGE
      ) {
        if (repairId !== repairTarget.id) {
          repairId = repairTarget.id;
          repairProgress = 0;
        }
        repairProgress += dt;
        if (repairProgress >= PLAYER_FIX_TIME) completeIncident(repairTarget, ctx, 'player');
      } else {
        repairId = -1;
        repairProgress = 0;
      }

      if (mood <= 0) {
        finish(ctx, 'end');
        return;
      }
      const progress = clamp(elapsed / DAY, 0, 1);
      if (day === 1 && (progress - lastProgress >= 0.01 || progress >= 1)) {
        ctx.emit('progress', { value: progress });
        lastProgress = progress;
      }
      if (elapsed >= DAY) {
        ctx.sound?.('win');
        nextDay(ctx);
      }
    },

    draw(g, ctx) {
      const { palette } = ctx;
      g.save();
      g.imageSmoothingEnabled = false;
      drawFloor(g, palette);
      drawFurniture(g, palette);
      drawStringLights(g, ctx);
      drawTeams(g, ctx);
      drawRoomLights(g, ctx);

      for (let i = 0; i < STATIONS.length; i += 1) {
        if (stationDarkUntil[i] <= elapsed) continue;
        const object = STATIONS[i].object;
        g.fillStyle = rgba(palette.ink, 0.76);
        g.fillRect(object.x - 8, object.y - 8, object.w + 16, object.h + 16);
        g.fillStyle = rgba(palette.shadow, 0.36);
        g.fillRect(object.x, object.y, object.w, object.h);
      }

      drawVolunteers(g, ctx);
      for (const incident of incidents) drawTarget(g, ctx, incident);
      drawPlayer(g, ctx);
      for (const incident of incidents) drawIncident(g, ctx, incident);
      drawRepair(g, ctx);
      drawPops(g, ctx);
      drawLesson(g, ctx);
      drawHud(g, ctx);

      if (networkFlash > 0 && !ctx.reducedMotion) {
        const strength = clamp(networkFlash / 1.5, 0, 1);
        g.fillStyle = rgba(palette.bone, 0.12 * strength);
        g.fillRect(20, 68, 920, 456);
      }
      g.restore();
    },
  };
}
