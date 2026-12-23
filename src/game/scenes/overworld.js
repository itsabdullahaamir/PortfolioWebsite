import { BODY, clamp } from '../draw.js';
import { alpha, mix } from '../palette.js';
import { VH, VW } from '../engine.js';
import { drawFrame, drawSprite, loadSheets } from '../sprites.js';

const ASSET_BASE = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';
let playerImagePromise;
let pixelFontsPromise;

function loadPlayerImage() {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  if (playerImagePromise) return playerImagePromise;
  playerImagePromise = new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = `${ASSET_BASE}sprites/player.png`;
  });
  return playerImagePromise;
}

function loadPixelFonts() {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined' || !document.fonts) {
    return Promise.resolve();
  }
  if (pixelFontsPromise) return pixelFontsPromise;
  pixelFontsPromise = Promise.all([
    ['KenPixel', 'kenpixel.ttf'],
    ['KenPixel High', 'kenpixel_high.ttf'],
  ].map(([family, file]) => new FontFace(family, `url("${ASSET_BASE}fonts/${file}")`)
    .load()
    .then((font) => {
      document.fonts.add(font);
      return true;
    })
    .catch(() => false)));
  return pixelFontsPromise;
}

/** Everything the first frame draws. Never rejects: each loader settles on failure. */
export function preloadFloor() {
  return Promise.all([loadSheets(), loadPlayerImage(), loadPixelFonts()]);
}

/**
 * THE FLOOR -- a small top-down room inside the title screen's lit window.
 *
 * The room is authored in 480x270 units, then doubled with smoothing
 * disabled. Doors, furniture and the ghost are approached in-world;
 * action opens a typed dialogue instead of navigating on contact.
 */

const TILE = 16;
const PIXEL_SCALE = 2;
const ROOM_W = 480;
const ROOM_H = 288;
const WALK_SPEED = 76;
const PLAYER_R = 6;
const INTERACT_RANGE = TILE;
const DOOR_XS = [64, 152, 240, 328, 416];
const DOOR_Y = 64;

// Dialogue box geometry, full resolution (960x540), shared by the drawing
// pass and the pointer hit test. One helper so both agree on what counts
// as tapping "Open it", "Leave it", or just advancing the text.
const NARROW_W = 480;
const DIALOGUE_PAD_X = 24;
const DIALOGUE_PAD_Y = 12;
const DIALOGUE_H = 200;
const DIALOGUE_BORDER = 3;
const DIALOGUE_TEXT_PAD = 24;
const PLAYER_ROWS = { down: 0, up: 1, left: 2, right: 3 };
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

// Scenery: [frame, x, y, kind]. Solid, and each one has something to say in TALK.
const CARPET = { x: 184, y: 166, w: 7, h: 3 };
const DECOR = [
  [['indoor', 19, 17], 36, 176, 'shelf'],
  [['indoor', 20, 17], 52, 176, 'shelf'],
  [['indoor', 21, 17], 68, 176, 'shelf'],
  [['indoor', 16, 0], 36, 236, 'plant'],
  [['indoor', 17, 0], 428, 172, 'smallPlant'],
  [['indoor', 20, 1], 352, 201, 'candles'],
  [['indoor', 3, 0, 2, 1], 224, 182, 'table'],
  [['indoor', 2, 2], 206, 184, 'chair'],
  [['indoor', 3, 2], 258, 184, 'chair'],
].map(([frame, x, y, kind]) => ({
  frame, x, y, kind, bounds: { x, y, w: (frame[3] ?? 1) * TILE, h: (frame[4] ?? 1) * TILE },
}));
const WALL_PAINTING = [['indoor', 16, 12], 100, 45];

// Wall pieces hang between the doors, so all three share this geometry.
const onWall = (x, w, pitch) => ({
  x, y: 58, bounds: { x: x - w / 2, y: 50, w, h: 20 }, stand: { x, y: 84 }, pitch,
});

const OBJECTS = {
  desk: {
    x: 100, y: 232, bounds: { x: 76, y: 204, w: 48, h: 32 },
    stand: { x: 100, y: 242 }, pitch: 165,
  },
  pinboard: {
    x: 328, y: 124, bounds: { x: 298, y: 114, w: 60, h: 22 },
    stand: { x: 328, y: 152 }, pitch: 235,
  },
  painting: onWall(108, 16, 260),
  medals: onWall(284, 16, 250),
  research: onWall(372, 32, 215),
  piano: {
    x: 310, y: 201, bounds: { x: 310, y: 201, w: 33, h: 16 },
    stand: { x: 326, y: 232 }, pitch: 275,
  },
  stairs: {
    x: 420, y: 230, bounds: { x: 398, y: 210, w: 44, h: 38 },
    stand: { x: 420, y: 254 }, pitch: 125,
  },
  coffee: {
    x: 408, y: 120, bounds: { x: 384, y: 112, w: 48, h: 16 },
    stand: { x: 408, y: 142 }, pitch: 145,
  },
  ghost: {
    x: 384, y: 164, bounds: { x: 376, y: 156, w: 16, h: 16 },
    stand: { x: 384, y: 186 }, pitch: 384,
  },
};

// These only talk: no choice row, no event.
const TALK = {
  ghost: ['Oh. Someone new.', 'Five doors up there. Each one is a game.', 'Not in the mood? Take the stairs. Everything is readable down there.'],
  coffee: ['The pot is still warm.', 'It is always still warm.'],
  medals: ['Four semester medals. Two gold, two silver.'],
  painting: ['Two very small paintings of plants.', 'The real plant is not impressed.'],
  shelf: ['Jars, lined up by height.', 'Somebody had a deadline that day.'],
  plant: ['A plant that lives on lamplight.', 'It is doing better than most people who keep these hours.'],
  smallPlant: ['The small plant.', 'It is trying its best.'],
  candles: ['Five candles, one flame between them.', 'Budget cuts.'],
  table: ['A round table, so nobody has to be at the head of it.'],
  chair: ['A chair. Still warm.', 'You decide not to ask.'],
  research: ['Disease cases on one side, weather on the other.', 'The question: do they move together across Pakistan?'],
};
// The mouse says one of these each time, then runs for it.
const MOUSE_LINES = [
  'Squeak.',
  'You did not see me.',
  'It is a mouse. Rat is a very strong word.',
  'I am on a break. I have been on a break for some time.',
  'Drop any crumbs? No? Then we are done here.',
  'I run this floor. I just run it close to the wall.',
];
const MOUSE_Y = 251;
const TITLES = {
  mouse: 'The mouse', painting: 'The paintings', shelf: 'The shelf', plant: 'The plant', smallPlant: 'The small plant',
  candles: 'The candles', table: 'The table', chair: 'The chair', ghost: 'The ghost', coffee: 'The coffee', medals: 'The medals', research: 'The research board',
};

// Dust in the lamplight: x, y, phase. Fixed, so the room looks the same each visit.
const MOTES = Array.from({ length: 14 }, (_, i) => [60 + ((i * 97) % 360), 90 + ((i * 53) % 150), i * 1.7]);

export function createOverworld(config) {
  const {
    doors = [],
    startNear = null,
    justUnlocked = [],
    caseFiles = [],
    onPrompt = () => {},
  } = config;
  const unlockIds = new Set(justUnlocked);
  const spots = [
    ...DECOR.map(({ kind, bounds }, index) => {
      const x = bounds.x + bounds.w / 2;
      const y = bounds.y + bounds.h / 2;
      return { kind, id: index, x, y, bounds, stand: { x, y: kind === 'shelf' ? y - 16 : y + 16 }, pitch: 180 + index * 9 };
    }),
    ...Object.entries(OBJECTS).map(([kind, value]) => ({ kind, ...value })),
    ...caseFiles.map((caseFile, index) => {
      const cx = 62 + index * 64;
      return {
        kind: 'cabinet',
        caseFile,
        x: cx,
        y: 128,
        bounds: { x: cx - 9, y: 112, w: 18, h: 30 },
        stand: { x: cx, y: 152 },
        pitch: 190,
      };
    }),
    ...doors.map((door, index) => ({
      kind: 'door',
      door,
      index,
      x: DOOR_XS[index] ?? clamp(48 + index * 80, 32, ROOM_W - 32),
      y: DOOR_Y,
      width: 40,
      bounds: {
        x: (DOOR_XS[index] ?? clamp(48 + index * 80, 32, ROOM_W - 32)) - 20,
        y: DOOR_Y - 28,
        w: 40,
        h: 34,
      },
      stand: { x: DOOR_XS[index] ?? clamp(48 + index * 80, 32, ROOM_W - 32), y: 82 },
      pitch: 205 + index * 32,
    })),
  ];
  const mouse = { kind: 'mouse', x: 0, y: MOUSE_Y, bounds: { x: 0, y: MOUSE_Y - 3, w: 8, h: 6 }, stand: { x: 0, y: 238 }, pitch: 620, dir: 1, mode: 'hidden', timer: 2, said: 0 };
  const targetDoor = spots.find((spot) => spot.kind === 'door' && spot.door.episodeId === startNear);
  const player = {
    x: targetDoor ? targetDoor.stand.x : 180,
    y: targetDoor ? targetDoor.stand.y : 248,
    facing: targetDoor ? 'up' : 'down',
    walkDistance: 0,
    walking: false,
  };
  const camera = { x: player.x, y: player.y, w: 0, h: 0 };
  /** Fits the camera to the live view, centring the room where the view is bigger. */
  function clampCamera(ctx) {
    camera.w = ctx.W / PIXEL_SCALE;
    camera.h = ctx.H / PIXEL_SCALE;
    camera.x = ROOM_W > camera.w ? clamp(camera.x, camera.w / 2, ROOM_W - camera.w / 2) : ROOM_W / 2;
    camera.y = ROOM_H > camera.h ? clamp(camera.y, camera.h / 2, ROOM_H - camera.h / 2) : ROOM_H / 2;
  }
  const unlocks = new Map();
  let roomCanvas;
  let roomCtx;
  let mapCanvas;
  let mapCtx;
  let playerImage = null;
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
    return spot ? `${spot.kind}:${spot.caseFile?.id ?? spot.door?.episodeId ?? spot.id ?? spot.kind}` : '';
  }

  function payloadFor(spot) {
    if (!spot) return null;
    if (spot.kind === 'stairs') return { kind: 'stairs', title: 'The stairs', hint: 'Episode Explorer: every episode, unlocked' };
    if (spot.kind === 'desk') return { kind: 'desk', title: 'The desk' };
    if (spot.kind === 'pinboard') return { kind: 'pinboard', title: 'The design board', hint: 'Identity systems and editorial design' };
    if (spot.kind === 'piano') return { kind: 'piano', title: 'The piano' };
    if (TITLES[spot.kind]) return { kind: spot.kind, title: TITLES[spot.kind] };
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
    setFocus(spot, ctx); // a tapped place may be just outside facing range
    const lines = spot === mouse ? [MOUSE_LINES[mouse.said++ % MOUSE_LINES.length]] : dialogueLines(spot);
    dialogue = {
      spot,
      lines,
      lineIndex: 0,
      shown: ctx.reducedMotion ? lines[0].length : 0,
      blipStep: 0,
      choice: 0,
      atTop: player.y > ROOM_H / 2, // never over the player
      hasChoice: !TITLES[spot.kind] && (spot.kind !== 'door' || spot.door.unlocked),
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
    if (dialogue?.spot === mouse) Object.assign(mouse, { mode: 'flee', dir: mouse.x < player.x ? -1 : 1 });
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
    else if (spot.kind === 'piano') ctx.emit('music', {});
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
      if (
        dialogue.hasChoice &&
        dialogue.shown >= line.length &&
        dialogue.lineIndex === dialogue.lines.length - 1
      ) {
        const hit = dialogueChoiceHit(pointer.x, pointer.y, dialogueBox(ctx, dialogue.atTop));
        if (hit !== null) {
          dialogue.choice = hit;
          chooseDialogue(ctx);
        } else {
          advanceDialogue(ctx);
        }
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
    if (!best && mouse.mode !== 'hidden' && mouse.mode !== 'flee' && Math.hypot(mouse.x - player.x, mouse.y - player.y) < 26) return mouse;
    return best;
  }

  /** Trots along the south wall, stops to stare when you come near, bolts after talking. */
  function updateMouse(dt, reducedMotion) {
    const near = Math.hypot(mouse.x - player.x, mouse.y - player.y) < 24;
    mouse.timer -= dt;
    if (reducedMotion) {
      Object.assign(mouse, { mode: 'watch', x: 268 });
    } else if (mouse.mode === 'hidden') {
      if (mouse.timer > 0) return;
      mouse.dir = -mouse.dir;
      Object.assign(mouse, { mode: 'run', x: mouse.dir > 0 ? 40 : 440 });
    } else if (mouse.mode === 'flee' || !(near || autoInteract === mouse)) {
      if (mouse.mode !== 'flee') mouse.mode = 'run';
      mouse.x += mouse.dir * dt * (mouse.mode === 'flee' ? 190 : 46);
      if (mouse.x < 38 || mouse.x > 442) Object.assign(mouse, { mode: 'hidden', timer: 5 });
    } else {
      mouse.mode = 'watch';
      if (near) mouse.dir = player.x < mouse.x ? -1 : 1;
    }
    mouse.bounds.x = mouse.x - 4;
    mouse.stand.x = mouse.x;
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
    return {
      x: pointer.x / PIXEL_SCALE + camera.x - camera.w / 2,
      y: pointer.y / PIXEL_SCALE + camera.y - camera.h / 2,
    };
  }

  function handlePointer(pointer, ctx) {
    const point = pointerWorldPoint(pointer);
    const hit = (mouse.mode === 'hidden' || mouse.mode === 'flee' ? spots : [...spots, mouse])
      .map((spot) => ({ spot, distance: Math.hypot(point.x - spot.x, point.y - spot.y) }))
      .filter((entry) => entry.distance < (entry.spot === mouse ? 16 : 25))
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
    /** A phone held upright gets a closer, taller view that follows the player. */
    view: (cssW, cssH) => (cssW / cssH >= 1.2
      ? { W: VW, H: VH }
      : { W: NARROW_W, H: 2 * Math.round((NARROW_W * cssH) / cssW / 2) }),

    init(ctx) {
      disposed = false;
      clampCamera(ctx);
      loadPixelFonts();
      loadPlayerImage().then((image) => {
        if (!disposed) playerImage = image;
      });
      roomCanvas = document.createElement('canvas');
      roomCanvas.width = camera.w;
      roomCanvas.height = camera.h;
      roomCtx = roomCanvas.getContext('2d');
      if (!roomCtx) throw new Error('The overworld could not create its pixel canvas.');
      mapCanvas = document.createElement('canvas');
      mapCanvas.width = ROOM_W;
      mapCanvas.height = ROOM_H;
      mapCtx = mapCanvas.getContext('2d');
      if (!mapCtx) throw new Error('The overworld could not create its room map.');
      mapCtx.imageSmoothingEnabled = false;
      drawStaticRoom(mapCtx, ctx);
      loadSheets().then(() => {
        if (!disposed && mapCtx) drawStaticRoom(mapCtx, ctx);
      });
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
            x: (anim.spot.x - camera.x + camera.w / 2) * PIXEL_SCALE,
            y: (DOOR_Y - camera.y + camera.h / 2) * PIXEL_SCALE,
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

      updateMouse(dt, ctx.reducedMotion);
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

      if (!dialogue) setFocus(nearestSpot(), ctx);
      if (!pointerActivated && input.pressed('action') && focused) openDialogue(focused, ctx);
      xPressed = false;
    },

    draw(g, ctx) {
      const { palette } = ctx;
      camera.x += (player.x - camera.x) * (ctx.reducedMotion ? 1 : 0.14);
      camera.y += (player.y - camera.y) * (ctx.reducedMotion ? 1 : 0.14);
      clampCamera(ctx);
      if (roomCanvas.width !== camera.w || roomCanvas.height !== camera.h) {
        roomCanvas.width = camera.w;
        roomCanvas.height = camera.h;
      }

      roomCtx.clearRect(0, 0, camera.w, camera.h);
      roomCtx.save();
      roomCtx.translate(camera.w / 2 - camera.x, camera.h / 2 - camera.y);
      roomCtx.drawImage(mapCanvas, 0, 0);
      drawRoomObjects(roomCtx, ctx, spots, focused, unlocks, ctx.time);
      if (mouse.mode !== 'hidden') drawMouse(roomCtx, mouse, ctx.time, palette);
      drawPlayer(roomCtx, player, palette, playerImage);
      drawNightTint(roomCtx, camera, palette);
      drawWarmLights(roomCtx, spots, unlocks, palette, ctx.time, ctx.reducedMotion);
      if (!ctx.reducedMotion) drawAmbient(roomCtx, ctx.time, palette);
      if (!dialogue) drawMarkers(roomCtx, spots, player, focused, ctx.time, palette, ctx.reducedMotion);
      if (focused && !dialogue) drawPrompt(roomCtx, focused, ctx.time, palette, ctx.reducedMotion);
      roomCtx.restore();

      g.save();
      g.imageSmoothingEnabled = false;
      g.drawImage(roomCanvas, 0, 0, ctx.W, ctx.H);
      g.restore();
      if (dialogue) drawDialogueText(g, dialogue, palette, dialogueBox(ctx, dialogue.atTop));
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
  if (TALK[spot.kind]) return TALK[spot.kind];
  if (spot.kind === 'desk') return ['The desk. The whole resume, on one page.', 'Read it?'];
  if (spot.kind === 'pinboard') return ['The design board. Posters, cards and match graphics.', 'Look closer?'];
  if (spot.kind === 'piano') return ['The piano. Choose what plays through the room.', 'Open the music settings?'];
  if (spot.kind === 'cabinet') return [`A filing cabinet. The drawer is labelled ${spot.caseFile.title}.`, 'Open the case file?'];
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

function dialogueSpeaker(spot) {
  if (spot.kind === 'door') return spot.door.title;
  if (spot.kind === 'cabinet') return spot.caseFile.title;
  if (spot.kind === 'pinboard') return 'DESIGN BOARD';
  return (TITLES[spot.kind] ?? `The ${spot.kind}`).toUpperCase();
}

function inputPressed(ctx, action) {
  return ctx.input.pressed(action);
}

function isControlTarget(target) {
  return Boolean(target && typeof target.closest === 'function' && target.closest('button, a, input, select, textarea'));
}

function blocked(x, y, spots = []) {
  if (x - PLAYER_R < 32 || x + PLAYER_R > ROOM_W - 32
    || y - PLAYER_R < 74 || y + PLAYER_R > ROOM_H - 32) return true;
  const objectBoxes = [...Object.values(OBJECTS).map((object) => object.bounds),
    ...DECOR.map((object) => object.bounds),
    ...spots.filter((spot) => spot.kind === 'cabinet').map((spot) => spot.bounds),
    ...spots.filter((spot) => spot.kind === 'door').map((spot) => spot.bounds)];
  return objectBoxes.some((box) =>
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
        if (cx >= 38 && cx <= ROOM_W - 38 && cy >= 80 && cy <= ROOM_H - 38 && !blocked(cx, cy, spots)) {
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
  g.fillStyle = palette.shadow;
  g.fillRect(0, 0, ROOM_W, ROOM_H);
  for (let y = 0; y < ROOM_H; y += TILE) {
    for (let x = 0; x < ROOM_W; x += TILE) {
      const wall = x < 32 || x >= ROOM_W - 32 || y < 48 || y >= ROOM_H - 32;
      if (wall) {
        const stone = ((x / TILE) + (y / TILE)) % 5 === 0 ? 'wallStone' : 'wallStone2';
        if (!drawSprite(g, stone, x, y, 1)) {
          g.fillStyle = mix(palette.ink, palette.shadow, 0.48);
          g.fillRect(x, y, TILE, TILE);
          g.fillStyle = alpha(palette.ink, 0.34);
          g.fillRect(x, y, TILE, 2);
          g.fillStyle = alpha(palette.bone, 0.06);
          g.fillRect(x + 2, y + TILE - 2, TILE - 4, 1);
        }
        continue;
      }

      if (!drawFrame(g, ['dungeon', 0, 0], x, y, 1)) {
        g.fillStyle = mix(palette.ink, palette.shadow, 0.36);
        g.fillRect(x, y, TILE, TILE);
      }
    }
  }

  drawCityWindowBand(g, palette);

  // The wall's face, so doors and frames hang on it instead of lying on the floor.
  g.fillStyle = mix(palette.ink, palette.dusk, 0.85);
  g.fillRect(32, 40, ROOM_W - 64, 30);
  g.fillStyle = alpha(palette.bone, 0.07);
  for (let x = 40; x < ROOM_W - 32; x += 8) g.fillRect(x, 42, 1, 22);
  g.fillStyle = alpha(palette.bone, 0.3);
  g.fillRect(32, 40, ROOM_W - 64, 1);
  g.fillStyle = palette.shadow;
  g.fillRect(32, 64, ROOM_W - 64, 6);
  g.fillStyle = alpha(palette.bone, 0.3);
  g.fillRect(32, 64, ROOM_W - 64, 1);
  g.fillStyle = alpha(palette.ink, 0.45);
  g.fillRect(32, 70, ROOM_W - 64, 4);
  g.fillRect(32, ROOM_H - 34, ROOM_W - 64, 2);
  g.fillRect(32, 48, 2, ROOM_H - 80);
  g.fillRect(ROOM_W - 34, 48, 2, ROOM_H - 80);

  for (let row = 0; row < CARPET.h; row += 1) {
    for (let col = 0; col < CARPET.w; col += 1) {
      const frame = ['indoor', col === 0 ? 23 : col === CARPET.w - 1 ? 25 : 24, row === 0 ? 0 : 1];
      drawFrame(g, frame, CARPET.x + col * TILE, CARPET.y + row * TILE, 1);
    }
  }
  drawFrame(g, ...WALL_PAINTING, 1);
}

function drawCityWindowBand(g, palette) {
  g.fillStyle = palette.ink;
  g.fillRect(38, 4, ROOM_W - 76, 34);
  g.fillStyle = mix(palette.ink, palette.dusk, 0.42);
  g.fillRect(41, 7, ROOM_W - 82, 27);
  for (let i = 0; i < 13; i += 1) {
    const x = 45 + i * 30;
    const width = 16 + (i % 3) * 4;
    const height = 8 + ((i * 7) % 14);
    const top = 31 - height;
    g.fillStyle = i % 2 ? palette.ink : mix(palette.ink, palette.dusk, 0.26);
    g.fillRect(x, top, width, height);
    if (i % 4 === 1) g.fillRect(x + 5, top - 3, 3, 3);
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 2; col += 1) {
        if ((i * 5 + row * 3 + col) % 8 === 0 && top + 4 + row * 5 < 32) {
          g.fillStyle = alpha(palette.paper, 0.62);
          g.fillRect(x + 4 + col * 7, top + 3 + row * 5, 2, 2);
        }
      }
    }
  }
  for (let x = 41; x <= ROOM_W - 41; x += 66) {
    g.fillStyle = palette.shadow;
    g.fillRect(x, 5, 2, 31);
  }
  g.fillStyle = palette.shadow;
  g.fillRect(38, 35, ROOM_W - 76, 3);
  g.fillStyle = alpha(palette.bone, 0.25);
  g.fillRect(38, 34, ROOM_W - 76, 1);
}

function drawRoomObjects(g, ctx, spots, focused, unlocks, time) {
  const { palette } = ctx;
  for (const spot of spots) {
    if (spot.kind === 'door') drawDoor(g, spot, unlocks.get(spot.door.episodeId), palette);
  }
  for (const object of DECOR) drawFrame(g, object.frame, object.x, object.y, 1);
  drawDesk(g, OBJECTS.desk, palette, focused?.kind === 'desk', time, ctx.reducedMotion);
  drawPinboard(g, OBJECTS.pinboard, palette, focused?.kind === 'pinboard');
  drawPiano(g, OBJECTS.piano, palette, focused?.kind === 'piano');
  for (const spot of spots) {
    if (spot.kind === 'cabinet') drawCabinet(g, spot, palette, focused === spot);
  }
  drawMedals(g, OBJECTS.medals, palette);
  drawResearch(g, OBJECTS.research, palette);
  for (const [i, col] of [0, 8, 5].entries()) drawFrame(g, ['indoor', col, 13], 384 + i * TILE, 112, 1);
  drawGhost(g, OBJECTS.ghost, palette, time, ctx.reducedMotion);
  drawStairs(g, OBJECTS.stairs, palette, focused?.kind === 'stairs');
}

function drawMedals(g, spot, palette) {
  drawFrame(g, ['indoor', 19, 13], spot.x - 8, 45, 1);
  for (let i = 0; i < 4; i += 1) {
    g.fillStyle = i < 2 ? palette.paper : palette.bone;
    g.fillRect(spot.x - 5 + (i % 2) * 6, 49 + (i >> 1) * 4, 3, 3);
  }
}

function drawGhost(g, spot, palette, time, reducedMotion) {
  g.fillStyle = alpha(palette.ink, 0.35);
  g.fillRect(spot.x - 5, spot.y + 8, 10, 2);
  const bob = reducedMotion ? 0 : Math.round(Math.sin(time * 2) * 2);
  drawFrame(g, ['dungeon', 1, 10], spot.x - 8, spot.y - 10 + bob, 1);
}

function drawMouse(g, mouse, time, palette) {
  const x = Math.round(mouse.x);
  const nose = mouse.dir;
  const step = mouse.mode !== 'watch' && Math.floor(time * 14) % 2;
  g.fillStyle = alpha(palette.ink, 0.35);
  g.fillRect(x - 5, MOUSE_Y + 3, 10, 1);
  g.fillStyle = mix(palette.paper, palette.shadow, 0.35);
  g.fillRect(x - 4, MOUSE_Y - 1 - step, 8, 4);
  g.fillRect(x - 3, MOUSE_Y - 2 - step, 6, 1);
  g.fillRect(x + (nose > 0 ? 3 : -5), MOUSE_Y - step, 2, 3);
  g.fillStyle = palette.bone;
  g.fillRect(x + nose * 2 - 1, MOUSE_Y - 4 - step, 2, 2);
  g.fillRect(x - nose * 6 - 1, MOUSE_Y + 1, 4, 1);
  g.fillStyle = palette.ink;
  g.fillRect(x + nose * 3 - (nose > 0 ? 0 : 1), MOUSE_Y - step, 1, 1);
}

/** A small dot bobs over anything close enough to be worth a look. */
function drawMarkers(g, spots, player, focused, time, palette, reducedMotion) {
  for (const spot of spots) {
    if (spot === focused) continue;
    const { x, y, w, h } = spot.bounds;
    if (Math.hypot(clamp(player.x, x, x + w) - player.x, clamp(player.y, y, y + h) - player.y) > TILE * 2) continue;
    const bob = reducedMotion ? 0 : Math.round(Math.sin(time * 4 + spot.x) * 1.5);
    const mx = Math.round(x + w / 2);
    const my = Math.round(y - 5 + bob);
    g.fillStyle = palette.ink;
    g.fillRect(mx - 2, my - 2, 5, 5);
    g.fillStyle = palette.bone;
    g.fillRect(mx - 1, my - 1, 3, 3);
  }
}

function drawAmbient(g, time, palette) {
  for (const [x, y, phase] of MOTES) {
    g.fillStyle = alpha(palette.bone, 0.12 + 0.12 * Math.sin(time * 0.9 + phase));
    g.fillRect(Math.round(x + Math.sin(time * 0.3 + phase) * 8), Math.round(y - ((time * 2 + phase * 9) % 24)), 1, 1);
  }
  // Two office lights across the street go off now and then.
  g.fillStyle = palette.ink;
  if (Math.sin(time * 0.35) > 0.4) g.fillRect(49, 26, 2, 2);
  if (Math.sin(time * 0.27 + 2) > 0.4) g.fillRect(289, 26, 2, 2);
}

function drawPiano(g, spot, palette, focused) {
  drawSprite(g, 'piano', spot.x, spot.y, 1);
  g.fillStyle = focused ? palette.bone : alpha(palette.bone, 0.45);
  g.fillRect(spot.x + 7, spot.y + 15, 18, 1);
}

function drawNightTint(g, camera, palette) {
  g.fillStyle = alpha(palette.ink, 0.24);
  g.fillRect(camera.x - camera.w / 2, camera.y - camera.h / 2, camera.w, camera.h);
}

function drawWarmLights(g, spots, unlocks, palette, time, reducedMotion) {
  const flicker = reducedMotion ? 1 : 0.92 + (Math.sin(time * 2) + 1) * 0.04;
  for (const [x, y] of [[104, 206], [240, 190], [328, 122], [408, 122], [334, 206]]) drawWarmPool(g, x, y, palette, flicker * 0.75, 2);
  for (const x of [100, 240, 380]) drawWarmPool(g, x, 20, palette, 0.72);
  for (const spot of spots) {
    if (spot.kind !== 'door') continue;
    const animation = unlocks.get(spot.door.episodeId);
    const lit = spot.door.unlocked && (!animation || animation.started);
    if (!lit) continue;
    const intensity = animation ? clamp(animation.time / 0.8, 0.15, 1) : 1;
    drawWarmPool(g, spot.x, DOOR_Y - 24, palette, intensity * 0.9);
  }
}

function drawWarmPool(g, x, y, palette, intensity, size = 1) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = alpha(palette.paper, 0.035 * intensity);
  g.beginPath();
  g.ellipse(x, y, 34 * size, 15 * size, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = alpha(palette.paper, 0.055 * intensity);
  g.beginPath();
  g.ellipse(x, y, 22 * size, 10 * size, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = alpha(palette.paper, 0.1 * intensity);
  g.beginPath();
  g.ellipse(x, y, 11 * size, 5 * size, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function drawDoor(g, spot, animation, palette) {
  const started = animation?.started ?? false;
  const unlocked = spot.door.unlocked && (!animation || started);
  const transom = unlocked ? (animation ? clamp(animation.time / 0.8, 0, 1) : 1) : 0;
  const frameX = Math.round(spot.x - 24);
  const frameY = DOOR_Y - 28;
  const barWidth = 34;
  g.fillStyle = palette.ink;
  g.fillRect(frameX - 2, frameY - 2, 52, 34);
  g.fillStyle = palette.dusk;
  g.fillRect(frameX, frameY, 48, 30);
  g.fillStyle = palette.shadow;
  g.fillRect(frameX + 4, frameY + 4, 40, 26);
  if (!drawSprite(g, 'doorDouble', frameX, frameY + 2, 1.5)) {
    g.fillStyle = palette.ink;
    g.fillRect(frameX + 8, frameY + 9, 32, 21);
    g.fillStyle = mix(palette.ink, palette.shadow, 0.8);
    g.fillRect(frameX + 11, frameY + 11, 26, 19);
    g.fillStyle = alpha(palette.bone, 0.16);
    g.fillRect(frameX + 12, frameY + 13, 1, 13);
    g.fillRect(frameX + 34, frameY + 13, 1, 13);
  }
  g.fillStyle = transom > 0 ? alpha(palette.paper, 0.24 + transom * 0.7) : palette.ink;
  g.fillRect(spot.x - 8, frameY + 2, 16, 4);
  g.fillStyle = palette.shadow;
  g.fillRect(spot.x - 20, DOOR_Y - 1, 40, 3);
  g.fillStyle = palette.ink;
  g.fillRect(spot.x - 17, DOOR_Y + 2, 34, 2);
  if (!unlocked) {
    g.fillStyle = palette.shadow;
    g.fillRect(spot.x - barWidth / 2, DOOR_Y + 1, barWidth, 4);
    g.fillRect(spot.x - barWidth * 0.38, DOOR_Y + 5, 3, 2);
    g.fillRect(spot.x + barWidth * 0.38 - 3, DOOR_Y + 5, 3, 2);
  } else if (spot.door.cleared) {
    g.fillStyle = palette.signal;
    g.fillRect(spot.x + spot.width / 2 - 4, DOOR_Y + 8, 2, 2);
  }
  if (animation?.started && !animation.done && spot.door.unlocked) {
    const fall = Math.max(0, (animation.time * 24) | 0);
    g.fillStyle = palette.shadow;
    g.fillRect(spot.x - barWidth / 2, DOOR_Y + 1 + fall, barWidth / 2, 3);
    g.fillRect(spot.x, DOOR_Y + 1 + fall, barWidth / 2, 3);
  }
  drawDoorPlate(g, spot, frameY - 10, palette);
}

function drawDoorPlate(g, spot, y, palette) {
  g.fillStyle = palette.ink;
  g.fillRect(spot.x - 7, y, 14, 9);
  g.fillStyle = palette.dusk;
  g.fillRect(spot.x - 6, y + 1, 12, 7);
  g.fillStyle = palette.bone;
  g.font = `8px "KenPixel", ${BODY}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(spot.door.number), Math.round(spot.x), Math.round(y + 4));
  g.textAlign = 'left';
}

function drawDesk(g, spot, palette, focused, time, reducedMotion) {
  const x = spot.x - 24;
  const y = 207;
  const flicker = reducedMotion ? 0.02 : (Math.sin(time * 2) + 1) * 0.02;
  const chairReady = drawSprite(g, 'chair', x + 8, y + 14, 1);
  const tableReady = drawFrame(g, ['indoor', 0, 0, 3, 1], x, y - 3, 1);
  const candleReady = drawSprite(g, 'candle', x + 20, y - 14, 1);
  if (tableReady) {
    if (!chairReady) {
      g.fillStyle = palette.shadow;
      g.fillRect(x + 12, y + 11, 12, 5);
      g.fillRect(x + 14, y + 16, 8, 5);
    }
    if (!candleReady) {
      g.fillStyle = palette.bone;
      g.fillRect(x + 20, y - 5, 3, 5);
      g.fillStyle = palette.paper;
      g.fillRect(x + 21, y - 8, 1, 3);
    }
    if (focused) {
      g.fillStyle = alpha(palette.bone, 0.32);
      g.fillRect(x + 2, y - 1, 44, 1);
    }
    return;
  }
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

// Pinned sheets: x, y, w, h, background, mark.
const SHEETS = [
  [-26, 0, 11, 14, 'signal', 'bone'], [-13, 1, 14, 9, 'bone', 'signal'], [3, 0, 9, 13, 'dusk', 'paper'],
  [14, 1, 12, 8, 'paper', 'ink'], [-13, 12, 14, 7, 'ink', 'bone'], [14, 11, 12, 8, 'signal', 'paper'],
];

/** A standing board in the middle of the room, so nobody misses the design work. */
function drawPinboard(g, spot, palette, focused) {
  const x = spot.x - 30;
  const y = 110;
  g.fillStyle = palette.shadow;
  g.fillRect(x + 6, y + 24, 3, 7);
  g.fillRect(x + 51, y + 24, 3, 7);
  g.fillStyle = mix(palette.paper, palette.shadow, 0.45);
  g.fillRect(x, y, 60, 25);
  g.fillStyle = mix(palette.paper, palette.shadow, 0.72);
  g.fillRect(x + 2, y + 2, 56, 21);
  for (const [dx, dy, w, h, back, mark] of SHEETS) {
    g.fillStyle = palette[back];
    g.fillRect(spot.x + dx, y + 3 + dy, w, h);
    g.fillStyle = palette[mark];
    g.fillRect(spot.x + dx + 2, y + 5 + dy, w - 5, 2);
    g.fillRect(spot.x + dx + 2, y + 8 + dy, Math.max(2, w - 8), 1);
  }
  g.fillStyle = focused ? palette.bone : palette.paper;
  g.fillRect(spot.x - 37, y - 13, 74, 11);
  g.fillStyle = palette.ink;
  g.font = `8px "KenPixel", ${BODY}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('DESIGN BOARD', spot.x, y - 7);
  g.textAlign = 'left';
}

/** Two lines on one chart: cases and weather. */
function drawResearch(g, spot, palette) {
  drawFrame(g, ['indoor', 16, 14], spot.x - 16, 45, 1);
  drawFrame(g, ['indoor', 18, 14], spot.x, 45, 1);
  for (const [color, heights] of [['bone', [6, 4, 5, 2, 3, 0]], ['ink', [7, 6, 3, 4, 1, 2]]]) {
    g.fillStyle = palette[color];
    heights.forEach((h, i) => g.fillRect(spot.x - 11 + i * 4, 50 + h, 3, 1));
  }
}

function drawCabinet(g, spot, palette, focused) {
  const x = spot.x - 8;
  drawFrame(g, ['indoor', 1, 17], x, 112, 1);
  drawFrame(g, ['indoor', 1, 17], x, 126, 1);
  if (focused) {
    g.fillStyle = palette.signal;
    g.fillRect(x, 111, 16, 1);
  }
  g.fillStyle = palette.bone;
  g.font = `8px "KenPixel", ${BODY}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(spot.caseFile.title, spot.x, 105);
  g.textAlign = 'left';
}

function drawStairs(g, spot, palette, focused) {
  const x = spot.x - 20;
  const y = spot.y - 18;
  if (drawSprite(g, 'ladder', spot.x - 8, spot.y - 26, 1)) {
    g.fillStyle = focused ? palette.bone : alpha(palette.bone, 0.55);
    g.fillRect(spot.x - 12, spot.y + 23, 24, 2);
    return;
  }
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

function drawPlayer(g, player, palette, image) {
  const frame = player.walking ? 1 + Math.floor(player.walkDistance / 8) % 2 : 0;
  const x = Math.round(player.x - 8);
  if (image && g.drawImage) {
    const previousSmoothing = g.imageSmoothingEnabled;
    g.imageSmoothingEnabled = false;
    const bob = frame === 1 ? -1 : 0;
    g.drawImage(image, frame * 16, PLAYER_ROWS[player.facing] * 16, 16, 16, x, Math.round(player.y - 8 + bob), 16, 16);
    g.imageSmoothingEnabled = previousSmoothing;
    return;
  }

  if (drawSprite(
    g,
    'player',
    x,
    Math.round(player.y - 8 - (player.walking && Math.floor(player.walkDistance / 8) % 2 ? 1 : 0)),
    1,
    player.facing === 'left',
  )) return;
  const frames = PLAYER_SPRITES[player.facing] ?? PLAYER_SPRITES.down;
  const fallbackFrame = player.walking ? Math.floor(player.walkDistance / 8) % 4 : 0;
  const fallbackSprite = frames[fallbackFrame];
  const y = Math.round(player.y - 12);
  for (let row = 0; row < fallbackSprite.length; row += 1) {
    for (let col = 0; col < fallbackSprite[row].length; col += 1) {
      const key = fallbackSprite[row][col];
      if (key === '.') continue;
      g.fillStyle = palette[COLOR_KEYS[key]] ?? palette.ink;
      g.fillRect(x + col * 2, y + row * 3, 2, 3);
    }
  }
}

function drawPrompt(g, spot, time, palette, reducedMotion) {
  const bob = reducedMotion ? 0 : Math.sin(time * 5) * 2;
  g.fillStyle = palette.bone;
  g.font = `8px "KenPixel", ${BODY}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('!', Math.round(spot.x), Math.round(spot.y - 22 + bob));
  g.textAlign = 'left';
}

/** The one source of dialogue geometry, for drawing and for tap hit tests. */
function dialogueBox(ctx, atTop) {
  const narrow = ctx.W < VW;
  const x = narrow ? DIALOGUE_PAD_Y : DIALOGUE_PAD_X;
  const w = ctx.W - x * 2;
  const h = narrow ? 256 : DIALOGUE_H;
  const y = atTop ? DIALOGUE_PAD_Y : ctx.H - DIALOGUE_PAD_Y - h;
  const leaveX = narrow ? 200 : 280;
  const textX = x + DIALOGUE_TEXT_PAD;
  const textMaxW = w - DIALOGUE_TEXT_PAD * 2;
  const speakerY = y + DIALOGUE_TEXT_PAD;
  const bodyY = speakerY + 28;
  const choiceY = y + h - DIALOGUE_TEXT_PAD - 12;
  return {
    narrow,
    leaveX,
    bodyFont: 32,
    rowH: narrow ? 32 : 34,
    maxRows: narrow ? 4 : 3,
    x,
    y,
    w,
    h,
    textX,
    textMaxW,
    speakerY,
    bodyY,
    choiceY,
    openRect: { x: textX - 8, y: choiceY - 24, w: leaveX - 20, h: 48 },
    leaveRect: { x: textX + leaveX, y: choiceY - 24, w: leaveX - 20, h: 48 },
  };
}

/** Which choice area a pointer tap landed in, or null for "advance text". */
function dialogueChoiceHit(x, y, { openRect, leaveRect }) {
  const inRect = (rect) =>
    x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
  if (inRect(openRect)) return 0;
  if (inRect(leaveRect)) return 1;
  return null;
}

function drawDialogueText(g, dialogue, palette, box) {
  const { narrow, leaveX, x, y, w, h, textX, textMaxW, speakerY, bodyY, choiceY } = box;
  const { spot } = dialogue;
  const line = dialogue.lines[dialogue.lineIndex];
  const shown = Math.floor(dialogue.shown);
  const speaker = dialogueSpeaker(spot);

  // Box fill with a 3px bone border inset inside it.
  g.fillStyle = palette.ink;
  g.fillRect(x, y, w, h);
  g.fillStyle = palette.bone;
  g.fillRect(x + DIALOGUE_BORDER, y + DIALOGUE_BORDER, w - DIALOGUE_BORDER * 2, DIALOGUE_BORDER);
  g.fillRect(
    x + DIALOGUE_BORDER,
    y + h - DIALOGUE_BORDER * 2,
    w - DIALOGUE_BORDER * 2,
    DIALOGUE_BORDER,
  );
  g.fillRect(x, y + DIALOGUE_BORDER, DIALOGUE_BORDER, h - DIALOGUE_BORDER * 2);
  g.fillRect(x + w - DIALOGUE_BORDER, y + DIALOGUE_BORDER, DIALOGUE_BORDER, h - DIALOGUE_BORDER * 2);

  // Speaker at the top.
  g.font = `24px "KenPixel", ${BODY}`;
  g.fillStyle = palette.bone;
  g.textBaseline = 'top';
  g.fillText(speaker, textX, speakerY);

  // Body: wrap computed from the FULL line, then revealed letter by letter,
  // so words never jump rows while typing. 
  g.font = `${box.bodyFont}px "KenPixel High", ${BODY}`;
  const rows = wrapText(g, line, textMaxW).slice(0, box.maxRows);
  let remaining = shown;
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const take = Math.min(remaining, row.length);
    if (take > 0) g.fillText(row.slice(0, take), textX, bodyY + i * box.rowH);
    remaining -= take;
  }

  const complete = dialogue.shown >= line.length;
  if (complete && dialogue.hasChoice && dialogue.lineIndex === dialogue.lines.length - 1) {
    g.font = `24px "KenPixel", ${BODY}`;
    g.textBaseline = 'middle';
    if (dialogue.choice === 0) drawChoiceArrow(g, textX, choiceY, palette);
    g.fillStyle = dialogue.choice === 0 ? palette.bone : alpha(palette.bone, 0.58);
    g.fillText('Open it', textX + 22, choiceY);
    if (dialogue.choice === 1) drawChoiceArrow(g, textX + leaveX, choiceY, palette);
    g.fillStyle = dialogue.choice === 1 ? palette.bone : alpha(palette.bone, 0.58);
    g.fillText('Leave it', textX + leaveX + 22, choiceY);
    g.font = `16px "KenPixel", ${BODY}`;
    g.fillStyle = alpha(palette.bone, 0.6);
    g.textAlign = 'right';
    if (!narrow) g.fillText('Z / Enter', textX + textMaxW, choiceY);
    g.textAlign = 'left';
  } else {
    g.font = `16px "KenPixel", ${BODY}`;
    g.fillStyle = alpha(palette.bone, 0.6);
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    g.fillText(narrow ? 'Tap' : complete ? 'Z / Enter' : 'Z finish · X skip', textX + textMaxW, choiceY);
    g.textAlign = 'left';
  }
}

function drawChoiceArrow(g, x, y, palette) {
  g.fillStyle = palette.bone;
  g.beginPath();
  g.moveTo(x, y - 6);
  g.lineTo(x + 9, y);
  g.lineTo(x, y + 6);
  g.closePath();
  g.fill();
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
