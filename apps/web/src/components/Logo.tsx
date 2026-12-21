/**
 * PrintQ "Slot" mark: a Q whose tail is a page leaving the printer.
 * The page is cut out of the ring with a stroke in the background colour.
 */
export function LogoMark({
  size = 32,
  color = 'currentColor',
  cutout = 'var(--color-paper)',
  className = '',
}: {
  size?: number;
  color?: string;
  cutout?: string;
  className?: string;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle cx="27" cy="27" r="17" fill="none" stroke={color} strokeWidth="8" />
      <path
        d="M38 38h13l7 7v13H38z"
        fill={color}
        stroke={cutout}
        strokeWidth="5"
        strokeLinejoin="round"
        paintOrder="stroke"
      />
    </svg>
  );
}

/** App-icon tile: white mark on a cobalt square. */
export function LogoTile({ size = 32, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center bg-accent ${className}`}
      style={{ width: size, height: size, borderRadius: size * 0.225 }}
    >
      <LogoMark size={size * 0.7} color="#fff" cutout="var(--color-accent)" />
    </span>
  );
}

export function Logo({
  size = 28,
  invert = false,
  className = '',
}: {
  size?: number;
  invert?: boolean;
  className?: string;
}) {
  const fg = invert ? '#ffffff' : 'var(--color-ink)';
  const bg = invert ? 'var(--color-ink)' : 'var(--color-paper)';
  return (
    <span className={`inline-flex items-center ${className}`} style={{ gap: size * 0.3 }}>
      <LogoMark size={size} color={invert ? '#ffffff' : 'var(--color-accent)'} cutout={bg} />
      <span
        className="font-display font-bold"
        style={{ fontSize: size * 0.86, lineHeight: 1, letterSpacing: '-0.045em', color: fg }}
      >
        printq
      </span>
    </span>
  );
}
