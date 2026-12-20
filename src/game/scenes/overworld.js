import { BODY, clamp } from '../draw.js';
import { alpha, mix } from '../palette.js';

/**
 * THE FLOOR -- a small top-down room inside the title screen's lit window.
 *
 * The room is authored at 320x180, then enlarged three times with smoothing
 * disabled. Doors, the desk, pinboard and stairs are approached in-world;
 * action opens a typed dialogue instead of navigating on contact.
 */

const VIEW_W = 320;
const VIEW_H = 180;
const TILE = 16;
const PIXEL_SCALE = 3;
const ROOM_W = 480;
const ROOM_H = 288;
const WALK_SPEED = 76;
const PLAYER_R = 6;
const INTERACT_RANGE = TILE;
const DOOR_XS = [48, 144, 240, 336, 432];
const DOOR_Y = 60;
const PLAYER_SPRITES = {
  down: [
    ['..bbbb..', '.bppppb.', '.bppppb.', '..ssss..', '.ssssss.', '.s.s..s.', '.s......', '.ss..ss.'],
    ['..bbbb..', '.bppppb.', '.bppppb.', '..ssss..', '.ssssss.', '.s.s..s.', '..s..s..', '.ss..ss.'],
    ['..bbbb..', '.bppppb.', '.bppppb.', '..ssss..', '.ssssss.', '.s.s..s.', '......s.', '.ss..ss.'],
    ['..bbbb..', '.bppppb.', '.bppppb.', '..ssss..', '.ssssss.', '.s.s..s.', '..s..s..', '.ss..ss.'],
  ],
  up: [
    ['..bbbb..', '.ssssss.', '.ssssss.', '..ssss..', '.ssssss.', '.s.s..s.', '.s......', '.ss..ss.'],
    ['..bbbb..', '.ssssss.', '.ssssss.', '..ssss..', '.ssssss.', '.s.s..s.', '..s..s..', '.ss..ss.'],
    ['..bbbb..', '.ssssss.', '.ssssss.', '..ssss..', '.ssssss.', '.s.s..s.', '......s.', '.ss..ss.'],
    ['..bbbb..', '.ssssss.', '.ssssss.', '..ssss..', '.ssssss.', '.s.s..s.', '..s..s..', '.ss..ss.'],
  ],
  left: [
    ['..bbbb..', '.bppps..', '.bppss..', '..ssss..', '.ssssss.', '.s.s..s.', '.s......', '.ss..ss.'],
    ['..bbbb..', '.bppps..', '.bppss..', '..ssss..', '.ssssss.', '.s.s..s.', '..s..s..', '.ss..ss.'],
    ['..bbbb..', '.bppps..', '.bppss..', '..ssss..', '.ssssss.', '.s.s..s.', '......s.', '.ss..ss.'],
    ['..bbbb..', '.bppps..', '.bppss..', '..ssss..', '.ssssss.', '.s.s..s.', '..s..s..', '.ss..ss.'],
  ],
  right: [
    ['..bbbb..', '.sppppb.', '.sspppb.', '..ssss..', '.ssssss.', '.s.s..s.', '.s......', '.ss..ss.'],
    ['..bbbb..', '.sppppb.', '.sspppb.', '..ssss..', '.ssssss.', '.s.s..s.', '..s..s..', '.ss..ss.'],
    ['..bbbb..', '.sppppb.', '.sspppb.', '..ssss..', '.ssssss.', '.s.s..s.', '......s.', '.ss..ss.'],
    ['..bbbb..', '.sppppb.', '.sspppb.', '..ssss..', '.ssssss.', '.s.s..s.', '..s..s..', '.ss..ss.'],
  ],
};

const COLOR_KEYS = {
  b: 'bone',
  p: 'paper',
  s: 'shadow',
};

const COLLIDERS = [
  { x: 168, y: 116, w: 44, h: 18 },
  { x: 308, y: 202, w: 40, h: 20 },
];

const OBJECTS = {
  desk: {
    x: 100, y: 232, bounds: { x: 76, y: 204, w: 48, h: 32 },
    stand: { x: 100, y: 242 }, pitch: 165,
  },
  pinboard: {
    x: 270, y: 160, bounds: { x: 242, y: 148, w: 56, h: 24 },
    stand: { x: 270, y: 178 }, pitch: 235,
  },
  stairs: {
    x: 420, y: 230, bounds: { x: 398, y: 210, w: 44, h: 38 },
    stand: { x: 420, y: 254 }, pitch: 125,
  },
};

const CABINET = {
  x: 36, y: 140, bounds: { x: 16, y: 126, w: 40, h: 28 },
  stand: { x: 66, y: 140 }, pitch: 190,
};

export function createOverworld(config) {
  const {
    doors = [],
    startNear = null,
    justUnlocked = [],
    caseFiles = [],
    onPrompt = () => {},
  } = config;
  const unlockIds = new Set(justUnlocked);
  const caseFile = caseFiles[0];
  const spots = [
    ...Object.entries(OBJECTS).map(([kind, value]) => ({ kind, ...value })),
    ...(caseFile ? [{ kind: 'cabinet', caseFile, ...CABINET }] : []),
    ...doors.map((door, index) => ({
      kind: 'door',
      door,
      index,
      x: DOOR_XS[index] ?? clamp(48 + index * 80, 32, ROOM_W - 32),
      y: DOOR_Y,
      bounds: {
        x: (DOOR_XS[index] ?? clamp(48 + index * 80, 32, ROOM_W - 32)) - 14,
        y: DOOR_Y - 14,
        w: 28,
        h: 30,
      },
      stand: { x: DOOR_XS[index] ?? clamp(48 + index * 80, 32, ROOM_W - 32), y: 82 },
      pitch: 205 + index * 32,
    })),
  ];
  const targetDoor = spots.find((spot) => spot.kind === 'door' && spot.door.episodeId === startNear);
  const player = {
    x: targetDoor ? targetDoor.stand.x : 180,
    y: targetDoor ? targetDoor.stand.y : 248,
    facing: targetDoor ? 'up' : 'down',
    walkDistance: 0,
    walking: false,
  };
  const camera = { x: player.x, y: player.y };
  const unlocks = new Map();
  let roomCanvas;
  let roomCtx;
  let mapCanvas;
  let mapCtx;
  let focused = null;
  let promptKey = '';
  let path = [];
  let autoInteract = null;
  let dialogue = null;
  let xPressed = false;
  let disposed = false;

  const onKeyDown = (event) => {
    if (event.code !== 'KeyX' || isControlTarget(event.target)) return;
    xPressed = true;
  };

  function spotKey(spot) {
    return spot ? `${spot.kind}:${spot.door?.episodeId ?? spot.kind}` : '';
  }

  function payloadFor(spot) {
    if (!spot) return null;
    if (spot.kind === 'stairs') return { kind: 'stairs', title: 'The stairs', hint: 'Episode Explorer: every episode, unlocked' };
    if (spot.kind === 'desk') return { kind: 'desk', title: 'The desk' };
    if (spot.kind === 'pinboard') return { kind: 'pinboard', title: 'The pinboard', hint: 'Identity systems and editorial design' };
    if (spot.kind === 'cabinet') return { kind: 'cabinet', id: spot.caseFile.id, title: spot.caseFile.title };
    return {
      kind: 'door',
      episodeId: spot.door.episodeId,
      number: spot.door.number,
      title: spot.door.title,
      unlocked: spot.door.unlocked,
      cleared: spot.door.cleared,
      blockedBy: spot.door.blockedBy,
    };
  }

  function setFocus(next, ctx) {
    const key = spotKey(next);
    if (key === promptKey) {
      focused = next;
      return;
    }
    focused = next;
    promptKey = key;
    onPrompt(payloadFor(next));
    if (next) ctx.sound('navigate');
  }

  function openDialogue(spot, ctx) {
    const lines = dialogueLines(spot);
    dialogue = {
      spot,
      lines,
      lineIndex: 0,
      shown: ctx.reducedMotion ? lines[0].length : 0,
      blipStep: 0,
      choice: 0,
      hasChoice: spot.kind !== 'door' || spot.door.unlocked,
    };
    path = [];
    autoInteract = null;
    if (spot.kind === 'door' && !spot.door.unlocked) {
      ctx.sound('toast');
      ctx.emit('locked', { episodeId: spot.door.episodeId });
      dialogue.lockedEmitted = true;
    } else {
      ctx.sound('select');
    }
  }

  function closeDialogue() {
    dialogue = null;
  }

  function chooseDialogue(ctx) {
    if (!dialogue) return;
    const { spot, choice } = dialogue;
    closeDialogue();
    ctx.sound('select');
    if (choice !== 0) return;
    if (spot.kind === 'desk') ctx.emit('desk', {});
    else if (spot.kind === 'pinboard') ctx.emit('design', {});
    else if (spot.kind === 'cabinet') ctx.emit('casefile', { id: spot.caseFile.id });
    else if (spot.kind === 'stairs') ctx.emit('stairs', {});
    else if (spot.kind === 'door' && spot.door.unlocked) {
      ctx.emit('enter', { episodeId: spot.door.episodeId });
    }
  }

  function advanceDialogue(ctx) {
    if (!dialogue) return;
    const line = dialogue.lines[dialogue.lineIndex];
    if (dialogue.shown < line.length) {
      dialogue.shown = line.length;
      ctx.sound('select');
      return;
    }
    if (dialogue.lineIndex < dialogue.lines.length - 1) {
      dialogue.lineIndex += 1;
      dialogue.shown = ctx.reducedMotion ? dialogue.lines[dialogue.lineIndex].length : 0;
      dialogue.blipStep = 0;
      return;
    }
    if (dialogue.hasChoice) chooseDialogue(ctx);
    else closeDialogue();
  }

  function updateDialogue(dt, ctx) {
    if (!dialogue) return;
    const line = dialogue.lines[dialogue.lineIndex];
    if (ctx.reducedMotion) {
      dialogue.shown = line.length;
    } else if (dialogue.shown < line.length) {
      dialogue.shown = Math.min(line.length, dialogue.shown + dt * 35);
      const after = Math.floor(dialogue.shown);
      const blips = Math.floor(after / 2);
      while (dialogue.blipStep < blips) {
        dialogue.blipStep += 1;
        ctx.sound('talk', dialogue.spot.pitch);
      }
    }

    if (inputPressed(ctx, 'left') && dialogue.hasChoice && dialogue.shown >= line.length) {
      dialogue.choice = 0;
      ctx.sound('navigate');
    }
    if (inputPressed(ctx, 'right') && dialogue.hasChoice && dialogue.shown >= line.length) {
      dialogue.choice = 1;
      ctx.sound('navigate');
    }

    const pointer = ctx.input.pointer;
    if (pointer.pressed) {
      if (dialogue.hasChoice && dialogue.shown >= line.length && pointer.y / 3 >= VIEW_H - 24) {
        dialogue.choice = pointer.x / 3 < VIEW_W / 2 ? 0 : 1;
        chooseDialogue(ctx);
      } else {
        advanceDialogue(ctx);
      }
      return;
    }
    if (xPressed) {
      if (dialogue.hasChoice) {
        dialogue.lineIndex = dialogue.lines.length - 1;
        dialogue.shown = dialogue.lines[dialogue.lineIndex].length;
      } else {
        closeDialogue();
      }
      xPressed = false;
      return;
    }
    if (inputPressed(ctx, 'action')) advanceDialogue(ctx);
  }

  function nearestSpot() {
    let best = null;
    let bestDistance = INTERACT_RANGE;
    for (const spot of spots) {
      const bounds = spot.bounds;
      const closestX = clamp(player.x, bounds.x, bounds.x + bounds.w);
      const closestY = clamp(player.y, bounds.y, bounds.y + bounds.h);
      const dx = closestX - player.x;
      const dy = closestY - player.y;
      const distance = Math.hypot(dx, dy);
      const overlaps = player.x >= bounds.x && player.x <= bounds.x + bounds.w
        && player.y >= bounds.y && player.y <= bounds.y + bounds.h;
      const ambiguous = overlaps || Math.abs(Math.abs(dx) - Math.abs(dy)) <= PLAYER_R;
      const facingToward = Math.abs(dx) > Math.abs(dy)
        ? player.facing === (dx < 0 ? 'left' : 'right')
        : player.facing === (dy < 0 ? 'up' : 'down');
      if (distance <= bestDistance && (facingToward || ambiguous)) {
        bestDistance = distance;
        best = spot;
      }
    }
    return best;
  }

  function movePlayer(dx, dy) {
    const distance = Math.hypot(dx, dy);
    if (!distance) return 0;
    if (Math.abs(dx) > Math.abs(dy)) player.facing = dx < 0 ? 'left' : 'right';
    else player.facing = dy < 0 ? 'up' : 'down';
    const steps = Math.max(1, Math.ceil(distance / 2));
    const sx = dx / steps;
    const sy = dy / steps;
    let movedX = 0;
    let movedY = 0;
    for (let i = 0; i < steps; i += 1) {
      if (!blocked(player.x + sx, player.y, spots)) {
        player.x += sx;
        movedX += sx;
      }
      if (!blocked(player.x, player.y + sy, spots)) {
        player.y += sy;
        movedY += sy;
      }
    }
    const travelled = Math.hypot(movedX, movedY);
    player.walkDistance += travelled;
    player.walking = travelled > 0;
    return travelled;
  }

  function setPathTo(target) {
    const start = nearestWalkable(player.x, player.y, spots);
    const goal = nearestWalkable(target.x, target.y, spots);
    path = findPath(start, goal, spots);
  }

  function pointerWorldPoint(pointer) {
    return { x: pointer.x / 3 + camera.x - VIEW_W / 2, y: pointer.y / 3 + camera.y - VIEW_H / 2 };
  }

  function handlePointer(pointer, ctx) {
    const point = pointerWorldPoint(pointer);
    const hit = spots
      .map((spot) => ({ spot, distance: Math.hypot(point.x - spot.x, point.y - spot.y) }))
      .filter((entry) => entry.distance < 25)
      .sort((a, b) => a.distance - b.distance)[0];
    if (hit) {
      if (Math.hypot(hit.spot.stand.x - player.x, hit.spot.stand.y - player.y) <= INTERACT_RANGE) {
        openDialogue(hit.spot, ctx);
      } else {
        autoInteract = hit.spot;
        setPathTo(hit.spot.stand);
      }
      return;
    }
    autoInteract = null;
    setPathTo(point);
  }

  return {
    init(ctx) {
      disposed = false;
      roomCanvas = document.createElement('canvas');
      roomCanvas.width = VIEW_W;
      roomCanvas.height = VIEW_H;
      roomCtx = roomCanvas.getContext('2d');
      if (!roomCtx) throw new Error('The overworld could not create its pixel canvas.');
      mapCanvas = document.createElement('canvas');
      mapCanvas.width = ROOM_W;
      mapCanvas.height = ROOM_H;
      mapCtx = mapCanvas.getContext('2d');
      if (!mapCtx) throw new Error('The overworld could not create its room map.');
      mapCtx.imageSmoothingEnabled = false;
      drawStaticRoom(mapCtx, ctx);
      window.addEventListener('keydown', onKeyDown);
      for (const spot of spots) {
        if (spot.kind === 'door' && spot.door.unlocked && unlockIds.has(spot.door.episodeId)) {
          unlocks.set(spot.door.episodeId, { spot, time: -0.5, started: false, done: false });
        }
      }
      onPrompt(null);
      setFocus(nearestSpot(), ctx);
    },

    update(dt, ctx) {
      player.walking = false;
      xPressed = xPressed && !disposed;
      for (const anim of unlocks.values()) {
        if (anim.done) continue;
        anim.time += dt;
        if (!anim.started && anim.time >= 0) {
          anim.started = true;
          ctx.sound('unlock');
          if (ctx.reducedMotion) {
            anim.done = true;
            continue;
          }
          ctx.shake?.(2, 220);
          ctx.burst?.({
            x: (anim.spot.x - camera.x + VIEW_W / 2) * 3,
            y: (DOOR_Y - camera.y + VIEW_H / 2) * 3,
            count: 10,
            color: 'bone',
            speed: 110,
            life: 0.45,
            gravity: 260,
            size: 2,
          });
        }
        if (anim.time >= 1.4) anim.done = true;
      }

      if (dialogue) {
        updateDialogue(dt, ctx);
        xPressed = false;
        return;
      }

      const { input } = ctx;
      const pointerActivated = input.pointer.pressed;
      if (input.pointer.pressed) {
        handlePointer(input.pointer, ctx);
      } else {
        let ax = input.axisX();
        let ay = input.axisY();
        const magnitude = Math.hypot(ax, ay);
        if (magnitude) {
          path = [];
          autoInteract = null;
          ax /= magnitude;
          ay /= magnitude;
          movePlayer(ax * WALK_SPEED * dt, ay * WALK_SPEED * dt);
        } else if (path.length) {
          const next = path[0];
          const dx = next.x - player.x;
          const dy = next.y - player.y;
          const distance = Math.hypot(dx, dy);
          if (distance <= WALK_SPEED * dt) {
            movePlayer(dx, dy);
            path.shift();
          } else {
            movePlayer((dx / distance) * WALK_SPEED * dt, (dy / distance) * WALK_SPEED * dt);
          }
          if (!path.length && autoInteract) {
            const target = autoInteract;
            autoInteract = null;
            openDialogue(target, ctx);
          }
        }
      }

      const next = nearestSpot();
      setFocus(next, ctx);
      if (!pointerActivated && input.pressed('action') && focused) openDialogue(focused, ctx);
      xPressed = false;
    },

    draw(g, ctx) {
      const { palette } = ctx;
      camera.x += (player.x - camera.x) * (ctx.reducedMotion ? 1 : 0.14);
      camera.y += (player.y - camera.y) * (ctx.reducedMotion ? 1 : 0.14);
      camera.x = clamp(camera.x, VIEW_W / 2, ROOM_W - VIEW_W / 2);
      camera.y = clamp(camera.y, VIEW_H / 2, ROOM_H - VIEW_H / 2);

      roomCtx.clearRect(0, 0, VIEW_W, VIEW_H);
      roomCtx.save();
      roomCtx.translate(VIEW_W / 2 - camera.x, VIEW_H / 2 - camera.y);
      roomCtx.drawImage(mapCanvas, 0, 0);
      drawRoomObjects(roomCtx, ctx, spots, focused, unlocks, ctx.time);
      drawPlayer(roomCtx, player, palette);
      if (focused && !dialogue) drawPrompt(roomCtx, focused, ctx.time, palette, ctx.reducedMotion);
      roomCtx.restore();
      if (dialogue) drawDialogueFrame(roomCtx, palette);

      g.save();
      g.imageSmoothingEnabled = false;
      g.drawImage(roomCanvas, 0, 0, ctx.W, ctx.H);
      g.restore();
      if (dialogue) drawDialogueText(g, dialogue, palette);
    },

    dispose() {
      disposed = true;
      window.removeEventListener('keydown', onKeyDown);
      onPrompt(null);
      dialogue = null;
      path = [];
      autoInteract = null;
    },
  };
}

function dialogueLines(spot) {
  if (spot.kind === 'desk') return ['The desk. The whole resume, on one page.', 'Read it?'];
  if (spot.kind === 'pinboard') return ['Pinned up: the design work.', 'Look closer?'];
  if (spot.kind === 'cabinet') return ['A filing cabinet. One drawer is labelled POKAYOKE.', 'Open the case file?'];
  if (spot.kind === 'stairs') return ['STAIRS. Episode Explorer, every episode.', 'Every episode, no doors.', 'Go down?'];
  if (!spot.door.unlocked) {
    const next = spot.door.number - 1;
    if (next < 1) return [`Door ${spot.door.number}. ${spot.door.title}.`, "It's locked. Take the stairs: every episode is readable there."];
    return [
      `Door ${spot.door.number}. ${spot.door.title}.`,
      `It's locked. Clear door ${next} first, or take the stairs: every episode is readable there.`,
    ];
  }
  return [`Door ${spot.door.number}. ${spot.door.title}.`, 'Enter?'];
}

function inputPressed(ctx, action) {
  return ctx.input.pressed(action);
}

function isControlTarget(target) {
  return Boolean(target && typeof target.closest === 'function' && target.closest('button, a, input, select, textarea'));
}

function blocked(x, y, spots = []) {
  if (x - PLAYER_R < 10 || x + PLAYER_R > ROOM_W - 10 || y - PLAYER_R < 74 || y + PLAYER_R > ROOM_H - 10) return true;
  const objectBoxes = [...Object.values(OBJECTS).map((object) => object.bounds),
    ...spots.filter((spot) => spot.kind === 'cabinet').map((spot) => spot.bounds),
    ...spots.filter((spot) => spot.kind === 'door').map((spot) => spot.bounds)];
  return COLLIDERS.some((box) =>
    x + PLAYER_R > box.x && x - PLAYER_R < box.x + box.w
    && y + PLAYER_R > box.y && y - PLAYER_R < box.y + box.h,
  ) || objectBoxes.some((box) =>
    x + PLAYER_R > box.x && x - PLAYER_R < box.x + box.w
    && y + PLAYER_R > box.y && y - PLAYER_R < box.y + box.h,
  );
}

function nearestWalkable(x, y, spots = []) {
  const col = clamp(Math.floor(x / TILE), 0, ROOM_W / TILE - 1);
  const row = clamp(Math.floor(y / TILE), 0, ROOM_H / TILE - 1);
  for (let radius = 0; radius < 10; radius += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue;
        const cx = (col + dx) * TILE + TILE / 2;
        const cy = (row + dy) * TILE + TILE / 2;
        if (cx >= 10 && cx <= ROOM_W - 10 && cy >= 74 && cy <= ROOM_H - 10 && !blocked(cx, cy, spots)) {
          return { col: col + dx, row: row + dy };
        }
      }
    }
  }
  return { col, row };
}

function findPath(start, goal, spots = []) {
  if (!start || !goal) return [];
  const key = (node) => `${node.col},${node.row}`;
  const queue = [start];
  const previous = new Map([[key(start), null]]);
  const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (queue.length) {
    const current = queue.shift();
    if (current.col === goal.col && current.row === goal.row) break;
    for (const [dc, dr] of directions) {
      const next = { col: current.col + dc, row: current.row + dr };
      const nx = next.col * TILE + TILE / 2;
      const ny = next.row * TILE + TILE / 2;
      const nextKey = key(next);
      if (previous.has(nextKey) || blocked(nx, ny, spots)) continue;
      previous.set(nextKey, key(current));
      queue.push(next);
    }
  }
  if (!previous.has(key(goal))) return [];
  const route = [];
  let cursor = key(goal);
  while (cursor && cursor !== key(start)) {
    const [col, row] = cursor.split(',').map(Number);
    route.push({ x: col * TILE + TILE / 2, y: row * TILE + TILE / 2 });
    cursor = previous.get(cursor);
  }
  return route.reverse();
}

function drawStaticRoom(g, ctx) {
  const { palette } = ctx;
  g.fillStyle = palette.ink;
  g.fillRect(0, 0, ROOM_W, ROOM_H);
  g.fillStyle = mix(palette.ink, palette.shadow, 0.1);
  g.fillRect(8, 76, ROOM_W - 16, ROOM_H - 84);
  for (let y = 80; y < ROOM_H - 8; y += TILE) {
    for (let x = 8; x < ROOM_W - 8; x += TILE) {
      if ((x / TILE + y / TILE) % 3 === 0) {
        g.fillStyle = mix(palette.ink, palette.shadow, 0.035);
        g.fillRect(x, y, TILE, TILE);
      }
      g.fillStyle = alpha(palette.bone, 0.025);
      g.fillRect(x + 3, y + TILE - 1, TILE - 6, 1);
    }
  }
  drawLampPool(g, palette);

  // The north wall frames the same night city as the title screen.
  g.fillStyle = palette.shadow;
  g.fillRect(0, 0, ROOM_W, 76);
  g.fillStyle = mix(palette.ink, palette.dusk, 0.42);
  g.fillRect(10, 8, ROOM_W - 20, 46);
  g.fillStyle = mix(palette.ink, palette.dusk, 0.24);
  g.fillRect(10, 8, ROOM_W - 20, 12);
  for (let i = 0; i < 12; i += 1) {
    const x = 17 + i * 37;
    const width = 17 + (i % 3) * 4;
    const height = 13 + ((i * 11) % 25);
    const top = 51 - height;
    g.fillStyle = i % 2 ? palette.ink : mix(palette.ink, palette.dusk, 0.32);
    g.fillRect(x, top, width, height);
    if (i % 2 === 0) {
      g.fillRect(x + 3, top - 3, 2, 3);
      g.fillRect(x + width - 4, top - 5, 2, 5);
    }
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 2; col += 1) {
        if ((i * 3 + row * 2 + col) % 7 === 0 && top + 5 + row * 6 < 52) {
          g.fillStyle = alpha(palette.bone, 0.65);
          g.fillRect(x + 4 + col * 7, top + 4 + row * 6, 2, 2);
        }
      }
    }
  }
  g.strokeStyle = palette.ink;
  g.lineWidth = 2;
  g.strokeRect(10, 8, ROOM_W - 20, 46);
  for (let i = 0; i <= 10; i += 1) {
    const x = 10 + i * ((ROOM_W - 20) / 10);
    g.fillStyle = palette.shadow;
    g.fillRect(x, 7, 2, 48);
  }

  // A restrained rug grounds the desk area without competing with it.
  g.fillStyle = mix(palette.ink, palette.dusk, 0.28);
  g.fillRect(164, 170, 142, 58);
  g.fillStyle = alpha(palette.bone, 0.08);
  g.fillRect(170, 176, 130, 46);
  g.fillStyle = alpha(palette.bone, 0.12);
  g.fillRect(180, 184, 110, 1);
  g.fillRect(180, 213, 110, 1);

  // Wall trim and baseboard.
  g.fillStyle = palette.shadow;
  g.fillRect(0, ROOM_H - 8, ROOM_W, 8);
  g.fillRect(0, 56, 8, ROOM_H - 64);
  g.fillRect(ROOM_W - 8, 56, 8, ROOM_H - 64);
  g.fillStyle = alpha(palette.bone, 0.14);
  g.fillRect(8, 76, ROOM_W - 16, 2);
  g.fillRect(8, ROOM_H - 10, ROOM_W - 16, 1);
}

function drawLampPool(g, palette) {
  const matrix = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];
  const centerX = 105;
  const centerY = 250;
  const radiusX = 54;
  const radiusY = 38;
  for (let y = centerY - radiusY; y <= centerY + radiusY; y += 2) {
    for (let x = centerX - radiusX; x <= centerX + radiusX; x += 2) {
      const distance = ((x - centerX) / radiusX) ** 2 + ((y - centerY) / radiusY) ** 2;
      if (distance > 1) continue;
      const threshold = matrix[(y / 2) % 4][(x / 2) % 4] / 16;
      const density = (1 - distance) * 0.36;
      if (threshold < density) {
        g.fillStyle = alpha(palette.bone, 0.12 + density * 0.18);
        g.fillRect(x, y, 2, 2);
      }
    }
  }
}

function drawRoomObjects(g, ctx, spots, focused, unlocks, time) {
  const { palette } = ctx;
  for (const spot of spots) {
    if (spot.kind === 'door') drawDoor(g, spot, unlocks.get(spot.door.episodeId), palette);
  }
  drawDesk(g, OBJECTS.desk, palette, focused?.kind === 'desk', time, ctx.reducedMotion);
  drawPinboard(g, OBJECTS.pinboard, palette, focused?.kind === 'pinboard');
  const cabinet = spots.find((spot) => spot.kind === 'cabinet');
  if (cabinet) drawCabinet(g, cabinet, palette, focused?.kind === 'cabinet');
  drawStairs(g, OBJECTS.stairs, palette, focused?.kind === 'stairs');
}

function drawDoor(g, spot, animation, palette) {
  const x = Math.round(spot.x - 12);
  const y = DOOR_Y - 12;
  const started = animation?.started ?? false;
  const unlocked = spot.door.unlocked && (!animation || started);
  const transom = unlocked ? (animation ? clamp(animation.time / 0.8, 0, 1) : 1) : 0;
  g.fillStyle = palette.ink;
  g.fillRect(x - 2, y - 2, 28, 30);
  g.fillStyle = palette.dusk;
  g.fillRect(x, y, 24, 28);
  g.fillStyle = palette.shadow;
  g.fillRect(x + 3, y + 4, 18, 24);
  g.fillStyle = transom > 0 ? alpha(palette.bone, 0.2 + transom * 0.7) : palette.ink;
  g.fillRect(x + 5, y + 2, 14, 3);
  g.fillStyle = palette.ink;
  g.fillRect(x + 7, y + 9, 10, 19);
  g.fillStyle = mix(palette.ink, palette.shadow, 0.8);
  g.fillRect(x + 9, y + 11, 6, 17);
  if (!unlocked) {
    g.fillStyle = palette.shadow;
    g.fillRect(x + 1, y + 16, 22, 3);
    g.fillRect(x + 3, y + 20, 2, 2);
    g.fillRect(x + 19, y + 20, 2, 2);
  } else if (spot.door.cleared) {
    g.fillStyle = palette.signal;
    g.fillRect(x + 19, y + 23, 2, 2);
  }
  if (animation?.started && !animation.done && spot.door.unlocked) {
    const fall = Math.max(0, (animation.time * 24) | 0);
    g.fillStyle = palette.shadow;
    g.fillRect(x - 1, y + 16 + fall, 12, 3);
    g.fillRect(x + 13, y + 16 + fall, 12, 3);
  }
  g.fillStyle = palette.ink;
  g.fillRect(x + 7, y - 9, 10, 7);
  g.fillStyle = palette.dusk;
  g.fillRect(x + 8, y - 8, 8, 5);
  g.fillStyle = palette.bone;
  g.font = `5px ${BODY}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(spot.door.number), spot.x, y - 6);
  g.textAlign = 'left';
}

function drawDesk(g, spot, palette, focused, time, reducedMotion) {
  const x = spot.x - 24;
  const y = 207;
  const flicker = reducedMotion ? 0.02 : (Math.sin(time * 2) + 1) * 0.02;
  g.fillStyle = palette.ink;
  g.fillRect(x - 1, y - 1, 50, 8);
  g.fillStyle = focused ? palette.paper : palette.shadow;
  g.fillRect(x, y, 48, 4);
  g.fillStyle = palette.dusk;
  g.fillRect(x + 1, y + 4, 46, 4);
  g.fillStyle = palette.shadow;
  g.fillRect(x + 4, y + 8, 4, 21);
  g.fillRect(x + 40, y + 8, 4, 21);
  g.fillStyle = palette.ink;
  g.fillRect(x + 2, y + 28, 8, 2);
  g.fillRect(x + 38, y + 28, 8, 2);

  // Papers sit flat on the top, with a single ruled line each.
  g.fillStyle = palette.bone;
  g.fillRect(x + 6, y - 4, 15, 3);
  g.fillRect(x + 23, y - 3, 13, 2);
  g.fillStyle = alpha(palette.dusk, 0.65);
  g.fillRect(x + 8, y - 3, 9, 1);
  g.fillRect(x + 25, y - 2, 8, 1);

  // A shaded lamp with a small, steady pool beneath it.
  g.fillStyle = palette.shadow;
  g.fillRect(x + 35, y - 12, 2, 9);
  g.fillRect(x + 30, y - 13, 12, 3);
  g.fillRect(x + 32, y - 10, 8, 2);
  g.fillStyle = focused ? palette.signal : palette.paper;
  g.fillRect(x + 35, y - 14, 2, 2);
  g.fillStyle = alpha(palette.bone, 0.6 + (focused ? 0.2 : 0) + flicker);
  g.fillRect(x + 36, y - 12, 1, 1);
}

function drawPinboard(g, spot, palette, focused) {
  g.fillStyle = palette.ink;
  g.fillRect(spot.x - 28, spot.y - 7, 56, 20);
  g.fillStyle = palette.shadow;
  g.fillRect(spot.x - 26, spot.y - 5, 52, 16);
  const papers = [
    { x: -20, y: -2, w: 12, h: 9, color: palette.bone },
    { x: -5, y: -3, w: 13, h: 10, color: palette.paper },
    { x: 11, y: -1, w: 11, h: 8, color: palette.dusk },
  ];
  for (const paper of papers) {
    g.fillStyle = paper.color;
    g.fillRect(spot.x + paper.x, spot.y + paper.y, paper.w, paper.h);
    g.fillStyle = palette.ink;
    g.fillRect(spot.x + paper.x + 2, spot.y + paper.y + 3, paper.w - 4, 1);
  }
  if (focused) {
    g.fillStyle = palette.signal;
    g.fillRect(spot.x + 19, spot.y - 2, 3, 2);
  }
}

function drawCabinet(g, spot, palette, focused) {
  const x = spot.x - 20;
  const y = spot.y - 14;
  g.fillStyle = palette.ink;
  g.fillRect(x - 1, y - 1, 42, 30);
  g.fillStyle = focused ? palette.paper : palette.dusk;
  g.fillRect(x, y, 40, 28);
  g.fillStyle = palette.shadow;
  g.fillRect(x + 3, y + 3, 34, 21);
  for (let drawer = 0; drawer < 3; drawer += 1) {
    const drawerY = y + 4 + drawer * 7;
    g.fillStyle = palette.dusk;
    g.fillRect(x + 5, drawerY, 30, 5);
    g.fillStyle = palette.bone;
    g.fillRect(x + 8, drawerY + 1, 15, 1);
    g.fillStyle = palette.shadow;
    g.fillRect(x + 27, drawerY + 1, 4, 2);
  }
  g.fillStyle = palette.ink;
  g.fillRect(x + 5, y + 25, 30, 2);
  g.fillStyle = palette.bone;
  g.font = `4px ${BODY}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(spot.caseFile.title.slice(0, 12), spot.x, y - 4);
  g.textAlign = 'left';
}

function drawStairs(g, spot, palette, focused) {
  const x = spot.x - 20;
  const y = spot.y - 18;
  g.fillStyle = palette.ink;
  g.fillRect(x - 2, y - 2, 44, 40);
  g.fillStyle = mix(palette.ink, palette.dusk, 0.36);
  g.fillRect(x, y, 40, 36);
  g.fillStyle = palette.ink;
  g.fillRect(x + 4, y + 4, 32, 29);
  for (let i = 0; i < 5; i += 1) {
    g.fillStyle = mix(palette.ink, palette.shadow, 0.28 + i * 0.08);
    g.fillRect(x + 4 + i * 2, y + 5 + i * 5, 32 - i * 4, 3);
    g.fillStyle = alpha(palette.bone, 0.13);
    g.fillRect(x + 4 + i * 2, y + 7 + i * 5, 32 - i * 4, 1);
  }
  g.fillStyle = focused ? palette.bone : palette.shadow;
  g.fillRect(x - 1, y - 1, 42, 2);
  g.fillRect(x - 1, y + 35, 42, 2);
}

function drawPlayer(g, player, palette) {
  const frames = PLAYER_SPRITES[player.facing] ?? PLAYER_SPRITES.down;
  const frame = player.walking ? Math.floor(player.walkDistance / 8) % 4 : 0;
  const sprite = frames[frame];
  const x = Math.round(player.x - 8);
  const y = Math.round(player.y - 12);
  for (let row = 0; row < sprite.length; row += 1) {
    for (let col = 0; col < sprite[row].length; col += 1) {
      const key = sprite[row][col];
      if (key === '.') continue;
      g.fillStyle = palette[COLOR_KEYS[key]] ?? palette.ink;
      g.fillRect(x + col * 2, y + row * 3, 2, 3);
    }
  }
}

function drawPrompt(g, spot, time, palette, reducedMotion) {
  const bob = reducedMotion ? 0 : Math.sin(time * 5) * 2;
  g.fillStyle = palette.bone;
  g.font = `bold 9px ${BODY}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('!', spot.x, spot.y - 22 + bob);
  g.textAlign = 'left';
}

function drawDialogueFrame(g, palette) {
  const y = VIEW_H - 54;
  g.fillStyle = palette.ink;
  g.fillRect(6, y, VIEW_W - 12, 48);
  g.strokeStyle = palette.bone;
  g.lineWidth = 2;
  g.strokeRect(7, y + 1, VIEW_W - 14, 46);
}

function drawDialogueText(g, dialogue, palette) {
  const y = (VIEW_H - 54 + 7) * PIXEL_SCALE;
  const x = 15 * PIXEL_SCALE;
  const line = dialogue.lines[dialogue.lineIndex];
  const visible = line.slice(0, Math.floor(dialogue.shown));
  g.font = `19px ${BODY}`;
  g.fillStyle = palette.bone;
  g.textBaseline = 'top';
  const wrapped = wrapText(g, visible, 290 * PIXEL_SCALE);
  wrapped.slice(0, 3).forEach((part, index) => g.fillText(part, x, y + index * 25));

  const complete = dialogue.shown >= line.length;
  if (complete && dialogue.hasChoice && dialogue.lineIndex === dialogue.lines.length - 1) {
    g.font = `bold 19px ${BODY}`;
    g.textBaseline = 'middle';
    g.fillStyle = dialogue.choice === 0 ? palette.bone : alpha(palette.bone, 0.58);
    g.fillText(`${dialogue.choice === 0 ? '>' : ' '} Open it`, 16 * PIXEL_SCALE, 162 * PIXEL_SCALE);
    g.fillStyle = dialogue.choice === 1 ? palette.bone : alpha(palette.bone, 0.58);
    g.fillText(`${dialogue.choice === 1 ? '>' : ' '} Leave it`, 130 * PIXEL_SCALE, 162 * PIXEL_SCALE);
    g.font = `15px ${BODY}`;
    g.fillStyle = alpha(palette.bone, 0.6);
    g.textAlign = 'right';
    g.fillText('Z / Enter', (VIEW_W - 14) * PIXEL_SCALE, 162 * PIXEL_SCALE);
    g.textAlign = 'left';
  } else {
    g.font = `15px ${BODY}`;
    g.fillStyle = alpha(palette.bone, 0.6);
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    g.fillText(complete ? 'Z / Enter' : 'Z finish · X skip', (VIEW_W - 14) * PIXEL_SCALE, 166 * PIXEL_SCALE);
    g.textAlign = 'left';
  }
}

function wrapText(g, value, maxWidth) {
  const words = value.split(/\s+/);
  const rows = [];
  let row = '';
  for (const word of words) {
    const next = row ? `${row} ${word}` : word;
    if (g.measureText(next).width > maxWidth && row) {
      rows.push(row);
      row = word;
    } else {
      row = next;
    }
  }
  if (row) rows.push(row);
  return rows;
}
