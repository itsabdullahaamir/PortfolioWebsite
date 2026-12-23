import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useSettings } from '../context/SettingsContext.jsx';
import { caseFiles } from '../data/caseFiles.js';
import { homeOf, worldOf } from '../lib/world.js';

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
 *    Otherwise it navigates up one route level, or on `/game` opens the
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
 *   /chapters      ->  /game
 *   /floor         ->  /game
 *   /play/:id      ->  /floor
 *   /game          ->  opens Settings overlay (already the top menu)
 *   /plain         ->  /
 *   /design        ->  /game, or / when it was opened from the plain site
 *   /              ->  nothing
 *
 * Mounted once in `App.jsx` inside `<BrowserRouter>` and
 * `<SettingsProvider>`, outside `<Routes>`, so a single window listener
 * covers every screen rather than each one re-implementing it.
 * Modified-key chords (Cmd/Ctrl/Alt/Shift + Esc) are ignored so this
 * never fights a browser or OS shortcut.
 */
function parentOf(pathname) {
  const world = worldOf(pathname);
  if (world === 'plain') return pathname === '/' ? null : '/';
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
  return pathname === '/game' ? null : homeOf(world);
}

export default function EscapeBack() {
  const navigate = useNavigate();
  const location = useLocation();
  const { settingsOpen, openSettings } = useSettings();
  // The in-app trail of screens, so ESC goes to "the screen before it"
  // (user's rule, 20 Dec). Stepping back onto the previous entry pops it.
  const trail = useRef([]);
  const escaping = useRef(false);
  useEffect(() => {
    // An ESC move already trimmed the trail; every other move is a new step.
    if (escaping.current) { escaping.current = false; return; }
    const t = trail.current;
    if (t[t.length - 1] !== location.pathname) t.push(location.pathname);
  }, [location.pathname]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.defaultPrevented) return;
      if (event.key !== 'Escape') return;
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      if (settingsOpen) return;

      // A game always returns to the floor, where its door is. Anything
      // else returns to the previous screen, never back into a game, and
      // falls back to the hierarchy on a deep link with no trail.
      const t = trail.current;
      const game = worldOf(location.pathname) === 'game';
      const prev = ['/', '/game'].includes(location.pathname) ? null : location.pathname.startsWith('/play/')
        ? '/floor'
        : t.slice(0, -1).reverse().find((p) => !p.startsWith('/play/') && p !== location.pathname && !(game && ['/', '/plain'].includes(p)));
      if (prev) {
        const i = t.lastIndexOf(prev);
        trail.current = i >= 0 ? t.slice(0, i + 1) : [...t, prev];
        escaping.current = true;
      }
      const parent = prev || parentOf(location.pathname);
      if (parent) {
        event.preventDefault();
        navigate(parent);
      } else if (location.pathname === '/game') {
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
