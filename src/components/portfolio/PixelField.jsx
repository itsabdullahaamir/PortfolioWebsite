import { useEffect, useRef } from 'react';
import { COUNT, forms, MOVING } from './forms.js';

const TRAVEL = 900;
const STAGGER = 380;
const REACH = 90;
const ease = (p) => 1 - (1 - p) ** 4;
const clamp = (v) => Math.min(1, Math.max(0, v));

/**
 * One canvas over the whole page, drawing the 313 squares. Every element with
 * `data-form` is a stop: once its top passes 62% of the viewport the squares
 * travel to it. `data-stage` on another element means "draw over there instead".
 * At rest, squares are placed from the live element box, so they never lag scroll.
 */
export default function PixelField({ rootRef, reduced }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const css = getComputedStyle(document.documentElement);
    const INK = css.getPropertyValue('--ink');
    const RED = css.getPropertyValue('--signal');
    const stops = [...rootRef.current.querySelectorAll('[data-form]')];
    const stage = rootRef.current.querySelector('[data-stage]');
    const finePointer = matchMedia('(pointer: fine)').matches;
    const pointer = { x: -999, y: -999 };
    const now = new Float32Array(COUNT * 3); // last drawn, in page coordinates
    const from = new Float32Array(COUNT * 3);
    const delay = new Float32Array(COUNT);
    let dpr = 1;
    let active = null;
    let startedAt = 0;
    let layout = null;
    let layoutKey = '';
    let lastFrame = '';
    let raf = 0;

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = innerWidth * dpr;
      canvas.height = innerHeight * dpr;
      lastFrame = '';
    };

    const frame = (time) => {
      raf = requestAnimationFrame(frame);
      const line = innerHeight * 0.62;
      const next = stops.findLast((el) => el.getBoundingClientRect().top < line) ?? stops[0];
      const box = (next.hasAttribute('data-on-stage') ? stage : next).getBoundingClientRect();
      const name = next.dataset.form;
      const key = `${name}|${box.width}|${box.height}`;
      if (key !== layoutKey) {
        layout = forms[name](box.width, box.height);
        layoutKey = key;
      }

      if (next !== active) {
        if (active) from.set(now);
        else for (let i = 0; i < COUNT; i++) from.set([box.left + box.width / 2, scrollY - 60, i ? 0 : box.width], i * 3);
        let far = 1;
        for (let i = 0; i < COUNT; i++) {
          delay[i] = Math.hypot(box.left + layout.items[i][0] - from[i * 3], box.top + scrollY + layout.items[i][1] - from[i * 3 + 1]);
          far = Math.max(far, delay[i]);
        }
        for (let i = 0; i < COUNT; i++) delay[i] = i ? (delay[i] / far) * STAGGER : 0;
        startedAt = active ? time : time + 450; // on load, wait for the name to rise
        active = next;
      }

      const elapsed = reduced ? Infinity : time - startedAt;
      const settled = elapsed > TRAVEL + STAGGER;
      const moving = !reduced && MOVING.has(name);
      const signature = `${layoutKey}|${box.left}|${box.top}|${pointer.x}|${pointer.y}`;
      if (settled && !moving && signature === lastFrame) return;
      lastFrame = settled ? signature : '';

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = INK;
      for (let n = 1; n <= COUNT; n++) {
        const i = n % COUNT; // red last, so it is always on top
        const target = i || !moving ? layout.items[i] : layout.red(time / 1000);
        const k = settled ? 1 : ease(clamp((elapsed - delay[i]) / TRAVEL));
        const o = i * 3;
        let x = from[o] + (box.left + target[0] - from[o]) * k;
        let y = from[o + 1] + (box.top + scrollY + target[1] - from[o + 1]) * k;
        const s = from[o + 2] + (target[2] - from[o + 2]) * k;
        now[o] = x;
        now[o + 1] = y;
        now[o + 2] = s;
        y -= scrollY;
        if (s < 0.3 || y < -s || y > innerHeight + s) continue;
        if (i) {
          const dx = x - pointer.x;
          const dy = y - pointer.y;
          const d = Math.hypot(dx, dy);
          if (d < REACH && d > 0) {
            const push = (1 - d / REACH) * 12;
            x += (dx / d) * push;
            y += (dy / d) * push;
          }
        } else ctx.fillStyle = RED;
        const size = Math.max(1, Math.round(s * dpr));
        ctx.fillRect(Math.round((x - s / 2) * dpr), Math.round((y - s / 2) * dpr), size, size);
      }
    };

    const onPointer = (event) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
    };
    resize();
    window.addEventListener('resize', resize);
    if (finePointer && !reduced) window.addEventListener('pointermove', onPointer, { passive: true });
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointer);
    };
  }, [rootRef, reduced]);

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-20 h-screen w-screen print:hidden" />;
}
