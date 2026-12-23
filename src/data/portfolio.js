// Copy for the front page (`/`, screens/Portfolio.jsx). The complete record
// is profile.js + episodes.js; every line here must also be true there.
// `form` names a drawing in components/portfolio/forms.js.
export const portfolio = {
  intro:
    'I’m a computer science student in Islamabad. I build software that has to show its evidence, research whether disease follows the weather, and teach courses I’ve already taken.',
  actions: { resume: 'Download résumé', email: 'Email me' },

  chapters: [
    {
      form: 'crowd',
      title: 'First of 313.',
      text: 'That red one is me. Ranked first in a class of 313 at FAST-NUCES, with a 3.96 CGPA and four medals: two gold, two silver.',
      drawing: '313 squares in rows, the first one red.',
    },
    {
      form: 'gate',
      title: 'PokaYoke',
      kicker: 'First place, national final',
      text: 'A spell-check for data. It stops bad records before they reach a database, and every finding has to cite its evidence. I led the problem framing, the stack, the evaluation design and the pitch, in a team of three.',
      to: '/case/pokayoke',
      link: 'Read the case study',
      drawing: 'Rows of squares pass through a gap in a wall. The red one is held back.',
    },
    {
      form: 'register',
      title: 'Parwana',
      kicker: 'Second place, HackSummer’26',
      text: 'Paste in an overseas job offer and it checks the agency against the government’s register of 5,251 licensed ones, then shows dated evidence. Built in about three hours, in a team of four.',
      to: '/case/parwana',
      link: 'Read the case study',
      drawing: 'A dense register of squares with one red entry singled out.',
    },
    {
      form: 'city',
      title: 'CityMind',
      kicker: 'University project, 2026',
      text: 'Five AI algorithms share one live city map, so a flooded road changes everyone’s plans at once. I wrote the layout solver, the road network, much of the risk model and the simulation. Team of three.',
      to: '/case/citymind',
      link: 'Read the case study',
      drawing: 'City blocks from above. The red square drives the streets between them.',
    },
    {
      form: 'jump',
      title: 'Mario, in Assembly',
      kicker: 'x86, 2025',
      text: 'Super Mario’s mechanics rebuilt in x86 Assembly, with pixel-perfect collisions and the stack managed by hand. Sixty-two commits.',
      href: 'https://github.com/itsabdullahaamir/MarioInAssemblyAndIrvine',
      link: 'See the code',
      drawing: 'Ground, steps and a pipe made of squares. The red one jumps along them.',
    },
  ],

  work: {
    title: 'What I do now',
    rows: [
      { role: 'Research Assistant', org: 'Parallel Computing Networks Lab, FAST-NUCES', when: '2026 to present', text: 'An HEC-funded project on whether disease in Pakistan follows weather and natural disasters. Most of the work is finding and cleaning national data that is barely documented.' },
      { role: 'Teaching Assistant', org: 'Computer Science, FAST-NUCES', when: '2025 to present', text: 'Five courses so far. Tutorials on recursion, graph traversals and memory management for more than a hundred students.' },
      { role: 'President', org: 'FAST Outreach & Engagement Society', when: '2025 to present', text: 'Joined on the social media team and took over eight months later. I ran council hiring and run the semester’s events.' },
      { role: 'CS Event Head', org: 'NaSCon', when: '2026 to present', text: 'Headed Speed Programming: 99 teams, 270 participants, sixteen volunteers, and one network failure on the day.' },
      { role: 'Director of Human Resources', org: 'Isaar', when: '2026 to present', text: 'Promoted from Deputy Director. I handle HR across all Islamabad chapters.' },
    ],
    more: { label: 'Everything else is in the full record', to: '/plain' },
  },

  results: {
    title: 'Six hackathons, one year',
    rows: [
      ['1st', 'National AI Hackathon, national final'],
      ['2nd', 'National AI Hackathon, Islamabad round'],
      ['2nd', 'HackSummer’26'],
      ['Top 4', 'Barani Hackathon'],
      ['4th', 'n8n Hackathon by S&P Global'],
      ['5th', 'CUST Hackathon'],
    ],
  },

  design: {
    title: 'I also design',
    text: 'Cards and certificates for TEDxFASTIslamabad, and editorial graphics for a cricket page.',
    link: 'See the design work',
    to: '/design',
    pieces: [
      { name: 'eia-hero-fire', alt: 'Cricket player graphic with repeated type on a dark ground', w: 960, h: 1200 },
      { name: 'eia-xi-1', alt: 'Best playing XI graphic on a purple ground', w: 1080, h: 1080 },
      { name: 'ec-title-council', alt: 'TEDx title card on a red ground', w: 960, h: 1200 },
      { name: 'eia-asiacup-1', alt: 'Asia Cup series cover', w: 1080, h: 1080 },
      { name: 'eia-hero-babar', alt: 'Player graphic with a numeral used as a window', w: 997, h: 1200 },
      { name: 'eia-team-wi', alt: 'Nation XI graphic on a coral ground', w: 1080, h: 1080 },
    ],
  },

  skills: {
    title: 'Tools I reach for',
    text: 'Python, C++, SQL, Neo4j, x86 Assembly, scikit-learn, FastAPI, Flask, Flutter, Git and Linux',
  },

  closing: {
    title: 'Say hello',
    game: 'This site has another side.',
    gameText: 'The same résumé as a pixel-art game you can walk around in.',
    gameAction: 'Make it fun',
  },
};
