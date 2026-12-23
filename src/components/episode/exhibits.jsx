import { useEffect, useMemo, useRef, useState } from 'react';
import { rng } from '../../game/draw.js';

/**
 * The hands-on half of every episode scene. Each kind is picked by
 * `panel.exhibit.kind` in data/episodes.js, which also holds all its words.
 * They illustrate the paragraph beside them and never add a fact.
 */
const SPRITE = `${import.meta.env.BASE_URL}sprites/player.png`;
const BUTTON = 'ep-button px-4 py-2 font-body text-sm font-bold';

/** The site's pixel character. row: 0 front, 1 back, 2 left, 3 right. */
export function Hero({ row = 0, size = 48, walking = false, className = '' }) {
  return (
    <span
      aria-hidden="true"
      className={`block shrink-0 ${walking ? 'ep-walk' : ''} ${className}`}
      style={{
        width: size,
        height: size,
        '--w': `${size}px`,
        backgroundImage: `url(${SPRITE})`,
        backgroundSize: `${size * 3}px ${size * 4}px`,
        backgroundPositionY: -row * size,
        imageRendering: 'pixelated',
      }}
    />
  );
}

/** N dots, one of them his. A button sorts them; the pointer pushes them about. */
function Crowd({ data, reducedMotion }) {
  const canvasRef = useRef(null);
  const sortedRef = useRef(false);
  const wakeRef = useRef(() => {});
  const [sorted, setSorted] = useState(false);
  const { count, mark } = data;

  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas.getContext('2d');
    const style = getComputedStyle(canvas);
    const dim = style.getPropertyValue('--ep-text');
    const hot = style.getPropertyValue('--ep-accent');
    const random = rng(count);
    const pointer = { x: -999, y: -999 };
    let dots = [];
    let raf = 0;
    let W = 0;
    let H = 0;
    let cell = 0;

    const layout = () => {
      const ratio = window.devicePixelRatio || 1;
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      canvas.width = W * ratio;
      canvas.height = H * ratio;
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      const columns = Math.ceil(Math.sqrt((count * W) / H));
      cell = Math.min(W / columns, H / Math.ceil(count / columns));
      dots = Array.from({ length: count }, (_, i) => {
        const old = dots[i];
        const lx = random() * W;
        const ly = random() * H;
        return {
          lx, ly,
          gx: ((i % columns) + 0.5) * (W / columns),
          gy: (Math.floor(i / columns) + 0.5) * cell,
          x: old?.x ?? lx,
          y: old?.y ?? ly,
        };
      });
    };
    const frame = () => {
      raf = 0;
      g.clearRect(0, 0, W, H);
      const s = Math.max(2, Math.floor(cell * 0.55));
      let moving = false;
      const draw = (i) => {
        const d = dots[i];
        let tx = sortedRef.current ? d.gx : d.lx;
        let ty = sortedRef.current ? d.gy : d.ly;
        const dx = tx - pointer.x;
        const dy = ty - pointer.y;
        const near = Math.hypot(dx, dy);
        if (near < 46 && i !== mark - 1) {
          tx += (dx / (near || 1)) * (46 - near);
          ty += (dy / (near || 1)) * (46 - near);
        }
        const ease = reducedMotion ? 1 : 0.08 + (i % 7) * 0.012;
        d.x += (tx - d.x) * ease;
        d.y += (ty - d.y) * ease;
        if (Math.abs(tx - d.x) + Math.abs(ty - d.y) > 0.4) moving = true;
        const mine = i === mark - 1 && sortedRef.current;
        g.fillStyle = mine ? hot : dim;
        g.globalAlpha = mine ? 1 : 0.42;
        const size = mine ? Math.max(12, s * 1.7) : s;
        g.fillRect(d.x - size / 2, d.y - size / 2, size, size);
      };
      for (let i = 0; i < count; i += 1) if (i !== mark - 1) draw(i);
      if (mark) draw(mark - 1);
      if (moving) wake();
    };
    const wake = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const move = (event) => {
      const box = canvas.getBoundingClientRect();
      pointer.x = event.clientX - box.left;
      pointer.y = event.clientY - box.top;
      wake();
    };
    const leave = () => {
      pointer.x = -999;
      wake();
    };
    const resize = new ResizeObserver(() => {
      layout();
      wake();
    });
    resize.observe(canvas);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerleave', leave);
    wakeRef.current = wake;
    return () => {
      cancelAnimationFrame(raf);
      resize.disconnect();
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerleave', leave);
    };
  }, [count, mark, reducedMotion]);

  return (
    <div className="flex h-full flex-col gap-3">
      <canvas ref={canvasRef} aria-hidden="true" className="min-h-0 w-full flex-1" />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          aria-pressed={sorted}
          className={BUTTON}
          onClick={() => {
            sortedRef.current = !sorted;
            setSorted(!sorted);
            wakeRef.current();
          }}
        >
          {sorted ? data.off : data.on}
        </button>
        <p aria-live="polite" className="font-display text-base uppercase" style={{ color: 'var(--ep-accent)' }}>
          {sorted ? data.result : ''}
        </p>
      </div>
    </div>
  );
}

function Flip({ data }) {
  const [open, setOpen] = useState({});
  return (
    <ul className="grid h-full grid-cols-2 content-center gap-3 sm:gap-4">
      {data.cards.map((card, i) => (
        <li key={card.front} style={{ rotate: `${[-2, 1.5, 1, -1.5][i % 4]}deg` }}>
          <button
            type="button"
            aria-pressed={Boolean(open[i])}
            onClick={() => setOpen((was) => ({ ...was, [i]: !was[i] }))}
            className={`ep-card block min-h-[128px] w-full p-4 text-left ${open[i] ? 'ep-card-open' : ''}`}
          >
            <span className="block font-display text-base uppercase leading-tight">{open[i] ? card.back : card.front}</span>
            <span className="mt-2 block font-body text-xs opacity-70">{open[i] ? card.front : data.hint}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Click a node: breadth-first from there. Separate clusters stay dark. */
function Graph({ data, reducedMotion }) {
  const [order, setOrder] = useState([]);
  const [shown, setShown] = useState(0);
  const { nodes, edges } = data;

  useEffect(() => {
    if (shown >= order.length) return undefined;
    const timer = setTimeout(() => setShown((n) => n + 1), 260);
    return () => clearTimeout(timer);
  }, [order, shown]);

  const walk = (start) => {
    const seen = [start];
    for (let i = 0; i < seen.length; i += 1) {
      for (const [a, b] of edges) {
        const next = a === seen[i] ? b : b === seen[i] ? a : -1;
        if (next >= 0 && !seen.includes(next)) seen.push(next);
      }
    }
    setOrder(seen);
    setShown(reducedMotion ? seen.length : 1);
  };
  const visited = order.slice(0, shown);

  return (
    <div className="relative h-full min-h-[300px]">
      <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        {edges.map(([a, b]) => (
          <line
            key={`${a}-${b}`}
            x1={nodes[a].x} y1={nodes[a].y} x2={nodes[b].x} y2={nodes[b].y}
            stroke={visited.includes(a) && visited.includes(b) ? 'var(--ep-accent)' : 'var(--ep-text)'}
            strokeOpacity={visited.includes(a) && visited.includes(b) ? 1 : 0.25}
            strokeWidth="3"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      {nodes.map((node, i) => {
        const at = visited.indexOf(i);
        return (
          <button
            key={node.label}
            type="button"
            onClick={() => walk(i)}
            className={`absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap px-2.5 py-1.5 font-body text-xs font-bold ${at >= 0 ? 'ep-node-on' : 'ep-node'}`}
            style={{ left: `${node.x}%`, top: `${node.y}%` }}
          >
            {at >= 0 && data.numbered ? `${at + 1}. ` : ''}{node.label}
          </button>
        );
      })}
      <p aria-live="polite" className="absolute bottom-0 left-0 font-body text-sm font-bold" style={{ color: 'var(--ep-accent)' }}>
        {order.length && shown >= order.length ? data.result.replace('{n}', order.length) : ''}
      </p>
    </div>
  );
}

/** Pass over the gaps to fill them. */
function Clean({ data }) {
  const cells = useMemo(() => {
    const random = rng(41);
    return Array.from({ length: 84 }, () => ({ gap: random() > 0.42, h: 20 + Math.round(random() * 75) }));
  }, []);
  const [filled, setFilled] = useState(() => new Set());
  const gaps = cells.filter((cell) => cell.gap).length;
  const known = Math.round(((cells.length - gaps + filled.size) / cells.length) * 100);
  const fill = (i) => cells[i].gap && setFilled((was) => (was.has(i) ? was : new Set(was).add(i)));
  return (
    <div className="flex h-full flex-col justify-center gap-4">
      <div
        className="grid touch-none grid-cols-12 gap-1"
        onPointerMove={(event) => {
          const cell = document.elementFromPoint(event.clientX, event.clientY)?.dataset?.cell;
          if (cell) fill(Number(cell));
        }}
      >
        {cells.map((cell, i) => {
          const on = !cell.gap || filled.has(i);
          return (
            <span key={i} data-cell={i} className="ep-cell flex aspect-square items-end">
              {on ? (
                <span
                  className="pointer-events-none block w-full"
                  style={{ height: `${cell.h}%`, background: cell.gap ? 'var(--ep-accent)' : 'var(--ep-text)', opacity: cell.gap ? 1 : 0.45 }}
                />
              ) : (
                <span className="pointer-events-none w-full self-center text-center font-body text-xs opacity-40">?</span>
              )}
            </span>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={BUTTON} onClick={() => setFilled(new Set(cells.flatMap((cell, i) => (cell.gap ? [i] : []))))}>
          {data.button}
        </button>
        <p aria-live="polite" className="font-display text-base uppercase" style={{ color: 'var(--ep-accent)' }}>
          {known}% {data.unit}
        </p>
      </div>
    </div>
  );
}

const Leg = ({ inside }) => (
  <g>
    <path d="M60 0h80v84l10 24-8 34 -4 108H70l-6-108-10-34 8-24z" fill={inside ? 'var(--ink)' : 'var(--ep-skin)'} />
    {inside ? (
      <g fill="var(--bone)">
        <path d="M86 0h28v78l14 14v16H72V92l14-14z" />
        <path d="M74 120h52v12l-10 12v106H86V144l-12-12z" />
        <rect x="118" y="92" width="16" height="26" opacity=".75" />
        <path d="M134 146h8v104h-8z" opacity=".6" />
        <rect x="74" y="110" width="52" height="7" fill="var(--ep-accent)" />
      </g>
    ) : null}
  </g>
);

/** An x-ray window that follows the pointer or the arrow keys. */
function Lens({ data }) {
  const [at, setAt] = useState({ x: 100, y: 112 });
  const move = (dx, dy) => setAt((p) => ({ x: Math.min(170, Math.max(30, p.x + dx)), y: Math.min(220, Math.max(30, p.y + dy)) }));
  return (
    <svg
      viewBox="0 0 200 250"
      tabIndex={0}
      role="img"
      aria-label={data.label}
      className="mx-auto h-full max-h-[56vh] min-h-[300px] w-full touch-none"
      onPointerMove={(event) => {
        const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(event.currentTarget.getScreenCTM().inverse());
        setAt({ x: point.x, y: point.y });
      }}
      onKeyDown={(event) => {
        const step = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[event.key];
        if (!step) return;
        event.preventDefault();
        move(...step);
      }}
    >
      <clipPath id="ep-lens"><circle cx={at.x} cy={at.y} r="44" /></clipPath>
      <Leg />
      <g clipPath="url(#ep-lens)">
        <rect width="200" height="250" fill="var(--ink)" />
        <Leg inside />
      </g>
      <circle cx={at.x} cy={at.y} r="44" fill="none" stroke="var(--ep-accent)" strokeWidth="5" />
      <path d={`M${at.x + 32} ${at.y + 32}l26 26`} stroke="var(--ep-accent)" strokeWidth="9" />
    </svg>
  );
}

function Climb({ data }) {
  const [step, setStep] = useState(0);
  const last = data.steps;
  return (
    <div className="flex h-full flex-col justify-end gap-5">
      <div aria-hidden="true" className="flex h-64 items-end">
        {Array.from({ length: last + 1 }, (_, i) => (
          <div key={i} className="relative flex-1 border-t-4" style={{ height: `${14 + (i / last) * 58}%`, background: i <= step ? 'var(--ep-accent)' : 'var(--ep-soft)', borderColor: 'var(--ep-text)' }}>
            {i === step ? <Hero row={i === last ? 0 : 3} className="absolute bottom-full left-1/2 -translate-x-1/2" /> : null}
          </div>
        ))}
      </div>
      <label className="block">
        <span aria-live="polite" className="block font-display text-base uppercase">
          {step === 0 ? data.start : step === last ? data.end : `${data.unit} ${step}`}
        </span>
        <input type="range" min="0" max={last} value={step} onChange={(event) => setStep(Number(event.target.value))} className="ep-range mt-3 w-full" />
      </label>
    </div>
  );
}

function Moderate({ data }) {
  const [calls, setCalls] = useState([]);
  const message = data.messages[calls.length];
  return (
    <div className="flex h-full flex-col justify-center gap-4">
      <ul className="space-y-2">
        {data.messages.slice(0, calls.length).map((m, i) => (
          <li key={m.text} className="ep-cell flex items-center justify-between gap-3 px-3 py-2 font-body text-sm">
            <span className={calls[i] === 'remove' ? 'line-through opacity-50' : ''}>{m.text}</span>
            <span className="shrink-0 text-xs font-bold" style={{ color: 'var(--ep-accent)' }}>
              {calls[i] === m.call ? data.agree : data.differ}
            </span>
          </li>
        ))}
      </ul>
      {message ? (
        <div className="ep-card p-5">
          <p aria-live="polite" className="font-body text-base font-semibold">{message.text}</p>
          <div className="mt-4 flex gap-3">
            <button type="button" className={BUTTON} onClick={() => setCalls([...calls, 'keep'])}>{data.keep}</button>
            <button type="button" className={BUTTON} onClick={() => setCalls([...calls, 'remove'])}>{data.remove}</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <p className="font-display text-base uppercase">{data.done}</p>
          <button type="button" className={BUTTON} onClick={() => setCalls([])}>{data.again}</button>
        </div>
      )}
    </div>
  );
}

const shift = (text, by) =>
  text.replace(/[A-Z]/g, (letter) => String.fromCharCode(((letter.charCodeAt(0) - 65 + by + 26) % 26) + 65));

function Cipher({ data }) {
  const [turn, setTurn] = useState(0);
  const solved = turn === data.key;
  return (
    <div className="flex h-full flex-col justify-center gap-6">
      <p aria-live="polite" className="ep-cell break-words p-5 font-display text-lg uppercase leading-snug" style={{ color: solved ? 'var(--ep-accent)' : undefined }}>
        {shift(data.text, data.key - turn)}
      </p>
      <label className="block font-body text-sm font-bold">
        {solved ? data.solved : data.label}
        <input type="range" min="0" max="25" value={turn} onChange={(event) => setTurn(Number(event.target.value))} className="ep-range mt-3 w-full" />
      </label>
    </div>
  );
}

function Trophy({ data, reducedMotion }) {
  const [lifts, setLifts] = useState(0);
  const pieces = useMemo(() => {
    const random = rng(77);
    return Array.from({ length: 46 }, () => ({ x: random() * 100, delay: random() * 0.5, tone: Math.floor(random() * 3), drift: (random() - 0.5) * 120 }));
  }, []);
  return (
    <div className="relative flex h-full min-h-[320px] flex-col items-center justify-end overflow-hidden">
      {lifts && !reducedMotion
        ? pieces.map((piece, i) => (
          <span
            key={`${lifts}-${i}`}
            aria-hidden="true"
            className="ep-confetti absolute -top-3 h-3 w-2"
            style={{ left: `${piece.x}%`, animationDelay: `${piece.delay}s`, '--drift': `${piece.drift}px`, background: ['var(--ep-accent)', 'var(--bone)', 'var(--signal)'][piece.tone] }}
          />
        ))
        : null}
      <svg aria-hidden="true" viewBox="0 0 24 22" shapeRendering="crispEdges" className="h-28 transition-transform duration-300" style={{ transform: `translateY(${lifts ? 0 : 44}px)` }}>
        <path fill="var(--ep-accent)" d="M5 1h14v8h-2v3h-3v4h-4v-4H7V9H5zM1 3h3v2H3v3h2v2H1zM20 3h3v7h-4V8h2V5h-1zM7 17h10v3H7z" />
        <path fill="var(--bone)" d="M7 3h2v5H7z" />
      </svg>
      <Hero size={96} />
      <div aria-hidden="true" className="flex w-64 items-end justify-center font-display text-lg text-ink">
        <span className="h-12 flex-1 bg-paper/70 pt-2 text-center">2</span>
        <span className="h-20 flex-1 pt-3 text-center" style={{ background: 'var(--ep-accent)' }}>1</span>
        <span className="h-9 flex-1 bg-paper/45 pt-1 text-center">3</span>
      </div>
      <button type="button" className={`${BUTTON} mt-5`} onClick={() => setLifts((n) => n + 1)}>{data.button}</button>
    </div>
  );
}

function River({ data }) {
  const [clean, setClean] = useState(30);
  const bank = (dirty) => (
    <svg aria-hidden="true" viewBox="0 0 160 90" preserveAspectRatio="none" shapeRendering="crispEdges" className="absolute inset-0 h-full w-full">
      <rect width="160" height="90" fill={dirty ? 'var(--shadow)' : 'var(--ep-sky)'} />
      <rect y="38" width="160" height="52" fill={dirty ? 'var(--ep-murk)' : 'var(--ep-water)'} />
      <rect y="34" width="160" height="6" fill={dirty ? 'var(--ink)' : 'var(--ep-grass)'} />
      {[12, 46, 88, 126].map((x, i) => (
        <g key={x}>
          <rect x={x} y={50 + i * 8} width="22" height="2" fill="var(--bone)" opacity={dirty ? 0.12 : 0.5} />
          {dirty
            ? <path d={`M${x + 4} ${56 + i * 5}h8v10h-8zM${x + 6} ${53 + i * 5}h4v3h-4z`} fill="var(--paper)" opacity=".6" />
            : <path d={`M${x + 2} ${60 + i * 5}h8v2h3v-3h2v8h-2v-3h-3v2h-8z`} fill="var(--ep-accent)" />}
          <path d={dirty ? `M${x + 10} 18h3v16h-3z` : `M${x + 10} 24h3v10h-3zM${x + 5} 12h13v13h-13z`} fill={dirty ? 'var(--ink)' : 'var(--ep-grass)'} />
        </g>
      ))}
    </svg>
  );
  return (
    <div className="flex h-full flex-col justify-center gap-4">
      <div className="relative min-h-[260px] flex-1 overflow-hidden border-4" style={{ borderColor: 'var(--ep-text)' }}>
        {bank(true)}
        <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - clean}% 0 0)` }}>{bank(false)}</div>
        <span aria-hidden="true" className="absolute inset-y-0 w-1.5 bg-bone" style={{ left: `calc(${clean}% - 3px)` }} />
      </div>
      <label className="block font-body text-sm font-bold">
        {data.label}
        <input type="range" min="0" max="100" value={clean} onChange={(event) => setClean(Number(event.target.value))} className="ep-range mt-3 w-full" />
      </label>
    </div>
  );
}

function Jump({ data, reducedMotion }) {
  const [hits, setHits] = useState(0);
  const count = Math.min(hits, data.count);
  return (
    <button
      type="button"
      onClick={() => setHits((n) => (n >= data.count ? 0 : n + 1))}
      className="relative block h-full min-h-[320px] w-full overflow-hidden border-4 text-left"
      style={{ borderColor: 'var(--ep-text)', background: 'var(--ep-sky)' }}
    >
      <span className="absolute left-4 top-3 font-display text-lg text-ink">{count} / {data.count}</span>
      <span className="absolute right-4 top-4 max-w-[45%] text-right font-body text-sm font-bold text-ink" aria-live="polite">
        {count >= data.count ? data.done : data.hint}
      </span>
      <span key={`b${hits}`} aria-hidden="true" className={`absolute bottom-[176px] left-1/2 -ml-6 flex h-12 w-12 items-center justify-center border-4 border-ink bg-ink font-display text-lg text-ink ${hits && !reducedMotion ? 'ep-bump' : ''}`} style={{ background: 'var(--ep-brick)' }}>?</span>
      {hits && !reducedMotion ? <span key={`c${hits}`} aria-hidden="true" className="ep-coin absolute bottom-[232px] left-1/2 -ml-2 h-6 w-4 border-4 border-ink bg-bone" /> : null}
      <span key={`h${hits}`} className={`absolute bottom-16 left-1/2 -ml-8 ${hits && !reducedMotion ? 'ep-jump' : ''}`}><Hero size={64} /></span>
      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-16 border-t-8" style={{ background: 'var(--ep-brick)', borderColor: 'var(--ep-grass)' }} />
    </button>
  );
}

const COLS = 9;
const ROWS = 6;
const HOME = 0;
const GOAL = COLS * ROWS - 1;
const isBlock = (i) => (i % COLS) % 2 === 1 && Math.floor(i / COLS) % 2 === 1;

/** Shortest dry route across the little street grid, or null. */
export function findRoute(flooded) {
  const from = new Map([[HOME, -1]]);
  const queue = [HOME];
  for (const at of queue) {
    if (at === GOAL) break;
    const x = at % COLS;
    for (const next of [x < COLS - 1 && at + 1, at + COLS, x > 0 && at - 1, at - COLS]) {
      if (next === false || next < 0 || next > GOAL || from.has(next) || isBlock(next) || flooded.has(next)) continue;
      from.set(next, at);
      queue.push(next);
    }
  }
  if (!from.has(GOAL)) return null;
  const route = [];
  for (let at = GOAL; at !== -1; at = from.get(at)) route.unshift(at);
  return route;
}

function Flood({ data }) {
  const [flooded, setFlooded] = useState(() => new Set());
  const route = useMemo(() => findRoute(flooded), [flooded]);
  return (
    <div className="flex h-full flex-col justify-center gap-4">
      <div className="grid grid-cols-9 gap-1">
        {Array.from({ length: COLS * ROWS }, (_, i) => {
          if (isBlock(i)) return <span key={i} aria-hidden="true" className="ep-tower aspect-square" />;
          const end = i === HOME || i === GOAL;
          const wet = flooded.has(i);
          return (
            <button
              key={i}
              type="button"
              disabled={end}
              aria-pressed={wet}
              aria-label={i === HOME ? data.from : i === GOAL ? data.to : `${data.street} ${i}`}
              onClick={() => setFlooded((was) => {
                const now = new Set(was);
                if (!now.delete(i)) now.add(i);
                return now;
              })}
              className="flex aspect-square items-center justify-center font-display text-sm text-ink"
              style={{ background: wet ? 'var(--ep-water)' : route?.includes(i) ? 'var(--ep-accent)' : 'var(--ep-soft)' }}
            >
              {i === HOME ? 'A' : i === GOAL ? 'B' : ''}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={BUTTON} onClick={() => setFlooded(new Set())}>{data.reset}</button>
        <p aria-live="polite" className="font-body text-sm font-bold">
          {route ? data.found.replace('{n}', route.length - 1) : data.blocked}
        </p>
      </div>
    </div>
  );
}

function Hash({ data }) {
  const [words, setWords] = useState(data.words);
  const [draft, setDraft] = useState('');
  const bucketOf = (word) => [...word.toUpperCase()].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 7;
  return (
    <div className="flex h-full flex-col justify-center gap-4">
      <ol className="space-y-1.5">
        {Array.from({ length: 7 }, (_, bucket) => (
          <li key={bucket} className="flex min-h-[34px] items-center gap-2 overflow-x-auto font-body text-xs font-bold">
            <span className="ep-node-on flex h-8 w-8 shrink-0 items-center justify-center">{bucket}</span>
            {words.filter((word) => bucketOf(word) === bucket).map((word) => (
              <span key={word} className="flex shrink-0 items-center gap-2">
                <span aria-hidden="true">→</span>
                <span className="ep-node px-2.5 py-1.5">{word}</span>
              </span>
            ))}
          </li>
        ))}
      </ol>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const word = draft.trim();
          if (word && !words.includes(word)) setWords([...words, word].slice(-14));
          setDraft('');
        }}
      >
        <input
          value={draft}
          maxLength={14}
          onChange={(event) => setDraft(event.target.value)}
          aria-label={data.label}
          placeholder={data.label}
          className="ep-cell min-w-0 flex-1 px-3 py-2 font-body text-sm placeholder:text-current placeholder:opacity-60"
        />
        <button type="submit" className={BUTTON}>{data.button}</button>
      </form>
    </div>
  );
}

const KINDS = { crowd: Crowd, flip: Flip, graph: Graph, clean: Clean, lens: Lens, climb: Climb, moderate: Moderate, cipher: Cipher, trophy: Trophy, river: River, jump: Jump, flood: Flood, hash: Hash };

export default function Exhibit({ data, reducedMotion }) {
  const Kind = KINDS[data.kind];
  return Kind ? <Kind data={data} reducedMotion={reducedMotion} /> : null;
}
