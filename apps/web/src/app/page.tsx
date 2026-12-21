import Link from 'next/link';
import { Logo } from '@/components/Logo';
import { KioskCodeForm } from '@/components/KioskCodeForm';

const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

export default function Home() {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <Link href="/" aria-label="PrintQ home">
          <Logo />
        </Link>
        <nav className="flex items-center gap-1 text-[15px] text-muted">
          <a href="#how" className="hidden rounded-full px-3 py-2 hover:text-ink sm:block">How it works</a>
          <a href="#pricing" className="hidden rounded-full px-3 py-2 hover:text-ink sm:block">Pricing</a>
          <a href="#venues" className="hidden rounded-full px-3 py-2 hover:text-ink sm:block">For venues</a>
          <Link href="/owner" className="btn-ghost btn-sm ml-2">Owner sign in</Link>
        </nav>
      </header>

      {/* Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-10 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:pt-16">
        <div>
          <p className="label mb-5 text-accent-ink">Self-service print kiosks</p>
          <h1 className="text-[44px] font-bold leading-[1.02] sm:text-[64px]">
            Print from your phone.
            <br />
            <span className="text-muted">Collect it in a minute.</span>
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted">
            Scan the QR code on any PrintQ kiosk, upload a PDF or photo, and pay with UPI. Your pages come out of the tray
            with your token number on the screen. No queue at the counter, no pen drives, no app to install.
          </p>
          <div className="mt-9 max-w-md">
            <KioskCodeForm />
            <p className="mt-3 text-sm text-faint">The code is printed under the QR on the kiosk screen.</p>
          </div>
        </div>
        <PhonePreview />
      </section>

      {/* How it works */}
      <section id="how" className="border-y border-line bg-white">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
          <h2 className="text-3xl font-bold sm:text-4xl">Three steps, under a minute</h2>
          <div className="mt-12 grid gap-10 md:grid-cols-3">
            {[
              ['Scan', 'Point your phone camera at the QR on the kiosk screen. The order page opens in your browser.'],
              ['Upload and pay', 'Pick a PDF, JPG or PNG. Choose copies, colour and sides, see the exact price, and pay with any UPI app.'],
              ['Collect', 'You get a token number. When it shows under “Ready” on the screen, your pages are in the tray.'],
            ].map(([t, d], i) => (
              <div key={t}>
                <div className="font-display text-5xl font-bold text-accent">{i + 1}</div>
                <h3 className="mt-4 text-xl font-semibold">{t}</h3>
                <p className="mt-2 leading-relaxed text-muted">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing + trust */}
      <section id="pricing" className="mx-auto grid max-w-6xl gap-6 px-5 py-20 sm:px-8 md:grid-cols-2">
        <div className="card p-8">
          <h2 className="text-3xl font-bold">Simple pricing</h2>
          <p className="mt-2 text-muted">Shown before you pay. Each kiosk sets its own rates; these are typical.</p>
          <dl className="mt-8 divide-y divide-line">
            {[
              ['Black and white', '₹2 per page'],
              ['Colour', '₹10 per page'],
              ['Both sides', 'Up to 10% off'],
            ].map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between py-4">
                <dt className="text-[17px]">{k}</dt>
                <dd className="font-display text-xl font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="card bg-ink p-8 text-white">
          <h2 className="text-3xl font-bold">If it doesn’t print, you don’t pay</h2>
          <ul className="mt-8 space-y-5 text-[17px] text-white/80">
            <li>
              <strong className="text-white">Automatic refunds.</strong> If the printer stops halfway, the pages that
              didn’t come out are refunded to your UPI account without you asking.
            </li>
            <li>
              <strong className="text-white">Private by default.</strong> Your file is deleted as soon as it prints, and
              never later than 24 hours.
            </li>
            <li>
              <strong className="text-white">Payments by Razorpay.</strong> We never see your UPI PIN or bank details.
            </li>
          </ul>
        </div>
      </section>

      {/* Venues */}
      <section id="venues" className="border-t border-line bg-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 sm:px-8 lg:grid-cols-2">
          <div>
            <p className="label text-accent-ink">For colleges, hostels and offices</p>
            <h2 className="mt-4 text-3xl font-bold sm:text-4xl">Host a PrintQ kiosk</h2>
            <p className="mt-4 max-w-lg text-lg leading-relaxed text-muted">
              A kiosk is a printer, a small screen and a Raspberry Pi. It runs unattended: it takes payment, prints in
              order, refunds failures and tells the owner when paper runs low.
            </p>
            {contact ? (
              <a href={`mailto:${contact}?subject=Hosting a PrintQ kiosk`} className="btn-primary mt-8">Talk to us</a>
            ) : null}
          </div>
          <dl className="grid gap-4 sm:grid-cols-2">
            {[
              ['No staff needed', 'Customers serve themselves at any hour the venue is open.'],
              ['Paid up front', 'Every job is paid by UPI before it prints. No cash, no credit.'],
              ['Live dashboard', 'Revenue, profit per sheet, paper level and printer health for every kiosk.'],
              ['Fair queue', 'Jobs print one at a time in the order they were paid, with token numbers.'],
            ].map(([t, d]) => (
              <div key={t} className="rounded-2xl border border-line p-6">
                <dt className="font-semibold">{t}</dt>
                <dd className="mt-1.5 text-muted">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-5 py-10 text-sm text-faint sm:flex-row sm:items-center sm:px-8">
        <Logo size={22} />
        <p>© {new Date().getFullYear()} PrintQ. Payments processed by Razorpay.</p>
      </footer>
    </div>
  );
}

function PhonePreview() {
  return (
    <div className="relative mx-auto w-full max-w-[340px]" aria-hidden="true">
      <div className="absolute -inset-8 -z-10 rounded-[48px] bg-accent-soft" />
      <div className="rounded-[40px] border-[10px] border-ink bg-paper p-4 shadow-2xl shadow-ink/20">
        <div className="mx-auto mb-4 h-1.5 w-16 rounded-full bg-ink/15" />
        <p className="text-center text-xs font-medium text-muted">Library, Ground floor</p>
        <div className="card mt-3 p-5 text-center">
          <p className="label">Your token</p>
          <p className="font-display text-[88px] font-bold leading-none tabular">27</p>
          <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-accent-soft px-3 py-1 text-sm font-semibold text-accent-ink">
            <span className="size-2 animate-pulse rounded-full bg-accent" /> Printing 3 of 8 sheets
          </p>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-line">
            <div className="h-full w-[38%] rounded-full bg-accent" />
          </div>
        </div>
        <div className="card mt-3 divide-y divide-line text-sm">
          <Row k="Assignment.pdf" v="8 pages" />
          <Row k="Black and white, one side" v="1 copy" />
          <Row k="Paid with UPI" v="₹16" />
        </div>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between px-4 py-3">
      <span className="text-muted">{k}</span>
      <span className="font-medium">{v}</span>
    </div>
  );
}
