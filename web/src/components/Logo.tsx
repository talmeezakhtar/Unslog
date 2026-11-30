/** The Unslog mark: orange tile, up-right arrow, two underline bars. Colours ride the tokens. */
export function Logo() {
  return (
    <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="var(--action)" />
      <path d="M8 19 L20 9 M14 9 H20 V15" fill="none" stroke="var(--action-ink)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 22.5 H17 M8 26 H23" stroke="var(--action-ink)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
