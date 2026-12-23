import { useEffect, useRef } from 'react';
import { tileGrid, tileOrder } from '../lib/worldTiles.js';
import { useSound } from '../lib/sound.js';

const COVER_MS = 520;
const EDGE = 0.07; // the share of the journey a tile spends half-grown

let press = null;
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (e) => { press = { x: e.clientX, y: e.clientY, at: performance.now() }; }, true);
}

/** Steps 0 to 1 over `ms`. The timeout finishes the job if frames never come. */
function run(ms, onStep, onDone) {
  const start = performance.now();
  let raf = 0;
  let timer = 0;
  const stop = () => { cancelAnimationFrame(raf); clearTimeout(timer); };
  const finish = () => { stop(); onStep(1); onDone(); };
  const tick = (now) => {
    const p = Math.max(0, (now - start) / ms);
    if (p >= 1) return finish();
    onStep(p);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  timer = setTimeout(finish, ms + 500);
  return stop;
}

/**
 * The move between the plain site and the game. While `crossing`, square tiles
 * spread from the last press until the old screen is hidden, then `onCovered`
 * swaps the screens and the tiles clear in the same order.
 */
export default function WorldShift({ crossing, world, ready, onCovered }) {
  const canvasRef = useRef(null);
  const shift = useRef({ cover: 0 });
  const playSound = useSound();
  const latest = useRef({});
  useEffect(() => { latest.current = { onCovered, ready, playSound }; });

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const s = shift.current;
    if (!crossing && !s.cover) return undefined;

    const draw = (cover, clear) => {
      const { grid, order, color, red } = s;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < order.length; i++) {
        if (order[i] >= cover || order[i] < clear) continue;
        const edge = clear ? order[i] < clear + EDGE : order[i] > cover - EDGE && cover < 1;
        const inset = edge ? Math.round(grid.size / 4) : 0;
        ctx.fillStyle = edge && i % 5 === 0 ? red : color;
        ctx.fillRect((i % grid.cols) * grid.size + inset, Math.floor(i / grid.cols) * grid.size + inset, grid.size - inset * 2, grid.size - inset * 2);
      }
    };

    if (!crossing) {
      const reached = s.cover;
      return run(COVER_MS, (p) => draw(reached, p), () => {
        s.cover = 0;
        canvas.style.display = 'none';
      });
    }

    const css = getComputedStyle(document.documentElement);
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const from = press && performance.now() - press.at < 1000 ? press : { x: canvas.width - 60, y: 40 };
    s.grid = tileGrid(canvas.width, canvas.height);
    s.order = tileOrder(s.grid, from.x, from.y);
    s.color = css.getPropertyValue(world === 'game' ? '--ink' : '--bone');
    s.red = css.getPropertyValue('--signal');
    canvas.style.display = 'block';
    latest.current.playSound(world === 'game' ? 'whooshIn' : 'whooshOut');

    let cancelled = false;
    let hold = 0;
    const stop = run(COVER_MS, (p) => { s.cover = p; draw(p, 0); }, async () => {
      // Give the next screen's code a moment to arrive, but never wait on it.
      await Promise.race([latest.current.ready, new Promise((r) => { hold = setTimeout(r, 1500); })]);
      clearTimeout(hold);
      if (!cancelled) latest.current.onCovered();
    });
    return () => { cancelled = true; clearTimeout(hold); stop(); };
  }, [crossing, world]);

  return <canvas ref={canvasRef} aria-hidden="true" className="fixed inset-0 z-[80] hidden print:hidden" />;
}
