import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { setEffectsVolume } from '../lib/sound.js';

/**
 * Motion, sound, music, shuffle, typewriter, and volume settings — backing
 * the global Settings overlay (`../components/SettingsOverlay.jsx`, opened
 * from the top-right gear button, OPTIONS in `MainMenu.jsx`, or ESC on
 * `/`). Persisted so settings survive a reload.
 *
 * `sound` defaults true per direct user request ("the sound of the website
 * should be on, always when a new user comes... they can turn it off if
 * they want"), overriding spec mechanic 5's ambient-audio default-off
 * language — that clause describes a background soundscape (cut, see
 * `../lib/CLAUDE.md`), not the short interaction cues this toggle
 * actually gates. This still can't violate "never autoplay": every cue
 * runs through `../lib/sound.js`, which creates its `AudioContext` lazily
 * and browsers refuse to play audio before a real user gesture regardless
 * of this flag — `StartPrompt.jsx` (Beat 0) guarantees that gesture
 * happens before anything else renders, so defaulting this true just means
 * sound is already on once that first click lands, not that it plays
 * unprompted.
 *
 * `music` is a separate toggle, added for `../components/BackgroundMusic.jsx`
 * (the site-wide lofi playlist, direct user request — see
 * `../components/CLAUDE.md` and `../lib/CLAUDE.md`). Deliberately its own
 * flag rather than reusing `sound`: a visitor may want the short UI blips
 * without a continuous music bed, or vice versa. Same autoplay guarantee
 * applies — `<audio>.play()` needs a prior user gesture, which
 * `StartPrompt.jsx` (Beat 0) already provides before the menu can render.
 *
 * `masterVolume`, `musicVolume`, and `effectsVolume` are 0..1 scalars.
 * This provider pushes `masterVolume * effectsVolume` directly to
 * `sound.js`'s `setEffectsVolume()`, while `BackgroundMusic.jsx` watches
 * `masterVolume * musicVolume` for the `<audio>` element.
 *
 * `settingsOpen`, `openSettings(opener, tab)`, `closeSettings()`, and
 * `returnFocusRef` live here as the single source of truth for whether the
 * Settings overlay is open — shared by `SettingsOverlay.jsx` (capture-phase
 * ESC close + focus restore), `SettingsButton.jsx`, `MainMenu.jsx`, and
 * `EscapeBack.jsx` (so ESC closes the overlay instead of navigating).
 */

const STORAGE_KEY = 'tt_resume_settings';

const DEFAULTS = {
  motion: true, // false disables parallax/typewriter/transitions on top of prefers-reduced-motion
  sound: true, // on by default; user can toggle off in Settings — see comment above
  typewriter: true,
  music: true, // on by default, same rationale as `sound` — see comment above
  masterVolume: 1,
  musicVolume: 0.7,
  effectsVolume: 1,
  shuffle: true,
};

const SettingsContext = createContext(null);

function clampVolume(value, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(1, Math.max(0, num));
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULTS;
    return {
      ...DEFAULTS,
      ...parsed,
      masterVolume: clampVolume(parsed.masterVolume, DEFAULTS.masterVolume),
      musicVolume: clampVolume(parsed.musicVolume, DEFAULTS.musicVolume),
      effectsVolume: clampVolume(parsed.effectsVolume, DEFAULTS.effectsVolume),
      shuffle: typeof parsed.shuffle === 'boolean' ? parsed.shuffle : DEFAULTS.shuffle,
    };
  } catch {
    return DEFAULTS;
  }
}

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(loadSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [requestedTab, setRequestedTab] = useState('audio');
  const returnFocusRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota or private-mode access errors.
    }
  }, [settings]);

  useEffect(() => {
    setEffectsVolume(settings.masterVolume * settings.effectsVolume);
  }, [settings.masterVolume, settings.effectsVolume]);

  const toggle = useCallback(
    (key) => setSettings((prev) => ({ ...prev, [key]: !prev[key] })),
    [],
  );

  const set = useCallback((key, value) => {
    setSettings((prev) => {
      if (key === 'masterVolume' || key === 'musicVolume' || key === 'effectsVolume') {
        return { ...prev, [key]: clampVolume(value, prev[key]) };
      }
      return { ...prev, [key]: value };
    });
  }, []);

  const openSettings = useCallback((opener = null, tab = 'audio') => {
    returnFocusRef.current =
      opener ?? (typeof document !== 'undefined' ? document.activeElement : null);
    setRequestedTab(tab);
    setSettingsOpen(true);
  }, []);

  const closeSettings = useCallback(() => {
    setSettingsOpen(false);
  }, []);

  const value = useMemo(
    () => ({
      ...settings,
      toggle,
      set,
      settingsOpen,
      requestedTab,
      setRequestedTab,
      openSettings,
      closeSettings,
      returnFocusRef,
    }),
    [settings, toggle, set, settingsOpen, requestedTab, openSettings, closeSettings],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within a SettingsProvider');
  return ctx;
}
