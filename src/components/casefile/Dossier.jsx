import { useState } from 'react';
import { motion, useScroll, useSpring } from 'framer-motion';
import { buildClipPath, seedFromId } from '../game/material.js';
import { SECTION_LABEL } from './shared.js';

/** The classified file header: code, title, result, meta, and the stamp. */
export function FileHeader({ caseFile, reduced }) {
  const clip = buildClipPath(seedFromId(caseFile.id), 2, 7);
  const stamp = (
    <span className="inline-block border-4 border-double border-signal px-3 py-1.5 font-display text-sm uppercase tracking-[0.12em] text-signal sm:text-base">
      {caseFile.code} · {caseFile.open ? 'Open' : 'Closed'}
    </span>
  );
  return (
    <header
      className="material-paper relative border-2 border-ink p-6 text-ink shadow-[8px_8px_0_var(--shadow)] sm:p-10"
      style={{ clipPath: clip }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink pb-3">
        <p className="font-body text-[12px] font-bold uppercase tracking-[0.3em] text-ink/60">
          Case file · {caseFile.code}
        </p>
        <p aria-hidden="true" className="font-body text-[12px] uppercase tracking-[0.3em] text-ink/40">
          ▮▮▮▮▮ ▮▮▮ ▮▮▮▮
        </p>
      </div>

      <div className="mt-6 flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-[clamp(2.25rem,9.5vw,5.5rem)] uppercase leading-[0.9]">{caseFile.title}</h1>
          <p className="mt-4 font-body text-lg italic text-ink/80 sm:text-xl">{caseFile.tagline}</p>
        </div>
        {reduced ? (
          <div className="-rotate-6 self-start">{stamp}</div>
        ) : (
          <motion.div
            className="self-start"
            initial={{ scale: 2.4, rotate: -24, opacity: 0 }}
            animate={{ scale: 1, rotate: -6, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 16, delay: 0.5 }}
          >
            {stamp}
          </motion.div>
        )}
      </div>

      <p className="mt-6 border-y-2 border-ink bg-bone py-3 font-display text-sm uppercase leading-relaxed sm:text-base">
        {caseFile.result}
      </p>

      <dl className="mt-6 grid gap-x-8 gap-y-3 sm:grid-cols-2">
        {caseFile.meta.map((row) => (
          <div key={row.label} className="min-w-0 border-b border-dashed border-ink/30 pb-2">
            <dt className="font-body text-[12px] font-bold uppercase tracking-[0.24em] text-ink/50">{row.label}</dt>
            <dd className="mt-1 break-words font-body text-sm leading-relaxed">
              {row.href ? (
                <a href={row.href} target="_blank" rel="noreferrer" className="underline decoration-ink/40 underline-offset-4 hover:decoration-ink">
                  {row.value} <span aria-hidden="true">↗</span>
                </a>
              ) : row.value}
            </dd>
          </div>
        ))}
      </dl>
    </header>
  );
}

/** Who did what: one stamp per person, slammed onto a sheet as it scrolls in. */
export function StampSheet({ roles, reduced }) {
  return (
    <section
      aria-labelledby="case-roles"
      className="relative isolate py-16 text-ink before:absolute before:inset-y-0 before:left-1/2 before:z-[-1] before:w-screen before:-translate-x-1/2 before:bg-paper before:content-['']"
    >
      <p className={SECTION_LABEL} style={{ color: 'var(--ink)' }}>Exhibit D</p>
      <h2 id="case-roles" className="mt-2 font-display text-xl uppercase sm:text-2xl">Who did what</h2>
      <div className="bg-bone mt-8 border-2 border-ink text-ink shadow-[6px_6px_0_var(--shadow)]">
        {roles.map((role, i) => (
          <article key={role.who} className={`grid gap-4 p-5 sm:grid-cols-[14rem_1fr] sm:p-7 ${i > 0 ? 'border-t-2 border-dashed border-ink/30' : ''}`}>
            <motion.h3
              initial={reduced ? false : { scale: 2.2, rotate: -18, opacity: 0 }}
              whileInView={reduced ? undefined : { scale: 1, rotate: i % 2 ? 3 : -4, opacity: 1 }}
              viewport={{ once: true, amount: 0.6 }}
              transition={{ type: 'spring', stiffness: 460, damping: 15 }}
              style={reduced ? { rotate: i % 2 ? 3 : -4 } : undefined}
              className={`self-start justify-self-start border-4 border-double px-3 py-2 font-display text-sm uppercase leading-tight tracking-wide ${
                i % 3 === 0
                  ? 'border-signal text-signal'
                  : i % 3 === 1
                    ? 'border-dusk text-dusk'
                    : 'border-shadow text-shadow'
              }`}
            >
              {role.who}
            </motion.h3>
            <ul className="space-y-2 font-body text-sm leading-relaxed">
              {role.did.map((item) => (
                <li key={item} className="flex gap-3">
                  <span aria-hidden="true" className="mt-[0.55em] h-1.5 w-1.5 shrink-0 bg-ink" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
}

const TILTS = [-2.5, 1.8, -1.2, 2.4];

function DecisionCard({ decision, index, reduced }) {
  const [flipped, setFlipped] = useState(false);
  const label = `Index card ${String(index + 1).padStart(2, '0')}`;
  const tilt = TILTS[index % TILTS.length];
  const pin = <span aria-hidden="true" className="absolute left-1/2 top-2 h-3 w-3 -translate-x-1/2 rounded-full border-2 border-ink bg-bone" />;
  const faceTone = [
    'material-paper text-ink shadow-[5px_5px_0_var(--shadow)]',
    'bg-bone text-ink shadow-[5px_5px_0_var(--dusk)]',
    'bg-shadow text-bone shadow-[5px_5px_0_var(--ink)]',
    'bg-dusk text-bone shadow-[5px_5px_0_var(--ink)]',
  ][index % 4];
  const labelTone = index % 4 >= 2 ? 'text-bone/65' : 'text-ink/50';
  const face = `${faceTone} relative border-2 border-ink p-5 pt-8 [grid-area:1/1]`;

  if (reduced) {
    return (
      <article className={face} style={{ rotate: `${tilt}deg` }}>
        {pin}
        <p className={`font-body text-[12px] font-bold uppercase tracking-[0.24em] ${labelTone}`}>{label}</p>
        <h3 className="mt-2 font-display text-base uppercase leading-tight">{decision.title}</h3>
        <p className="mt-3 font-body text-sm leading-relaxed">{decision.body}</p>
      </article>
    );
  }

  return (
    <article className="[perspective:1200px]" style={{ rotate: `${tilt}deg` }}>
      <div
        className="grid transition-transform duration-500 [transform-style:preserve-3d]"
        style={{ transform: flipped ? 'rotateY(180deg)' : 'none' }}
      >
        <div className={`${face} flex flex-col [backface-visibility:hidden]`}>
          {pin}
          <p className={`font-body text-[12px] font-bold uppercase tracking-[0.24em] ${labelTone}`}>{label}</p>
          <h3 className="mt-2 font-display text-lg uppercase leading-tight">{decision.title}</h3>
          <button
            type="button"
            tabIndex={flipped ? -1 : 0}
            aria-expanded={flipped}
            onClick={() => setFlipped(true)}
            className="mt-auto self-start pt-6 font-body text-xs font-bold uppercase tracking-[0.18em] underline underline-offset-4"
          >
            Flip it over ▸
          </button>
        </div>
        <div className={`${face} flex flex-col [backface-visibility:hidden] [transform:rotateY(180deg)]`}>
          {pin}
          <p className="font-body text-sm leading-relaxed">{decision.body}</p>
          <button
            type="button"
            tabIndex={flipped ? 0 : -1}
            aria-expanded={flipped}
            onClick={() => setFlipped(false)}
            className="mt-auto self-start pt-4 font-body text-xs font-bold uppercase tracking-[0.18em] underline underline-offset-4"
          >
            ◂ Flip back
          </button>
        </div>
      </div>
    </article>
  );
}

/** Decisions as index cards pinned to a board; click a card to read its back. */
export function DecisionBoard({ decisions, reduced }) {
  return (
    <section aria-labelledby="case-decisions" className="py-16">
      <p className={SECTION_LABEL}>Exhibit E</p>
      <h2 id="case-decisions" className="mt-2 font-display text-xl uppercase sm:text-2xl">Decisions</h2>
      <div className="material-wood mt-8 grid gap-8 border-2 border-bone/20 p-6 sm:grid-cols-2 sm:p-10 lg:grid-cols-3">
        {decisions.map((d, i) => (
          <DecisionCard key={d.title} decision={d} index={i} reduced={reduced} />
        ))}
      </div>
    </section>
  );
}

/** Reading progress as a strip of evidence tape down the left edge. */
export function EvidenceTape() {
  const { scrollYProgress } = useScroll();
  const scaleY = useSpring(scrollYProgress, { stiffness: 120, damping: 24 });
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-y-0 left-0 z-30 hidden w-3 md:block">
      <motion.div style={{ scaleY }} className="material-tape h-full w-full origin-top border-r-2 border-signal" />
    </div>
  );
}
