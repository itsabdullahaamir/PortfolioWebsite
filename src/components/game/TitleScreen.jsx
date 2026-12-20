import { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { buildClipPath, getMaterialMeta, seedFromId } from './material.js';

/**
 * Pre-game title screen shown over the blurred, paused real canvas.
 *
 * Uses the game's assigned material texture, a slight tilt (disabled under
 * reduced motion), a distressed display title filter (same high-frequency
 * feTurbulence pattern as TitleReveal.jsx), and two hand-drawn inline SVG
 * control hints. Never lists the beat labels ahead of time so reveals
 * stay a surprise during play.
 *
 * Signal budget (max 3 visible):
 *   1. Short bar accent above the title
 *   2. Pulsing "PRESS SPACE / TAP TO START" prompt
 */
export default function TitleScreen({ game, episode, reducedMotion, onStart }) {
  const mat = getMaterialMeta(game.material);
  const clipPath = useMemo(() => buildClipPath(seedFromId(game.episodeId), 2, 6), [game.episodeId]);

  // Listen for Space/Enter only while this title screen is mounted.
  // Ignore presses aimed at links, buttons, or form controls so keyboard
  // navigation to "Back to the floor" or "Plain resume" still works.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.code !== 'Space' && event.key !== 'Enter') return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest('a, button, input, select, textarea')) {
        return;
      }
      event.preventDefault();
      onStart();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onStart]);

  const handleSurfaceClick = (event) => {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest('a, button, input, select, textarea')) {
      return;
    }
    onStart();
  };

  return (
    <div
      onClick={handleSurfaceClick}
      className="relative z-20 flex h-[100dvh] w-full cursor-pointer flex-col items-center justify-center overflow-hidden px-5 py-12"
    >
      {/* Inline SVG filter for the distressed title lettering (mirrors
          TitleReveal.jsx: high-frequency noise, small scale so edges chew
          without skewing the baseline). */}
      <svg width="0" height="0" aria-hidden="true" className="absolute">
        <filter id="game-title-distressed" x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.055" numOctaves="3" seed="11" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.8" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>

      {/* Textured title card with unclipped hard offset backing shadow */}
      <div
        className="relative w-full max-w-lg cursor-auto"
        style={{ transform: reducedMotion ? 'none' : 'rotate(-1.2deg)' }}
        onClick={(e) => {
          // Clicking the card itself also starts (unless on a control)
          const target = e.target;
          if (target instanceof HTMLElement && target.closest('a, button')) return;
          e.stopPropagation();
          onStart();
        }}
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 translate-x-[6px] translate-y-[6px] ${mat.shadowBg}`}
          style={{ clipPath }}
        />

        <div
          className={`relative border-[3px] px-6 py-6 sm:px-8 sm:py-7 ${mat.className} ${mat.border}`}
          style={{ clipPath }}
        >
          <p className={`font-body text-xs font-semibold uppercase tracking-[0.26em] ${mat.subtleText}`}>
            Episode {episode.number} · {episode.title}
          </p>

          <span aria-hidden="true" className="mt-3 block h-[3px] w-10 bg-signal" />

          <h1
            className="mt-3 font-display text-3xl uppercase leading-[0.96] tracking-tight sm:text-[3.2rem]"
            style={{ filter: 'url(#game-title-distressed)' }}
          >
            {game.title}
          </h1>

          <p className="mt-4 font-body text-sm font-medium leading-relaxed sm:text-base">
            {game.howTo}
          </p>

          {/* Hand-drawn wobbly inline SVG control hints */}
          <div className={`mt-5 grid grid-cols-1 gap-3 border-t pt-4 sm:grid-cols-2 ${mat.rule}`}>
            <div className="flex items-center gap-3">
              <svg
                width="42"
                height="30"
                viewBox="0 0 42 30"
                fill="none"
                aria-hidden="true"
                className="shrink-0 opacity-85"
              >
                <path
                  d="M3.5 5.2 L37.8 4.4 L39.1 24.5 L4.2 25.8 Z"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M6.5 21.8 L35.2 21.1"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
                <path
                  d="M15 12.8 L27.5 12.3"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
              <span className="font-body text-xs font-medium leading-snug">{game.controls.key}</span>
            </div>

            <div className="flex items-center gap-3">
              <svg
                width="34"
                height="34"
                viewBox="0 0 34 34"
                fill="none"
                aria-hidden="true"
                className="shrink-0 opacity-85"
              >
                <path
                  d="M10 11 C12.5 5.5, 22 5.2, 24.5 11.4"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
                <path
                  d="M13.5 13 C14.8 9.8, 19.6 9.6, 20.8 13.2"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <path
                  d="M17.2 13.8 L16.8 25.5 M16.8 25.5 L12.5 21.8 M16.8 25.5 L21.4 21.5"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="17.1" cy="13.5" r="2.1" stroke="currentColor" strokeWidth="1.6" />
              </svg>
              <span className="font-body text-xs font-medium leading-snug">
                {game.controls.pointer}
              </span>
            </div>
          </div>

          <p className={`mt-4 border-t pt-3 font-body text-xs leading-snug ${mat.rule} ${mat.mutedText}`}>
            {game.why}
          </p>
        </div>
      </div>

      {/* Big pulsing arcade start prompt */}
      <button
        type="button"
        onClick={onStart}
        className={`mt-8 border-2 border-signal bg-ink/85 px-6 py-3 font-body text-sm font-bold uppercase tracking-[0.22em] text-signal sm:text-base ${
          reducedMotion ? '' : 'animate-[prompt-blink_1.1s_linear_infinite]'
        }`}
      >
        PRESS SPACE / TAP TO START
      </button>

      {/* Quiet escape links tucked in the bottom corner */}
      <nav
        aria-label="Exit game"
        className="fixed bottom-4 left-4 z-30 flex flex-wrap items-center gap-x-5 gap-y-2 sm:bottom-6 sm:left-8"
      >
        <Link
          to="/floor"
          className="font-body text-xs uppercase tracking-[0.2em] text-bone/65 transition-colors hover:text-bone"
        >
          ◂ Back to the floor
        </Link>
        <Link
          to="/plain"
          className="font-body text-xs uppercase tracking-[0.2em] text-bone/65 transition-colors hover:text-bone"
        >
          Plain resume
        </Link>
      </nav>
    </div>
  );
}
