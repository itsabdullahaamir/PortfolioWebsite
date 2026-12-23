# Abdullah Aamir: a portfolio with a game inside

**[Open the site](https://itsabdullahaamir.github.io/PortfolioWebsite/)** · [The game](https://itsabdullahaamir.github.io/PortfolioWebsite/game) · [LinkedIn](https://linkedin.com/in/itsabdullahaamir)

![A pixel city at dusk with Abdullah Aamir at a desk in the one big lit window](public/share-card.png)

The front page is a plain portfolio with one red pixel in it. Press **Fun** in the corner and that pixel takes over the screen: the same resume becomes a story game. Walk around a pixel-art room, open five doors, and play a small game behind each one. The resume fills in as you play. If you only have a minute, `/plain` has all of it on one page, with a PDF to download.

## What's inside

| Route | What it is |
|---|---|
| `/` | The plain portfolio |
| `/game` | The game's title screen |
| `/floor` | The room: five doors, filing cabinets, a design board and a ghost |
| `/play/:id` | Five games: THE STACK, HANDS UP, EVENT DAY, FORTY-EIGHT HOURS, RUN IT |
| `/chapters` | The same five episodes to read, never locked |
| `/case/:id` | Case files for PokaYoke, Parwana and CityMind, with everyone on the team named |
| `/design` | Graphic design work |
| `/plain` | The full record, searchable, with a PDF |

## How it's built

- React 19, Vite, Tailwind CSS 4, React Router and Framer Motion
- A small canvas engine in `src/game/`, written for this site
- Sound effects made in the browser with the Web Audio API
- Resume content kept in `src/data/`, separate from the screens
- Keyboard and touch controls, and support for reduced motion
- Deployed to GitHub Pages on every push to `main`

I built it with AI coding agents: I set the direction, played each version and sent back what wasn't right.

## Run it

```bash
npm install
npm run dev
```

Checks: `npm run lint`, `npm run verify:scenes`, `npm run verify:floor`, `npm run verify:feel`, `npm run verify:forms`, `npm run verify:shift`.

## Credits

- Pixel sprites and fonts: [Kenney](https://kenney.nl) (CC0)
- Fonts: Alfa Slab One and Inter
- Music: each artist is named in the site's music list
- Player, room and title art: drawn by the scripts in `scripts/`
