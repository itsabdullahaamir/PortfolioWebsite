/**
 * Single source of truth for all resume content — spec section 7.
 * Every component reads from this file. No component may hardcode copy.
 *
 * Structure note: episodes are organized by CATEGORY (education,
 * teaching/research, leadership & volunteering, hackathons, projects),
 * not chronology. An earlier version told the story in narrative order
 * (an "origin story" episode mixing school notes, a first competition,
 * and university rank; a "roles" episode mixing a paid TA job with
 * unpaid campus leadership) — a recruiter skimming for "what did they do
 * professionally vs. for fun" had to read every panel to sort it out.
 * Each episode below is now a single answer to one category question.
 *
 * Scope note: the five episodes are a *curated* surface, not the whole
 * resume. Anything real that did not earn a panel (extra projects,
 * volunteering, certifications, transcript detail, awards) lives in
 * `./profile.js` and is rendered by the `/plain` route, so the recruiter
 * escape hatch stays complete even though the game surface is selective.
 *
 * Naming note: episode `title` is a PLAIN CATEGORY LABEL, not a
 * flavor line. An earlier pass gave every episode a Telltale-style
 * name ("THE RECORD BOOK", "48 HOURS, NO SLEEP", "THINGS THAT SHIPPED")
 * with the factual description demoted to `subtitle`. That inverted the
 * priority the 90-second rule needs: the chapter-select screen showed
 * five flavor titles, three of which truncated, and nothing on it told a
 * recruiter that episode 2 is teaching and research — the most
 * employable thing here. The game framing now lives entirely in the
 * chrome ("SEASON 1", "EPISODE 2", the window art) and in the panel
 * copy, which frees the label to be flat and factual. `subtitle` is now
 * a contents line: literally what is inside, no voice.
 *
 * ZNotes ("NOTES FOR STRANGERS") sits in episode 2, not episode 3, for
 * the same reason. It is peer teaching, and under a leadership heading
 * nobody looking for teaching experience would ever find it.
 *
 * `scene` names which key-art composition
 * src/components/EpisodeArt.jsx draws for this episode. It is content,
 * not styling: the drawing is a rendering of what the episode contains,
 * so the choice belongs next to the copy it illustrates rather than in a
 * lookup table in the screen.
 *
 * Panel shape (spec section 6):
 *   header    → 2-5 words, uppercase, display face
 *   timestamp → "2024 — Present" style
 *   body      → 30-60 words of plain prose
 *   tags      → 2-5 short tags
 *   link      → optional absolute URL string, or null
 */

/**
 * How the `/plain` route treats this episode's panels. The game surface
 * and the plain document are deliberately not the same shape: `/plain`
 * builds a real resume out of `./profile.js`, so episodes whose material
 * is already covered there (education, roles, volunteering) would only
 * duplicate it. Values:
 *   'covered'      → do not render on /plain; profile.js already carries it
 *   'projects'     → render its panels under the Projects heading
 *   'competitions' → render its panels under the Competitions & hackathons
 *                    heading
 * This lives in the data, not in PlainResume.jsx, so the editorial call
 * about what is redundant stays next to the content it describes.
 *
 * `competitions` is new (the Dossier rebuild of `/plain`). Before this
 * batch the `competitions` episode was tagged `plainRole: 'projects'`,
 * which meant its five hackathon panels rendered mixed in with the three
 * real project panels under one flat "Projects" heading on /plain — a
 * real bug, not a stylistic choice; a recruiter scanning for shipped
 * projects had to sort hackathon sprints out of the same list by eye.
 * The two now split into their own sections, in the order this array is
 * in (Projects first, Competitions second — recruiter-priority order per
 * the Dossier rebuild brief), and PlainResume.jsx reads `heading` from
 * here rather than hardcoding the string a second time.
 */
export const PLAIN_SECTIONS = [
  { role: 'projects', heading: 'Projects' },
  { role: 'competitions', heading: 'Competitions & hackathons' },
];

export const episodes = [
  {
    id: 'education',
    number: 1,
    title: 'EDUCATION',
    subtitle: 'FAST-NUCES, A Levels, O Levels',
    coldOpen: 'Ranked first of 313 in the first semester at FAST.',
    hook: 'CGPA 3.96 so far, with two gold and two silver medals.',
    cover: '/covers/ep1.webp',
    scene: 'lecture',
    plainRole: 'covered',
    panels: [
      {
        header: 'RANK ONE OF 313',
        exhibit: {
          kind: 'crowd', count: 313, mark: 1,
          prompt: 'One of these 313 squares is me. Sort them.',
          on: 'Sort by rank', off: 'Shuffle', result: 'Rank 1 of 313',
        },
        timestamp: '2024 to present',
        body: 'Started BS Computer Science at FAST-NUCES and finished the first semester at the top of a 313-person cohort. Four top-of-semester finishes followed: two gold medals, two silvers, and a perfect 4.00 in Fall 2025. Cumulative CGPA sits at 3.96 across 73 credit hours, now in the fifth semester.',
        tags: ['FAST-NUCES', 'CGPA 3.96', 'Rank 1 of 313'],
        link: null,
      },
      {
        header: 'BEFORE THE DEGREE',
        exhibit: {
          kind: 'flip',
          prompt: 'Four cards from school. Turn them over.',
          hint: 'Turn over',
          cards: [
            { front: 'O Levels', back: '7 A*, 2 A' },
            { front: 'A Levels', back: '1 A*, 2 A' },
            { front: 'PakCrypt', back: 'Finalist' },
            { front: 'Badlao', back: 'Clothes for families hit by flood and cold' },
          ],
        },
        timestamp: '2017 to 2024',
        body: 'O Levels: 7 A*, 2 A, plus third place in an interschool English poetry competition. A Levels: 1 A*, 2 A, plus a finalist run at PakCrypt. In the same years, co-founded "Badlao," a welfare drive collecting clothes for flood- and cold-affected families.',
        tags: ['A Levels', 'O Levels', 'The Science School'],
        link: null,
      },
    ],
    choicePrompt: 'So how did the grades happen?',
    choices: [
      { label: "What's the university record?", target: 'panel-0' },
      { label: 'And before that?', target: 'panel-1' },
      { label: 'Skip ahead.', target: 'next', silent: true },
    ],
  },
  {
    id: 'teaching',
    number: 2,
    title: 'TEACHING & RESEARCH',
    subtitle: 'Five courses as TA, an HEC-funded lab, two research threads',
    coldOpen: 'Teaching assistant for five courses and over a hundred students.',
    hook: 'Research assistant on CHIP, an HEC-funded study of disease and weather in Pakistan.',
    cover: '/covers/ep2.webp',
    scene: 'study',
    plainRole: 'covered',
    panels: [
      {
        header: 'THE TUTORIAL ROOM',
        exhibit: {
          kind: 'graph', numbered: true,
          prompt: 'A tutorial favourite: breadth-first search. Pick any node to start from.',
          result: 'All {n} visited, nearest first.',
          nodes: [
            { label: 'A', x: 50, y: 10 }, { label: 'B', x: 24, y: 32 }, { label: 'C', x: 76, y: 32 }, { label: 'D', x: 10, y: 60 },
            { label: 'E', x: 40, y: 58 }, { label: 'F', x: 66, y: 62 }, { label: 'G', x: 90, y: 60 }, { label: 'H', x: 52, y: 84 },
          ],
          edges: [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6], [4, 7], [5, 7]],
        },
        timestamp: '2025 to present',
        body: 'Teaching assistant across Programming Fundamentals, Discrete Structures, Object Oriented Programming, and now Linear Algebra, Operating Systems, and a second round of Programming Fundamentals. Ran tutorials on recursion, graph traversals, and memory management for more than a hundred students. Wrote and graded the assessments, and held office hours through every exam week.',
        tags: ['Teaching', 'FAST-NUCES', '100+ Students'],
        link: null,
      },
      {
        header: 'NOTES FOR STRANGERS',
        exhibit: {
          kind: 'flip',
          prompt: 'Four sample questions from those two subjects. Answer, then check.',
          hint: 'Show the answer',
          cards: [
            { front: 'Binary 1010 in denary?', back: '10' },
            { front: 'What does an AND gate need to output 1?', back: 'Both inputs at 1' },
            { front: 'Centripetal acceleration?', back: 'v squared over r' },
            { front: 'What is lost when RAM loses power?', back: 'Everything in it' },
          ],
        },
        timestamp: '2023 to 2024',
        body: 'Wrote curriculum-aligned revision notes for IGCSE Computer Science, then A2 Physics, for ZNotes, a free study platform used by students who cannot pay for tutoring. Also recorded topic explainers and past-paper walkthroughs for the same audience.',
        tags: ['ZNotes', 'Teaching', 'Peer Education'],
        link: null,
      },
      {
        header: 'DISEASE AND WEATHER',
        exhibit: {
          kind: 'clean',
          prompt: 'Every question mark is a missing record. Sweep over the gaps to fill them.',
          button: 'Fill them all', unit: 'known (made-up data)',
        },
        timestamp: '2026 to present',
        body: 'Research assistant on CHIP, an HEC-funded project at the Parallel Computing Networks lab, asking whether disease incidence in Pakistan tracks weather and natural-disaster patterns. The hard part is not the model. It is that the national health and climate data is barely documented, so most of the work is sourcing it, cleaning it, and building a structure to predict on.',
        tags: ['Knowledge Graphs', 'HEC-Funded', 'Research'],
        link: null,
      },
      {
        header: 'WHY KNEE SURGERIES FAIL',
        exhibit: {
          kind: 'lens',
          prompt: 'Move the lens over the knee to look inside.',
          label: 'A drawing of a leg. Move the lens with the pointer or arrow keys to see the bones.',
        },
        timestamp: '2026 to present',
        body: 'A second research thread, just started, with a faculty advisor: using medical image analysis and feature-extraction techniques to work out why knee surgeries fail. It is too early to claim a result, or even a settled role. It is listed here because the work has genuinely started, not because it has finished.',
        tags: ['Image Processing', 'Research', 'Early Stage'],
        link: null,
      },
    ],
    choicePrompt: 'You teach and you research. Which comes first?',
    choices: [
      { label: 'Tell me about the teaching.', target: 'panel-0' },
      { label: 'What are you researching?', target: 'panel-2' },
      { label: 'Skip ahead.', target: 'next', silent: true },
    ],
  },
  {
    id: 'leadership',
    number: 3,
    title: 'LEADERSHIP & COMMUNITY',
    subtitle: 'Society president, NaSCon, TEDx, moderation, volunteering',
    coldOpen: 'President of FOES for 2026-27, eight months after joining its social media team.',
    hook: 'Event Head for Speed Programming at NaSCon: 99 teams and 270 participants.',
    cover: '/covers/ep3.webp',
    scene: 'hall',
    plainRole: 'covered',
    panels: [
      {
        header: 'RUNNING THE SOCIETY',
        exhibit: {
          kind: 'climb', steps: 8, unit: 'Month',
          prompt: 'Drag to climb. It took eight months.',
          start: 'Joined the social media team', end: 'President, 2026-27',
        },
        timestamp: '2025 to present',
        body: "Joined the FAST Outreach & Engagement Society on the social media team, and eight months later was leading it as President for the 2026-27 tenure. Ran Executive Council hiring, and now runs the semester's event calendar jointly with FAST Computing Society: a freshman orientation, a guest-speaker session, and whatever comes after.",
        tags: ['President', 'Leadership', 'FOES'],
        link: null,
      },
      {
        header: 'EVENT HEAD, NASCON',
        exhibit: {
          kind: 'crowd', count: 270, mark: 0,
          prompt: 'This is what 270 participants look like. Get them seated.',
          on: 'Seat everyone', off: 'Let them wander', result: '270 people, 99 teams',
        },
        // The event ran on 18 October 2026, so this panel is no longer
        // written in the future tense. The scale figures come from the
        // organiser's own post-event report, not from an estimate.
        //
        // C++ FaceOff and Speed Programming are ONE role, not two events
        // delivered. He was appointed Head of C++ FaceOff in February and
        // was MOVED to Speed Programming, the larger event, in July when
        // NaSCon was delayed. An earlier pass removed FaceOff entirely as
        // unverified, and the pass that restored it then over-corrected
        // into "Ran C++ FaceOff for the same event earlier that year",
        // which claims a second delivered event that never happened.
        // Do not reintroduce any wording that implies he ran both.
        timestamp: '2026',
        body: "CS Event Head for Speed Programming at NaSCon, Pakistan's largest student-run computing competition: 99 teams, 270 participants, and a 150,000 rupee prize pool, run with a volunteer panel through a network failure on the day. Moved there from the smaller C++ FaceOff when NaSCon was delayed. Alongside it, media and marketing for TEDxFASTIslamabad, and HR Director for Isaar.",
        tags: ['NaSCon', 'Event Management', 'TEDx', 'HR'],
        link: null,
      },
      {
        header: 'MODERATING STRANGERS',
        exhibit: {
          kind: 'moderate',
          prompt: 'Your turn to moderate. These messages are made up.',
          keep: 'Keep', remove: 'Remove', agree: 'Same call here', differ: 'I would argue',
          done: 'Queue clear. For now.', again: 'Start again',
          messages: [
            { text: 'Predictions for tonight? I say it goes to the last over.', call: 'keep' },
            { text: 'FREE TICKETS!!! just send me your password', call: 'remove' },
            { text: 'I disagree with every word of that, but fair point.', call: 'keep' },
            { text: 'Everyone who supports the other team is an idiot.', call: 'remove' },
          ],
        },
        timestamp: '2024 to present',
        body: 'Two years administering the ProSports Discord community, remotely: enforcing guidelines, mediating disputes, running fan events like the PSL Predictor Challenge, and relaying user feedback into UX suggestions. Also spent a summer there as content coordination intern.',
        tags: ['Community', 'Moderation', 'ProSports'],
        link: null,
      },
      {
        header: 'OFF CAMPUS',
        exhibit: {
          kind: 'flip',
          prompt: 'Four places outside the classroom.',
          hint: 'What happened there?',
          cards: [
            { front: 'Sundas Foundation', back: 'Patient visits and blood drives' },
            { front: 'Mehra Abadi', back: 'A water-conservation campaign' },
            { front: 'Code for Pakistan', back: 'Event crew at a hackathon' },
            { front: 'A webinar', back: 'Helping students apply to university' },
          ],
        },
        timestamp: '2019 to 2026',
        body: 'Weeks of thalassemia volunteering with the Sundas Foundation (patient visits, blood drives), then interviews with its director about eliminating the disease in Pakistan. Before that, a water-conservation campaign in Mehra Abadi. Since then, event crew at a Code for Pakistan hackathon and a webinar helping students apply to university.',
        tags: ['Volunteering', 'Sundas Foundation', 'Community'],
        link: null,
      },
    ],
    choicePrompt: 'They say you run the room. Which room?',
    choices: [
      { label: 'What do you actually run?', target: 'panel-0' },
      { label: 'What about outside the society?', target: 'panel-2' },
      { label: 'Skip ahead.', target: 'next', silent: true },
    ],
  },
  {
    id: 'competitions',
    number: 4,
    title: 'COMPETITIONS',
    subtitle: 'Six hackathons, a national win, and two second places',
    coldOpen: "Won the national final of atomcamp's National AI Hackathon.",
    hook: "Six hackathons in one year, with two second places along the way.",
    cover: '/covers/ep4.webp',
    scene: 'nightshift',
    plainRole: 'competitions',
    panels: [
      {
        header: 'FIRST NATIONAL ROUND',
        exhibit: {
          kind: 'cipher', key: 7, text: 'WE REACHED THE FINAL',
          prompt: 'A Caesar cipher. Turn the dial until it reads as English.',
          label: 'Turn the dial', solved: 'Solved. Shift of 7.',
        },
        timestamp: '2023',
        body: 'Entered PakCrypt, a three-round national cybersecurity competition run by NCCS at Air University. Cleared registration, screening, and a cryptography problem-solving round to reach the on-campus Amateur Track final. First time competing against people from outside school, and the first sign this was worth taking seriously.',
        tags: ['Cryptography', 'Cybersecurity', 'PakCrypt'],
        link: null,
      },
      {
        header: 'OUTSIDE THE PODIUM',
        exhibit: {
          kind: 'flip',
          prompt: 'Three weekends, no medals. Turn over the results.',
          hint: 'See the result',
          cards: [
            { front: 'n8n, by S&P Global', back: 'Fourth' },
            { front: 'CUST', back: 'Fifth' },
            { front: 'Barani', back: 'Top four' },
          ],
        },
        timestamp: '2026',
        body: 'Three hackathon weekends in a row ended just outside the podium: fourth at the n8n hackathon S&P Global ran at FAST-NUCES, fifth at CUST, and top four at Barani. Six hackathons went on the board in one year. These were the three that did not finish in the top two.',
        tags: ['Hackathons', 'S&P Global', 'CUST', 'Barani'],
        link: null,
      },
      {
        header: 'PARWANA, SECOND PLACE',
        exhibit: {
          kind: 'crowd', count: 5251, mark: 2618,
          prompt: 'Each dot is a licensed agency. A message names one of them.',
          on: 'Check the register', off: 'Scatter', result: 'Found, 1 of 5,251',
        },
        timestamp: '2026',
        body: "Built in three hours at HackSummer'26 and took second place. It checks a Pakistani overseas-job message against the government's own BEOE register of 5,251 licensed agencies and returns a verdict with a dated evidence chain. No model call sits on the path from message to verdict; six classical extraction stages and a state machine do the work.",
        tags: ['Python', 'Flask', 'Entity Resolution', 'NLP'],
        link: 'https://github.com/itsabdullahaamir/parwana',
      },
      {
        header: 'EDUGAP, SECOND OF A HUNDRED',
        exhibit: {
          kind: 'graph',
          prompt: 'Pick the syllabus and see which skills it reaches. The skills are examples.',
          result: 'Whatever is still dark is the gap.',
          nodes: [
            { label: 'Syllabus', x: 18, y: 45 }, { label: 'SQL', x: 45, y: 14 }, { label: 'Java', x: 48, y: 42 }, { label: 'Statistics', x: 44, y: 70 },
            { label: 'Job ads', x: 82, y: 45 }, { label: 'Docker', x: 74, y: 16 }, { label: 'React', x: 80, y: 74 },
          ],
          edges: [[0, 1], [0, 2], [0, 3], [4, 5], [4, 6]],
        },
        timestamp: '2026',
        body: "Second place out of a hundred teams at the Islamabad regional round of atomcamp's National AI Hackathon, which bought a seat in the national final. EduGap reads a curriculum, scrapes Rozee.pk for live job postings, and reports where the two have drifted apart. Contributed the architecture and planning and led the pitch; the engineering belonged to two teammates.",
        tags: ['RAG', 'Agents', 'Architecture', 'Pitch'],
        link: 'https://github.com/rayyan-41/EduGap_Curriculum-Job-Listings-Gap-Identifier',
      },
      {
        // The only outright win on the whole site. This panel used to state
        // the placement and NOTHING about the build, because the finale
        // project was not on record and a guess would have been the exact
        // failure mode src/data/CLAUDE.md warns about. The gap is now
        // closed: the repo is rayyan-41/pokayoke, read directly.
        //
        // The closing sentence names the contribution split for the same
        // reason EDUGAP and TAXNET do: he has one commit in that repo and
        // it is the plan document. Do not rewrite it into "built".
        header: 'THE NATIONAL FINAL',
        exhibit: {
          kind: 'trophy',
          prompt: 'First place. Go on, lift it.',
          button: 'Lift the trophy',
        },
        timestamp: '2026',
        body: 'The national final of atomcamp’s National AI Hackathon, won outright on a problem statement set by S&P Global. PokaYoke is an agentic QA layer that stops bad records before they reach a database, every finding required to cite evidence from a deterministic tool. The problem framing, the stack, the evaluation design and the pitch were mine.',
        tags: ['Agents', 'First Place', 'Architecture', 'Pitch'],
        link: 'https://github.com/rayyan-41/pokayoke',
      },
      {
        header: 'TAXNET, ONE GRAPH',
        exhibit: {
          kind: 'graph',
          prompt: 'Which of these records are one person? Pick any of them. All made up.',
          result: '{n} records, one owner.',
          nodes: [
            { label: 'M. Ahmed', x: 18, y: 18 }, { label: 'Muhammad Ahmad', x: 48, y: 38 }, { label: 'Mohd Ahmed', x: 18, y: 58 }, { label: 'House', x: 72, y: 14 },
            { label: 'Car', x: 38, y: 78 }, { label: 'S. Khan', x: 84, y: 52 }, { label: 'Shop', x: 76, y: 82 },
          ],
          edges: [[0, 1], [1, 2], [1, 3], [2, 4], [5, 6]],
        },
        timestamp: '2026',
        body: 'Forty-eight hours, one graph. Entity resolution (phonetic blocking, sentence-transformer matching, IDF-weighted Jaccard, logistic-regression fusion) reaching F1 near 0.90 on 110,000-plus records, then PageRank, community detection and Positive-Unlabeled scoring over it. Same split as EduGap: design input and the presentation, not the pipeline.',
        tags: ['Neo4j GDS', 'Graph ML', 'Architecture', 'Pitch'],
        link: null,
      },
      {
        header: 'PROMPTOPIA, RUNNERS-UP',
        exhibit: {
          kind: 'river',
          prompt: 'The brief was water pollution. Clean the river.',
          label: 'Drag to clean',
        },
        timestamp: '2026',
        body: 'A generative-AI competition run by Google Developer Groups at FAST. Two-person team with Raja Muhammad Ali, one brief: use image generation to build a case about water pollution, then a product deck proposing the fix. Came second; the deck had to sell the idea, not just render it.',
        tags: ['Generative AI', 'Google DGC'],
        link: null,
      },
    ],
    choicePrompt: 'Forty-eight hours, no sleep. Was it worth it?',
    choices: [
      { label: 'Where did the competing start?', target: 'panel-0' },
      { label: 'What did you actually win?', target: 'panel-4' },
      { label: 'Skip ahead.', target: 'next', silent: true },
    ],
  },
  {
    id: 'projects',
    number: 5,
    title: 'PROJECTS',
    subtitle: 'Two cities from scratch and Mario in x86 assembly',
    coldOpen: 'Super Mario in x86 Assembly, and two city simulations.',
    hook: 'One city in C++ with every data structure written by hand, one run by five AI algorithms.',
    cover: '/covers/ep5.webp',
    scene: 'workbench',
    plainRole: 'projects',
    panels: [
      {
        header: 'MARIO, IN ASSEMBLY',
        exhibit: {
          kind: 'jump', count: 62,
          prompt: 'Sixty-two commits. Hit the block for each one.',
          hint: 'Click to jump', done: 'All 62. That is the whole build.',
        },
        timestamp: '2025',
        body: "Rebuilt Super Mario's mechanics in x86 Assembly using the Irvine32 library, close to from scratch: pixel-perfect collision detection and stack management done by hand. Sixty-two commits across the build, and a demo recording that shows the whole thing running.",
        tags: ['x86 Assembly', 'Irvine32', 'Game Dev'],
        link: 'https://github.com/itsabdullahaamir/MarioInAssemblyAndIrvine',
      },
      {
        header: 'CITYMIND, ONE LIVE GRAPH',
        exhibit: {
          kind: 'flood',
          prompt: 'Flood any street. The route from A to B works itself out again.',
          from: 'Start', to: 'Destination', street: 'Street',
          found: '{n} blocks, all dry.', blocked: 'No dry route left. Time for a boat.', reset: 'Drain the city',
        },
        timestamp: '2026',
        body: 'Five AI algorithms sharing a single live city graph, so a flood or a risk shift propagates and every module re-adapts. My part was the constraint-satisfaction layout solver, the road network, much of the risk model, and the simulation that ties the modules together. A teammate wrote the A* router; the dashboard was AI-assisted.',
        tags: ['Python', 'CSP', 'Graphs', 'scikit-learn'],
        link: 'https://github.com/ALI-Z-Ather/CityMind',
      },
      {
        header: 'A CITY IN C++',
        exhibit: {
          kind: 'hash',
          prompt: 'A hash table with separate chaining, by hand. Add a word and see where it lands.',
          words: ['School', 'Hospital', 'Bank', 'Mall', 'Airport', 'Bus stop'],
          label: 'Type a place', button: 'Insert',
        },
        timestamp: '2025',
        body: 'An Islamabad simulation built for a Data Structures course with every structure written from scratch: no STL, no templates, a custom string class. Linked lists, a hash table with separate chaining, a graph running Dijkstra, an N-ary tree of zones down to houses, and a binary heap, across seven city modules.',
        tags: ['C++', 'Data Structures', 'Dijkstra'],
        link: null,
      },
    ],
    choicePrompt: 'Enough talk. What actually shipped?',
    choices: [
      { label: 'Show me something low-level.', target: 'panel-0' },
      { label: 'What about the bigger systems?', target: 'panel-1' },
      { label: 'Skip ahead.', target: 'next', silent: true },
    ],
    // Mechanic 4: the one branching moment, placed at the end of this
    // episode per spec section 5. Both paths converge on `resolution` —
    // that convergence IS the joke, so the two labels have to feel like a
    // real fork first. Nothing renders this yet; the branch UI is Phase 8
    // work. `resolution` holds the convergent outcome copy the spec asks
    // for ("a summary of shipped work").
    branch: {
      prompt: 'One more question, and then you can go.',
      options: [
        { label: '"Pick the safe stack."', outcome: 'summary' },
        { label: '"Build the weird thing."', outcome: 'summary' },
      ],
      resolution:
        'Either way: a plumber rebuilt in x86 assembly, and two cities simulated from scratch, one of them a single live graph shared across five AI modules. The weird option was the one that kept getting built.',
    },
  },
];

export const getEpisodeById = (id) => episodes.find((ep) => ep.id === id);

export const getNextEpisode = (id) => {
  const index = episodes.findIndex((ep) => ep.id === id);
  if (index === -1 || index === episodes.length - 1) return null;
  return episodes[index + 1];
};
