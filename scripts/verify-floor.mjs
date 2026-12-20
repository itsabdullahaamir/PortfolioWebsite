import { createOverworld } from '../src/game/scenes/overworld.js';

const STEP = 1 / 60;
const PALETTE = {
  ink: '#141210',
  paper: '#d8cfc0',
  shadow: '#3b342e',
  signal: '#c4321e',
  dusk: '#2a3742',
  bone: '#efe7d8',
};

function stubContext() {
  const noop = () => {};
  return {
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    setTransform: noop,
    transform: noop,
    clip: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    ellipse: noop,
    rect: noop,
    fill: noop,
    stroke: noop,
    fillRect: noop,
    strokeRect: noop,
    clearRect: noop,
    fillText: noop,
    strokeText: noop,
    drawImage: noop,
    setLineDash: noop,
    measureText: (value) => ({ width: String(value).length * 3 }),
    imageSmoothingEnabled: true,
  };
}

globalThis.document = {
  createElement: () => ({
    width: 0,
    height: 0,
    getContext: () => stubContext(),
  }),
};

const listeners = new Map();
globalThis.window = {
  addEventListener(name, callback) {
    const callbacks = listeners.get(name) ?? new Set();
    callbacks.add(callback);
    listeners.set(name, callbacks);
  },
  removeEventListener(name, callback) {
    listeners.get(name)?.delete(callback);
  },
};

function makeInput() {
  const held = new Set();
  const pressed = new Set();
  const pointer = { x: 480, y: 270, down: false, pressed: false, released: false };
  const codeActions = {
    ArrowLeft: 'left',
    ArrowRight: 'right',
    ArrowUp: 'up',
    ArrowDown: 'down',
    Space: 'action',
    Enter: 'action',
    KeyZ: 'action',
  };
  return {
    held: (action) => held.has(action),
    pressed: (action) => pressed.has(action),
    released: () => false,
    axisX: () => (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0),
    axisY: () => (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0),
    pointer,
    hold: (action) => held.add(action),
    release: (action) => held.delete(action),
    tap: (action) => pressed.add(action),
    keyDown: (code) => {
      const action = codeActions[code];
      if (!action) return;
      if (!held.has(action)) pressed.add(action);
      held.add(action);
      for (const callback of listeners.get('keydown') ?? []) {
        callback({ code, target: null, preventDefault() {} });
      }
    },
    keyUp: (code) => {
      const action = codeActions[code];
      if (action) held.delete(action);
      for (const callback of listeners.get('keyup') ?? []) {
        callback({ code, target: null });
      }
    },
    click: (x, y) => {
      pointer.x = x;
      pointer.y = y;
      pointer.pressed = true;
      pointer.down = true;
    },
    flush: () => {
      pressed.clear();
      pointer.pressed = false;
      pointer.released = false;
      pointer.down = false;
    },
  };
}

function makeRun(config = {}) {
  const input = makeInput();
  const events = [];
  const prompts = [];
  const sounds = [];
  const ctx = {
    W: 960,
    H: 540,
    time: 0,
    frame: 0,
    input,
    palette: PALETTE,
    reducedMotion: config.reducedMotion ?? false,
    emit: (name, data) => events.push({ name, data }),
    sound: (name, ...args) => sounds.push({ name, args }),
    shake: () => {},
    burst: () => {},
  };
  const scene = createOverworld({
    doors: config.doors ?? [
      { episodeId: 'education', number: 1, title: 'EDUCATION', unlocked: false, cleared: false },
      { episodeId: 'teaching', number: 2, title: 'TEACHING & RESEARCH', unlocked: false, cleared: false },
      { episodeId: 'leadership', number: 3, title: 'LEADERSHIP & COMMUNITY', unlocked: false, cleared: false },
      { episodeId: 'competitions', number: 4, title: 'COMPETITIONS', unlocked: false, cleared: false },
      { episodeId: 'projects', number: 5, title: 'PROJECTS', unlocked: false, cleared: false },
    ],
    startNear: config.startNear ?? null,
    onPrompt: (payload) => {
      prompts.push(payload);
      ctx.prompt = payload;
    },
    justUnlocked: config.justUnlocked ?? [],
    caseFiles: config.caseFiles ?? [],
  });
  scene.init(ctx);
  return { scene, ctx, input, events, prompts, sounds };
}

function tick(run, frames = 1, draw = false) {
  for (let i = 0; i < frames; i += 1) {
    run.ctx.time += STEP;
    run.ctx.frame += 1;
    run.scene.update(STEP, run.ctx);
    run.input.flush();
  }
  if (draw) run.scene.draw(stubContext(), run.ctx);
}

function hold(run, action, frames) {
  run.input.hold(action);
  tick(run, frames);
  run.input.release(action);
  tick(run, 1);
}

function tap(run, action) {
  run.input.tap(action);
  tick(run);
}

function holdCode(run, code, frames) {
  run.input.keyDown(code);
  tick(run, frames);
  run.input.keyUp(code);
  tick(run, 1);
}

function pressCode(run, code) {
  run.input.keyDown(code);
  tick(run);
  run.input.keyUp(code);
  tick(run);
}

let failures = 0;
const check = (label, condition, details = '') => {
  if (!condition) failures += 1;
  console.log(`  ${condition ? 'PASS' : 'FAIL'}  ${label}${condition || !details ? '' : ` -> ${details}`}`);
};

console.log('=== overworld scene verification ===\n');

const keyboardCases = [
  {
    label: 'below piano facing up',
    kind: 'piano',
    code: 'Enter',
    walk: [['ArrowRight', 115], ['ArrowUp', 12]],
  },
  {
    label: 'right of desk facing left',
    kind: 'desk',
    code: 'KeyZ',
    walk: [['ArrowUp', 14], ['ArrowLeft', 40]],
  },
  {
    label: 'below desk facing up',
    kind: 'desk',
    code: 'Enter',
    walk: [['ArrowDown', 10], ['ArrowLeft', 87], ['ArrowRight', 24], ['ArrowUp', 8]],
  },
  {
    label: 'below pinboard facing up',
    kind: 'pinboard',
    code: 'Enter',
    walk: [['ArrowRight', 71], ['ArrowUp', 56]],
  },
  {
    label: 'beside filing cabinet',
    kind: 'cabinet',
    code: 'Enter',
    walk: [['ArrowLeft', 90], ['ArrowUp', 80], ['ArrowRight', 20]],
  },
  {
    label: 'below door facing up',
    kind: 'door',
    code: 'Space',
    walk: [['ArrowLeft', 105], ['ArrowUp', 140]],
  },
  {
    label: 'past the piano to door four',
    kind: 'door',
    code: 'Space',
    walk: [['ArrowRight', 145], ['ArrowUp', 130], ['ArrowLeft', 18], ['ArrowUp', 1]],
  },
  {
    label: 'around the stair landing to door five',
    kind: 'door',
    code: 'Space',
    walk: [['ArrowDown', 10], ['ArrowRight', 165], ['ArrowUp', 142], ['ArrowRight', 34], ['ArrowUp', 1]],
  },
  {
    label: 'stairs from the room floor',
    kind: 'stairs',
    code: 'KeyZ',
    walk: [['ArrowRight', 190]],
  },
];

const keyboardPromptKinds = new Set();
for (const testCase of keyboardCases) {
  const keyboard = makeRun({
    caseFiles: testCase.kind === 'cabinet' ? [{ id: 'pokayoke', title: 'POKAYOKE' }] : [],
  });
  for (const [code, frames] of testCase.walk) holdCode(keyboard, code, frames);
  const prompt = keyboard.ctx.prompt;
  if (prompt?.kind) keyboardPromptKinds.add(prompt.kind);
  check(`held arrow keys focus ${testCase.label}`, prompt?.kind === testCase.kind, JSON.stringify(prompt));
  const selectCount = keyboard.sounds.filter((sound) => sound.name === 'select').length;
  pressCode(keyboard, testCase.code);
  if (testCase.kind === 'piano') {
    let dialogueDraws = true;
    try {
      keyboard.scene.draw(stubContext(), keyboard.ctx);
    } catch (error) {
      dialogueDraws = false;
      console.error(`  dialogue draw error: ${error.message}`);
    }
    check('piano dialogue draws with its speaker label', dialogueDraws);
  }
  check(`mapped ${testCase.code} opens ${testCase.kind} dialogue`, keyboard.sounds.filter((sound) =>
    sound.name === 'select').length > selectCount || keyboard.events.some((event) => event.name === 'locked'));
  if (testCase.kind === 'door') {
    check('keyboard action emits locked once without entering', keyboard.events.filter((event) =>
      event.name === 'locked').length === 1 && keyboard.events.every((event) => event.name !== 'enter'));
  } else if (testCase.kind === 'cabinet') {
    tick(keyboard, 100);
    pressCode(keyboard, testCase.code);
    pressCode(keyboard, testCase.code);
    tick(keyboard, 100);
    pressCode(keyboard, testCase.code);
    pressCode(keyboard, testCase.code);
    check('keyboard dialogue choice emits casefile', keyboard.events.some((event) => event.name === 'casefile'));
    const casefileEvents = keyboard.events.filter((event) => event.name === 'casefile');
    check('cabinet casefile event carries the configured id exactly once', casefileEvents.length === 1
      && casefileEvents[0].data.id === 'pokayoke');
  } else {
    tick(keyboard, 100);
    pressCode(keyboard, testCase.code);
    if (testCase.kind === 'stairs') {
      tick(keyboard, 60);
      pressCode(keyboard, testCase.code);
    }
    tick(keyboard, 40);
    pressCode(keyboard, testCase.code);
    const expectedEvent = testCase.kind === 'desk' ? 'desk'
      : testCase.kind === 'piano' ? 'music'
      : testCase.kind === 'pinboard' ? 'design' : 'stairs';
    check(`keyboard dialogue choice emits ${expectedEvent}`, keyboard.events.some((event) => event.name === expectedEvent));
    if (testCase.kind === 'piano') {
      check('piano emits exactly one music event', keyboard.events.filter((event) => event.name === 'music').length === 1);
    }
  }
  keyboard.scene.dispose(keyboard.ctx);
}

const movement = makeRun();
movement.scene.draw(stubContext(), movement.ctx);
hold(movement, 'left', 63);
hold(movement, 'up', 6);
check('held arrows move the player into interaction range', movement.prompts.some((prompt) => prompt?.kind === 'desk'));
movement.scene.dispose(movement.ctx);

const wall = makeRun({ startNear: 'education' });
hold(wall, 'up', 120);
check('north wall collision keeps the nearby door in focus', wall.ctx.prompt?.kind === 'door');
hold(wall, 'down', 60);
check('player can move away after reaching the north wall', wall.ctx.prompt === null);
wall.scene.dispose(wall.ctx);

check('onPrompt reports stairs, desk, piano, pinboard, cabinet and door', ['desk', 'stairs', 'piano', 'pinboard', 'cabinet', 'door'].every((kind) =>
  keyboardPromptKinds.has(kind)));

const openDoor = makeRun({
  startNear: 'education',
  doors: [{ episodeId: 'education', number: 1, title: 'EDUCATION', unlocked: true, cleared: true }],
});
tap(openDoor, 'action');
tick(openDoor, 80);
tap(openDoor, 'action');
tick(openDoor, 20);
tap(openDoor, 'action');
check('unlocked door emits enter with its episodeId', openDoor.events.some((event) =>
  event.name === 'enter' && event.data.episodeId === 'education'));
openDoor.scene.dispose(openDoor.ctx);

const unlock = makeRun({
  justUnlocked: ['education'],
  doors: [{ episodeId: 'education', number: 1, title: 'EDUCATION', unlocked: true, cleared: false }],
});
tick(unlock, 31, true);
check('newly unlocked door plays its one-time cue', unlock.sounds.filter((sound) => sound.name === 'unlock').length === 1);
unlock.scene.dispose(unlock.ctx);

const reduced = makeRun({
  startNear: 'education',
  reducedMotion: true,
  doors: [{ episodeId: 'education', number: 1, title: 'EDUCATION', unlocked: true, cleared: false }],
});
tap(reduced, 'action');
tap(reduced, 'action');
tap(reduced, 'action');
check('reduced motion presents full dialogue and keeps choices usable', reduced.events.some((event) => event.name === 'enter'));
reduced.scene.dispose(reduced.ctx);

const pointerRun = makeRun();
pointerRun.input.click(200, 448);
tick(pointerRun);
tick(pointerRun, 180);
tap(pointerRun, 'action');
tick(pointerRun, 20);
pointerRun.input.click(180, 510);
tick(pointerRun);
check('tap-to-walk opens the desk and pointer choice emits desk', pointerRun.events.filter((event) => event.name === 'desk').length === 1
  && pointerRun.sounds.some((sound) => sound.name === 'talk'));
pointerRun.scene.dispose(pointerRun.ctx);

check('dispose removes every listener it added', [...listeners.values()].every((set) => set.size === 0));
console.log(`\n${failures === 0 ? 'ALL PASSED' : `${failures} FAILURE(S)`}`);
process.exit(failures === 0 ? 0 : 1);
