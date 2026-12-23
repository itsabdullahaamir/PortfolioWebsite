import { useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from 'framer-motion';
import { SECTION_LABEL, useMediaQuery } from './shared.js';

/**
 * Illustration of the reviewer rule: two findings ride along with the
 * record; at the reviewer the one without tool evidence is dropped.
 * Labels are UI chrome describing the concept in the node's own detail.
 */
function Findings({ stage, reduced }) {
  // stage: 0 = no findings yet, 1 = both findings, 2 = reviewer dropping, 3 = only the backed one
  if (stage === 0) return null;
  const showUnbacked = stage < 3;
  return (
    <div className="mt-6 border border-bone/25 p-4">
      <p className="font-body text-[12px] font-bold uppercase tracking-[0.24em] text-bone/45">
        Illustration · findings carried with the record
      </p>
      <ul className="mt-3 space-y-2 font-body text-sm">
        <li className="flex flex-wrap items-center gap-2">
          <span className="border border-signal bg-signal px-1.5 py-0.5 text-[12px] font-bold uppercase tracking-[0.18em] text-bone">High</span>
          <span>Finding with tool evidence (range check)</span>
          {stage >= 2 ? <span className="text-bone/55">· kept</span> : null}
        </li>
        <AnimatePresence initial={false}>
          {showUnbacked ? (
            <motion.li
              key="unbacked"
              exit={reduced ? undefined : { opacity: 0, x: 80, rotate: 6 }}
              transition={{ duration: 0.45 }}
              className={`flex flex-wrap items-center gap-2 ${stage === 2 ? 'text-bone/50 line-through decoration-2' : ''}`}
            >
              <span className="border border-bone/40 px-1.5 py-0.5 text-[12px] font-bold uppercase tracking-[0.18em]">?</span>
              <span>Finding with no evidence behind it</span>
              {stage === 2 ? <span className="no-underline text-paper">· dropped by the reviewer</span> : null}
            </motion.li>
          ) : null}
        </AnimatePresence>
      </ul>
    </div>
  );
}

function stageFor(nodes, index) {
  const tools = nodes.findIndex((n) => n.id === 'tools');
  const reviewer = nodes.findIndex((n) => n.id === 'reviewer');
  if (tools < 0 || reviewer < 0 || index < tools) return 0;
  if (index < reviewer) return 1;
  return index === reviewer ? 2 : 3;
}

/** Flat, always-readable version: phones and reduced motion. */
function PipelineList({ nodes, reduced }) {
  const reviewer = nodes.findIndex((n) => n.id === 'reviewer');
  return (
    <ol className="mt-8 border-l-2 border-bone/35">
      {nodes.map((node, i) => (
        <li key={node.id} className="relative pb-8 pl-6 last:pb-0">
          <span aria-hidden="true" className={`absolute -left-[7px] top-1 h-3 w-3 border-2 ${i % 2 ? 'border-paper bg-dusk' : 'border-bone bg-shadow'}`} />
          <h3 className="font-display text-base uppercase">{node.label}</h3>
          <p className="mt-1 font-body text-xs uppercase tracking-[0.14em] text-bone/55">{node.sub}</p>
          <p className="mt-3 max-w-2xl font-body text-sm leading-relaxed text-bone/85">{node.detail}</p>
          {i === reviewer ? <Findings stage={2} reduced={reduced} /> : null}
        </li>
      ))}
    </ol>
  );
}

export default function Pipeline({ nodes, reduced }) {
  const wide = useMediaQuery('(min-width: 1024px)');
  const pinned = wide && !reduced;
  const wrapRef = useRef(null);
  const buttonRefs = useRef([]);
  const [active, setActive] = useState(0);
  const { scrollYProgress } = useScroll({ target: wrapRef, offset: ['start start', 'end end'] });

  useMotionValueEvent(scrollYProgress, 'change', (p) => {
    if (!pinned) return;
    const next = Math.min(nodes.length - 1, Math.max(0, Math.floor(p * nodes.length)));
    setActive((prev) => (prev === next ? prev : next));
  });

  const jumpTo = (i) => {
    setActive(i);
    const el = wrapRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const range = el.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + (range * (i + 0.5)) / nodes.length, behavior: 'smooth' });
  };

  const heading = (
    <>
      <p className={SECTION_LABEL}>Exhibit C · {pinned ? 'scroll or pick a step' : 'the flow, top to bottom'}</p>
      <h2 id="case-architecture" className="mt-2 font-display text-xl uppercase sm:text-2xl">How it works</h2>
    </>
  );

  if (!pinned) {
    return (
      <section
        ref={wrapRef}
        aria-labelledby="case-architecture"
        className="relative isolate py-16 before:absolute before:inset-y-0 before:left-1/2 before:z-[-1] before:w-screen before:-translate-x-1/2 before:bg-dusk before:content-['']"
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, color-mix(in oklab, var(--bone) 5%, transparent) 0 1px, transparent 1px 28px), repeating-linear-gradient(90deg, color-mix(in oklab, var(--bone) 5%, transparent) 0 1px, transparent 1px 28px)',
        }}
      >
        {heading}
        <PipelineList nodes={nodes} reduced={reduced} />
      </section>
    );
  }

  const node = nodes[active];
  const tokenTop = nodes.length > 1 ? (active / (nodes.length - 1)) * 100 : 0;

  return (
    <section
      ref={wrapRef}
      aria-labelledby="case-architecture"
      className="relative isolate before:absolute before:inset-y-0 before:left-1/2 before:z-[-1] before:w-screen before:-translate-x-1/2 before:bg-dusk before:content-['']"
      style={{
        height: `${nodes.length * 70 + 100}vh`,
        backgroundImage:
          'repeating-linear-gradient(0deg, color-mix(in oklab, var(--bone) 5%, transparent) 0 1px, transparent 1px 28px), repeating-linear-gradient(90deg, color-mix(in oklab, var(--bone) 5%, transparent) 0 1px, transparent 1px 28px)',
      }}
    >
      <div className="sticky top-0 flex h-screen flex-col justify-center py-12">
        {heading}
        <div className="mt-8 grid grid-cols-[17rem_1fr] gap-10">
          <div className="relative">
            {/* rail + the travelling record */}
            <span aria-hidden="true" className="absolute bottom-5 left-[11px] top-5 w-0.5 bg-bone/20" />
            <div aria-hidden="true" className="pointer-events-none absolute bottom-5 left-0 top-5">
              <motion.span
                className="absolute left-[3px] h-[18px] w-[18px] -translate-y-1/2 rotate-45 border-2 border-shadow bg-paper"
                animate={{ top: `${tokenTop}%` }}
                transition={{ type: 'spring', stiffness: 220, damping: 24 }}
              />
            </div>
            <ol className="relative flex h-full flex-col justify-between gap-2">
              {nodes.map((n, i) => (
                <li key={n.id}>
                  <button
                    ref={(el) => { buttonRefs.current[i] = el; }}
                    type="button"
                    aria-current={i === active ? 'step' : undefined}
                    onClick={() => jumpTo(i)}
                    onKeyDown={(e) => {
                      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
                      e.preventDefault();
                      const next = (i + (e.key === 'ArrowDown' ? 1 : -1) + nodes.length) % nodes.length;
                      buttonRefs.current[next]?.focus();
                      jumpTo(next);
                    }}
                    className={`group flex w-full items-center gap-4 py-1.5 pl-8 text-left transition-colors ${
                      i === active ? 'bg-paper text-ink' : i < active ? 'text-bone/70' : 'text-bone/45 hover:text-bone/80'
                    }`}
                  >
                    <span className="min-w-0">
                      <span className={`block font-display uppercase leading-tight ${i === active ? 'text-base' : 'text-sm'}`}>
                        {n.label}
                      </span>
                      <span className="block font-body text-[12px] tracking-[0.06em]">{n.sub}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </div>

          <div aria-live="polite" className="relative min-h-[22rem]">
            <AnimatePresence mode="wait">
              <motion.div
                key={node.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.25 }}
                className="border-l-4 border-paper pl-7"
              >
                <p className="font-body text-[12px] font-bold uppercase tracking-[0.28em] text-bone/45">
                  Step {String(active + 1).padStart(2, '0')} of {String(nodes.length).padStart(2, '0')}
                </p>
                <h3 className="mt-2 font-display text-2xl uppercase leading-none">{node.label}</h3>
                <p className="mt-2 font-body text-xs uppercase tracking-[0.14em] text-bone/55">{node.sub}</p>
                <p className="mt-5 max-w-xl font-body text-base leading-relaxed text-bone/90">{node.detail}</p>
              </motion.div>
            </AnimatePresence>
            <div className="max-w-xl pl-8">
              <Findings stage={stageFor(nodes, active)} reduced={reduced} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
