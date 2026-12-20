import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useSettings } from '../context/SettingsContext.jsx';
import { caseFiles } from '../data/caseFiles.js';

/**
 * Global ESC handler. Not in spec §7 — direct user request: "pressing
 * ESC from any place inside the software should take me to the previous
 * menu."
 *
 * ESC ownership across the app:
 * 1. `SettingsOverlay.jsx` (mounted in `App.jsx` before `<Routes>`) runs
 *    a capture-phase `window` listener. When `settingsOpen` is true it
 *    consumes unmodified `Escape` with `preventDefault()` +
 *    `stopPropagation()` and closes the overlay.
 * 2. Route-level capture-phase dialogs (e.g. `/play/:id`'s journal
 *    dialog) run next while Settings is closed and can stopPropagation
 *    to close themselves without navigating.
 * 3. This bubble-phase listener runs last. It ignores `Escape` if
 *    `event.defaultPrevented` or `settingsOpen` is true (belt-and-
 *    suspenders against the single source of truth in `SettingsContext`).
 *    Otherwise it navigates up one route level, or on `/` opens the
 *    Settings overlay (`openSettings()`).
 *
 * Deliberately hierarchical, not history-based. `navigate(-1)` would walk
 * off the site entirely when a visitor deep-linked straight to an episode
 * or refreshed there, and it would disagree with the on-screen "◂
 * Previous menu" links (which are hard-coded destinations). The mapping
 * below mirrors those links and `PageTransition.jsx`'s own route-depth
 * table:
 *
 *   /chapters/:id  ->  /chapters
 *   /chapters      ->  /
 *   /plain         ->  /
 *   /design        ->  /
 *   /floor         ->  /
 *   /play/:id      ->  /floor
 *   /              ->  opens Settings overlay (already the top menu)
 *
 * Mounted once in `App.jsx` inside `<BrowserRouter>` and
 * `<SettingsProvider>`, outside `<Routes>`, so a single window listener
 * covers every screen rather than each one re-implementing it.
 * Modified-key chords (Cmd/Ctrl/Alt/Shift + Esc) are ignored so this
 * never fights a browser or OS shortcut.
 */
function parentOf(pathname) {
  const caseMatch = pathname.match(/^\/case\/([^/]+)\/?$/);
  if (caseMatch) {
    const caseFile = caseFiles.find((entry) => entry.id === caseMatch[1]);
    return caseFile ? `/chapters/${caseFile.episodeId}` : '/chapters';
  }
  if (pathname.startsWith('/chapters/')) return '/chapters';
  // A room on the floor escapes to the floor, not to the menu, so ESC
  // agrees with the "Leave the room" control inside Play.jsx. The floor
  // itself escapes to the title screen, same as /chapters.
  if (pathname.startsWith('/play/')) return '/floor';
  if (
    pathname === '/chapters' ||
    pathname === '/plain' ||
    pathname === '/design' ||
    pathname === '/floor'
  ) {
    return '/';
  }
  return null;
}

export default function EscapeBack() {
  const navigate = useNavigate();
  const location = useLocation();
  const { settingsOpen, openSettings } = useSettings();

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.defaultPrevented) return;
      if (event.key !== 'Escape') return;
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      if (settingsOpen) return;

      const parent = parentOf(location.pathname);
      if (parent) {
        event.preventDefault();
        navigate(parent);
      } else if (location.pathname === '/') {
        event.preventDefault();
        event.stopPropagation();
        openSettings();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [location.pathname, navigate, settingsOpen, openSettings]);

  return null;
}
