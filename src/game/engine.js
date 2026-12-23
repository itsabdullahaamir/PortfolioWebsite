/**
 * The 2D engine shared by the overworld and every minigame.
 *
 * This is deliberately small and deliberately frozen: five separate
 * minigame scenes are written against the Scene interface below, so the
 * cost of changing this file is five rewrites. Add to the scene CONTEXT
 * if a scene needs something new; avoid changing what is already there.
 *
 * -- Coordinate system ----------------------------------------------
 * Every scene draws into a fixed virtual box of VW x VH (960 x 540)
 * regardless of the real canvas size. The engine letterboxes that box
 * into whatever space it is given and applies the transform before
 * calling draw(), so a scene never does its own scaling maths and level
 * geometry is identical on a 375px phone and a 2560px monitor.
 *
 * Letterbox bars are painted --ink, which is also the ground colour of
 * every scene in this game, so on a tall phone the bars read as frame
 * rather than as a broken layout.
 *
 * -- Timestep --------------------------------------------------------
 * update() runs at a fixed 60Hz via an accumulator, so physics is
 * identical on a 60Hz and a 144Hz display -- a variable dt would make
 * jump heights in the runner scene depend on the visitor's monitor.
 * draw() runs once per animation frame. The accumulator is clamped to 5
 * steps so a backgrounded tab returning after 30 seconds replays a third
 * of a second, not 1,800 physics steps in one blocking frame.
 *
 * -- Scene interface (the frozen contract) ---------------------------
 *   const scene = {
 *     init?(ctx)        // once, when the scene becomes active
 *     update?(dt, ctx)  // fixed step; dt is ALWAYS 1/60
 *     draw(g, ctx)      // g is a 2D context already transformed to the
 *                       // virtual box; (0,0) top-left, (960,540)
 *                       // bottom-right, clipped to the box
 *     dispose?(ctx)     // cleanup on unmount / scene swap
 *   }
 *
 * -- Scene context ---------------------------------------------------
 *   ctx.W, ctx.H          960, 540, unless the scene has a view(cssW, cssH)
 *                         returning its own { W, H } (only the floor does).
 *   ctx.time              seconds since this scene's init
 *   ctx.frame             integer frames since init
 *   ctx.input             see createInput() below
 *   ctx.palette           { ink, paper, shadow, signal, dusk, bone }
 *   ctx.reducedMotion     boolean; honour it (root CLAUDE.md 6 rule 5)
 *   ctx.emit(name, data)  send an event up to React
 *   ctx.sound(name, ...)  play a cue from src/lib/sound.js
 *   ctx.state             free-form object a scene may stash things on
 *   ctx.shake(str, ms)    screen shake in virtual px, decays linearly
 *   ctx.hitstop(ms)       freeze scene updates for ms (input preserved)
 *   ctx.burst(opts)       spawn particles ({ x, y, count, color, ... })
 */

import { drawParticles } from './draw.js';

export const VW = 960;
export const VH = 540;

const STEP = 1 / 60;
const MAX_STEPS = 5;
const MAX_PARTICLES = 300;
const FEEL_EPS = 1e-6;

/* -- Game feel -------------------------------------------------------
   Shared screen shake, hitstop, and particles. Kept DOM-free so tests
   can drive it directly in Node without stubbing window/document. */

export function createFeel({ reducedMotion = false, random = Math.random } = {}) {
  let clock = 0;
  let shakeStrength = 0;
  let shakeStart = 0;
  let shakeEnd = 0;
  let hitstopRemaining = 0;
  const particles = [];

  const feel = {
    reducedMotion: Boolean(reducedMotion),
    particles,

    shake(strength, ms) {
      if (feel.reducedMotion) return;
      if (!(strength > 0) || !(ms > 0)) return;
      const end = clock + ms / 1000;
      if (clock >= shakeEnd) {
        shakeStrength = strength;
        shakeStart = clock;
        shakeEnd = end;
      } else {
        // Overlapping shakes keep the stronger peak and the later end.
        if (strength > shakeStrength) {
          shakeStrength = strength;
          shakeStart = clock;
        }
        if (end > shakeEnd) shakeEnd = end;
      }
    },

    hitstop(ms) {
      if (!(ms > 0)) return;
      hitstopRemaining = Math.max(hitstopRemaining, ms / 1000);
    },

    burst({
      x,
      y,
      count = 12,
      color = 'bone',
      speed = 160,
      spread = Math.PI * 2,
      angle = -Math.PI / 2,
      life = 0.6,
      gravity = 500,
      size = 2.5,
    } = {}) {
      if (feel.reducedMotion) return;
      const n = Math.max(0, Math.floor(count));
      if (n === 0 || !(life > 0)) return;
      for (let i = 0; i < n; i += 1) {
        const a = angle + (random() - 0.5) * spread;
        const v = speed * (0.45 + random() * 0.55);
        const pLife = life * (0.6 + random() * 0.4);
        particles.push({
          x,
          y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          color,
          life: pLife,
          maxLife: pLife,
          gravity,
          size,
        });
      }
      if (particles.length > MAX_PARTICLES) {
        particles.splice(0, particles.length - MAX_PARTICLES);
      }
    },

    step(dt) {
      clock += dt;
      if (clock >= shakeEnd - FEEL_EPS) {
        shakeStrength = 0;
        shakeStart = 0;
        shakeEnd = 0;
      }

      // Particles keep moving through hitstop so impacts feel alive even
      // while the scene itself is frozen.
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= FEEL_EPS) {
          particles.splice(i, 1);
          continue;
        }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      const frozen = hitstopRemaining > 0;
      if (frozen) {
        hitstopRemaining -= dt;
        if (hitstopRemaining <= FEEL_EPS) hitstopRemaining = 0;
      }
      return frozen;
    },

    offset() {
      if (feel.reducedMotion || shakeStrength <= 0 || clock >= shakeEnd - FEEL_EPS) {
        return { x: 0, y: 0 };
      }
      const span = Math.max(shakeEnd - shakeStart, FEEL_EPS);
      const frac = Math.max(0, Math.min(1, (shakeEnd - clock) / span));
      const amp = shakeStrength * frac;
      return {
        x: (random() * 2 - 1) * amp || 0,
        y: (random() * 2 - 1) * amp || 0,
      };
    },

    reset() {
      clock = 0;
      shakeStrength = 0;
      shakeStart = 0;
      shakeEnd = 0;
      hitstopRemaining = 0;
      particles.length = 0;
    },
  };

  return feel;
}

/* -- Input -----------------------------------------------------------
   Actions are named, never raw keys, so a scene says pressed('action')
   and the mapping from Space/Enter/Z/tap lives in exactly one place.
   held() is level-triggered (is it down right now); pressed() is
   edge-triggered and cleared after each update step, so one keypress can
   never fire twice. */

const KEY_MAP = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  Space: 'action',
  Enter: 'action',
  KeyZ: 'action',
  KeyE: 'action',
  Escape: 'cancel',
  KeyX: 'cancel',
};

function createInput(canvas, toVirtual) {
  const held = new Set();
  const pressed = new Set();
  const released = new Set();
  const pointer = { x: -1, y: -1, down: false, pressed: false, released: false };

  const press = (action) => {
    if (!held.has(action)) pressed.add(action);
    held.add(action);
  };
  const release = (action) => {
    held.delete(action);
    released.add(action);
  };

  const onKeyDown = (event) => {
    const action = KEY_MAP[event.code];
    if (!action) return;
    // Never swallow keys aimed at a real control. The canvas shares the
    // page with real button/link chrome (pause, skip, back), and a
    // visitor who tabbed to those must still be able to activate them.
    const target = event.target;
    if (target instanceof HTMLElement && target.closest('button, a, input, select, textarea')) {
      return;
    }
    // Space and the arrows scroll the page by default, which fights
    // every scene here. Escape is deliberately NOT prevented --
    // EscapeBack.jsx owns it globally.
    if (action !== 'cancel') event.preventDefault();
    press(action);
  };

  const onKeyUp = (event) => {
    const action = KEY_MAP[event.code];
    if (action) release(action);
  };

  // A tab switch mid-hold never delivers the keyup, which would leave a
  // runner scene holding 'action' forever after the visitor came back.
  const onBlur = () => {
    for (const action of held) released.add(action);
    held.clear();
    pointer.down = false;
  };

  const setPointer = (event) => {
    const rect = canvas.getBoundingClientRect();
    const p = toVirtual(event.clientX - rect.left, event.clientY - rect.top);
    pointer.x = p.x;
    pointer.y = p.y;
  };

  const onPointerDown = (event) => {
    setPointer(event);
    pointer.down = true;
    pointer.pressed = true;
    // Touch doubles as the single-button control, so every scene that
    // reads pressed('action') is tap-playable with no extra work.
    press('action');
    try {
      canvas.setPointerCapture?.(event.pointerId);
    } catch {
      /* capture is a nicety; losing it only affects drag-outside */
    }
  };

  const onPointerMove = (event) => setPointer(event);

  const onPointerUp = (event) => {
    setPointer(event);
    pointer.down = false;
    pointer.released = true;
    release('action');
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  return {
    held: (action) => held.has(action),
    pressed: (action) => pressed.has(action),
    released: (action) => released.has(action),
    /** Horizontal axis as -1 / 0 / 1 -- the overworld's main read. */
    axisX: () => (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0),
    axisY: () => (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0),
    pointer,
    /** Called by the loop after each update step. */
    flush() {
      pressed.clear();
      released.clear();
      pointer.pressed = false;
      pointer.released = false;
    },
    destroy() {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    },
  };
}

/* -- The loop ------------------------------------------------------ */

export function createGame(canvas, options = {}) {
  const { palette, reducedMotion = false, emit = () => {}, sound = () => {} } = options;

  const g = canvas.getContext('2d', { alpha: false });
  let scene = null;
  let raf = 0;
  let running = false;
  let last = 0;
  let accumulator = 0;

  // Letterbox transform, recomputed on resize only.
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  const toVirtual = (cssX, cssY) => ({
    x: (cssX - offsetX) / scale,
    y: (cssY - offsetY) / scale,
  });

  const input = createInput(canvas, toVirtual);
  const feel = createFeel({ reducedMotion });

  const ctx = {
    W: VW,
    H: VH,
    time: 0,
    frame: 0,
    input,
    palette,
    reducedMotion,
    emit,
    sound,
    state: {},
    shake: (strength, ms) => feel.shake(strength, ms),
    hitstop: (ms) => feel.hitstop(ms),
    burst: (opts) => feel.burst(opts),
    dpr: 1,
    cssW: 1,
    cssH: 1,
  };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = Math.max(1, Math.round(rect.width));
    const cssH = Math.max(1, Math.round(rect.height));
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    // "contain" fit: the whole virtual box is always visible, never
    // cropped, so no scene can hide a control off-screen on some device.
    const { W, H } = scene?.view?.(cssW, cssH) ?? { W: VW, H: VH };
    ctx.W = W;
    ctx.H = H;
    scale = Math.min(cssW / W, cssH / H);
    offsetX = (cssW - W * scale) / 2;
    offsetY = (cssH - H * scale) / 2;
    ctx.dpr = dpr;
    ctx.cssW = cssW;
    ctx.cssH = cssH;
  }

  function render() {
    const dpr = ctx.dpr || 1;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Bars are the same ink as every scene's ground, so they read as
    // frame, not as a gap.
    g.fillStyle = palette.ink;
    g.fillRect(0, 0, ctx.cssW, ctx.cssH);

    g.save();
    g.translate(offsetX, offsetY);
    g.scale(scale, scale);
    g.beginPath();
    g.rect(0, 0, ctx.W, ctx.H);
    g.clip();
    feel.reducedMotion = Boolean(ctx.reducedMotion);
    const shakeOff = feel.offset();
    if (shakeOff.x || shakeOff.y) g.translate(shakeOff.x, shakeOff.y);
    scene?.draw?.(g, ctx);
    drawParticles(g, feel.particles, palette);
    g.restore();
  }

  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (!last) last = now;
    let delta = (now - last) / 1000;
    last = now;
    // Clamp a long stall (backgrounded tab, GC pause) rather than
    // catching up on it.
    if (delta > MAX_STEPS * STEP) delta = MAX_STEPS * STEP;
    accumulator += delta;

    let steps = 0;
    while (accumulator >= STEP && steps < MAX_STEPS) {
      feel.reducedMotion = Boolean(ctx.reducedMotion);
      if (!feel.step(STEP)) {
        ctx.time += STEP;
        ctx.frame += 1;
        scene?.update?.(STEP, ctx);
        input.flush();
      }
      accumulator -= STEP;
      steps += 1;
    }
    render();
  }

  const onResize = () => {
    resize();
    render();
  };

  return {
    get context() {
      return ctx;
    },
    setScene(next) {
      if (scene) scene.dispose?.(ctx);
      scene = next;
      ctx.time = 0;
      ctx.frame = 0;
      ctx.state = {};
      feel.reducedMotion = Boolean(ctx.reducedMotion);
      feel.reset();
      accumulator = 0;
      resize(); // the new scene may want another view
      scene?.init?.(ctx);
      render();
    },
    start() {
      if (running) return;
      resize();
      running = true;
      last = 0;
      window.addEventListener('resize', onResize);
      raf = requestAnimationFrame(frame);
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    },
    destroy() {
      this.stop();
      if (scene) scene.dispose?.(ctx);
      scene = null;
      input.destroy();
    },
    /** Exposed for tests and for overlay hit-testing. */
    toVirtual,
    resize,
  };
}
