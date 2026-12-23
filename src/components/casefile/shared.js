import { useSyncExternalStore } from 'react';

export const NAV_LINK =
  'font-body text-xs uppercase tracking-[0.16em] text-bone/65 underline decoration-bone/30 underline-offset-4 transition-colors hover:text-bone';

export const SECTION_LABEL =
  'font-body text-[11px] font-bold uppercase tracking-[0.28em] text-bone/45';

export const SECTION_TITLE = 'mt-2 font-display text-xl uppercase leading-none sm:text-2xl';

/** True while the media query matches; false during SSR-less first paint is fine here. */
export function useMediaQuery(query) {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/**
 * Pulls the two dollar figures out of the cold-open copy so no component
 * hardcodes a number the data file does not state. Returns null if the
 * sentence is ever rewritten and no longer carries them.
 */
export function parseTypoNumbers(lines = []) {
  for (const line of lines) {
    const match = line.match(/\$(\d+(?:\.\d+)?)\s*trillion\s+instead of\s+\$([\d,]+)/i);
    if (match) {
      return { big: Number(match[1]) * 1e12, small: Number(match[2].replace(/,/g, '')) };
    }
  }
  return null;
}

export const formatDollars = (n) => `$${Math.round(n).toLocaleString('en-US')}`;

/** Thousands separators, no currency symbol. Used by the counter. */
export const formatCount = (n) => Math.round(n).toLocaleString('en-US');

/** Visible fee amount with the Rs prefix. */
export const formatRupees = (n) => `Rs ${Math.round(n).toLocaleString('en-US')}`;

/**
 * Illustrative only: a mock entry row with toy checks named after the
 * concepts the case file describes (range check, comparison with the
 * previous value, severity High/Medium). Not the real product's logic.
 */
export function checkAmount(text, previous) {
  const raw = text.replace(/[$,\s]/g, '');
  if (!raw) return { severity: null, note: 'Type an amount to run the checks.', verdict: 'Waiting' };
  if (!/^\d+(\.\d+)?$/.test(raw)) {
    return { severity: 'High', note: 'Not a number. A rule broken, with proof.', verdict: 'Hold' };
  }
  const ratio = Number(raw) / previous;
  if (ratio >= 1000 || ratio <= 0.001) {
    return { severity: 'High', note: 'Range check: far outside the expected range for this field.', verdict: 'Hold' };
  }
  if (ratio >= 10 || ratio <= 0.1) {
    return { severity: 'Medium', note: 'Previous value check: ten times off the last entry. Likely wrong, check it.', verdict: 'Ask a human' };
  }
  return { severity: null, note: 'No finding with evidence behind it.', verdict: 'Pass' };
}

/**
 * The verdict engine for the register-check illustration. Pure: rules and
 * inputs in, verdict out. A rule without a `label` is a silent check (the
 * fee rule) — it fires on its condition alone, never on a checkbox.
 *
 * Verdict: STOP if any fired rule is STOP, else CAUTION if anything fired,
 * else PROCEED WITH NORMAL CARE. The `fee: true` rule fires strictly when
 * the fee is over the cap.
 */
export function judge(rules, checkedIds, fee, cap) {
  const fired = [];
  for (const rule of rules) {
    if (rule.fee) {
      if (fee > cap) fired.push(rule);
    } else if (checkedIds.has(rule.id)) {
      fired.push(rule);
    }
  }
  let verdict = 'PROCEED WITH NORMAL CARE';
  let tone = 'shadow';
  if (fired.some((rule) => rule.verdict === 'STOP')) {
    verdict = 'STOP';
    tone = 'signal';
  } else if (fired.length > 0) {
    verdict = 'CAUTION';
    tone = 'dusk';
  }
  return { verdict, fired, tone };
}

// Self-check of the toy rules, runs once in dev only.
if (import.meta.env?.DEV) {
  console.assert(checkAmount('280', 280).verdict === 'Pass');
  console.assert(checkAmount('81000000000000', 280).severity === 'High');
  console.assert(checkAmount('2800', 280).severity === 'Medium');
  console.assert(checkAmount('abc', 280).severity === 'High');
  const rules = [
    { id: 'not_in_register', verdict: 'STOP' },
    { id: 'repeat_offender', verdict: 'CAUTION' },
    { id: 'fee_over_cap', fee: true, verdict: 'STOP' },
  ];
  console.assert(judge(rules, new Set(), 0, 15000).verdict === 'PROCEED WITH NORMAL CARE');
  console.assert(judge(rules, new Set(['repeat_offender']), 0, 15000).verdict === 'CAUTION');
  console.assert(judge(rules, new Set(['not_in_register']), 0, 15000).verdict === 'STOP');
  console.assert(judge(rules, new Set(['repeat_offender']), 15000, 15000).verdict === 'CAUTION');
  console.assert(judge(rules, new Set(), 15001, 15000).verdict === 'STOP');
  console.assert(judge(rules, new Set(['repeat_offender']), 60000, 15000).verdict === 'STOP');
  console.assert(judge(rules, new Set(), 15000, 15000).tone === 'shadow');
  console.assert(judge(rules, new Set(['repeat_offender']), 0, 15000).tone === 'dusk');
  console.assert(judge(rules, new Set(), 15001, 15000).tone === 'signal');
}
