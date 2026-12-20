import { Fragment, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { buildClipPath, seedFromId } from '../components/game/material.js';
import { useSettings } from '../context/SettingsContext.jsx';
import { caseFiles } from '../data/caseFiles.js';

const HEADER_LINK =
  'font-body text-xs uppercase tracking-[0.16em] text-bone/65 underline decoration-bone/30 underline-offset-4 transition-colors hover:text-bone';

export default function CaseFile() {
  const { id } = useParams();
  const caseFile = caseFiles.find((entry) => entry.id === id);
  const prefersReducedMotion = useReducedMotion();
  const { motion: motionEnabled } = useSettings();
  const reducedMotion = prefersReducedMotion || !motionEnabled;
  const [selectedId, setSelectedId] = useState(caseFile?.diagram[0]?.id ?? '');
  const nodeRefs = useRef([]);

  if (!caseFile) {
    return (
      <main className="night-surface flex min-h-screen flex-col items-center justify-center gap-5 bg-ink px-6 text-center text-bone">
        <h1 className="font-display text-xl uppercase">No such case file</h1>
        <Link to="/chapters" className={HEADER_LINK}>◂ Back to the Episode Explorer</Link>
      </main>
    );
  }

  const selectedNode = caseFile.diagram.find((node) => node.id === selectedId) ?? caseFile.diagram[0];
  const folderClip = buildClipPath(seedFromId(caseFile.id), 2, 6);

  const moveFocus = (index, direction) => {
    const nextIndex = (index + direction + caseFile.diagram.length) % caseFile.diagram.length;
    nodeRefs.current[nextIndex]?.focus();
    setSelectedId(caseFile.diagram[nextIndex].id);
  };

  const episodeUrl = `/chapters/${caseFile.episodeId}`;
  const caseLinks = (
    <>
      <Link to={episodeUrl} className={HEADER_LINK}>◂ Back to the episode</Link>
      <Link to="/plain" className={HEADER_LINK}>▤ Plain resume</Link>
    </>
  );

  return (
    <main className="night-surface min-h-screen bg-ink px-5 pb-16 text-bone sm:px-8">
      <div className="mx-auto w-full max-w-3xl">
        <nav aria-label="Case file navigation" className="hud-clear flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-7">
          {caseLinks}
        </nav>

        <article
          className="material-paper border-2 border-ink p-6 text-ink shadow-[6px_6px_0_var(--shadow)] sm:p-9"
          style={{ clipPath: folderClip }}
        >
          <p className="font-body text-xs font-bold uppercase tracking-[0.24em] text-ink/60">
            {caseFile.code}
          </p>
          <h1 className="mt-3 break-words font-display text-2xl uppercase leading-none sm:text-3xl">
            {caseFile.title}
          </h1>
          <p className="mt-4 font-body text-lg leading-relaxed text-ink/80">{caseFile.tagline}</p>
          <p className="mt-5 border-y border-ink/25 py-3 font-display text-sm uppercase leading-relaxed">
            {caseFile.result}
          </p>

          <dl className="mt-5 border border-ink/25">
            {caseFile.meta.map((row, index) => (
              <div
                key={`${row.label}-${row.value}`}
                className={`grid grid-cols-1 gap-1 px-3 py-2.5 sm:grid-cols-[7rem_1fr] sm:gap-4 ${
                  index > 0 ? 'border-t border-ink/20' : ''
                }`}
              >
                <dt className="font-display text-xs uppercase tracking-[0.12em] text-ink/60">
                  {row.label}
                </dt>
                <dd className="min-w-0 break-words font-body text-sm leading-relaxed">
                  {row.href ? (
                    <a
                      href={row.href}
                      target="_blank"
                      rel="noreferrer"
                      className="underline decoration-ink/35 underline-offset-4 hover:decoration-ink"
                    >
                      {row.value}
                    </a>
                  ) : row.value}
                </dd>
              </div>
            ))}
          </dl>
        </article>

        <section aria-labelledby="case-cold-open" className="mt-16">
          <h2 id="case-cold-open" className="font-display text-lg uppercase tracking-wide text-bone/70">
            Cold open
          </h2>
          <ol className="mt-6 flex flex-col gap-5 border-l border-bone/20 pl-5">
            {caseFile.coldOpen.map((line, index) => (
              <motion.li
                key={line}
                initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                whileInView={reducedMotion ? undefined : { opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.35 }}
                transition={{ duration: 0.45, delay: reducedMotion ? 0 : index * 0.12 }}
                className="font-body text-base leading-relaxed text-bone/90"
              >
                {line}
              </motion.li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="case-problem" className="mt-16 border-t border-bone/20 pt-8">
          <h2 id="case-problem" className="font-display text-lg uppercase tracking-wide text-bone/70">
            The problem
          </h2>
          <p className="mt-4 font-body text-base leading-relaxed text-bone/85">{caseFile.problem}</p>
        </section>

        <section aria-labelledby="case-architecture" className="mt-16 border-t border-bone/20 pt-8">
          <h2 id="case-architecture" className="font-display text-lg uppercase tracking-wide text-bone/70">
            The architecture
          </h2>
          <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-stretch lg:gap-2">
            {caseFile.diagram.map((node, index) => (
              <Fragment key={node.id}>
                <button
                  ref={(element) => { nodeRefs.current[index] = element; }}
                  type="button"
                  aria-pressed={selectedNode?.id === node.id}
                  onClick={() => setSelectedId(node.id)}
                  onKeyDown={(event) => {
                    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                      event.preventDefault();
                      moveFocus(index, event.key === 'ArrowRight' ? 1 : -1);
                    }
                  }}
                  className={`min-w-0 flex-1 border px-3 py-3 text-left transition-colors ${
                    selectedNode?.id === node.id
                      ? 'border-signal bg-shadow/45'
                      : 'border-bone/25 bg-shadow/20 hover:border-bone/55'
                  }`}
                >
                  <span className="block font-display text-[11px] uppercase leading-tight tracking-wide [overflow-wrap:normal] [word-break:keep-all]">
                    {node.label}
                  </span>
                  <span className="mt-2 block font-body text-xs leading-relaxed text-bone/60">
                    {node.sub}
                  </span>
                </button>
                {node.feeds.map((targetId) => {
                  const target = caseFile.diagram.find((entry) => entry.id === targetId);
                  return (
                    <div
                      key={`${node.id}-${targetId}`}
                      className="flex shrink-0 items-center justify-center text-bone/45"
                    >
                      <span className="lg:hidden" aria-hidden="true">↓</span>
                      <span className="hidden lg:inline" aria-hidden="true">→</span>
                      <span className="sr-only">
                        {node.label} feeds {target?.label ?? targetId}
                      </span>
                    </div>
                  );
                })}
              </Fragment>
            ))}
          </div>
          <div
            aria-live="polite"
            className="mt-5 border-l-2 border-bone/35 bg-shadow/25 px-5 py-4"
          >
            <h3 className="font-display text-sm uppercase">{selectedNode?.label}</h3>
            <p className="mt-2 font-body text-sm leading-relaxed text-bone/80">
              {selectedNode?.detail}
            </p>
          </div>
        </section>

        <section aria-labelledby="case-roles" className="mt-16 border-t border-bone/20 pt-8">
          <h2 id="case-roles" className="font-display text-lg uppercase tracking-wide text-bone/70">
            Who did what
          </h2>
          <div className="mt-6 flex flex-col gap-8">
            {caseFile.roles.map((role) => (
              <article key={role.who} className="border-b border-bone/15 pb-6">
                <h3 className="inline-block border-4 border-double border-bone/50 px-3 py-2 font-display text-sm uppercase tracking-wide text-bone/85 [transform:rotate(-2deg)]">
                  {role.who}
                </h3>
                <ul className="mt-5 list-disc space-y-2 pl-5 font-body text-sm leading-relaxed text-bone/80">
                  {role.did.map((item) => <li key={item}>{item}</li>)}
                </ul>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="case-decisions" className="mt-16 border-t border-bone/20 pt-8">
          <h2 id="case-decisions" className="font-display text-lg uppercase tracking-wide text-bone/70">
            Decisions
          </h2>
          <div className="mt-6 flex flex-col gap-4">
            {caseFile.decisions.map((decision, index) => (
              <article key={decision.title} className="border border-bone/25 px-5 py-4">
                <p className="font-body text-xs uppercase tracking-[0.18em] text-bone/45">
                  Index card {String(index + 1).padStart(2, '0')}
                </p>
                <h3 className="mt-2 font-display text-sm uppercase">{decision.title}</h3>
                <p className="mt-3 font-body text-sm leading-relaxed text-bone/80">{decision.body}</p>
              </article>
            ))}
          </div>
        </section>

        {caseFile.changes.length > 0 ? (
          <section aria-labelledby="case-changes" className="mt-16 border-t border-bone/20 pt-8">
            <h2 id="case-changes" className="font-display text-lg uppercase tracking-wide text-bone/70">
              What I&apos;d change
            </h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 font-body text-sm leading-relaxed text-bone/80">
              {caseFile.changes.map((change) => <li key={change}>{change}</li>)}
            </ul>
          </section>
        ) : null}

        <footer className="mt-16 flex flex-wrap gap-x-6 gap-y-3 border-t border-bone/20 pt-6">
          {caseLinks}
        </footer>
      </div>
    </main>
  );
}
