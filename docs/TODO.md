# Roadmap: from "portfolio with games" to "a game that is a portfolio"

Written 20 Dec 2026 after the site owner played every game and walked the
whole site. **Work top to bottom.** Each step builds on the one above it.
When you sit down to work, say "next step on the TODO" and Claude picks up
the first unchecked box.

**How the work gets done:** Claude plans each step, writes a brief, and
hands the coding to the cheaper agents (`delegate-to-agents` skill), then
reviews the diff and tests before ticking the box. Every step ends with
`npm run lint`, `npm run build` (JS must stay under 200 KB gzipped, so new
art and audio go in `public/`, not the bundle), `npm run verify:scenes` for
anything under `src/game/`, and the `CLAUDE.md` updates from root §1.

**The direction behind every step:** recruiters who want a CV go to PLAIN
RESUME. Everyone else came for fun. So outside `/plain`, write and design
for players, not for hiring managers. **The one rule that doesn't change:**
nothing may invent a fact. Copy can get more playful. The record can't.

---

## Owner feedback, 23 Dec 2026 (built 23 Dec, links below)

- [x] **FORTY-EIGHT HOURS:** "The level feels empty, else perfect!" Fill it.
- [x] **Competitions room art:** the trophy comes over the face. Fix in `scripts/make-room-art.py`.
- [x] **Episode pages:** "BLAND and BAD". Fun, interactive, Awwwards style, overkill; every page its own theme but clearly one family. (His screenshot: plain paper cards on striped bands.)
- [x] **Resume:** when a visitor presses Download, ask which form they want, short or full.
- [x] **Episode Menu:** the pixel rooms fix the vibe. "YES", "we are killing it". Leave its look alone.
- [x] **Floor:** he could not find the design board; make it obvious. Everything in the room interactive, including the rat.
- [ ] **Parwana:** he did write the system, but saying so is disrespectful to the team. Credit the others for some parts, without inventing who did what (their replies are still pending).
- [x] **PokaYoke case file:** "Let it be!"
- [x] **THE STACK:** a block resting on a sliver stays wide. It must be cut to the real overlap, "extremely thin".
- [x] **All games endless.** Where the CV ends, offer "CV complete: end my game or keep playing" at the side; it fades after a while, and no answer means keep playing.
- [x] **EVENT DAY:** progress while solving a problem is hard to see, above all on his own character.
- [x] **RUN IT:** idea good, UI confusing about where to jump. (His screenshot: 16 runs, still on level 1.)
- [x] **UI of the whole site:** improve it; the ideas and implementation are good.
- [x] **CityMind:** "Trust the COMMITS." Settle ownership from git history, fix copy, then build the case file.
- [x] **"What I'd change":** he trusts Claude to write it, from recorded facts only.
- [x] **CHIP:** public page may give the idea and what he works on. Nothing confidential.
- [x] **Delete the unused files:** yes. **Commit and push:** yes, after CityMind is settled.
- [ ] **Title screen (`/`):** he asked which screen was meant. It is the opening screen with the name and main menu, not the Episode Menu. Ask again.

---

## Waiting on the owner (review links and answers)

- [ ] **Built 23 Dec, please look:** the five episode pages (/chapters/education, teaching, leadership, competitions, projects), RUN IT, EVENT DAY and THE STACK (/play/projects, /play/leadership, /play/education), the floor's design board and mouse (/floor), CityMind and CHIP (/case/citymind, /case/chip), and the short resume (/plain, Download PDF).
- [ ] **Voice-ledger project:** its name is gone from every current file, but old commits in the public git history still contain it. Removing it there means rewriting history, which needs his explicit yes.

Links need the local dev server (Claude starts it). Say what you think of each
one; Claude ticks it here.

- [ ] **Episode Menu, "Five Rooms"**: http://localhost:5173/PortfolioWebsite/chapters . Do the pixel rooms fix the "images kill the vibe" problem? Do the cold-open lines read right?
- [ ] **New Game room**: http://localhost:5173/PortfolioWebsite/floor . Talk to the ghost, coffee, medals and research board. Is the dialogue box fixed, and is the room full enough?
- [ ] **Parwana case file (draft)**: http://localhost:5173/PortfolioWebsite/case/parwana . Check three claims: you wrote the whole system, you co-led the pitch, about three hours to build.
- [ ] **PokaYoke case file (draft)**: http://localhost:5173/PortfolioWebsite/case/pokayoke . Is every line true?
- [x] **CityMind ownership:** settled 23 Dec from git blame, as the owner asked. Abdullah: layout solver, road network, most of the risk model, simulation, AI-generated dashboard. Fatima: A* router, genetic algorithm. The two EPFL CVs in `profile/applications/` still say he wrote the router; he must decide what to do if they were sent.
- [ ] **FORTY-EIGHT HOURS, new pixel art**: http://localhost:5173/PortfolioWebsite/play/competitions . Does it match the other games now?
- [ ] **Episode pages**: http://localhost:5173/PortfolioWebsite/chapters/competitions (scroll to the end for the choice). Same page for `education`, `teaching`, `leadership`, `projects`.
- [ ] **Plain resume and PDF**: http://localhost:5173/PortfolioWebsite/plain . Press Download PDF. It is 7 pages, the full record. Is that right for recruiters, or do you want a short one too?
- [ ] **CHIP research case file**: may it go on a public page? It is funded research; check with Dr Arshad Islam if unsure.
- [ ] **Title screen art (step 7)**: the step says "photoreal", but you disliked the photos. Pixel art like the rooms instead?
- [ ] **Workers are nearly out**: `kilo auth login` would bring Kilo back. Copilot has hit its monthly limit.
- [ ] **"What I'd change"**: two or three sentences each for PokaYoke and Parwana. Hidden until you write it.
- [ ] **Are the games fun?** http://localhost:5173/PortfolioWebsite/play/education , `/play/teaching` , `/play/leadership` , `/play/competitions` , `/play/projects`
- [ ] **Delete the unused files?** (stock photos: `public/explorer/`, `LayeredArt.jsx`, `scripts/make-explorer-art.py`; old art and page: `EpisodeArt.jsx`, `CaseFile.jsx`. Nothing uses them.)
- [ ] **Push live?** Nothing since the 20 Dec round is committed.

---

## Step 0: Decisions only you can make (block the steps marked ⛔)

- [x] **0.1 Art source** — **DECIDED 20 Dec: (c), the mix.** ⛔ for steps 6 and 7. Claude can't paint, and this
      environment has no image generator. Options, best first:
      (a) Claude finds **free-licence photos** (Unsplash / Pexels / CC0),
      cuts each into depth layers (background, midground, subject) and grades
      them into the site's ink-and-red palette. That gives a photoreal 2.5D
      parallax look.
      (b) Claude writes prompts, you run them through an AI image tool
      (one evening, about 10 images), and Claude does the layering and grading.
      (c) Mix: (b) for the title screen and the five covers, (a) for
      everything else.
- [x] **0.2 The Undertale line** — **DECIDED 20 Dec: yes, and keep it as close to that genre as the line allows** (layout, pacing, box, blips, menus as near as possible; still no copied sprites, characters, font, music, sounds or SOUL heart). ⛔ for step 5. We can copy the *genre*:
      top-down pixel walking, a black dialogue box with a white border,
      letter-by-letter text with a voice blip per letter, and an arrow menu
      for choices. We can't copy Undertale's sprites, characters, font
      (incl. the "Determination" lookalike), music or sounds, or its red
      SOUL heart. We'll use an open-licence pixel font and our own
      synthesized blips. Confirm you're fine with "unmistakably that genre,
      but ours."
- [x] **0.3 Music downloads** — **DECIDED 20 Dec: blanket yes.** Claude finds and downloads open-licence lofi itself (Pixabay / Mixkit / FMA CC0, licence checked per track, credits recorded); no per-track approval round. ⛔ for step 4. Each download needs your yes.
      Claude brings a shortlist (title, source, licence, size) from
      Pixabay Music / Mixkit / Free Music Archive CC0, and you approve it
      in one go.

---

## Step 1: The game-feel toolkit (shared, so all five games get it at once)

> *Your words, cleaned up:* "Every game should feel physical: the screen
> shakes when something lands, there's a short freeze on a hit, every action
> makes a sound, and unlocking a door feels like a reward."

- [x] Add `shake(strength, ms)`, `hitstop(ms)` and `particles(...)` to
      `src/game/engine.js` / `draw.js` as additions only (the engine contract
      stays frozen). Every scene gets them through `ctx`, so no scene
      hand-rolls its own.
- [x] Add a game sound set to `src/lib/sound.js` (synthesized, no files):
      `land`, `perfect`, `miss`, `pickup`, `tick`, `fail`, `win`, `unlock`,
      plus a pitch that climbs with each perfect in a row.
- [x] Door unlock on `/floor`: the lock breaks off, the light spills out,
      a chord plays and the camera nudges.
- [x] All of it is off when reduced motion is on (shake and particles) or
      sound is off.
- **Done when:** a test scene shows shake, hitstop and particles each
  firing, and `verify:scenes` passes.
- ✅ **Done 20 Dec.** `npm run verify:feel` is the test; THE STACK is the demo scene.

## Step 2: The game shell (pre-game, record reveal, results). Fixes all five games

> *Your words, cleaned up:* "The pre-game screen is a bland box selling me a
> resume. It should feel like I'm entering a game. Records pop up badly as I
> play, and 'Read the full episode' is the worst button on the site."

- [x] **Pre-game screen rebuilt** (`src/screens/Play.jsx`): the game's own
      scene renders live behind it, blurred and darkened. On top, a
      **textured title card**: a material that suits the game (stamped paper,
      painted wood, chalkboard; each game picks one), a title in distressed
      display type, small hand-drawn control icons (key and finger), and a
      short "how to play" written in the game's voice, not the resume's.
      Then one big **PRESS SPACE / TAP TO START**. Move "what you will
      uncover" off this screen, because it spoils the reveals.
- [x] **Record reveals inside the game:** drop the side column where text
      fills in. When a beat unlocks, it arrives *as an object in the
      scene* (a stamped card, a note pinned up, a chalk line), holds for
      a moment, then flies into a **journal icon** in the corner with a
      counter (3/8). Open the journal any time to read what you have.
- [x] **Results screen:** a scorecard (score, best, a one-line rank in the
      game's voice, e.g. "Dean's List") plus the journal laid open, with all
      lines readable even after a lost run (§6 rule 2 still holds).
      **Retry** is the big button.
- [x] **Kill "Read the full episode".** Replace it with **"Open the case
      file →"**, which goes to that episode's page in the Explorer (step 6)
      and is styled as a folder tab, not a text link.
- ✅ **Done 20 Dec.** Shared shell, so all five games got it; playtested THE STACK in Chrome, 375px checked.
- **Done when:** all five games use the new shell, no copy is invented, and
  the layout works at 375px and 1280px with no page scroll during play.

## Step 3: Rebuild each game (in this order, easiest win first)

> *Your words, cleaned up:* "Every game looks dead: flat backgrounds and plain
> rectangles. Each one needs its own mini-theme, and they have to be fun
> enough that someone *comes back* to play again."

Shared rule: each game keeps the city/ink world but gets **its own colour
grade and setting**, a score and a **saved best score** (localStorage), and
a reason to retry.

- [x] **3.1 THE STACK.** Take the real Stack game as the model:
      a background gradient that shifts hue as the tower rises, the camera
      climbing, blocks with a lit top face and shaded sides (a fake 3D
      slab, not a flat rectangle), the cut-off overhang falling away and
      spinning, a ripple ring and a rising note on every perfect drop, and
      a combo that grows a block back on a perfect streak. The beat for
      each layer is **stamped onto the block's side face**.
- [x] **3.2 HANDS UP.** Proper keyboard play: number keys 1–N or arrows
      step through hands with a clear highlight, and Space answers. Add a
      readable classroom scene (rows of desks, a board), hands that wave
      harder as they wait, a patience bar over each one, a combo for
      answering in order, and a "rush" phase near the end. Beats arrive
      as notes written on the board.
- [x] **3.3 FORTY-EIGHT HOURS.** It's too easy and too boring. Add a
      difficulty curve over the 48 hours (gaps tighten, speed rises), things
      to pick up (coffee = brief slowdown, a "bug" = obstacle), a near-miss
      bonus, a distance score with a best score, and a **daily-seed run**
      so there's a reason to come back. It still ends on the first-place
      roof (root §0.1 rule 2).
- [x] **3.4 RUN IT.** The robot's movement looks weird and the puzzle
      isn't fun. Animate each instruction smoothly (eased steps, a squash
      on landing, a little dust), speed controls (1×/2×/step), satisfying
      execution sounds, and a "solved in N instructions — par is M" score,
      so you're improving a solution instead of just passing.
- [x] **3.5 EVENT DAY.** Same treatment as the rest: a lively venue
      backdrop, meters as physical objects (stalls, crowds), and juice
      on saves and collapses.
- 🚧 **Built 20 Dec, waiting on you.** All five rebuilt and checked by verify:scenes, lint and a short play in Chrome. The "fun" check is yours: play each one and tell me what feels off.
- **Done when (per game):** `verify:scenes` passes, it plays by keyboard
  and by touch, and you've played it and said it's fun. Only you can tick
  this one.

## Step 3b: Second playtest round (owner, 20 Dec): fixes in progress

The owner played round 1. In flight now, workers per item, reviewed here:
- [x] ESC goes back to the screen you came from; from a game it goes to the floor.
- [x] Settings gear + Now Playing badge stop covering screen content (floor header, the FORTY-EIGHT HOURS HUD).
- [x] Floor: real pixel sprites (Kenney CC0 packs) instead of code-drawn art, and a better bottom bar.
- [x] THE STACK: mouse-parallax background, background stays clean as the tower rises, endless mode after the record, 3 perfects in a row grow the block.
- [x] HANDS UP: keyboard no longer trivial (pick the hand AND the right course), pixel classroom.
- [x] EVENT DAY: complete redesign, "run the floor": walk to incidents, fix them, send volunteers.
- [x] RUN IT: 2.5D isometric city and Scratch-style drag-and-drop blocks.
- [x] PokaYoke case file rebuilt as a fun scroll-driven page (design agent).
- [x] **Done 22 Dec:** the Episode Menu, the episode pages and FORTY-EIGHT HOURS got the same pixel treatment. Owner to review.

## Step 4: Settings and music as a proper game menu  (⛔ 0.3)

> *Your words, cleaned up:* "Add more free music, and move Settings and Music
> into a pop-up menu like a real game has, with a track list I can pick
> from, instead of toggles squeezed into the main menu."

- [x] A **pause-style overlay** (ESC or a gear icon, reachable from every
      screen): tabs for **Audio** (master / music / effects sliders),
      **Music** (scrollable track list: click to play, current track marked,
      shuffle on/off), and **Display** (motion, typewriter).
- [x] Remove the inline OPTIONS panel from `MainMenu.jsx`. OPTIONS now
      opens the overlay.
- [x] Add about 10–15 more approved tracks to `src/assets/audio/`
      (auto-discovered, so no code change), with credits shown in the Music tab.
- ✅ **Done 20 Dec.** 26 tracks; checked in Chrome.
- **Done when:** the overlay works by keyboard, ESC closes it without
  navigating away, and the chosen track and volume persist across reloads.

## Step 5: The floor, rebuilt as a top-down pixel RPG  (⛔ 0.2)

> *Your words, cleaned up:* "The walker has visible animation hard cuts. Keep
> the idea of walking to each level, but rebuild the floor in the style of
> Undertale: walk up to the pinboard, press Enter, a dialogue box opens at
> the bottom with letter-by-letter text and voice blips, then a choice to
> open it."

- [x] Rebuild `src/game/scenes/overworld.js` as a **top-down pixel room**
      (low-res canvas scaled up with crisp pixels), using an original
      character sprite with a 4-direction walk cycle (no frame snapping)
      and objects for the 5 doors, the desk (→ `/plain`), the pinboard
      (→ `/design`) and the stairs (→ `/chapters`).
- [x] **The dialogue box:** a black box with a white border at the bottom,
      a pixel font, typed letter by letter with a blip per letter (each
      object gets its own voice pitch), Z/Enter to advance, X to skip,
      and a choice row (`▸ Open it   Leave it`). Every object talks: locked
      doors explain themselves, the desk offers the resume.
- [x] Sprites and tiles come from CC0 packs (e.g. Kenney, OpenGameArt
      CC0) or are drawn in code. Licences are listed in `public/CLAUDE.md`.
- ✅ **Done 20 Dec.** Played in Chrome; `npm run verify:floor` is the test. Everything is drawn in code, so there are no packs to license.
- **Done when:** every interactable has dialogue, the map works with
  arrows/WASD, tap-to-walk works on mobile, and the stairs and the
  ungated routes still exist (root §6 rule 1).

## Step 6: Episode Explorer: immersive, scrollable, with real copy  (⛔ 0.1)

> *Your words, cleaned up:* "The Explorer art is poor and static. I want
> photoreal art with a subject that stays still in the middle, a background
> that moves with the cursor, and proper shadows, so it feels immersive.
> On desktop the bottom slider should shrink to a small bar and expand when
> the cursor reaches it. The text under the headings is boring keyword
> lists. Make it read like Telltale, because people come here for fun, not
> for the CV."

- [x] **Layered art** per episode (built 20 Dec from Pexels photos; swap any photo by editing `scripts/make-explorer-art.py`) (from step 0.1): 3–4 depth layers that
      move against each other with the cursor (gyroscope on phones), a
      fixed subject with a contact shadow, and slow ambient motion (dust,
      flicker, rain) when the cursor is idle. Replaces `EpisodeArt.jsx`.
- [x] **Collapsing filmstrip** on desktop: a slim bar at rest that expands
      on hover or keyboard focus. Mobile stays as it is.
- [x] **Smoother and scrollable:** wheel / trackpad moves through episodes
      with momentum, and the transitions between episodes crossfade the art.
- [ ] 🚧 **Telltale-voice copy** (live in `episodes.js`, owner reviewing in place): each episode gets a cold-open line and a
      "Previously on…" style hook in place of the contents line, e.g.
      *"313 people started that semester. One finished on top."* Built
      only from facts already in `episodes.js`, and you approve every line
      before it ships.
- [x] **The episode page itself** (`/chapters/:id`), built 22 Dec: pixel-room
      header, Play button in the game's own material, and a "What do you do
      next?" choice at the end with a timer bar for show only.
- [x] **Chapter images look poor:** replaced 22 Dec by the pixel rooms.
- **Done when:** a single unique page height while hovering (the old
  layout-shift bug stays fixed), `--signal` used at most 3 times, and
  60fps parallax with no blur filters on the tiles.

## Step 7: Title art and covers  (⛔ 0.1)

- [ ] The title screen gets the same layered photoreal treatment as step 6
      (lit city, one window), plugged into the existing `TITLE_ART_URL` slot.
- [ ] Five covers in `src/assets/covers/`, WebP, ≤1200px, lazy-loaded.

## Step 8: Deep work, done as fun: "Case Files"

> *Your words, cleaned up:* "Show the depth of the work, not only summaries,
> but in a fun way. And improve the plain resume without losing its feel."

- [ ] **Case files:** on the floor, a filing cabinet (and in the Explorer, a
      "case file" tab per project) opens an interactive dossier for
      PokaYoke first, then CityMind and the CHIP research. It has a
      clickable architecture diagram (click a box to read what it does),
      a "who did what" stamp sheet (keeping the honest contribution
      split), the $81 trillion opener as a cold open, and "what I'd change."
      Source: `profile/` facts only, and you check the draft.
      🚧 **PokaYoke built 20 Dec, waiting on your read** (`/case/pokayoke`).
      You also need to supply "what I'd change", which I will not write for you.
      Parwana built 22 Dec. CityMind and CHIP wait on answers at the top of this file.
- [x] **Plain resume, light touch** (22 Dec): a "Case studies" section linking those
      pages, a real static PDF in `public/` alongside print, and tighter
      first-screen density. No change to its look.

## Next round (owner, 22 Dec 2026): built 22 Dec, owner to review

> *Your words, cleaned up:* the New Game area needs a Parwana page, a faster
> load, a fuller room, a dialogue box that doesn't touch its edges, and an
> Episode Menu that pops.

- [x] **Parwana case file.** Page built 22 Dec as a DRAFT for the owner to
      check, with its own cabinet on the floor. Make a page like PokaYoke (`/case/parwana`) and
      add it to the New Game area as well (a filing cabinet on `/floor`, next
      to the PokaYoke one). Source: `profile/` facts only, and the owner checks
      the draft, as with PokaYoke. Parwana took 2nd at HackSummer'26 (see
      `profile/competitions.md`); anything beyond that needs the owner's facts.
- [x] **Slow load into New Game.** Done 22 Dec. Clicking NEW GAME shows black boundaries
      first, then the textures pop in. Fix it: preload the floor's sprites and
      tiles before the route shows, or hold the transition until they are ready
      (a loading frame in the house style, not a blank black screen).
- [x] **Populate the New Game room.** Done 22 Dec. Add more life to `/floor`: props, a few
      more interactables with dialogue, and ambient detail. Every new object
      must talk, and no new object may claim a fact that is not in `profile/`.
- [x] **Dialogue box text touches the border.** Done 22 Dec. In the Undertale-style box on
      `/floor`, the title and the choice row ("Z / ENTER") run into the
      white frame (see the screenshot in the conversation of 22 Dec). Add
      proper inner padding and check at 375px and 1280px. Verify by
      screenshot, not by eye on a scaled canvas.
- [x] **Episode Menu: make it pop and improve.** Done 22 Dec as "Five Rooms"
      with pixel-art rooms instead of photos; the owner still has to see it.
      This is `/chapters`, the
      Episode Explorer. Owner and Claude work on it together, so bring
      options to the owner before big changes. Ties into Step 6 (layered art,
      Telltale-voice copy, the page strip).

- [ ] **Parwana credits (waiting on the team).** The owner has asked Omamah
      Masood, Huda Ali Murtaza and Kiran Vijay what each of them did. Until
      they answer, `/case/parwana` lists them only as teammates. When they do:
      record it in `profile/competitions.md` first, then `src/data/caseFiles.js`.

## Step 9: Second playtest

- [ ] Three new people play cold while you watch silently. Note where they
      stall, quit or smile. Any defect they find goes back on this list as
      a new step.
