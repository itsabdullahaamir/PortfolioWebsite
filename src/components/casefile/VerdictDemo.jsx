import { useState } from 'react';
import { motion } from 'framer-motion';
import { SECTION_LABEL, formatRupees, judge } from './shared.js';

const BADGE = {
  STOP: 'border-signal text-signal',
  CAUTION: 'border-dusk text-dusk',
  'PROCEED WITH NORMAL CARE': 'border-shadow text-ink',
};

/**
 * Hands-on register-check illustration for Parwana: pick the things the
 * register check finds, move the fee, and watch the verdict re-stamp.
 * Every fact (agency, rules, citations, routing) comes from caseFiles.js;
 * only the UI labels are written here.
 */
export default function VerdictDemo({ tagline, demo, reduced }) {
  const { rules, clear, fee: feeProps } = demo;
  const cap = feeProps.cap;
  const [checkedIds, setCheckedIds] = useState(new Set());
  const [fee, setFee] = useState(feeProps.start);

  const { verdict, fired } = judge(rules, checkedIds, fee, cap);
  const badge = BADGE[verdict];

  const toggle = (id) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const reset = () => {
    setCheckedIds(new Set());
    setFee(feeProps.start);
  };

  return (
    <section
      aria-labelledby="case-verdict"
      className="relative isolate py-16 before:absolute before:inset-y-0 before:left-1/2 before:z-[-1] before:w-screen before:-translate-x-1/2 before:bg-shadow before:content-['']"
    >
      <p className={SECTION_LABEL}>Exhibit B</p>
      <h2 id="case-verdict" className="mt-2 font-display text-xl uppercase sm:text-2xl">{tagline}</h2>

      <div className="material-paper mt-6 border-2 border-ink p-5 text-ink shadow-[6px_6px_0_var(--shadow)] sm:p-7">
        <p className="font-body text-[12px] font-bold uppercase tracking-[0.24em] text-ink/55">
          Illustration, not the real product
        </p>

        <div className="mt-6 grid gap-8 lg:grid-cols-2">
          <div className="space-y-5">
            <div className="material-paper border-2 border-ink p-4 text-ink shadow-[4px_4px_0_var(--shadow)]">
              <p className="font-body text-sm leading-relaxed">
                A message from {demo.agency}. Fee: {formatRupees(fee)}.
              </p>
            </div>

            <p className="font-body text-[12px] font-bold uppercase tracking-[0.28em] text-ink/50">
              What the register check finds
            </p>
            <div className="space-y-2">
              {rules
                .filter((rule) => rule.label)
                .map((rule) => (
                  <label
                    key={rule.id}
                    className="flex items-start gap-3 cursor-pointer select-none group"
                  >
                    <input
                      type="checkbox"
                      checked={checkedIds.has(rule.id)}
                      onChange={() => toggle(rule.id)}
                      className="mt-1.5 h-4 w-4 shrink-0 accent-ink focus-visible:outline-2 focus-visible:outline-signal focus-visible:outline-offset-2"
                    />
                    <span className="text-base leading-relaxed">{rule.label}</span>
                  </label>
                ))}
            </div>

            <div>
              <label
                htmlFor="verdict-fee"
                className="flex items-baseline justify-between gap-3 font-body text-[12px] font-bold uppercase tracking-[0.2em] text-ink/60"
              >
                Service fee
                <span className="text-sm normal-case tracking-normal tabular-nums text-ink">{formatRupees(fee)}</span>
              </label>
              <input
                id="verdict-fee"
                type="range"
                min="0"
                max={feeProps.max}
                step={feeProps.step}
                value={fee}
                aria-valuetext={formatRupees(fee)}
                onChange={(e) => setFee(Number(e.target.value))}
                className="mt-3 w-full cursor-pointer accent-ink"
              />
              <p className="mt-1 font-body text-xs text-ink/65">Legal cap: {formatRupees(cap)}</p>
            </div>

            <button
              type="button"
              onClick={reset}
              className="border-2 border-ink bg-ink px-4 py-2 font-body text-xs font-bold uppercase tracking-[0.16em] text-bone hover:bg-shadow"
            >
              Reset
            </button>
          </div>

          <div className="space-y-4 min-h-[240px] flex flex-col">
            <p className="font-body text-[12px] font-bold uppercase tracking-[0.28em] text-ink/50">
              Verdict
            </p>
            <div aria-live="polite" className="flex items-center">
              <motion.div
                key={verdict}
                initial={reduced ? false : { scale: 2.4, rotate: -24, opacity: 0 }}
                animate={{ scale: 1, rotate: -6, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 16 }}
              >
                <span className={`inline-block border-4 border-double px-4 py-1.5 font-display text-xs sm:text-sm tracking-[0.08em] leading-none ${badge}`}>
                  {verdict}
                </span>
              </motion.div>
            </div>

            <p className="font-body text-[12px] font-bold uppercase tracking-[0.28em] text-ink/50">
              Evidence
            </p>
            <div className="flex-1 min-h-[200px] overflow-y-auto space-y-3">
              {fired.length > 0 ? (
                fired.map((rule) => (
                  <p key={rule.id} className="font-body text-sm leading-relaxed text-ink/90">
                    {rule.reason}
                    <span className="mt-0.5 block text-xs text-ink/65">
                      {rule.cite}, Emigration Rules 1979. Goes to: {rule.route}.
                    </span>
                  </p>
                ))
              ) : (
                <p className="font-body text-sm leading-relaxed text-ink/75 italic">{clear}</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
