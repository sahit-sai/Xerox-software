'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  ['/owner', 'Overview'],
  ['/owner/orders', 'Orders'],
  ['/owner/kiosks', 'Kiosks'],
] as const;

export function OwnerNav() {
  const path = usePathname();
  return (
    <nav className="flex gap-1">
      {LINKS.map(([href, label]) => {
        const active = href === '/owner' ? path === href : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${active ? 'bg-accent-soft text-accent-ink' : 'text-muted hover:text-ink'}`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
