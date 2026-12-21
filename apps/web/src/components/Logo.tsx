export function LogoMark({ size = 32, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#FF5B2E" />
      <path d="M19 13h17.5L46 22.5V44a5 5 0 0 1-5 5H19a5 5 0 0 1-5-5V18a5 5 0 0 1 5-5Z" fill="#fff" />
      <path d="M36.5 13v6.5a3 3 0 0 0 3 3H46" fill="#FFD1C2" />
      <rect x="20" y="27" width="16" height="3.5" rx="1.75" fill="#15171C" />
      <rect x="20" y="34" width="11" height="3.5" rx="1.75" fill="#15171C" opacity=".35" />
      <path d="m38.5 40.5 11 11" stroke="#15171C" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ size = 30, invert = false, className = '' }: { size?: number; invert?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark size={size} />
      <span
        className={`font-display font-bold tracking-tight ${invert ? 'text-white' : 'text-ink'}`}
        style={{ fontSize: size * 0.72 }}
      >
        Print<span className="text-accent">Q</span>
      </span>
    </span>
  );
}
