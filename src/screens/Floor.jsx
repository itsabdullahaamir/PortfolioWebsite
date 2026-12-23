import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import GameCanvas from '../game/GameCanvas.jsx';
import { createOverworld } from '../game/scenes/overworld.js';
import { episodes } from '../data/episodes.js';
import { getGame } from '../data/games.js';
import { caseFiles } from '../data/caseFiles.js';
import { useProgress } from '../context/ProgressContext.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { useToast } from '../components/ToastProvider.jsx';

/**
 * `/floor` -- the walkable overworld behind NEW GAME.
 *
 * This screen is mostly a host: overworld.js draws and runs the world,
 * and everything here exists to make that world reachable by people who
 * are not looking at it.
 *
 * THREE THINGS THIS OWNS THAT THE CANVAS CANNOT
 *   1. The prompt mirror. Whatever the walker is standing in front of is
 *      rendered as real DOM text under the canvas, so a screen reader
 *      and a sighted player are told the same thing at the same time.
 *   2. The control pad. Touch steering exists inside the scene, but real
 *      buttons are better: they are reachable by keyboard, they are
 *      announced, and they do not depend on guessing which half of the
 *      screen to hold.
 *   3. The exits. The Episode Explorer and the plain resume are one
 *      click away at all times, from the header, in addition to the
 *      stairwell that exists inside the world.
 *
 * SPAWN POSITION lives in sessionStorage rather than in ProgressContext
 * because it is a per-visit convenience, not progress: coming out of a
 * room should put you back at that door, but a new session should start
 * you at the desk where the story does.
 */
const SPAWN_KEY = 'tt_floor_spawn';
const SEEN_UNLOCKED_KEY = 'tt_doors_seen_unlocked';

export default function Floor() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { openSettings } = useSettings();
  const { isCleared, isUnlocked, cleared } = useProgress();
  const [prompt, setPrompt] = useState(null);
  const promptRef = useRef(null);

  const startNear = useMemo(() => {
    try {
      return sessionStorage.getItem(SPAWN_KEY);
    } catch {
      return null;
    }
  }, []);

  const doors = useMemo(
    () =>
      episodes.map((episode, index) => {
        const game = getGame(episode.id);
        return {
          episodeId: episode.id,
          number: episode.number,
          title: game?.title ?? episode.title,
          unlocked: isUnlocked(episode.id),
          cleared: isCleared(episode.id),
          blockedBy: index > 0 ? episodes[index - 1].title : null,
        };
      }),
    // Recomputed only when the cleared set changes -- door state is a
    // pure function of it, and rebuilding on every render would restart
    // the scene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cleared],
  );

  const [justUnlocked] = useState(() => {
    try {
      const raw = localStorage.getItem(SEEN_UNLOCKED_KEY);
      // First visit ever: seed the seen list in the effect below and
      // animate nothing so already-unlocked doors don't replay.
      if (raw === null) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const seen = new Set(parsed);
      return doors
        .filter((door, index) => index > 0 && door.unlocked && !seen.has(door.episodeId))
        .map((door) => door.episodeId);
    } catch {
      return [];
    }
  });

  const handlePrompt = useCallback((next) => {
    promptRef.current = next;
    setPrompt(next);
  }, []);

  const sceneFactory = useCallback(
    () => createOverworld({ doors, startNear, onPrompt: handlePrompt, justUnlocked, caseFiles }),
    [doors, startNear, handlePrompt, justUnlocked],
  );

  const handleEvent = useCallback(
    (name, data) => {
      if (name === 'enter') {
        try {
          sessionStorage.setItem(SPAWN_KEY, data.episodeId);
        } catch {
          /* private mode; spawning at the desk is an acceptable fallback */
        }
        navigate(`/play/${data.episodeId}`);
      } else if (name === 'stairs') {
        navigate('/chapters');
      } else if (name === 'desk') {
        navigate('/plain');
      } else if (name === 'design') {
        navigate('/design');
      } else if (name === 'music') {
        openSettings(null, 'music');
      } else if (name === 'casefile') {
        navigate(`/case/${data.id}`);
      } else if (name === 'locked') {
        showToast('doorLocked');
      }
    },
    [navigate, showToast, openSettings],
  );

  // Once the spawn has been consumed for this mount, clear it so a
  // later fresh arrival at /floor starts at the desk again.
  useEffect(() => {
    try {
      sessionStorage.removeItem(SPAWN_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  // Persist every currently-unlocked door ID after the initial snapshot
  // has been taken, keeping StrictMode's double-invoke harmless.
  useEffect(() => {
    try {
      const unlockedIds = doors.filter((door) => door.unlocked).map((door) => door.episodeId);
      localStorage.setItem(SEEN_UNLOCKED_KEY, JSON.stringify(unlockedIds));
    } catch {
      /* private mode; falling back to no unlock animation is safe */
    }
  }, [doors]);

  const promptLabel = (() => {
    if (!prompt) return 'Walk or tap to explore. Face a place and press Enter to interact.';
    if (prompt.kind === 'stairs') return 'The stairs. Press Enter to open the Episode Explorer.';
    if (prompt.kind === 'desk') return 'The desk. Press Enter to read the plain resume.';
    if (prompt.kind === 'pinboard') return 'The design board. Press Enter to open the design work.';
    if (prompt.kind === 'piano') return 'The piano. Press Enter to pick the music.';
    if (prompt.kind === 'cabinet') return `The filing cabinet. The case file on ${prompt.title}.`;
    if (prompt.kind === 'mouse') return 'A mouse. Press Enter to say hello.';
    if (prompt.kind === 'ghost') return 'The ghost. Press Enter to talk.';
    if (prompt.kind !== 'door') return `${prompt.title}. Press Enter to look.`;
    if (!prompt.unlocked) return `Episode ${prompt.number}, ${prompt.title}. Press Enter to hear why it is locked.`;
    return `Episode ${prompt.number}, ${prompt.title}. Press Enter to ${prompt.cleared ? 'replay' : 'open'} it.`;
  })();

  return (
    <main className="game-surface relative flex min-h-screen flex-col bg-ink">
      <header className="hud-clear flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <Link
          to="/game"
          className="whitespace-nowrap font-body text-[12px] uppercase tracking-[0.14em] text-bone/60 underline decoration-2 underline-offset-4 hover:text-bone sm:text-xs sm:tracking-[0.2em]"
        >
          ◂ Title
        </Link>
        <p className="hidden font-body text-[12px] uppercase tracking-[0.18em] text-bone/40 sm:block">
          The floor · {cleared.length} of {episodes.length} doors open
        </p>
        <div className="flex items-center gap-3 sm:gap-4">
          <Link
            to="/chapters"
            className="whitespace-nowrap font-body text-[12px] uppercase tracking-[0.14em] text-bone/60 underline decoration-2 underline-offset-4 hover:text-bone sm:text-xs sm:tracking-[0.2em]"
          >
            Explorer
          </Link>
          <Link
            to="/plain"
            className="whitespace-nowrap font-body text-[12px] uppercase tracking-[0.14em] text-bone/60 underline decoration-2 underline-offset-4 hover:text-bone sm:text-xs sm:tracking-[0.2em]"
          >
            Plain resume
          </Link>
        </div>
      </header>

      <div className="relative min-h-[46vh] flex-1">
        <GameCanvas
          scene={sceneFactory}
          onEvent={handleEvent}
          label="A top-down room at night with five episode doors, a desk, a design board, medals, research board, filing cabinets, coffee corner, piano, a ghost, a mouse, and stairs. Walk with the arrow keys or tap a place; press Enter to interact."
          announce={promptLabel}
        />
      </div>

      {/*
        The prompt mirror and the control pad. Both are real DOM, both
        keyboard reachable — the canvas is scenery, this is the interface.
      */}
      <div className="relative border-t border-bone/35 bg-black px-4 py-3 sm:px-5">
        <p className="min-h-[1.25rem] font-body text-[12px] uppercase leading-relaxed tracking-[0.14em] text-bone/75 sm:text-xs">
          {promptLabel}
        </p>

        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-body text-[12px] uppercase tracking-[0.12em] text-bone/60">
            <span className="inline-flex items-center gap-1.5">
              <KeyCap>↑↓←→</KeyCap> Move
            </span>
            <span className="inline-flex items-center gap-1.5">
              <KeyCap>Z / Enter</KeyCap> Interact
            </span>
            <span className="inline-flex items-center gap-1.5">
              <KeyCap>X</KeyCap> Back
            </span>
          </div>

          <div
            role="img"
            aria-label={`${doors.filter((door) => door.unlocked).length} of ${doors.length} doors open`}
            className="ml-auto flex shrink-0 items-center gap-1.5"
          >
            {doors.map((door) => (
              <span
                key={door.episodeId}
                aria-hidden="true"
                className={`relative h-3 w-2 border ${
                  door.unlocked ? 'border-bone/70 bg-bone/20' : 'border-bone/25'
                }`}
              >
                {door.unlocked ? (
                  <span className="absolute right-px top-1/2 h-px w-px -translate-y-1/2 bg-bone/70" />
                ) : null}
              </span>
            ))}
          </div>
        </div>

        <div className="touch-controls mt-3 items-end gap-3 bg-black/65 p-2">
          <div className="grid grid-cols-3 gap-1">
            <span />
            <PadButton onPress={() => press('ArrowUp')} label="Walk up" compact>▴</PadButton>
            <span />
            <PadButton onPress={() => press('ArrowLeft')} label="Walk left" compact>◂</PadButton>
            <PadButton onPress={() => press('ArrowDown')} label="Walk down" compact>▾</PadButton>
            <PadButton onPress={() => press('ArrowRight')} label="Walk right" compact>▸</PadButton>
          </div>
          <PadButton
            onPress={() => press('Enter')}
            label="Interact with the place in front of you"
            compact
          >
            Enter
          </PadButton>
        </div>
      </div>
    </main>
  );
}

/**
 * The control pad drives the game by dispatching the same key events the
 * engine already listens for, rather than by reaching into the scene.
 * That keeps one input path instead of two: whatever the keyboard can
 * do, these buttons do identically, and a scene never needs to know a
 * touch pad exists.
 */
function press(code) {
  const down = new KeyboardEvent('keydown', { code, bubbles: true });
  const up = new KeyboardEvent('keyup', { code, bubbles: true });
  window.dispatchEvent(down);
  window.setTimeout(() => window.dispatchEvent(up), 130);
}

function PadButton({ children, onPress, label, wide = false, compact = false }) {
  // Pointer events rather than click, so holding a direction walks
  // continuously instead of stepping once per tap.
  const held = useRef(0);

  const start = (event) => {
    event.preventDefault();
    onPress();
    held.current = window.setInterval(onPress, 110);
  };
  const stop = () => {
    window.clearInterval(held.current);
    held.current = 0;
  };

  useEffect(() => stop, []);

  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onClick={(event) => {
        if (event.detail === 0) onPress();
        event.preventDefault();
      }}
      className={`select-none border border-bone/30 font-body font-semibold uppercase text-bone/85 transition-colors duration-[120ms] hover:border-bone/60 hover:text-bone ${
        compact
          ? 'h-8 min-w-8 px-1 py-0 text-[12px] tracking-normal'
          : 'px-4 py-2.5 text-sm tracking-[0.1em]'
      } ${wide ? 'px-6' : ''}`}
    >
      {children}
    </button>
  );
}

function KeyCap({ children }) {
  return (
    <kbd className="inline-flex min-h-5 items-center justify-center border border-bone/35 px-1 font-body text-[12px] leading-none tracking-normal text-bone/80">
      {children}
    </kbd>
  );
}
