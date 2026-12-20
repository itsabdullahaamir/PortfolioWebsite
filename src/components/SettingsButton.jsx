import { useSettings } from '../context/SettingsContext.jsx';
import { useSound } from '../lib/sound.js';

/**
 * Top-right gear button that opens the site-wide Settings overlay
 * (`SettingsOverlay.jsx`). Rendered inside the same fixed top-right flex
 * row as the Now Playing badge in `BackgroundMusic.jsx` so the two
 * reflow side by side and never overlap as the badge expands/collapses.
 * Always visible across every route, including before music starts or
 * when the playlist is empty.
 */
export default function SettingsButton() {
  const { settingsOpen, openSettings } = useSettings();
  const playSound = useSound();

  return (
    <button
      type="button"
      onClick={(event) => {
        playSound('select');
        openSettings(event.currentTarget);
      }}
      aria-label="Settings"
      aria-haspopup="dialog"
      aria-expanded={settingsOpen}
      className={`flex h-8 w-8 shrink-0 items-center justify-center border bg-ink/90 shadow-[4px_4px_0_var(--shadow)] transition-colors duration-[120ms] ease-out ${
        settingsOpen
          ? 'border-bone/60 text-bone'
          : 'border-bone/20 text-bone/75 hover:border-bone/50 hover:text-bone'
      }`}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-4 w-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="square"
        strokeLinejoin="miter"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06-2.9 2.9-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21h-4v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06-2.9-2.9.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3v-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06 2.9-2.9.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3h4v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06 2.9 2.9-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21v4h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    </button>
  );
}
