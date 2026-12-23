// The one-page resume. Only scripts/make-resume-pdf.mjs reads this; the full
// record is profile.js + episodes.js. Every line here must also be true there.
export const shortResume = {
  summary:
    'Computer Science undergraduate, ranked first in a cohort of 313. Research assistant on an HEC-funded project, teaching assistant across five courses, and winner of a national AI hackathon final. Works mostly on graph machine learning, entity resolution and agents.',
  education: [
    ['BS Computer Science, FAST-NUCES Islamabad', 'Aug 2024 to 2028 (expected)', 'CGPA 3.96/4.00, 1st of 313. Two gold and two silver medals. Fifth semester.'],
    ['A Levels and O Levels, The Science School', '2017 to 2024', 'A Levels: 1 A*, 2 A. O Levels: 7 A*, 2 A.'],
  ],
  experience: [
    ['Research Assistant, Parallel Computing Networks Lab, FAST-NUCES', 'Jul 2026 to present', 'CHIP, an HEC-funded project on whether disease in Pakistan follows weather and disasters. Finding and cleaning national health and climate data, building a knowledge graph over it, and training a disease-prediction model.'],
    ['Teaching Assistant, Department of Computer Science, FAST-NUCES', 'Aug 2025 to present', 'Five courses, now Linear Algebra, Operating Systems and Programming Fundamentals. Tutorials for 100+ students; designed and graded assessments.'],
    ['CS Event Head, NaSCon', 'Feb 2026 to present', 'Headed Speed Programming: 99 teams, 270 participants, a 150,000 rupee prize pool. Briefed sixteen volunteers and ran the floor through a network failure.'],
    ['President, FAST Outreach & Engagement Society', 'Oct 2025 to present', 'Took over in June 2026. Ran Executive Council hiring and runs the semester calendar with FAST Computing Society.'],
    ['Director of Human Resources, Isaar', 'Jun 2026 to present', 'Promoted from Deputy Director. Handles HR across all Islamabad chapters.'],
  ],
  projects: [
    ['PokaYoke', '1st, National AI Hackathon final', 'An agentic QA layer that stops bad records before they reach a database; every finding must cite evidence. Led the problem framing, stack, evaluation design and pitch.'],
    ['Parwana', '2nd, HackSummer’26', 'Checks overseas-job messages against the government’s register of 5,251 licensed agencies and returns a verdict with dated evidence. Wrote the code in a team of four.'],
    ['CityMind', '2026', 'Five AI algorithms on one live city graph. Wrote the constraint-satisfaction layout solver, the road network, much of the risk model and the simulation. Team of three.'],
    ['Mario in x86 Assembly', '2025', 'Super Mario’s mechanics in Irvine32, with pixel-perfect collision detection and stack management done by hand.'],
  ],
  awards: [
    '1st place, National Finale, atomcamp National AI Hackathon ’26 (S&P Global problem statement, PKR 100,000)',
    '2nd of 100 teams, Islamabad regional round, atomcamp National AI Hackathon ’26 (EduGap)',
    '2nd place, HackSummer’26. 4th place, n8n Hackathon by S&P Global. Runners-up, Promptopia ’26',
  ],
  skills: [
    ['Languages', 'Python, C++, SQL, Cypher (Neo4j), x86 Assembly, Dart'],
    ['ML and graphs', 'scikit-learn, entity resolution, RAG, agents, PU learning, Neo4j GDS, PageRank, community detection'],
    ['Tools', 'Linux, Git, FastAPI, Flask, Flutter, SQLite'],
  ],
};
