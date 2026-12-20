# Steps 6 and 7: what I need from you

Two things. Do them in any order; nothing else on the TODO blocks on them
except Steps 6 and 7.

---

## Part A. Approve the episode copy (Step 6)

Each episode on the Explorer gets a **cold open** (one line, the first
thing you read) and a **hook** (replaces the dry contents line). Every
line uses only facts already on the site. Mark each line OK, cut it, or
rewrite it. Nothing ships until you do.

### 1. EDUCATION
- **Cold open:** 313 people started that semester. One finished on top.
- **Hook:** Four more top-of-semester finishes followed: two golds, two
  silvers, and a perfect 4.00.

### 2. TEACHING & RESEARCH
- **Cold open:** The tutorial room is full again. This time, he's the one at the board.
- **Hook:** Five courses as a TA, revision notes for students who can't pay
  for tutoring, and an HEC-funded lab where the hard part is finding the data.

### 3. LEADERSHIP & COMMUNITY
- **Cold open:** Eight months after joining the social media team, he was running the society.
- **Hook:** A president's term, 99 teams at NaSCon through a network failure,
  and two years keeping a Discord community civil.

### 4. COMPETITIONS
- **Cold open:** Six hackathons in one year. Three ended just off the podium. One ended with the national title.
- **Hook:** Second of a hundred teams for a seat in the national final, then
  first place there, on a problem S&P Global set.

### 5. PROJECTS
- **Cold open:** No STL. No templates. Just a city, and every structure written by hand.
- **Hook:** Two cities built from scratch, and Super Mario rebuilt in x86
  assembly, collision detection and all.

Things I deliberately did not write: anything about the TaxNet/EduGap/PokaYoke
builds that implies you coded them yourself (the record says architecture,
planning and the pitch), and no medal or rank that isn't already on the site.

---

## Part B. Generate 6 images (Steps 6 and 7)

Your art choice was **(c)**: AI images for the title screen and the five
covers; I source free-licence photos for everything else.

**How to run them:** any good image model (Midjourney, ChatGPT/DALL-E,
Gemini, Ideogram, Firefly). For each image make **two files**:
1. **The full scene** (16:9, at least 1920x1080).
2. **The subject alone on a flat pure-white background**, same angle and
   lighting, so I can cut it out and give it its own parallax layer.

Save them as `title.png`, `title-subject.png`, `ep1.png`, `ep1-subject.png`,
and so on, into `src/assets/title-art/` (title) and `src/assets/covers/`
(episodes). I convert to WebP and build the layers.

**Shared style line** (paste at the end of every prompt):

> cinematic night scene, photoreal, Telltale-style moody grade, deep
> charcoal and slate blue shadows, a single warm amber light source, film
> grain, shallow depth of field, no text, no logos, no recognisable real
> person, 16:9

### title: the lit window
> A dense city skyline at night seen from across the street, hundreds of
> dark apartment windows, exactly one window lit warm amber near the centre
> with a silhouette seated at a desk inside, faint haze between the
> buildings, wet rooftops. *Subject file:* only the lit window and its
> frame, on white.

### ep1: EDUCATION
> A university exam hall at night, rows of empty wooden desks fading into
> darkness, one desk under a single hanging lamp with a stack of answer
> sheets and a pen, chalk dust in the light beam. *Subject:* the lit desk
> with the papers, on white.

### ep2: TEACHING & RESEARCH
> A tiered lecture hall seen from the front, empty seats in shadow, a
> chalkboard covered in diagrams, a lone figure from behind at the board
> holding chalk, side light from a doorway. *Subject:* the figure at the
> board, on white.

### ep3: LEADERSHIP & COMMUNITY
> An event hall just before doors open, a stage with a lit banner frame,
> string lights, rows of chairs, one organiser from behind holding a
> clipboard at the foot of the stage. *Subject:* the organiser, on white.

### ep4: COMPETITIONS
> A hackathon floor at 4am, long tables of laptops glowing, cables,
> energy drink cans, a countdown clock on the far wall, one team of three
> silhouettes huddled over one screen. *Subject:* the huddled team, on white.

### ep5: PROJECTS
> A small desk by a window at night, an old CRT-style monitor showing
> green pixel art of a platform game, scattered notebooks with hand-drawn
> graphs of nodes and edges, a city map pinned to the wall. *Subject:* the
> monitor and desk, on white.

If a model insists on adding text or a face you don't like, regenerate;
those can't be fixed in the layering.
