import { useEffect, useState } from 'react';

const FADE_AFTER = 9000;

/**
 * Slides in once every CV line is found. No answer means keep playing: it
 * leaves on its own and "End game" stays by the journal.
 */
export default function CompletePrompt({ onEnd, onKeep, reducedMotion }) {
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (held) return undefined;
    const timer = setTimeout(onKeep, FADE_AFTER);
    return () => clearTimeout(timer);
  }, [held, onKeep]);

  return (
    <aside
      role="status"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className={`absolute right-4 top-24 z-30 w-60 border-2 border-bone bg-ink p-4 text-bone sm:right-8 ${reducedMotion ? '' : 'complete-prompt'}`}
    >
      <p className="font-display text-base uppercase leading-tight">CV complete</p>
      <p className="mt-1 font-body text-sm text-bone/75">You found every line. The game goes on as long as you do.</p>
      <div className="mt-3 flex flex-col gap-2">
        <button
          type="button"
          onClick={onKeep}
          className="border-2 border-bone bg-bone px-3 py-2 font-body text-sm font-bold text-ink hover:bg-paper"
        >
          Keep playing
        </button>
        <button
          type="button"
          onClick={onEnd}
          className="border-2 border-bone/40 px-3 py-2 font-body text-sm font-bold text-bone hover:border-bone"
        >
          End my game
        </button>
      </div>
      {reducedMotion ? null : (
        <span
          aria-hidden="true"
          className="complete-prompt-bar mt-3 block h-1 origin-left bg-bone/60"
          style={{ animationDuration: `${FADE_AFTER}ms`, animationPlayState: held ? 'paused' : 'running' }}
        />
      )}
    </aside>
  );
}
