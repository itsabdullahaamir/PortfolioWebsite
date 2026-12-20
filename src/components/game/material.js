import { useReducedMotion } from 'framer-motion';
import { useSettings } from '../../context/SettingsContext.jsx';

/**
 * Shared material surface metadata and polygon jitter helpers for the
 * minigame shell (TitleScreen, RevealObject, JournalOverlay, ResultsView).
 *
 * Colour rules stay strictly on design tokens from src/styles/tokens.css:
 * light grounds (paper, tape) use ink ink/border accents; dark grounds
 * (wood, chalk, blueprint) use bone accents so text remains legible on
 * every material without introducing hex literals.
 */

export const MATERIAL_META = {
  paper: {
    className: 'material-paper',
    isLight: true,
    border: 'border-ink',
    shadowBg: 'bg-ink',
    subtleText: 'text-ink/65',
    mutedText: 'text-ink/45',
    rule: 'border-ink/20',
    dimRule: 'border-ink/15',
    accentBorder: 'border-ink/35',
  },
  tape: {
    className: 'material-tape',
    isLight: true,
    border: 'border-ink',
    shadowBg: 'bg-ink',
    subtleText: 'text-ink/65',
    mutedText: 'text-ink/45',
    rule: 'border-ink/20',
    dimRule: 'border-ink/15',
    accentBorder: 'border-ink/35',
  },
  wood: {
    className: 'material-wood',
    isLight: false,
    border: 'border-bone/40',
    shadowBg: 'bg-ink',
    subtleText: 'text-bone/75',
    mutedText: 'text-bone/50',
    rule: 'border-bone/25',
    dimRule: 'border-bone/15',
    accentBorder: 'border-bone/40',
  },
  chalk: {
    className: 'material-chalk',
    isLight: false,
    border: 'border-bone/45',
    shadowBg: 'bg-shadow',
    subtleText: 'text-bone/75',
    mutedText: 'text-bone/50',
    rule: 'border-bone/25',
    dimRule: 'border-bone/15',
    accentBorder: 'border-bone/40',
  },
  blueprint: {
    className: 'material-blueprint',
    isLight: false,
    border: 'border-bone/40',
    shadowBg: 'bg-ink',
    subtleText: 'text-bone/75',
    mutedText: 'text-bone/50',
    rule: 'border-bone/25',
    dimRule: 'border-bone/15',
    accentBorder: 'border-bone/40',
  },
};

export function getMaterialMeta(material) {
  return MATERIAL_META[material] ?? MATERIAL_META.paper;
}

function seededJitter(seed, index, min, max) {
  const x = Math.sin(seed * 999 + index * 37.13) * 10000;
  const frac = x - Math.floor(x);
  return min + frac * (max - min);
}

/**
 * Deterministic 8-point irregular edge clip-path (2-6px jitter), matching
 * the hand-cut feel of src/components/Panel.jsx.
 */
export function buildClipPath(seed = 1, min = 2, max = 6) {
  const j = (i) => seededJitter(seed, i, min, max).toFixed(1);
  return `polygon(${j(0)}px 0, 100% 0, calc(100% - ${j(1)}px) ${j(2)}px, 100% calc(100% - ${j(3)}px), calc(100% - ${j(4)}px) 100%, ${j(5)}px 100%, 0 calc(100% - ${j(6)}px), 0 ${j(7)}px)`;
}

/**
 * Combined reduced-motion flag matching RevealPanel.jsx: honours either
 * the OS `prefers-reduced-motion` media query or the in-app Settings
 * motion toggle.
 */
export function useGameReducedMotion() {
  const prefersReducedMotion = useReducedMotion();
  const { motion } = useSettings();
  return prefersReducedMotion || !motion;
}

/**
 * Deterministic small numeric seed from an episode/game string id so each
 * game's card edge stays consistent across renders.
 */
export function seedFromId(str = '') {
  let hash = 7;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) % 997;
  }
  return hash || 1;
}
