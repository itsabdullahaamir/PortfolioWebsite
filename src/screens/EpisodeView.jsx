import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import EpisodeScene from '../components/episode/EpisodeScene.jsx';
import EpisodeRail from '../components/episode/EpisodeRail.jsx';
import EpisodeMasthead from '../components/episode/EpisodeMasthead.jsx';
import EpisodeChoice from '../components/episode/EpisodeChoice.jsx';
import '../components/episode/episode.css';
import { getMaterialMeta } from '../components/game/material.js';
import { useProgress } from '../context/ProgressContext.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { getEpisodeById, getNextEpisode } from '../data/episodes.js';
import { getGame } from '../data/games.js';
import { caseFiles } from '../data/caseFiles.js';

/**
 * `/chapters/:id`: one episode, one full screen per fact.
 *
 * All five share a skeleton (room header, pinned scenes with something to
 * play with, the character walking down the side, a choice at the end). The
 * `data-world` attribute gives each its own colours, surface and edge, see
 * components/episode/episode.css. The words are always on the page and never
 * wait for the visitor to touch anything (spec section 2 rule 1).
 */

/**
 * Year span for an episode, derived from its own panels' `timestamp`
 * fields rather than stored separately — same helper shape as
 * `ChapterSelect.jsx`, and for the same reason: a second copy of the
 * same dates in the data would be one more thing to keep in sync.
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

const HEADER_LINK =
  'whitespace-nowrap font-body text-xs uppercase tracking-[0.08em] sm:tracking-[0.2em] text-bone/80 underline decoration-2 underline-offset-4 transition-colors duration-150 hover:text-bone';

export default function EpisodeView() {
  const { id } = useParams();
  const { visitEpisode, isVisited } = useProgress();
  const { showToast } = useToast();
  const { motion: motionEnabled } = useSettings();
  const episode = useMemo(() => getEpisodeById(id), [id]);

  const prefersReducedMotion = useReducedMotion();
  const reducedMotion = !motionEnabled || prefersReducedMotion;

  const [showTitleCard, setShowTitleCard] = useState(true);

  useEffect(() => {
    setShowTitleCard(true);
  }, [id]);

  useEffect(() => {
    if (!episode) return;
    if (!isVisited(episode.id)) {
      showToast('episodeFirstOpen');
    }
    visitEpisode(episode.id);
    // Intentionally scoped to episode identity only — visitEpisode/
    // isVisited/showToast are stable across renders (see their providers).
  }, [episode?.id]);

  useEffect(() => {
    if (!showTitleCard) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Tab' || event.key === 'Shift') return;
      setShowTitleCard(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showTitleCard]);

  if (!episode) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-ink px-6 text-center">
        <p className="font-display text-xl uppercase text-bone">Episode not found.</p>
        <Link to="/chapters" className={HEADER_LINK}>
          &#9666; Back to chapters
        </Link>
      </main>
    );
  }

  const game = getGame(episode.id);
  const episodeCaseFiles = caseFiles.filter((caseFile) => caseFile.episodeId === episode.id);
  const span = spanFor(episode);
  const material = getMaterialMeta(game?.material);
  const next = getNextEpisode(episode.id);
  const choices = [
    game && { label: 'Play it', hint: `${game.title}. The same facts, as a game.`, to: `/play/${episode.id}` },
    next && { label: `Next: ${next.title}`, hint: next.subtitle, to: `/chapters/${next.id}` },
    ...episodeCaseFiles.slice(0, 1).map((caseFile) => ({
      label: `Case file: ${caseFile.title}`,
      hint: caseFile.tagline,
      to: `/case/${caseFile.id}`,
    })),
    { label: 'Plain resume', hint: 'Every fact, on one page.', to: '/plain' },
    { label: 'Back to the rooms', hint: 'Pick another episode.', to: '/chapters' },
  ].filter(Boolean).slice(0, 4);

  return (
    <main
      data-world={episode.id}
      className="night-surface relative min-h-screen"
    >
      {/*
        "Chapter open" — spec 3.5: cross-fade to black, then episode title
        card, then content, ~600ms total. Content underneath is already
        mounted (it never gates on the title card, per spec section 2
        rule 2 — no timer blocks content), so dismissing the title card is
        itself the cross-fade into content. Under reduced motion the exit
        duration collapses to 0 (EpisodeTitleCard also calls onDone
        synchronously on mount in that case), so the card never lingers
        mid-fade.
      */}
      <AnimatePresence>
        {showTitleCard ? (
          <EpisodeTitleCard
            episode={episode}
            reducedMotion={reducedMotion}
            onDone={() => setShowTitleCard(false)}
          />
        ) : null}
      </AnimatePresence>

      <EpisodeMasthead
        episode={episode}
        span={span}
        viewed={isVisited(episode.id)}
        reducedMotion={reducedMotion}
        nav={
          <div className="hud-clear flex items-center justify-between gap-4 pt-8">
            <Link to="/chapters" className={HEADER_LINK}>
              &#9666; Chapters
            </Link>
            <Link to="/plain" className={HEADER_LINK}>
              Plain resume
            </Link>
          </div>
        }
      >
        {game || episodeCaseFiles.length > 0 ? (
          <div className="mt-7 flex flex-wrap items-center gap-3">
            {/* Cut from the game's own card material. Signal use 2 of 2 is its edge. */}
            {game ? (
              <Link
                to={`/play/${episode.id}`}
                className={`${material.className} inline-flex items-center gap-3 border-2 border-signal px-6 py-3 font-display text-base uppercase tracking-wide shadow-[5px_5px_0_var(--ink)] transition-transform duration-150 hover:-translate-y-0.5 hover:-rotate-1 ${material.isLight ? 'text-ink' : 'text-bone'}`}
              >
                <span aria-hidden="true">&#9656;</span>
                <span>
                  Play this episode
                  <span className="block font-body text-xs normal-case tracking-normal opacity-75">
                    {game.title}
                  </span>
                </span>
              </Link>
            ) : null}
            {episodeCaseFiles.map((caseFile) => (
              <Link
                key={caseFile.id}
                to={`/case/${caseFile.id}`}
                className="inline-flex items-center gap-2 border-2 border-bone/45 bg-ink/60 px-5 py-3 font-display text-sm uppercase tracking-wide text-bone/85 transition-colors duration-150 hover:border-bone hover:text-bone"
              >
                <span aria-hidden="true">▤</span> Case file: {caseFile.title}
              </Link>
            ))}
          </div>
        ) : null}
      </EpisodeMasthead>

      <div key={episode.id} className="ep-stack">
        {episode.panels.map((panel, index) => (
          <EpisodeScene
            key={panel.header}
            panel={panel}
            index={index}
            total={episode.panels.length}
            reducedMotion={reducedMotion}
          />
        ))}
      </div>
      <EpisodeRail panels={episode.panels} reducedMotion={reducedMotion} />

      <div className="relative z-10 bg-ink py-16">
        <div id="episode-end" className="mx-auto w-full max-w-3xl px-6">
          <EpisodeChoice key={episode.id} options={choices} reducedMotion={reducedMotion} />
        </div>
      </div>
    </main>
  );
}

function EpisodeTitleCard({ episode, onDone, reducedMotion }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (reducedMotion) {
      onDone();
      return undefined;
    }
    const raf = requestAnimationFrame(() => setVisible(true));
    const timer = setTimeout(onDone, 1400);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [onDone, reducedMotion]);

  return (
    <motion.button
      type="button"
      onClick={onDone}
      aria-label="Skip episode title card"
      exit={{ opacity: 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.45, ease: 'easeOut' }}
      className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-3 bg-ink px-6 text-center"
    >
      <span
        className="font-display text-lg uppercase tracking-[0.2em] text-bone/60 transition-opacity duration-500 ease-out"
        style={{ opacity: visible ? 1 : 0 }}
      >
        Episode {episode.number}
      </span>
      <h1
        className="font-display text-xl uppercase text-bone transition-opacity duration-500 ease-out sm:text-2xl"
        style={{ opacity: visible ? 1 : 0, transitionDelay: visible ? '100ms' : '0ms' }}
      >
        {episode.title}
      </h1>
      <p
        className="max-w-xl font-body text-sm uppercase tracking-widest text-bone/70 transition-opacity duration-500 ease-out"
        style={{ opacity: visible ? 1 : 0, transitionDelay: visible ? '200ms' : '0ms' }}
      >
        {episode.subtitle}
      </p>
    </motion.button>
  );
}
