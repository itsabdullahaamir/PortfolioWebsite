import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from './ToastProvider.jsx';

/**
 * The opening scene behind TitleReveal.jsx and MainMenu.jsx: a pixel city at
 * dusk with one flat lit, and him in it. That flat is the room NEW GAME opens.
 *
 * The art is scripts/make-title-art.py. One SVG holds the layers so `slice`
 * crops them all alike and the window stays where its click target is. On a
 * phone it fills only the top two thirds, so the name sits below the window.
 *
 * Pointer tracking and ember clicks listen on `window`: the menu's full-height
 * <nav> covers this scene, so a handler here would never fire on beat 3.
 * `interactive` is off on beat 2, where any click means skip.
 */
const BASE = import.meta.env.BASE_URL;
const LAYERS = [
  { name: 'sky', depth: 0.6 },
  { name: 'far', depth: 1.8 },
  { name: 'mid', depth: 3.6 },
];
const NEAR_DEPTH = 6;
const EMBER_MAX = 24;

export default function TitleBackdrop({ reducedMotion = false, interactive = false }) {
  const emberSeqRef = useRef(0);
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const [turned, setTurned] = useState(false);
  const [embers, setEmbers] = useState([]);
  const { showToast } = useToast();

  useEffect(() => {
    if (reducedMotion) return undefined;
    const onMove = (event) => {
      setPointer({
        x: (event.clientX / window.innerWidth) * 2 - 1,
        y: (event.clientY / window.innerHeight) * 2 - 1,
      });
    };
    const onLeave = () => setPointer({ x: 0, y: 0 });
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    };
  }, [reducedMotion]);

  const spawnEmbers = useCallback((x, y) => {
    const burst = Array.from({ length: 4 }, () => ({
      id: emberSeqRef.current++,
      x,
      y,
      dx: (Math.random() - 0.5) * 36,
      duration: Math.round(800 + Math.random() * 300),
    }));
    setEmbers((prev) => [...prev, ...burst].slice(-EMBER_MAX));
    burst.forEach((ember) => {
      setTimeout(() => setEmbers((prev) => prev.filter((e) => e.id !== ember.id)), ember.duration + 50);
    });
  }, []);

  useEffect(() => {
    if (!interactive || reducedMotion) return undefined;
    const onClick = (event) => {
      if (event.target.closest?.('button, a, dialog, [role="button"], [role="dialog"]')) return;
      spawnEmbers(event.clientX, event.clientY);
    };
    window.addEventListener('click', onClick);
    return () => window.removeEventListener('click', onClick);
  }, [interactive, reducedMotion, spawnEmbers]);

  // Sideways only, and never past the 10px each layer has to spare.
  const shift = (depth) => ({
    transform: `translate(${-pointer.x * depth}px, 0)`,
    transition: 'transform 300ms ease-out',
  });

  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden bg-ink">
      <svg
        viewBox="0 0 320 180"
        preserveAspectRatio="xMaxYMax slice"
        className="pointer-events-none absolute inset-x-0 top-0 h-full w-full max-sm:h-[66%] max-sm:[mask-image:linear-gradient(#000_72%,transparent)]"
        style={{ imageRendering: 'pixelated' }}
      >
        {LAYERS.map(({ name, depth }) => (
          <g key={name} style={shift(depth)}>
            <image href={`${BASE}title/${name}.webp`} x="-10" y="0" width="340" height="180" />
          </g>
        ))}
        <g style={shift(NEAR_DEPTH)}>
          <image href={`${BASE}title/near.webp`} x="-10" y="0" width="340" height="180" />
          {/* player.png: 16px frames, row 1 is his back, row 0 his face. */}
          <svg x="271" y="70" width="16" height="16" viewBox={turned ? '0 0 16 16' : '0 16 16 16'}>
            <image href={`${BASE}sprites/player.png`} width="48" height="64" />
          </svg>
          <rect
            x="246"
            y="52"
            width="64"
            height="42"
            fill="transparent"
            style={{ pointerEvents: interactive ? 'auto' : 'none', cursor: 'pointer' }}
            onClick={() => {
              setTurned(true);
              showToast('lateNightWindow');
            }}
          />
        </g>
      </svg>

      {embers.map((ember) => (
        <span
          key={ember.id}
          className="pointer-events-none absolute h-1 w-1 bg-bone"
          style={{
            left: ember.x,
            top: ember.y,
            '--ember-dx': `${ember.dx}px`,
            animation: `ember-rise ${ember.duration}ms ease-out forwards`,
          }}
        />
      ))}
    </div>
  );
}
