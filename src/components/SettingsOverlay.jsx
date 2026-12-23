import { useEffect, useId, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useSettings } from '../context/SettingsContext.jsx';
import { useMusic } from '../context/MusicContext.jsx';
import { playlist } from '../lib/musicPlaylist.js';
import { sounds, useSound } from '../lib/sound.js';

/**
 * Site-wide game-style Settings overlay (Audio / Music / Display),
 * replacing the old inline OPTIONS sub-panel in `MainMenu.jsx`.
 *
 * Mounted once in `App.jsx` BEFORE `<Routes>`, which guarantees its
 * capture-phase `window` keydown listener is registered ahead of any
 * routed screen's capture listener (such as `/play/:id`'s ESC-closable
 * journal dialog). While `settingsOpen` is false the capture listener is
 * a pure no-op so route-level dialogs keep working untouched; while
 * `settingsOpen` is true it intercepts unmodified `Escape` with
 * `preventDefault()` + `stopPropagation()` to close this overlay without
 * triggering `EscapeBack.jsx` navigation or any underlying dialog, and
 * traps `Tab` / `Shift+Tab` focus inside the panel.
 *
 * Dialog accessibility:
 * - `role="dialog"`, `aria-modal="true"`, `aria-labelledby` pointing at
 *   the display-face heading.
 * - Moves focus to the active tab button on open, traps Tab inside, and
 *   restores focus to `returnFocusRef.current` (the element that opened
 *   it) on close across ESC, close button, and backdrop click.
 * - Tabs use `role="tablist"` / `role="tab"` / `role="tabpanel"` with
 *   Left/Right (and Home/End) arrow switching.
 * - Locks `document.body.style.overflow` while open so the page behind
 *   never scrolls; the track list scrolls internally.
 */

const TABS = [
  { id: 'audio', label: 'Audio' },
  { id: 'music', label: 'Music' },
  { id: 'display', label: 'Display' },
];

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

const LICENCE_CREDIT =
  'Tracks from Mixkit and Pixabay, used under their free licences, plus tracks supplied by the site owner.';

function VolumeSlider({ id, label, value, onChange }) {
  const percent = Math.round(value * 100);
  return (
    <div className="flex flex-col gap-2 border-b border-bone/15 pb-4">
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="font-body text-sm uppercase tracking-[0.12em] text-bone">
          {label}
        </label>
        <span className="font-body text-xs tabular-nums text-bone/70">{percent}%</span>
      </div>
      <div className="relative flex items-center">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 h-2 border border-bone/25 bg-shadow/40"
        >
          <div className="h-full bg-bone/65" style={{ width: `${percent}%` }} />
        </div>
        <input
          id={id}
          type="range"
          min={0}
          max={100}
          step={1}
          value={percent}
          onChange={(event) => onChange(Number(event.target.value) / 100)}
          className="relative z-10 h-6 w-full cursor-pointer appearance-none bg-transparent [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-3 [&::-moz-range-thumb]:rounded-none [&::-moz-range-thumb]:border [&::-moz-range-thumb]:border-ink [&::-moz-range-thumb]:bg-bone [&::-moz-range-track]:bg-transparent [&::-webkit-slider-runnable-track]:bg-transparent [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-none [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-ink [&::-webkit-slider-thumb]:bg-bone"
        />
      </div>
    </div>
  );
}

function ToggleRow({ label, description, checked, onToggle }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-bone/15 py-3.5 last:border-b-0">
      <div className="min-w-0">
        <p className="font-body text-sm uppercase tracking-[0.12em] text-bone">{label}</p>
        {description ? (
          <p className="mt-1 font-body text-xs leading-relaxed text-bone/55">{description}</p>
        ) : null}
      </div>
      <button
        type="button"
        aria-pressed={checked}
        onClick={onToggle}
        className={`min-w-[4.5rem] shrink-0 border px-3 py-1.5 font-body text-xs uppercase tracking-[0.16em] transition-colors duration-[120ms] ease-out ${
          checked
            ? 'border-bone bg-bone text-ink'
            : 'border-bone/30 bg-transparent text-bone/70 hover:border-bone/60 hover:text-bone'
        }`}
      >
        {checked ? 'On' : 'Off'}
      </button>
    </div>
  );
}

export default function SettingsOverlay() {
  const {
    motion: motionEnabled,
    sound,
    music,
    typewriter,
    masterVolume,
    musicVolume,
    effectsVolume,
    shuffle,
    toggle,
    set,
    settingsOpen,
    requestedTab,
    setRequestedTab,
    closeSettings,
    returnFocusRef,
  } = useSettings();
  const { trackIndex, next, previous, playIndex, hasPrevious, hasMultipleTracks } = useMusic();
  const playSound = useSound();
  const prefersReducedMotion = useReducedMotion();
  const reducedMotion = !motionEnabled || prefersReducedMotion;

  const titleId = useId();
  const idPrefix = useId();
  const dialogRef = useRef(null);
  const tabRefs = useRef([]);
  const activeTrackRef = useRef(null);
  const settingsOpenRef = useRef(settingsOpen);
  const closeSettingsRef = useRef(closeSettings);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    settingsOpenRef.current = settingsOpen;
    closeSettingsRef.current = closeSettings;
  }, [settingsOpen, closeSettings]);

  // Capture-phase window listener registered once (ahead of <Routes> in
  // App.jsx) so ESC while Settings is open always closes Settings before
  // any route-level capture listener (e.g. Play.jsx's journal dialog) or
  // EscapeBack.jsx's bubble listener sees it. Also enforces the Tab trap.
  useEffect(() => {
    const onKeyDownCapture = (event) => {
      if (!settingsOpenRef.current) return;

      if (event.key === 'Escape') {
        if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
        event.preventDefault();
        event.stopPropagation();
        closeSettingsRef.current();
        return;
      }

      if (event.key === 'Tab') {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const focusables = Array.from(dialog.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
          (el) => el.tabIndex >= 0,
        );
        if (focusables.length === 0) {
          event.preventDefault();
          dialog.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (event.shiftKey) {
          if (active === first || !dialog.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last || !dialog.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDownCapture, true);
    return () => window.removeEventListener('keydown', onKeyDownCapture, true);
  }, []);

  // Lock page scrolling while the overlay is open.
  useEffect(() => {
    if (!settingsOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [settingsOpen]);

  // Focus the active tab when opening; return focus to the opener when closing.
  useEffect(() => {
    if (settingsOpen && !wasOpenRef.current) {
      const idx = TABS.findIndex((tab) => tab.id === requestedTab);
      tabRefs.current[idx >= 0 ? idx : 0]?.focus();
    } else if (!settingsOpen && wasOpenRef.current) {
      const opener = returnFocusRef.current;
      returnFocusRef.current = null;
      if (
        opener &&
        opener !== document.body &&
        opener.isConnected &&
        typeof opener.focus === 'function'
      ) {
        opener.focus();
      }
    }
    wasOpenRef.current = settingsOpen;
  }, [settingsOpen, requestedTab, returnFocusRef]);

  // Keep the current track visible when opening the Music tab.
  useEffect(() => {
    if (!settingsOpen || requestedTab !== 'music') return;
    activeTrackRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [settingsOpen, requestedTab]);

  const handleTabKeyDown = (event, index) => {
    let nextIndex = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % TABS.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = TABS.length - 1;
    if (nextIndex === null) return;

    event.preventDefault();
    const nextTab = TABS[nextIndex];
    setRequestedTab(nextTab.id);
    playSound('navigate');
    tabRefs.current[nextIndex]?.focus();
  };

  const selectTab = (tabId) => {
    if (tabId === requestedTab) return;
    setRequestedTab(tabId);
    playSound('navigate');
  };

  const transition = reducedMotion ? { duration: 0 } : { duration: 0.14, ease: 'easeOut' };

  return (
    <AnimatePresence>
      {settingsOpen ? (
        <motion.div
          key="settings-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={transition}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              playSound('select');
              closeSettings();
            }
          }}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/80 print:hidden sm:p-6"
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={reducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
            transition={transition}
            onKeyDown={(event) => event.stopPropagation()}
            className="flex h-dvh w-full flex-col bg-ink text-bone sm:h-[min(580px,85dvh)] sm:max-w-[640px] sm:border sm:border-bone/30 sm:shadow-[8px_8px_0_var(--shadow)]"
          >
            {/* Header */}
            <header className="flex shrink-0 items-center justify-between gap-4 border-b border-bone/25 px-5 py-4 sm:px-6">
              <h2
                id={titleId}
                className="font-display text-xl uppercase leading-none tracking-wide text-bone sm:text-2xl"
              >
                Settings
              </h2>
              <button
                type="button"
                onClick={() => {
                  playSound('select');
                  closeSettings();
                }}
                aria-label="Close settings"
                className="flex h-9 w-9 shrink-0 items-center justify-center border border-bone/30 bg-transparent text-bone/80 transition-colors duration-[120ms] ease-out hover:border-bone hover:text-bone"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="square"
                  aria-hidden="true"
                >
                  <path d="M5 5l14 14M19 5L5 19" />
                </svg>
              </button>
            </header>

            {/* Tablist */}
            <div
              role="tablist"
              aria-label="Settings sections"
              className="flex shrink-0 border-b border-bone/20 px-5 sm:px-6"
            >
              {TABS.map((tab, index) => {
                const isActive = requestedTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      tabRefs.current[index] = el;
                    }}
                    id={`${idPrefix}-tab-${tab.id}`}
                    role="tab"
                    type="button"
                    aria-selected={isActive}
                    aria-controls={`${idPrefix}-panel-${tab.id}`}
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => selectTab(tab.id)}
                    onKeyDown={(event) => handleTabKeyDown(event, index)}
                    className={`relative border-b-2 px-4 py-3 font-display text-sm uppercase tracking-wide transition-colors duration-[120ms] ease-out sm:px-5 ${
                      isActive
                        ? 'border-signal text-bone'
                        : 'border-transparent text-bone/55 hover:text-bone/85'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Active panel */}
            {requestedTab === 'audio' ? (
              <div
                id={`${idPrefix}-panel-audio`}
                role="tabpanel"
                aria-labelledby={`${idPrefix}-tab-audio`}
                className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6"
              >
                <div className="flex flex-col gap-5">
                  <VolumeSlider
                    id={`${idPrefix}-master`}
                    label="Master"
                    value={masterVolume}
                    onChange={(value) => set('masterVolume', value)}
                  />
                  <VolumeSlider
                    id={`${idPrefix}-music`}
                    label="Music"
                    value={musicVolume}
                    onChange={(value) => set('musicVolume', value)}
                  />
                  <VolumeSlider
                    id={`${idPrefix}-effects`}
                    label="Effects"
                    value={effectsVolume}
                    onChange={(value) => set('effectsVolume', value)}
                  />
                </div>
                <div className="mt-4 border-t border-bone/25 pt-2">
                  <ToggleRow
                    label="Sound"
                    description="Short interface clicks, chimes, and minigame cues."
                    checked={sound}
                    onToggle={() => {
                      sounds.select();
                      toggle('sound');
                    }}
                  />
                  <ToggleRow
                    label="Music"
                    description="Background playlist across menus and screens."
                    checked={music}
                    onToggle={() => {
                      playSound('select');
                      toggle('music');
                    }}
                  />
                </div>
              </div>
            ) : null}

            {requestedTab === 'music' ? (
              <div
                id={`${idPrefix}-panel-music`}
                role="tabpanel"
                aria-labelledby={`${idPrefix}-tab-music`}
                className="flex min-h-0 flex-1 flex-col px-5 py-5 sm:px-6"
              >
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 pb-4">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!hasPrevious}
                      onClick={() => {
                        playSound('select');
                        previous();
                      }}
                      className="border border-bone/30 bg-transparent px-3 py-1.5 font-body text-xs uppercase tracking-[0.14em] text-bone transition-colors duration-[120ms] ease-out hover:border-bone disabled:cursor-default disabled:border-bone/15 disabled:text-bone/30"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={!hasMultipleTracks}
                      onClick={() => {
                        playSound('select');
                        next();
                      }}
                      className="border border-bone/30 bg-transparent px-3 py-1.5 font-body text-xs uppercase tracking-[0.14em] text-bone transition-colors duration-[120ms] ease-out hover:border-bone disabled:cursor-default disabled:border-bone/15 disabled:text-bone/30"
                    >
                      Next
                    </button>
                  </div>
                  <button
                    type="button"
                    aria-pressed={shuffle}
                    onClick={() => {
                      playSound('select');
                      toggle('shuffle');
                    }}
                    className={`border px-3 py-1.5 font-body text-xs uppercase tracking-[0.14em] transition-colors duration-[120ms] ease-out ${
                      shuffle
                        ? 'border-bone bg-bone text-ink'
                        : 'border-bone/30 bg-transparent text-bone/75 hover:border-bone/60 hover:text-bone'
                    }`}
                  >
                    Shuffle: {shuffle ? 'On' : 'Off'}
                  </button>
                </div>

                {playlist.length === 0 ? (
                  <p className="border border-bone/20 bg-shadow/20 px-4 py-6 font-body text-sm text-bone/60">
                    No tracks loaded.
                  </p>
                ) : (
                  <ul
                    aria-label="Music playlist"
                    className="min-h-0 flex-1 overflow-y-auto border border-bone/20 bg-shadow/20"
                  >
                    {playlist.map((track, index) => {
                      const isCurrent = index === trackIndex;
                      const meta = [track.artist, track.source].filter(Boolean).join(' · ');
                      return (
                        <li
                          key={track.src}
                          className="border-b border-bone/10 last:border-b-0"
                        >
                          <button
                            ref={isCurrent ? activeTrackRef : undefined}
                            type="button"
                            aria-current={isCurrent ? 'true' : undefined}
                            onClick={() => {
                              playSound('select');
                              playIndex(index);
                            }}
                            className={`flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors duration-[120ms] ease-out ${
                              isCurrent ? 'bg-shadow/60' : 'hover:bg-shadow/35'
                            }`}
                          >
                            <span
                              className="mt-0.5 inline-block w-3 shrink-0 font-body text-sm leading-none"
                              aria-hidden="true"
                            >
                              {isCurrent ? <span className="text-signal">▸</span> : null}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span
                                className={`block truncate font-display text-sm tracking-wide ${
                                  isCurrent ? 'text-bone' : 'text-bone/80'
                                }`}
                              >
                                {track.title}
                              </span>
                              {meta ? (
                                <span className="mt-0.5 block truncate font-body text-xs text-bone/55">
                                  {meta}
                                </span>
                              ) : null}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <p className="mt-3 shrink-0 font-body text-[12px] leading-snug text-bone/50">
                  {LICENCE_CREDIT}
                </p>
              </div>
            ) : null}

            {requestedTab === 'display' ? (
              <div
                id={`${idPrefix}-panel-display`}
                role="tabpanel"
                aria-labelledby={`${idPrefix}-tab-display`}
                className="min-h-0 flex-1 overflow-y-auto px-5 py-3 sm:px-6"
              >
                <ToggleRow
                  label="Motion"
                  description="Parallax, route transitions, and animated accents."
                  checked={motionEnabled}
                  onToggle={() => {
                    playSound('select');
                    toggle('motion');
                  }}
                />
                <ToggleRow
                  label="Typewriter"
                  description="Reveal dialogue lines character by character."
                  checked={typewriter}
                  onToggle={() => {
                    playSound('select');
                    toggle('typewriter');
                  }}
                />
              </div>
            ) : null}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
