import { Link, useParams } from 'react-router-dom';
import { useWorld } from '../lib/world.js';
import { caseFiles, getCaseFile } from '../data/caseFiles.js';
import { useGameReducedMotion } from '../components/game/material.js';
import ColdOpen from '../components/casefile/ColdOpen.jsx';
import SpellCheckDemo from '../components/casefile/SpellCheckDemo.jsx';
import VerdictDemo from '../components/casefile/VerdictDemo.jsx';
import Pipeline from '../components/casefile/Pipeline.jsx';
import { DecisionBoard, EvidenceTape, FileHeader, StampSheet } from '../components/casefile/Dossier.jsx';
import { NAV_LINK, SECTION_LABEL, parseTypoNumbers } from '../components/casefile/shared.js';

/**
 * /case/:id as a scroll-driven story: a classified header, a pinned cold
 * open with a runaway counter, a hands-on "spell-check" illustration, the
 * architecture as a pinned pipeline, a stamp sheet of who did what, and
 * flip-over decision cards. Every fact comes from data/caseFiles.js.
 * Reduced motion (OS or Settings) drops every pin and scroll transform.
 */
export default function CaseFileStory() {
  const { id } = useParams();
  const caseFile = getCaseFile(id);
  const reduced = useGameReducedMotion();
  const plain = useWorld() === 'plain';

  if (!caseFile) {
    return (
      <main className="night-surface flex min-h-screen flex-col items-center justify-center gap-5 bg-ink px-6 text-center text-bone">
        <h1 className="font-display text-xl uppercase">No such case file</h1>
        <Link to="/chapters" className={NAV_LINK}>◂ Back to the Episode Explorer</Link>
      </main>
    );
  }

  const nums = parseTypoNumbers(caseFile.coldOpen);
  const next = caseFiles[(caseFiles.indexOf(caseFile) + 1) % caseFiles.length];
  const links = (
    <>
      {plain
        ? <Link to="/" className={NAV_LINK}>◂ Back to the portfolio</Link>
        : <Link to={`/chapters/${caseFile.episodeId}`} className={NAV_LINK}>◂ Back to the episode</Link>}
      <Link to="/plain" className={NAV_LINK}>▤ {plain ? 'Full record' : 'Plain resume'}</Link>
    </>
  );

  return (
    <main
      key={id}
      className="night-surface min-h-screen overflow-x-clip bg-ink text-bone"
      style={{
        backgroundImage:
          'radial-gradient(ellipse at 18% 0%, color-mix(in oklab, var(--paper) 11%, transparent), transparent 38%), radial-gradient(ellipse at 88% 52%, color-mix(in oklab, var(--dusk) 32%, transparent), transparent 54%)',
      }}
    >
      {reduced ? null : <EvidenceTape />}
      <div className="mx-auto w-full max-w-5xl px-5 pb-16 sm:px-10">
        <nav aria-label="Case file navigation" className="flex flex-wrap items-center gap-x-6 gap-y-3 py-7 pr-32">
          {links}
        </nav>

        <FileHeader caseFile={caseFile} reduced={reduced} />

        <ColdOpen lines={caseFile.coldOpen} reduced={reduced} counter={caseFile.counter} />

        <section
          aria-labelledby="case-problem"
          className="relative isolate py-16 text-ink before:absolute before:inset-y-0 before:left-1/2 before:z-[-1] before:w-screen before:-translate-x-1/2 before:bg-paper before:content-['']"
        >
          <p className={SECTION_LABEL} style={{ color: 'var(--ink)' }}>The problem</p>
          <h2 id="case-problem" className="sr-only">The problem</h2>
          <p className="mt-4 max-w-3xl font-body text-xl leading-relaxed text-ink/90 sm:text-2xl sm:leading-snug">
            {caseFile.problem}
          </p>
        </section>

        {caseFile.demo?.kind === 'verdict' ? (
          <VerdictDemo tagline={caseFile.tagline} demo={caseFile.demo} reduced={reduced} />
        ) : nums ? (
          <SpellCheckDemo tagline={caseFile.tagline} previous={nums.small} typo={nums.big} />
        ) : null}

        <Pipeline nodes={caseFile.diagram} reduced={reduced} />

        <StampSheet roles={caseFile.roles} reduced={reduced} />

        <DecisionBoard decisions={caseFile.decisions} reduced={reduced} />

        {caseFile.changes.length > 0 ? (
          <section aria-labelledby="case-changes" className="py-16">
            <p className={SECTION_LABEL}>Exhibit F</p>
            <h2 id="case-changes" className="mt-2 font-display text-xl uppercase sm:text-2xl">What I&apos;d change</h2>
            <ul className="mt-6 max-w-2xl list-disc space-y-2 pl-5 font-body text-sm leading-relaxed text-bone/85">
              {caseFile.changes.map((c) => <li key={c}>{c}</li>)}
            </ul>
          </section>
        ) : null}

        <footer className="mt-8 flex flex-wrap gap-x-6 gap-y-3 border-t border-bone/20 pt-6">
          {links}
          <Link to={`/case/${next.id}`} className={NAV_LINK}>
            Next case: {next.title} <span aria-hidden="true">▸</span>
          </Link>
        </footer>
      </div>
    </main>
  );
}
