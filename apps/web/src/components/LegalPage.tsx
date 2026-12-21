import Link from 'next/link';
import { Logo } from './Logo';

const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-5 py-5 sm:px-8">
        <Link href="/" aria-label="PrintQ home">
          <Logo />
        </Link>
        <nav className="flex gap-5 text-sm text-muted">
          <Link href="/privacy" className="hover:text-ink">Privacy</Link>
          <Link href="/terms" className="hover:text-ink">Terms</Link>
        </nav>
      </header>
      <main className="mx-auto max-w-3xl px-5 pb-24 pt-10 sm:px-8">
        <h1 className="text-4xl font-bold">{title}</h1>
        <p className="mt-2 text-sm text-muted">Last updated {updated}</p>
        <div className="legal mt-10 space-y-8 text-[16px] leading-relaxed text-ink/85">{children}</div>
        <section className="mt-12 border-t border-line pt-8 text-[15px] text-muted">
          <h2 className="text-lg font-semibold text-ink">Contact</h2>
          <p className="mt-2">
            {contact ? (
              <>
                Questions about this page or an order: <a className="text-accent underline" href={`mailto:${contact}`}>{contact}</a>.
                Include your order link if your question is about a print.
              </>
            ) : (
              <>For questions about an order, contact the venue where the kiosk is installed.</>
            )}
          </p>
        </section>
      </main>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-xl font-semibold text-ink">{title}</h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}
