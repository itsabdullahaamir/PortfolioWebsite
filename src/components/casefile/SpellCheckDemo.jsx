import { useId, useState } from 'react';
import { SECTION_LABEL, checkAmount, formatDollars } from './shared.js';

export default function SpellCheckDemo({ tagline, previous, typo }) {
  const [value, setValue] = useState(String(previous));
  const inputId = useId();
  const result = checkAmount(value, previous);
  const flagged = Boolean(result.severity);
  const numeric = /^\d+(\.\d+)?$/.test(value.replace(/[$,\s]/g, ''));

  return (
    <section
      aria-labelledby="case-demo"
      className="relative isolate py-16 before:absolute before:inset-y-0 before:left-1/2 before:z-[-1] before:w-screen before:-translate-x-1/2 before:bg-shadow before:content-['']"
    >
      <p className={SECTION_LABEL}>Exhibit B</p>
      <h2 id="case-demo" className="mt-2 font-display text-xl uppercase sm:text-2xl">{tagline}</h2>

      <div className="material-paper mt-6 max-w-2xl border-2 border-ink p-5 text-ink shadow-[6px_6px_0_var(--shadow)] sm:p-7">
        <p className="font-body text-[12px] font-bold uppercase tracking-[0.24em] text-ink/55">
          Illustration, not the real product
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="font-body text-xs uppercase tracking-[0.14em] text-ink/60">Previous value</p>
            <p className="mt-1 font-display text-lg tabular-nums">{formatDollars(previous)}</p>
          </div>
          <div>
            <label htmlFor={inputId} className="font-body text-xs uppercase tracking-[0.14em] text-ink/60">
              New amount (edit me)
            </label>
            <input
              id={inputId}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              aria-describedby={`${inputId}-result`}
              className="mt-1 w-full border-2 border-ink bg-bone px-3 py-2 font-display text-lg tabular-nums text-ink"
            />
          </div>
        </div>

        <p className="mt-4 min-h-[1.75rem] break-all font-body text-sm text-ink/75">
          Reads as:{' '}
          <span
            className="font-bold text-ink"
            style={flagged ? { textDecoration: 'underline wavy var(--signal)', textUnderlineOffset: '5px', textDecorationThickness: '2px' } : undefined}
          >
            {numeric ? formatDollars(Number(value.replace(/[$,\s]/g, ''))) : value || '…'}
          </span>
        </p>

        <div id={`${inputId}-result`} aria-live="polite" className="mt-4 flex flex-wrap items-center gap-3 border-t border-ink/20 pt-4">
          <span
            className={`border-2 px-2 py-0.5 font-body text-[12px] font-bold uppercase tracking-[0.2em] ${
              result.severity === 'High'
                ? 'border-signal bg-signal text-bone'
                : result.severity
                  ? 'border-ink bg-ink text-bone'
                  : 'border-ink/40 text-ink/60'
            }`}
          >
            {result.severity ?? 'No finding'}
          </span>
          <span className="font-body text-sm">{result.note}</span>
          <span className="ml-auto font-display text-sm uppercase">Verdict: {result.verdict}</span>
        </div>

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setValue(String(typo))}
            className="border-2 border-ink bg-ink px-3 py-1.5 font-body text-xs font-bold uppercase tracking-[0.16em] text-bone hover:bg-shadow"
          >
            Try the typo
          </button>
          <button
            type="button"
            onClick={() => setValue(String(previous))}
            className="border-2 border-ink px-3 py-1.5 font-body text-xs font-bold uppercase tracking-[0.16em] hover:bg-ink/10"
          >
            Reset
          </button>
        </div>
      </div>
    </section>
  );
}
