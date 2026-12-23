# public/ — static files served as-is

Parent: [`/CLAUDE.md`](../CLAUDE.md). Any change in this folder updates
this file and the root repo map in the same change.

Vite serves everything here unprocessed at the site root. Currently:

| File | Status | Notes |
|---|---|---|
| `favicon.svg` | ✅ | Referenced from `index.html` via `%BASE_URL%favicon.svg` (not a raw `/favicon.svg`, which would break once `vite.config.js` set a non-root `base` for GitHub Pages), and also wired as `apple-touch-icon`. **This batch — replaced the leftover Claude/Vite scaffold starburst with the site's own logo:** a slab-serif "A" monogram drawn in the design tokens (bone `#EFE7D8` letterform on an ink `#141210` field, `#C4321E` signal crossbar), a flat three-`<path>` SVG with no filters so it stays legible at 16px. Hex values are inlined here on purpose — a `public/` file is served unprocessed and has no access to `tokens.css`; keep them in sync with §3 if a token ever changes. `index.html` also gained `<meta name="theme-color" content="#141210">` and its `<title>` lost an em dash (now `Abdullah Aamir · Interactive Resume`). |
| `portrait.jpg` | ✅ | Headshot for the `/plain` Dossier identity block (`src/screens/PlainResume.jsx`, driven by `profile.photo` in `src/data/profile.js`). Served at the site root, resolved in the component against `import.meta.env.BASE_URL` so it works under the `/PortfolioWebsite/` subpath. **Now a real color headshot** (400×400 JPG) supplied by the site owner. Any square-ish JPG/PNG/WebP works at this path; the component renders it at full color (the earlier `grayscale` treatment was removed on direct feedback that it read as too washed-out and too small) at 160px / 144px (`lg:`) with a 2px `--ink` border. If the file is ever absent the component hides the frame rather than showing a broken image. |
| `design/` (206 WebP files) | ✅ | **206 files, 9.5 MB, of which `/design` currently shows a curated 60.** The last 12 files are the Instagram carousel INNER slides, captured separately from the post covers and deduped against them (see the root `CLAUDE.md` phase 12 row for the capture method, which is worth reading before repeating it). The gallery was cut from 90 pieces to 51 on direct instruction (best of each type rather than everything); the unreferenced files are deliberately LEFT ON DISK so restoring a frame is a one-line edit in `src/data/design.js` and not a re-conversion from source. `scripts`-free invariant worth keeping: the data file may reference fewer files than exist here, but it must never reference one that does not. Originally added as Originally added as — the artwork behind `/design`** (`src/screens/DesignGallery.jsx`, catalogued in `src/data/design.js`). ten pieces; now ninety, covering the TEDxFASTIslamabad 2026 Executive Council system, the light-ground speaker card series, a FAST Computing Society session cover, and forty editorial graphics from a cricket page. Two files each: `<name>-thumb.webp` (longest side 560px, quality 74) for the grid tile and `<name>.webp` (longest side 1200px, quality 80) for the lightbox. 8.4 MB for all 180, converted from well over 100 MB of source PNG that is deliberately NOT in this repo (the originals live in the site owner's own OneDrive and on his Instagram). **Why `public/` and not `src/assets/`,** which is where the spec files cover art: these are referenced by a filename stored in a data file, not by a static `import`, so there is nothing for the bundler to resolve at build time. `DesignGallery.jsx` composes the URL as `${import.meta.env.BASE_URL}design/<name>.webp`, the same pattern `portrait.jpg` above already uses, which is what makes it survive the `/PortfolioWebsite/` subpath. Adding a piece is two files here plus an entry in `src/data/design.js`; no component changes. Re-encode with longest side 1200px or smaller to stay inside the spec §7 image ceiling. |
| `404.html` | ✅ | New — GitHub Pages deploy support. Pages serves this repo as a project site at `/PortfolioWebsite/` with no server-side rewrites, so a direct/refreshed load of any client-routed path (`/chapters`, `/plain`, etc.) would 404 for real. This is the standard rafgraph/spa-github-pages redirect trick (`pathSegmentsToKeep = 1`): it re-encodes the requested path into a query string and redirects to the site root, where a matching inline script in `index.html`'s `<head>` decodes it and restores the real URL via `history.replaceState` before React Router mounts. Only fires on a real 404 — normal in-app navigation via `<Link>` never touches it. |

## Resolved cleanup item

`src/App.jsx` used to reference an SVG sprite via `<use href="/icons.svg#...">`
for several icons (documentation, social, github, discord, x, bluesky) —
default-`create-vite`-template scaffolding, not part of the spec. `App.jsx`
has since been rewritten as the router root (root `CLAUDE.md` §5 Phase 4)
and that markup, including the sprite references, was deleted, not
recreated. `icons.svg` still does not exist in this folder and nothing in
the app references it anymore.

## What actually belongs here going forward

Per the spec, nothing else is required in `public/` — cover images live
in `src/assets/covers/` (imported/bundled, not static-served) and fonts
in `src/assets/fonts/` (also bundled). No PDF resume file exists here
yet; `src/screens/PlainResume.jsx`'s "Download PDF" control currently
calls `window.print()` instead of linking a static file (browsers' print
dialogs offer "Save as PDF"). If a real PDF ends up being a static file
rather than a rendered `/plain` export, it would live here — that's still
an open question in spec §10, not yet decided.

## Asset licences for the game floor (Step 5, 20 Dec)

No third-party sprites or tiles are used. Every sprite, tile and the dialogue box on `/floor` is drawn in code in `src/game/scenes/overworld.js`, from the site's own palette tokens. If a CC0 pack is ever added, list it here with its source URL and licence.

## Round 2 (20 Dec): `sprites/kenney/`, CC0 pixel art

Real pixel sprites for the game surface, replacing code-drawn art on the owner's instruction. All four packs are by Kenney (kenney.nl) and are **CC0 1.0 (public domain)**; each pack's own `License.txt` was read and says so. kenney.nl itself refuses non-browser downloads, so the identical zips were taken from Kenney's official OpenGameArt mirrors. About 516 KB in total, served as static files (not in the JS bundle), loaded only on game routes.
- `dungeon.png`: Tiny Dungeon (packed, 16px tiles, 12x11): characters, floors, walls, doors.
- `indoor.png`: Roguelike Indoor (16px + 1px margin, step 17, 27x18): furniture.
- `town.png`: Tiny Town (packed).
- `onebit.png`: 1-Bit Pack (colored, transparent, packed, 48 columns): icons.
- `iso/cityTiles_sheet.png` + `.xml`, `iso/cityDetails_sheet.png` + `.xml`: Isometric City, used by RUN IT.
Frame names live in `src/game/sprites.js`; labelled contact sheets for picking frames are in `docs/sprite-grids/`. Credit is not legally required under CC0, but the packs are named here so the source stays on record.

## Round 3 (20 Dec)

- `fonts/kenpixel.ttf`, `fonts/kenpixel_high.ttf`: Kenney Fonts, CC0 (from the official OpenGameArt mirror). Re-saved with fontTools (OS/2 fsType 0) because Chrome's sanitizer refused the originals.
- `sprites/player.png`: original 48x64 four-direction player sheet, generated by `scripts/make-player-sprite.py`. Ours, no licence needed.

## `explorer/` (20 Dec): Episode Explorer key art, Pexels photos

Fifteen WebP files, three per episode (`<id>-bg.webp` 1200x675, `<id>-subject.webp` 1200x675 with alpha, `<id>-thumb.webp` 400x225), built by `scripts/make-explorer-art.py` from five Pexels photos downloaded with the owner's OK. Licence: the Pexels licence (free to use and modify, no attribution required; it is still recorded here). Sources, by Pexels photo id: education 33940741 (student at a desk lamp), teaching 40622186 (lecture hall with chalkboard), leadership 31746947 (silhouette on stage), competitions 4386001 (three people at a laptop), projects 5473299 (monitors and keyboard). The source JPEGs are not in the repo; re-download from `https://www.pexels.com/photo/<id>/` to rebuild.

## 22 Dec: `rooms/`

Five 256x144 lossless WebP pixel scenes for `/chapters`, about 22 KB in total. Rebuild with `python scripts/make-room-art.py`. Composed from the CC0 Kenney sheets in `sprites/kenney/`, the site's own `sprites/player.png`, and shapes drawn in the script. `explorer/` (the Pexels photo layers) is no longer used by any screen.

## `Abdullah-Aamir-Resume.pdf`

Generated from `/plain` by `npm run resume:pdf` (`scripts/make-resume-pdf.mjs`, needs the dev server, Chrome and Node 22+). Never edit by hand; rebuild after resume copy changes.

## 23 Dec

`Abdullah-Aamir-Resume-Short.pdf` (one page) joins the full PDF; `npm run resume:pdf` writes both. `explorer/` is deleted.

## 23 Dec: `title/`

Four 340x180 WebP layers (about 4 KB in all) for the opening screen, drawn by `scripts/make-title-art.py`. Original art, no licence needed.

## Link previews

`share-card.png` (1200x630) is drawn by `scripts/make-title-art.py`. `vite.config.js` writes the preview tags and a real HTML file for each shared route (home, `/plain`, `/chapters`, `/design`, every case file), because GitHub Pages answers 404 for a client-only route and link scrapers give up on a 404. Other routes still go through `404.html`. A new shareable route needs a line in `PAGES`.
