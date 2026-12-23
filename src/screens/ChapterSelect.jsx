import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';
import { episodes } from '../data/episodes.js';
import { useProgress } from '../context/ProgressContext.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { useSound } from '../lib/sound.js';

/**
 * `/chapters`, the ungated Episode Explorer: "Five Rooms".
 *
 * Each episode is a tall panel looking into the pixel-art room behind its
 * door on /floor (public/rooms/, built by scripts/make-room-art.py). One
 * panel is open; the others are strips showing the figure in the middle of
 * the room. On a phone the strips stack instead of standing side by side.
 *
 * Selection is ONE value driven by mouse, focus, Left/Right and the wheel.
 * Every panel is a real link. A tap on a closed panel opens it first, because
 * touch has no hover to preview with; every other click navigates.
 */

/**
 * Year span for an episode, derived from its panels' `timestamp` fields
 * rather than stored separately — a second copy of the same dates in the
 * data would be one more thing to keep in sync by hand.
 */
function spanFor(episode) {
  const years = [];
  let ongoing = false;
  episode.panels.forEach((panel) => {
    (panel.timestamp.match(/\d{4}/g) ?? []).forEach((year) => years.push(Number(year)));
    if (/present/i.test(panel.timestamp)) ongoing = true;
  });
  if (!years.length) return null;
  const first = Math.min(...years);
  const last = ongoing ? 'Present' : Math.max(...years);
  return String(first) === String(last) ? `${first}` : `${first} to ${last}`;
}

const ACTION =
  'inline-flex items-center gap-2 border border-bone/30 px-4 py-2 font-display text-xs uppercase tracking-[0.16em] text-bone/75 transition-colors duration-150 hover:border-bone/70 hover:text-bone';

export default function ChapterSelect() {
  const { isVisited, lastEpisodeId, visited } = useProgress();
  const { motion: motionEnabled } = useSettings();
  const prefersReducedMotion = useReducedMotion();
  const reducedMotion = prefersReducedMotion || !motionEnabled;
  const playSound = useSound();
  const navigate = useNavigate();

  const [index, setIndex] = useState(() =>
    Math.max(0, episodes.findIndex((ep) => ep.id === lastEpisodeId)),
  );
  const mainRef = useRef(null);
  const wheelDeltaRef = useRef(0);
  const wheelLockUntilRef = useRef(0);
  const pointerRef = useRef('');

  const select = useCallback(
    (nextIndex) => {
      const wrapped = (nextIndex + episodes.length) % episodes.length;
      if (wrapped === index) return;
      playSound('navigate');
      setIndex(wrapped);
    },
    [index, playSound],
  );

  // One wheel gesture steps one episode, but only when the page has nothing
  // to scroll; momentum after a step is ignored briefly.
  useEffect(() => {
    const main = mainRef.current;
    if (!main) return undefined;
    const onWheel = (event) => {
      if (document.documentElement.scrollHeight > window.innerHeight + 1) return;
      event.preventDefault();

      const now = performance.now();
      if (now < wheelLockUntilRef.current) return;

      wheelDeltaRef.current += event.deltaY + event.deltaX;
      if (Math.abs(wheelDeltaRef.current) <= 60) return;

      const direction = wheelDeltaRef.current > 0 ? 1 : -1;
      wheelDeltaRef.current = 0;
      wheelLockUntilRef.current = now + 350;
      select(index + direction);
    };

    main.addEventListener('wheel', onWheel, { passive: false });
    return () => main.removeEventListener('wheel', onWheel);
  }, [index, select]);

  // On the window, so both work before anything has focus. A focused link or
  // button keeps its own native Enter.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        // Otherwise Enter would open the panel that still has focus.
        if (mainRef.current?.contains(document.activeElement)) document.activeElement.blur();
        select(index + (event.key === 'ArrowRight' ? 1 : -1));
        return;
      }

      if (event.key === 'Enter') {
        if (tag === 'A' || tag === 'BUTTON') return;
        event.preventDefault();
        playSound('select');
        navigate(`/chapters/${episodes[index].id}`);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [index, select, navigate, playSound]);

  // Compared by position because panels sliding under a still cursor (after
  // an arrow key or the wheel) also fire pointer events.
  const onPointerMove = (event, i) => {
    if (event.pointerType !== 'mouse') return;
    const at = `${event.clientX},${event.clientY}`;
    if (at === pointerRef.current) return;
    pointerRef.current = at;
    select(i);
  };

  const ease = reducedMotion ? '' : 'duration-500 ease-[cubic-bezier(0.2,0.8,0.2,1)]';

  return (
    // `min-h-screen`, not `min-h-full`: PageTransition is `display: contents`
    // at rest, so a percentage height has nothing to resolve against.
    <main
      ref={mainRef}
      className="night-surface flex min-h-screen flex-col gap-3 overflow-x-hidden bg-ink p-2 pt-16 text-bone lg:h-screen lg:min-h-[560px] lg:pt-2"
    >
      <h1 className="sr-only">Episodes</h1>

      <ul className="flex flex-col gap-2 lg:min-h-0 lg:flex-1 lg:flex-row">
        {episodes.map((ep, i) => {
          const open = i === index;
          const seen = isVisited(ep.id);
          const span = spanFor(ep);
          return (
            <li
              key={ep.id}
              className={`min-w-0 lg:h-auto lg:basis-0 ${reducedMotion ? '' : 'transition-[height,flex-grow]'} ${ease} ${
                open ? 'h-[27rem] lg:grow-[5]' : 'h-20 lg:grow'
              }`}
            >
              <Link
                to={`/chapters/${ep.id}`}
                aria-label={`Episode ${ep.number}: ${ep.title}${seen ? ' (viewed)' : ' (not yet viewed)'}`}
                aria-current={open ? 'true' : undefined}
                onPointerMove={(event) => onPointerMove(event, i)}
                onFocus={(event) => {
                  if (event.currentTarget.matches(':focus-visible')) select(i);
                }}
                onClick={(event) => {
                  if (!open && event.nativeEvent.pointerType === 'touch') {
                    event.preventDefault();
                    select(i);
                    return;
                  }
                  playSound('select');
                }}
                className="relative block h-full overflow-hidden focus-visible:-outline-offset-4"
              >
                <img
                  src={`${import.meta.env.BASE_URL}rooms/${ep.id}.webp`}
                  alt=""
                  draggable={false}
                  className={`absolute inset-x-0 top-0 w-full object-cover [image-rendering:pixelated] lg:h-full ${
                    open ? 'h-[60%]' : 'h-full'
                  }`}
                />
                <span
                  className={`absolute inset-0 bg-ink ${reducedMotion ? '' : 'transition-opacity'} ${ease} ${
                    open ? 'opacity-0' : 'opacity-25'
                  }`}
                />
                <span
                  className={`absolute inset-x-0 bottom-0 bg-linear-to-t from-ink via-ink/75 to-transparent ${
                    open ? 'h-3/5 from-60% via-75% lg:from-0% lg:via-50%' : 'h-full lg:h-1/2'
                  }`}
                />

                <span
                  className={`absolute left-4 font-display text-lg leading-none lg:left-5 lg:top-5 ${open ? 'top-3' : 'top-7'}`}
                >
                  {ep.number}
                </span>
                {!seen && (
                  <span className="absolute right-3 top-3 bg-bone px-2 py-1 font-display text-[12px] uppercase leading-none tracking-[0.14em] text-ink lg:left-5 lg:right-auto lg:top-16">
                    New
                  </span>
                )}

                {!open && (
                  <span className="absolute left-14 right-4 top-8 font-display text-sm uppercase leading-none lg:bottom-6 lg:top-auto lg:left-1/2 lg:right-auto lg:-translate-x-1/2 lg:rotate-180 lg:whitespace-nowrap lg:text-base lg:[writing-mode:vertical-rl]">
                    {ep.title}
                  </span>
                )}

                {/* Fixed width, so the copy never re-wraps while the panel grows. */}
                <span
                  className={`absolute bottom-5 left-4 w-[calc(100vw-3rem)] max-w-[38rem] lg:bottom-8 lg:left-8 lg:w-[calc(55vw-7rem)] ${
                    reducedMotion ? '' : 'transition-opacity delay-150 duration-300'
                  } ${open ? 'opacity-100' : 'opacity-0 !delay-0 !duration-0'}`}
                >
                  <span className="block h-1 w-12 bg-signal" />
                  <span className="mt-3 block font-display text-xl uppercase leading-none xl:text-2xl">
                    {ep.title}
                  </span>
                  <span className="mt-3 block font-body text-base leading-snug text-bone">{ep.coldOpen}</span>
                  <span className="mt-2 block font-body text-sm leading-snug text-bone/75">{ep.hook}</span>
                  <span className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
                    <span className="border-2 border-bone px-5 py-3 font-display text-sm uppercase leading-none">
                      Start episode {ep.number}
                    </span>
                    <span className="font-body text-xs uppercase tracking-[0.14em] text-bone/70">
                      {ep.panels.length} panels{span ? ` · ${span}` : ''}
                    </span>
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      {/* The floor link matters: visitors sent here by a locked door need a
          way back into the played version. */}
      <nav aria-label="Other pages" className="flex shrink-0 flex-wrap items-center gap-2 px-1 pb-1">
        <Link to="/game" className={ACTION}>
          <span aria-hidden="true">◂</span> Previous menu
        </Link>
        <Link to="/floor" className={ACTION}>
          <span aria-hidden="true">▸</span> Play the floor
        </Link>
        <Link to="/plain" className={ACTION}>
          <span aria-hidden="true">▤</span> Plain resume
        </Link>
        <Link to="/design" className={ACTION}>
          <span aria-hidden="true">◧</span> Design work
        </Link>
        <p className="ml-auto px-2 font-body text-xs uppercase tracking-[0.16em] text-bone/60">
          {visited.length} of {episodes.length} viewed
          <span className="hidden lg:inline"> · ◂ ▸ to browse</span>
        </p>
      </nav>
    </main>
  );
}
