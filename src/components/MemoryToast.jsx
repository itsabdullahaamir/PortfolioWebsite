/**
 * One toast. Solid ink that fades out at the edge, so it reads over any page.
 * ToastProvider owns its position and motion.
 */
export default function MemoryToast({ message }) {
  return (
    <div
      role="status"
      className="m-3 flex max-w-md items-center gap-4 bg-ink px-5 py-3 sm:max-w-lg"
      style={{ boxShadow: '0 0 14px 10px var(--ink)' }}
    >
      <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-shadow">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" className="text-bone">
          <path
            d="M12 3L22 20H2L12 3Z"
            stroke="currentColor"
            strokeWidth="2.25"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <line x1="12" y1="9.5" x2="12" y2="14" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" />
          <circle cx="12" cy="17.5" r="1.15" fill="currentColor" />
        </svg>
      </span>
      <p className="relative font-body text-base font-bold leading-snug text-bone md:text-lg">{message}</p>
    </div>
  );
}
