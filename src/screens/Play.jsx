import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Link, useNavigate, useParams } from 'react-router-dom';
import GameCanvas from '../game/GameCanvas.jsx';
import { createScene } from '../game/scenes/index.js';
import { getGame, gameOrder } from '../data/games.js';
import { getEpisodeById } from '../data/episodes.js';
import { useProgress } from '../context/ProgressContext.jsx';
import TitleScreen from '../components/game/TitleScreen.jsx';
import RevealObject from '../components/game/RevealObject.jsx';
import JournalOverlay from '../components/game/JournalOverlay.jsx';
import CompletePrompt from '../components/game/CompletePrompt.jsx';
import ResultsView from '../components/game/ResultsView.jsx';
import { getMaterialMeta, useGameReducedMotion } from '../components/game/material.js';
import SettingsButton from '../components/SettingsButton.jsx';

/**
 * `/play/:id` -- the shared shell around every minigame.
 *
 * The five scene modules under `src/game/scenes/` render the games and
 * emit events (`reveal`, `progress`, `done`). All chrome around them
 * lives here and in `src/components/game/*`, styled in each game's
 * assigned material surface (`paper`, `wood`, `chalk`, `tape`, or
 * `blueprint`).
 *
 * THE THREE PHASES
 *   brief    The real canvas mounts full-screen behind a blur/dim filter,
 *            rendered once and paused. A tilted material title card sits
 *            on top with the distressed display title, `game.howTo`,
 *            hand-drawn control hints, and `game.why`, above a pulsing
 *            start prompt. Beat labels are withheld so reveals stay a
 *            surprise until play. Starting bumps `runKey` so a fresh
 *            engine mounts and the starting keypress never leaks in.
 *   playing  Full-viewport (`h-[100dvh] overflow-hidden`) canvas with a
 *            thin progress bar at the top and a bottom-right control row
 *            with Settings and Journal, clear of the canvas's top-right
 *            HUD. Revealed
 *            beats queue one at a time as physical reveal cards that
 *            hold ~1.8s and fly into the Journal (static hold under
 *            reduced motion). Opening the Journal pauses the canvas in a
 *            modal dialog and intercepts Escape in the capture phase so
 *            the app's global EscapeBack listener stays on the room.
 *   results  Fixed scrollable overlay showing a material scorecard
 *            (outcome, score, localStorage best in `tt_best_<id>`, rank,
 *            stat, `game.outro`, `game.why`, primary RETRY button,
 *            manila-folder link to `/chapters/:id`, and escape hatches)
 *            beside an open journal that prints EVERY beat with full
 *            text -- unreached lines included. The game may be lost; the
 *            resume may never be locked.
 */

function readBestScore(episodeId) {
  try {
    const raw = localStorage.getItem(`tt_best_${episodeId}`);
    if (raw === null || raw === '') return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeBestScore(episodeId, value) {
  try {
    localStorage.setItem(`tt_best_${episodeId}`, String(value));
  } catch {
    /* storage unavailable or quota exceeded -- non-fatal */
  }
}

export default function Play() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { clearEpisode } = useProgress();
  const reducedMotion = useGameReducedMotion();

  const game = useMemo(() => getGame(id), [id]);
  const episode = useMemo(() => getEpisodeById(id), [id]);
  const mat = getMaterialMeta(game?.material);

  const [phase, setPhase] = useState('brief');
  const [revealed, setRevealed] = useState([]);
  const [journalCount, setJournalCount] = useState(0);
  const [revealQueue, setRevealQueue] = useState([]);
  const [activeReveal, setActiveReveal] = useState(null);
  const [journalOpen, setJournalOpen] = useState(false);
  const [journalBumping, setJournalBumping] = useState(false);
  const [progress, setProgress] = useState(0);
  const [outcome, setOutcome] = useState(null);
  const [stat, setStat] = useState('');
  const [scoreInfo, setScoreInfo] = useState({ score: 0, best: 0, isNewBest: false });
  const [attempts, setAttempts] = useState(0);
  const [latest, setLatest] = useState(null);
  const [briefFrozen, setBriefFrozen] = useState(false);
  // null until every beat is found, then 'asking' and, once answered, 'endless'.
  const [completion, setCompletion] = useState(null);

  const phaseRef = useRef('brief');
  const revealedRef = useRef([]);
  const revealSeqRef = useRef(0);
  const lastRunRef = useRef({});
  const journalBtnRef = useRef(null);
  const bumpTimerRef = useRef(null);

  useEffect(() => () => clearTimeout(bumpTimerRef.current), []);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  // Reset cleanly if route param changes without unmounting Play.
  useEffect(() => {
    phaseRef.current = 'brief';
    revealedRef.current = [];
    setPhase('brief');
    setRevealed([]);
    setJournalCount(0);
    setRevealQueue([]);
    setActiveReveal(null);
    setJournalOpen(false);
    setProgress(0);
    setOutcome(null);
    setStat('');
    setScoreInfo({ score: 0, best: 0, isNewBest: false });
    setAttempts(0);
    setLatest(null);
    setCompletion(null);
    lastRunRef.current = {};
    setBriefFrozen(false);
  }, [id]);

  // Let GameCanvas paint its resized first frame during `brief`, then
  // pause it immediately. Because GameCanvas calls setScene() before
  // start()'s resize(), mounting straight with paused={true} would leave
  // a blank cleared canvas until the next resize.
  useEffect(() => {
    if (phase !== 'brief') return undefined;

    let raf1 = 0;
    let raf2 = 0;
    const freezeAfterPaint = () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      setBriefFrozen(false);
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setBriefFrozen(true));
      });
    };

    freezeAfterPaint();
    window.addEventListener('resize', freezeAfterPaint);
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      window.removeEventListener('resize', freezeAfterPaint);
    };
  }, [phase, id]);

  // Pull the next queued reveal card whenever none is currently showing.
  useEffect(() => {
    if (phase !== 'playing' || journalOpen) return;
    if (!activeReveal && revealQueue.length > 0) {
      setActiveReveal(revealQueue[0]);
      setRevealQueue((prev) => prev.slice(1));
    }
  }, [activeReveal, journalOpen, phase, revealQueue]);

  // Factory identity only changes when we intentionally want a fresh run.
  const [runKey, setRunKey] = useState(0);
  const sceneFactory = useCallback(
    () =>
      createScene(game.kind, {
        beats: game.beats,
        episode,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [game, episode, runKey],
  );

  const handleEvent = useCallback(
    (name, data) => {
      // Ignore init() emissions from the blurred brief backdrop engine.
      if (phaseRef.current !== 'playing') return;

      if (name === 'reveal') {
        const beat = game.beats[data.index];
        if (!beat) return;
        if (revealedRef.current.some((b) => b.label === beat.label)) return;
        const nextRevealed = [...revealedRef.current, beat];
        revealedRef.current = nextRevealed;
        setRevealed(nextRevealed);
        setLatest(beat);
        revealSeqRef.current += 1;
        const entry = { id: revealSeqRef.current, beat };
        setRevealQueue((prev) => [...prev, entry]);
      } else if (name === 'progress') {
        setProgress(data.value ?? 0);
        lastRunRef.current = data;
      } else if (name === 'complete') {
        lastRunRef.current = data;
        clearEpisode(id);
        setProgress(1);
        setCompletion('asking');
      } else if (name === 'done') {
        const finalCount = revealedRef.current.length;
        const score = Number.isFinite(data.score) ? data.score : finalCount;
        const prevBest = readBestScore(id);
        const best = prevBest === null ? score : Math.max(prevBest, score);
        const isNewBest = score > 0 && (prevBest === null || score > prevBest);
        writeBestScore(id, best);

        phaseRef.current = 'results';
        setOutcome(data.outcome);
        setStat(data.stat ?? '');
        setScoreInfo({ score, best, isNewBest });
        setJournalCount(finalCount);
        setRevealQueue([]);
        setActiveReveal(null);
        setJournalOpen(false);
        setCompletion(null);
        setPhase('results');
        if (data.outcome === 'win') clearEpisode(id);
      }
    },
    [game, clearEpisode, id],
  );

  const keepPlaying = useCallback(() => {
    setCompletion('endless');
    // Hand the keyboard back to the game, as closeJournal does.
    document.activeElement?.blur?.();
  }, []);

  const endRun = useCallback(() => {
    const { score, stat } = lastRunRef.current;
    handleEvent('done', { outcome: 'win', score, stat });
  }, [handleEvent]);

  const handleRevealArrive = useCallback(() => {
    setJournalCount((prev) => Math.min(revealedRef.current.length, prev + 1));
    if (reducedMotion) return;
    setJournalBumping(true);
    clearTimeout(bumpTimerRef.current);
    bumpTimerRef.current = setTimeout(() => setJournalBumping(false), 320);
  }, [reducedMotion]);

  const handleRevealDone = useCallback((doneId) => {
    setActiveReveal((prev) => (prev && prev.id === doneId ? null : prev));
  }, []);

  const openJournal = useCallback(() => {
    // Flush any pending reveal cards so every unlocked beat is readable
    // right away inside the opened journal.
    setRevealQueue([]);
    setActiveReveal(null);
    setJournalCount(revealedRef.current.length);
    setJournalOpen(true);
  }, []);

  const closeJournal = useCallback(() => {
    setJournalOpen(false);
    // Hand focus back to the GAME, not the trigger: Space is every game's
    // main key, and a focused journal button turns the next Space press
    // into "reopen the journal" (found playtesting THE STACK in Chrome).
    // The engine listens on window and skips keys aimed at buttons, so
    // a blurred page is what puts the keyboard back on the game.
    requestAnimationFrame(() => document.activeElement?.blur?.());
  }, []);

  if (!game || !episode) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-ink px-6 text-center">
        <p className="font-display text-xl uppercase text-bone">No such episode.</p>
        <Link to="/floor" className="font-body text-sm uppercase tracking-widest text-signal underline">
          Back to the floor
        </Link>
      </main>
    );
  }

  const startRun = () => {
    phaseRef.current = 'playing';
    revealedRef.current = [];
    setRevealed([]);
    setJournalCount(0);
    setRevealQueue([]);
    setActiveReveal(null);
    setJournalOpen(false);
    setJournalBumping(false);
    clearTimeout(bumpTimerRef.current);
    setProgress(0);
    setOutcome(null);
    setStat('');
    setLatest(null);
    setCompletion(null);
    lastRunRef.current = {};
    setAttempts((n) => n + 1);
    setRunKey((n) => n + 1);
    setPhase('playing');
  };

  const nextId = (() => {
    const index = gameOrder.indexOf(id);
    return index >= 0 && index < gameOrder.length - 1 ? gameOrder[index + 1] : null;
  })();

  const isRevealed = (beat) => revealed.some((b) => b.label === beat.label);
  const canvasPaused =
    phase === 'brief' ? briefFrozen : phase === 'results' || journalOpen;

  return (
    <main className="game-surface relative h-[100dvh] w-full overflow-hidden bg-ink">
      {/* Full-screen canvas layer: blurred & paused behind the brief title
          card, crisp and interactive during play, paused behind results. */}
      <div
        aria-hidden={phase === 'brief' ? 'true' : undefined}
        className={`absolute inset-0 ${phase === 'brief' ? 'pointer-events-none overflow-hidden' : ''}`}
      >
        <div
          className="relative h-full w-full"
          style={
            phase === 'brief'
              ? { filter: 'blur(6px) brightness(0.45)', transform: 'scale(1.04)' }
              : undefined
          }
        >
          <GameCanvas
            scene={sceneFactory}
            onEvent={handleEvent}
            paused={canvasPaused}
            label={`${game.title}. ${game.howTo} ${game.controls.key}.`}
            announce={latest ? `${latest.label}. ${latest.text}` : ''}
          />
        </div>
      </div>

      {/* Brief title screen */}
      {phase === 'brief' ? (
        <TitleScreen
          game={game}
          episode={episode}
          reducedMotion={reducedMotion}
          onStart={startRun}
        />
      ) : null}

      {/* Playing HUD: progress bar, journal button, queued reveal cards */}
      {phase === 'playing' ? (
        <>
          <ProgressBar value={progress} />

          <div className="fixed bottom-4 right-4 z-30 flex items-center gap-2 print:hidden sm:bottom-6 sm:right-8">
            {completion === 'endless' ? (
              <button
                type="button"
                onClick={endRun}
                className="border-2 border-bone/50 bg-ink px-3 py-1.5 font-body text-xs font-bold uppercase tracking-[0.16em] text-bone hover:border-bone"
              >
                End game
              </button>
            ) : null}
            <SettingsButton />
            <motion.button
              ref={journalBtnRef}
              type="button"
              onClick={openJournal}
              aria-label={`Open journal (${journalCount} of ${game.beats.length} found)`}
              initial={false}
              animate={
                reducedMotion || !journalBumping
                  ? { scale: 1 }
                  : { scale: 1.16 }
              }
              transition={{ duration: reducedMotion ? 0 : 0.16, ease: 'easeOut' }}
              className={`flex items-center gap-2 border-2 px-3 py-1.5 shadow-[4px_4px_0_var(--ink)] ${mat.className} ${mat.border}`}
            >
              <span className="font-body text-xs font-bold uppercase tracking-[0.16em]">Journal</span>
              <span
                className={`border-l pl-2 font-body text-xs font-bold tabular-nums ${mat.rule}`}
              >
                {journalCount}/{game.beats.length}
              </span>
            </motion.button>
          </div>

          {completion === 'asking' && !journalOpen ? (
            <CompletePrompt onEnd={endRun} onKeep={keepPlaying} reducedMotion={reducedMotion} />
          ) : null}

          {activeReveal && !journalOpen ? (
            <RevealObject
              key={activeReveal.id}
              item={activeReveal}
              material={game.material}
              journalButtonRef={journalBtnRef}
              reducedMotion={reducedMotion}
              onArrive={handleRevealArrive}
              onDone={handleRevealDone}
            />
          ) : null}

          {journalOpen ? (
            <JournalOverlay
              game={game}
              episode={episode}
              isRevealed={isRevealed}
              revealedCount={revealed.length}
              onClose={closeJournal}
            />
          ) : null}
        </>
      ) : null}

      {/* Results scorecard + open journal */}
      {phase === 'results' ? (
        <ResultsView
          game={game}
          episode={episode}
          isRevealed={isRevealed}
          count={revealed.length}
          outcome={outcome}
          stat={stat}
          score={scoreInfo.score}
          best={scoreInfo.best}
          isNewBest={scoreInfo.isNewBest}
          attempts={attempts}
          nextId={nextId}
          reducedMotion={reducedMotion}
          onReplay={startRun}
          onUnlockAnyway={() => {
            clearEpisode(id);
            navigate('/floor');
          }}
        />
      ) : null}
    </main>
  );
}

function ProgressBar({ value }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-1 bg-bone/10">
      <div
        className="h-full bg-signal transition-[width] duration-300 ease-out"
        style={{ width: `${Math.round(value * 100)}%` }}
      />
    </div>
  );
}
