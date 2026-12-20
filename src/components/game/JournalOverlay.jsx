import { useEffect, useMemo, useRef } from 'react';
import { buildClipPath, getMaterialMeta, seedFromId } from './material.js';

/**
 * In-game Journal modal dialog. Opens while the canvas is paused so the
 * player can re-read every beat found so far.
 *
 * Focus moves into the close button on mount and returns to the Journal
 * trigger button (handled by Play.jsx) when closed.
 *
 * Escape is intercepted in the CAPTURE phase with stopPropagation +
 * stopImmediatePropagation so the app's global EscapeBack.jsx window
 * listener does not navigate away from /play/:id when closing the dialog.
 */
export default function JournalOverlay({ game, episode, isRevealed, revealedCount, onClose }) {
  const mat = getMaterialMeta(game.material);
  const clipPath = useMemo(() => buildClipPath(seedFromId(`${game.episodeId}-journal`), 2, 6), [game.episodeId]);
  const closeBtnRef = useRef(null);

  useEffect(() => {
    closeBtnRef.current?.focus();

    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation?.();
      onClose();
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-ink/82 px-4 py-6 sm:px-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="game-journal-title"
        className="relative flex max-h-[84dvh] w-full max-w-lg flex-col"
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 translate-x-[6px] translate-y-[6px] ${mat.shadowBg}`}
          style={{ clipPath }}
        />

        <div
          className={`relative flex max-h-[84dvh] flex-col border-[3px] p-5 sm:p-6 ${mat.className} ${mat.border}`}
          style={{ clipPath }}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className={`font-body text-[11px] font-semibold uppercase tracking-[0.22em] ${mat.mutedText}`}>
                Episode {episode.number} · {episode.title}
              </p>
              <h2
                id="game-journal-title"
                className="mt-1 font-display text-xl uppercase leading-none sm:text-2xl"
              >
                Journal
              </h2>
            </div>

            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close journal"
              className={`shrink-0 border-2 px-3 py-1.5 font-body text-xs font-bold uppercase tracking-[0.16em] ${mat.border}`}
            >
              Close ×
            </button>
          </div>

          <p className={`mt-2 font-body text-xs uppercase tracking-[0.18em] ${mat.subtleText}`}>
            {revealedCount} / {game.beats.length} found
          </p>

          <ol className={`mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto border-t pt-4 pr-1 ${mat.rule}`}>
            {game.beats.map((beat) => {
              const open = isRevealed(beat);
              return (
                <li
                  key={beat.label}
                  className={`border-l-2 pl-3 ${open ? mat.accentBorder : mat.dimRule}`}
                >
                  <p
                    className={`font-body text-[10px] font-bold uppercase tracking-[0.14em] ${
                      open ? mat.subtleText : mat.mutedText
                    }`}
                  >
                    {beat.label}
                  </p>
                  {open ? (
                    <p className="mt-0.5 font-body text-sm leading-snug">{beat.text}</p>
                  ) : (
                    <p className={`mt-0.5 font-body text-xs italic ${mat.mutedText}`}>Not found yet</p>
                  )}
                </li>
              );
            })}
          </ol>

          <p className={`mt-4 border-t pt-3 font-body text-[11px] ${mat.rule} ${mat.mutedText}`}>
            Game paused. Press Esc or Close to keep playing.
          </p>
        </div>
      </div>
    </div>
  );
}
