import { useRef } from 'react';

const PDFS = [
  { file: 'Abdullah-Aamir-Resume-Short.pdf', title: 'Short', note: 'One page. The highlights.' },
  { file: 'Abdullah-Aamir-Resume.pdf', title: 'Full', note: 'Seven pages. Every role, project and award.' },
];

/** A button that asks which PDF to download. Both files come from `npm run resume:pdf`. */
export default function ResumeDownload({ children, className, onDownload }) {
  const chooser = useRef(null);
  return (
    <>
      <button type="button" onClick={() => chooser.current.showModal()} className={className}>
        {children}
      </button>
      <dialog
        ref={chooser}
        aria-label="Choose a résumé"
        onKeyDown={(event) => event.key === 'Escape' && event.stopPropagation()}
        onClick={(event) => event.target === event.currentTarget && chooser.current.close()}
        className="m-auto w-[min(30rem,calc(100vw-2rem))] border-[3px] border-ink bg-bone p-0 text-ink backdrop:bg-ink/75"
      >
        <div className="p-6">
          <h2 className="font-display text-lg leading-tight">Which one do you want?</h2>
          <div className="mt-4 grid gap-3">
            {PDFS.map(({ file, title, note }) => (
              <a
                key={file}
                href={`${import.meta.env.BASE_URL}${file}`}
                download
                onClick={() => { onDownload?.(); chooser.current.close(); }}
                className="border-2 border-ink px-4 py-3 transition-colors duration-150 hover:bg-ink hover:text-bone"
              >
                <span className="block font-display text-base">{title}</span>
                <span className="mt-1 block font-body text-sm">{note}</span>
              </a>
            ))}
          </div>
          <button type="button" onClick={() => chooser.current.close()} className="mt-4 font-body text-sm underline underline-offset-4">
            Cancel
          </button>
        </div>
      </dialog>
    </>
  );
}
