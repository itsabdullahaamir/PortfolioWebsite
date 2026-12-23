import { useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { buildClipPath, getMaterialMeta, seedFromId } from './material.js';

/**
 * Post-run scorecard and open field journal.
 *
 * Non-negotiable rule: the journal prints EVERY beat with its full text
 * regardless of outcome. Lines a short run did not reach are labelled
 * "not reached", never hidden.
 *
 * Scrolls internally inside this fixed overlay so the page itself stays
 * locked to one viewport height.
 *
 * Signal budget (max 3 visible):
 *   1. Scorecard accent rule above the headline
 *   2. Primary RETRY button
 *   3. "New best" marker (only shown when beaten)
 */
export default function ResultsView({
  game,
  episode,
  isRevealed,
  count,
  outcome,
  stat,
  score,
  best,
  isNewBest,
  attempts,
  nextId,
  reducedMotion,
  onReplay,
  onUnlockAnyway,
}) {
  const mat = getMaterialMeta(game.material);
  const scoreClip = useMemo(() => buildClipPath(seedFromId(`${game.episodeId}-score`), 2, 6), [game.episodeId]);
  const journalClip = useMemo(() => buildClipPath(seedFromId(`${game.episodeId}-open`), 2, 6), [game.episodeId]);
  const retryBtnRef = useRef(null);

  const won = outcome === 'win';
  const total = game.beats.length;
  const missed = total - count;
  const ratio = total > 0 ? count / total : 0;
  const rank =
    game.ranks.find((entry) => ratio >= entry.min)?.label ??
    game.ranks[game.ranks.length - 1]?.label ??
    '';

  // Autofocus RETRY on mount and allow Space/Enter to retry if focus has
  // wandered off an interactive link/button.
  useEffect(() => {
    retryBtnRef.current?.focus();

    const onKeyDown = (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.code !== 'Space' && event.key !== 'Enter') return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest('a, button, input, select, textarea')) {
        return;
      }
      event.preventDefault();
      onReplay();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onReplay]);

  return (
    <div className="fixed inset-0 z-30 overflow-y-auto bg-ink/90 px-4 py-10 sm:px-6 sm:py-12">
      <div className="mx-auto grid w-full max-w-5xl grid-cols-1 items-start gap-7 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-8">
        {/* Scorecard */}
        <section
          aria-label="Run scorecard"
          className="relative"
          style={{ transform: reducedMotion ? 'none' : 'rotate(-0.8deg)' }}
        >
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 translate-x-[6px] translate-y-[6px] ${mat.shadowBg}`}
            style={{ clipPath: scoreClip }}
          />
          <div
            className={`relative border-[3px] p-6 sm:p-7 ${mat.className} ${mat.border}`}
            style={{ clipPath: scoreClip }}
          >
            <p className={`font-body text-xs font-semibold uppercase tracking-[0.24em] ${mat.mutedText}`}>
              Episode {episode.number} · {episode.title}
            </p>

            <span aria-hidden="true" className="mt-3 block h-[3px] w-10 bg-signal" />

            <h2 className="mt-3 font-display text-3xl uppercase leading-none sm:text-4xl">
              {won ? 'Door open' : 'Run ended'}
            </h2>
            <p className={`mt-1.5 font-body text-xs font-semibold uppercase tracking-[0.2em] ${mat.subtleText}`}>
              {game.title}
            </p>

            {/* Score, Best & Rank readout */}
            <div className={`mt-5 flex flex-wrap items-end justify-between gap-4 border-y py-4 ${mat.rule}`}>
              <div>
                <p className={`font-body text-[12px] font-bold uppercase tracking-[0.2em] ${mat.mutedText}`}>
                  Score
                </p>
                <p className="mt-0.5 font-body text-4xl font-bold leading-none tabular-nums">
                  {score}
                </p>
                <p className={`mt-1.5 flex flex-wrap items-center gap-2 font-body text-xs uppercase tracking-[0.14em] ${mat.subtleText}`}>
                  <span className="tabular-nums">Best {best}</span>
                  {isNewBest ? (
                    <span className="bg-signal px-1.5 py-0.5 font-body text-[12px] font-bold uppercase tracking-[0.16em] text-bone">
                      New best
                    </span>
                  ) : null}
                </p>
              </div>

              <div className="text-left sm:text-right">
                <p className={`font-body text-[12px] font-bold uppercase tracking-[0.2em] ${mat.mutedText}`}>
                  Rank
                </p>
                <p className="mt-1 font-body text-base font-bold uppercase tracking-[0.06em]">
                  {rank}
                </p>
                {stat ? (
                  <p className={`mt-1 font-body text-xs ${mat.mutedText}`}>{stat}</p>
                ) : null}
              </div>
            </div>

            <p className={`mt-5 border-l-[3px] pl-3.5 font-body text-sm font-medium leading-snug sm:text-base ${mat.accentBorder}`}>
              {game.outro}
            </p>
            <p className={`mt-3 font-body text-xs leading-relaxed ${mat.mutedText}`}>{game.why}</p>

            {/* Primary RETRY button */}
            <div className="mt-6 flex flex-col gap-5">
              <button
                ref={retryBtnRef}
                type="button"
                onClick={onReplay}
                className="w-full border-[3px] border-ink bg-signal px-6 py-3.5 font-body text-base font-bold uppercase tracking-[0.24em] text-bone shadow-[4px_4px_0_var(--ink)] transition-transform duration-[120ms] ease-out hover:-translate-y-[1px]"
              >
                RETRY
              </button>

              {/* Manila-folder tab link to the episode case file */}
              <Link
                to={`/chapters/${episode.id}`}
                className="group relative block w-full pt-3 transition-transform duration-[120ms] ease-out hover:-translate-y-[2px]"
              >
                <span
                  aria-hidden="true"
                  className="material-paper absolute left-0 top-0 inline-block h-4 w-28 border-x-2 border-t-2 border-ink"
                />
                <span className="material-paper relative flex items-center justify-between border-2 border-ink px-4 py-3 text-ink shadow-[4px_4px_0_var(--ink)]">
                  <span className="font-display text-sm uppercase tracking-wide sm:text-base">
                    Open the case file
                  </span>
                  <span aria-hidden="true" className="font-body text-base font-bold">
                    →
                  </span>
                </span>
              </Link>
            </div>

            {/* Quiet floor / plain resume / release-valve controls */}
            <div className={`mt-6 flex flex-col gap-2 border-t pt-4 ${mat.rule}`}>
              <Link
                to="/floor"
                className={`font-body text-xs font-semibold uppercase tracking-[0.18em] underline decoration-1 underline-offset-4 ${mat.subtleText} hover:opacity-100`}
              >
                {won && nextId ? 'Back to the floor, next door is open' : 'Back to the floor'}
              </Link>
              <Link
                to="/plain"
                className={`font-body text-xs uppercase tracking-[0.18em] underline decoration-1 underline-offset-4 ${mat.mutedText} hover:opacity-100`}
              >
                All of it on one page: the plain resume
              </Link>
              {/* Release valve after 2+ unsuccessful runs so no resume content
                  is ever walled behind a reflex test. */}
              {!won && attempts >= 2 ? (
                <button
                  type="button"
                  onClick={onUnlockAnyway}
                  className={`pt-1 text-left font-body text-xs uppercase tracking-[0.18em] underline decoration-1 underline-offset-4 ${mat.mutedText} hover:opacity-100`}
                >
                  Open the next door anyway
                </button>
              ) : null}
            </div>
          </div>
        </section>

        {/* Open Field Journal: prints every beat regardless of outcome */}
        <section
          aria-label="Journal"
          className="relative"
          style={{ transform: reducedMotion ? 'none' : 'rotate(0.6deg)' }}
        >
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 translate-x-[6px] translate-y-[6px] ${mat.shadowBg}`}
            style={{ clipPath: journalClip }}
          />
          <div
            className={`relative border-[3px] p-6 sm:p-7 ${mat.className} ${mat.border}`}
            style={{ clipPath: journalClip }}
          >
            <div className="flex items-baseline justify-between gap-4">
              <h3 className="font-display text-lg uppercase tracking-wide sm:text-xl">
                Journal
              </h3>
              <span className={`font-body text-xs font-semibold uppercase tracking-[0.16em] ${mat.subtleText}`}>
                {count} of {total} uncovered
              </span>
            </div>

            <ol className={`mt-4 space-y-3 border-t pt-4 ${mat.rule}`}>
              {game.beats.map((beat) => {
                const open = isRevealed(beat);
                return (
                  <li
                    key={beat.label}
                    className={`border-l-2 pl-3 ${open ? mat.accentBorder : mat.dimRule}`}
                  >
                    <p
                      className={`font-body text-[12px] font-bold uppercase tracking-[0.14em] ${
                        open ? mat.subtleText : mat.mutedText
                      }`}
                    >
                      {beat.label}
                      {open ? null : <span className="ml-2 font-normal italic">· not reached</span>}
                    </p>
                    <p
                      className={`mt-0.5 font-body text-sm leading-snug ${
                        open ? '' : mat.subtleText
                      }`}
                    >
                      {beat.text}
                    </p>
                  </li>
                );
              })}
            </ol>

            {missed > 0 ? (
              <p className={`mt-4 border-t pt-3 font-body text-xs leading-snug ${mat.rule} ${mat.mutedText}`}>
                The lines you did not reach are printed anyway. The game can be lost; the record
                cannot be locked.
              </p>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
