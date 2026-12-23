import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import PixelField from '../components/portfolio/PixelField.jsx';
import ResumeDownload from '../components/ResumeDownload.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { portfolio } from '../data/portfolio.js';
import { profile } from '../data/profile.js';

const BASE = import.meta.env.BASE_URL;
const { chapters, work, results, design, skills, closing, actions } = portfolio;
const [firstName, lastName] = profile.name.split(' ');
const [first, ...others] = results.rows;
const WRAP = 'mx-auto w-full max-w-[100rem] px-5 sm:px-10 lg:px-16';
const HEADING = 'font-display text-[clamp(2.5rem,6vw,5.75rem)] leading-[0.95] tracking-[-0.02em]';

/** Where the red square waits: the full stop of whatever it follows. */
const Stop = ({ gap = 'ml-[0.17em]' }) => <span aria-hidden="true" data-form="dot" className={`${gap} inline-block h-[0.17em] w-[0.17em]`} />;

function Contacts({ className = '', email = true }) {
  return (
    <ul className={`flex flex-wrap gap-x-7 gap-y-2 text-lg font-medium ${className}`}>
      <li><ResumeDownload className="ink-link">{actions.resume}</ResumeDownload></li>
      {email ? <li><a className="ink-link" href={`mailto:${profile.contact.email}`}>{actions.email}</a></li> : null}
      {profile.contact.links.map((link) => (
        <li key={link.url}><a className="ink-link" href={link.url} target="_blank" rel="noreferrer">{link.label}</a></li>
      ))}
    </ul>
  );
}

function Hero() {
  return (
    <header className={`${WRAP} flex min-h-svh flex-col justify-between gap-12 pb-10 pt-32 sm:pt-24 lg:pb-14`}>
      <h1 className="font-display text-[clamp(3.4rem,min(19.5vw,32svh),19rem)] leading-[0.92] tracking-[-0.04em]">
        <span className="name-line"><span>{firstName}</span></span>{' '}
        <span className="name-line"><span>{lastName}<Stop gap="ml-[0.03em]" /></span></span>
      </h1>
      <div className="grid items-end gap-8 lg:grid-cols-12">
        <p className="max-w-[36ch] text-[clamp(1.25rem,1.9vw,1.75rem)] leading-[1.35] lg:col-span-5">{portfolio.intro}</p>
        <Contacts className="lg:col-span-5" />
        <img
          src={`${BASE}${profile.photo}`}
          alt={profile.name}
          width="400"
          height="400"
          className="order-first h-40 w-40 object-cover lg:order-none lg:col-span-2 lg:h-auto lg:w-full lg:max-w-52 lg:justify-self-end"
        />
      </div>
    </header>
  );
}

function Chapters() {
  return (
    <div className={`${WRAP} relative lg:grid lg:grid-cols-2 lg:gap-16`}>
      <div className="sticky top-0 z-10 -mx-5 h-[46svh] bg-bone px-5 pb-4 pt-20 sm:-mx-10 sm:px-10 lg:order-last lg:mx-0 lg:h-svh lg:px-0 lg:py-[11svh]">
        <div data-stage className="h-full" />
      </div>
      <div>
        {chapters.map((chapter) => (
          <section
            key={chapter.form}
            data-form={chapter.form}
            data-on-stage
            className="flex min-h-[78svh] flex-col justify-start pt-10 lg:min-h-svh lg:justify-center lg:pt-0"
          >
            {chapter.kicker ? <p className="mb-3 text-lg font-semibold">{chapter.kicker}</p> : null}
            <h2 className={HEADING}>{chapter.title}</h2>
            <p className="mt-6 max-w-[42ch] text-lg leading-relaxed lg:text-xl lg:leading-relaxed">{chapter.text}</p>
            <p className="sr-only">Drawing: {chapter.drawing}</p>
            {chapter.link ? (
              <p className="mt-7 text-lg font-semibold">
                {chapter.to
                  ? <Link className="ink-link" to={chapter.to}>{chapter.link}</Link>
                  : <a className="ink-link" href={chapter.href} target="_blank" rel="noreferrer">{chapter.link}</a>}
              </p>
            ) : null}
          </section>
        ))}
      </div>
    </div>
  );
}

function Work() {
  return (
    <section className={`${WRAP} py-[16svh]`}>
      <h2 className={HEADING}>{work.title}<Stop /></h2>
      <div className="mt-12 border-b border-ink lg:mt-20">
        {work.rows.map((row, i) => (
          <details key={row.role} name="work" open={i === 0} className="work-row border-t border-ink">
            <summary className="grid cursor-pointer items-baseline gap-x-8 gap-y-1 py-5 pr-10 lg:grid-cols-12 lg:py-6">
              <h3 className="font-display text-[clamp(1.6rem,3vw,2.75rem)] leading-tight lg:col-span-6">{row.role}</h3>
              <span className="text-lg lg:col-span-4">{row.org}</span>
              <span className="text-lg lg:col-span-2 lg:text-right">{row.when}</span>
            </summary>
            <p className="max-w-[58ch] pb-8 text-lg leading-relaxed lg:text-xl lg:leading-relaxed lg:ml-[calc(50%-0.75rem)]">{row.text}</p>
          </details>
        ))}
      </div>
      <p className="mt-8 text-lg font-semibold"><Link className="ink-link" to={work.more.to}>{work.more.label}</Link></p>
    </section>
  );
}

function Results() {
  return (
    <section className={`${WRAP} py-[12svh]`}>
      <h2 className={HEADING}>{results.title}<Stop /></h2>
      <ol className="mt-10 grid grid-cols-2 gap-x-8 gap-y-10 lg:grid-cols-5">
        <li className="col-span-full flex flex-col gap-x-10 sm:flex-row sm:items-end">
          <span className="font-display text-[clamp(7rem,25vw,25rem)] leading-[0.85] tracking-[-0.04em]">{first[0]}</span>
          <span className="mt-4 max-w-[16ch] text-[clamp(1.4rem,2.4vw,2.25rem)] font-medium leading-tight sm:mb-3">{first[1]}</span>
        </li>
        {others.map(([place, name]) => (
          <li key={name}>
            <span className="block font-display text-[clamp(2rem,3.6vw,3.5rem)] leading-none">{place}</span>
            <span className="mt-3 block max-w-[20ch] text-lg leading-snug">{name}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Design({ reduced }) {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const x = useTransform(scrollYProgress, [0, 1], ['0%', '-22%']);
  return (
    <section className="py-[12svh]">
      <div className={`${WRAP} flex flex-wrap items-end justify-between gap-8`}>
        <h2 className={HEADING}>{design.title}<Stop /></h2>
        <div className="max-w-[38ch] text-lg leading-relaxed lg:text-xl lg:leading-relaxed">
          <p>{design.text}</p>
          <p className="mt-3 text-lg font-semibold"><Link className="ink-link" to={design.to}>{design.link}</Link></p>
        </div>
      </div>
      <div ref={ref} className="no-scrollbar mt-12 overflow-x-auto overflow-y-hidden">
        <motion.div style={reduced ? undefined : { x }} className="flex w-max gap-4 px-5 sm:gap-6 sm:px-10 lg:px-16">
          {design.pieces.map((piece) => (
            <img
              key={piece.name}
              src={`${BASE}design/${piece.name}-thumb.webp`}
              alt={piece.alt}
              width={piece.w}
              height={piece.h}
              loading="lazy"
              className="h-[46svh] max-h-[34rem] min-h-64 w-auto"
            />
          ))}
        </motion.div>
      </div>
    </section>
  );
}

function Closing({ reduced }) {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.95', 'end end'] });
  const clip = useTransform(scrollYProgress, [0, 0.9], ['inset(42% 46% 42% 46%)', 'inset(0% 0% 0% 0%)']);
  return (
    <footer className="bg-ink pt-[14svh] text-bone">
      <div className={WRAP}>
        <h2 className="font-display text-[clamp(3.4rem,13vw,14rem)] leading-[0.9] tracking-[-0.03em]">{closing.title}<Stop /></h2>
        <p className="mt-8 text-[clamp(1.1rem,3vw,2.5rem)] font-medium">
          <a className="ink-link" href={`mailto:${profile.contact.email}`}>{profile.contact.email}</a>
        </p>
        <Contacts className="mt-6" email={false} />
        <div className="mt-[16svh] flex flex-wrap items-end justify-between gap-8 pb-12">
          <div>
            <h3 className="max-w-[14ch] font-display text-[clamp(1.9rem,4vw,3.75rem)] leading-none">{closing.game}</h3>
            <p className="mt-4 max-w-[36ch] text-lg leading-relaxed lg:text-xl lg:leading-relaxed">{closing.gameText}</p>
          </div>
          <Link to="/game" className="fun-button font-display text-2xl leading-none">
            <span>{closing.gameAction}</span>
            <span aria-hidden="true" data-form="dot" className="inline-block h-5 w-5" />
          </Link>
        </div>
      </div>
      <motion.div ref={ref} aria-hidden="true" style={reduced ? undefined : { clipPath: clip }} className="relative h-[70svh] overflow-hidden">
        {['sky', 'far', 'mid', 'near'].map((layer) => (
          <img key={layer} src={`${BASE}title/${layer}.webp`} alt="" className="absolute inset-0 h-full w-full object-cover object-bottom [image-rendering:pixelated]" />
        ))}
      </motion.div>
    </footer>
  );
}

/**
 * `/`, the front page: a plain portfolio with exactly one pixel in it. The red
 * square is the full stop of each heading and the subject of each drawing
 * (components/portfolio/PixelField.jsx). Nothing else on the page is red.
 */
export default function Portfolio() {
  const root = useRef(null);
  const { motion: motionEnabled } = useSettings();
  const reduced = useReducedMotion() || !motionEnabled;
  return (
    <main ref={root} className="portfolio relative overflow-x-clip bg-bone font-body text-ink">
      <PixelField rootRef={root} reduced={reduced} />
      <Hero />
      <Chapters />
      <Work />
      <Results />
      <Design reduced={reduced} />
      <section className={`${WRAP} py-[14svh]`}>
        <h2 className="text-xl font-semibold">{skills.title}</h2>
        <p className="mt-6 max-w-[24ch] font-display text-[clamp(1.9rem,5.6vw,5.75rem)] leading-[1.05] tracking-[-0.02em] sm:max-w-none">{skills.text}<Stop /></p>
      </section>
      <Closing reduced={reduced} />
    </main>
  );
}
