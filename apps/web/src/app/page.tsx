import Link from 'next/link';
import { Logo, LogoMark } from '@/components/Logo';
import { KioskCodeForm } from '@/components/KioskCodeForm';

const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

export default function Home() {
  return (
    <div className="min-h-dvh">
      {/* Hero, on midnight */}
      <div className="bg-ink text-white">
        <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
          <Link href="/" aria-label="PrintQ home">
            <Logo invert />
          </Link>
          <nav className="flex items-center gap-1 text-[15px] text-white/65">
            <a href="#how" className="hidden px-3 py-2 hover:text-white sm:block">How it works</a>
            <a href="#pricing" className="hidden px-3 py-2 hover:text-white sm:block">Pricing</a>
            <a href="#venues" className="hidden px-3 py-2 hover:text-white sm:block">For venues</a>
            <Link
              href="/owner"
              className="btn btn-sm ml-2 border border-white/20 text-white hover:border-white/40 hover:bg-white/5"
            >
              Owner sign in
            </Link>
          </nav>
        </header>

        <section className="mx-auto grid max-w-6xl items-end gap-14 px-5 pb-0 pt-12 sm:px-8 lg:grid-cols-[1fr_420px] lg:pt-20">
          <div className="pb-16 lg:pb-24">
            <h1 className="text-[44px] font-bold leading-[1.02] sm:text-[60px]">
              Print from your phone.
              <span className="block text-sky">Collect it at the kiosk.</span>
            </h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-white/70">
              Scan the QR on any PrintQ kiosk, upload a PDF or photo and pay with UPI. Your token shows on the screen
              when the pages are in the tray.
            </p>
            <div className="mt-10 max-w-md rounded-[14px] bg-white p-2 text-ink">
              <KioskCodeForm />
            </div>
            <p className="mt-3 text-sm text-white/50">The kiosk code is under the QR on the kiosk screen.</p>
          </div>
          <KioskPreview />
        </section>
      </div>

      {/* Facts band */}
      <section className="border-b border-line bg-white">
        <dl className="mx-auto grid max-w-6xl grid-cols-2 divide-line px-5 sm:px-8 md:grid-cols-4 md:divide-x">
          {[
            ['UPI', 'Paid before anything prints'],
            ['No app', 'Works in your phone browser'],
            ['Deleted', 'Your file, once it prints'],
            ['Refunded', 'Pages that fail to print'],
          ].map(([v, k]) => (
            <div key={k} className="py-7 md:px-6 md:first:pl-0">
              <dt className="sr-only">{k}</dt>
              <dd className="font-display text-2xl font-bold tracking-tight">{v}</dd>
              <dd className="mt-1 text-sm text-muted">{k}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* How it works */}
      <section id="how" className="mx-auto max-w-6xl px-5 py-24 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-[320px_1fr]">
          <div>
            <h2 className="text-3xl font-bold sm:text-4xl">How it works</h2>
            <p className="mt-3 text-muted">Three steps. No account, no pen drive, no counter.</p>
          </div>
          <ol className="divide-y divide-line border-y border-line">
            {[
              ['Scan the kiosk QR', 'Your phone camera opens the order page in the browser.'],
              ['Upload and pay', 'Pick a PDF, JPG or PNG, choose copies, colour and sides, see the exact price and pay by UPI.'],
              ['Collect your pages', 'You get a token. When it shows under Ready on the screen, your pages are in the tray.'],
            ].map(([t, d], i) => (
              <li key={t} className="grid grid-cols-[48px_1fr] gap-4 py-7 sm:grid-cols-[64px_220px_1fr]">
                <span className="font-display text-sm font-semibold text-accent tabular">0{i + 1}</span>
                <h3 className="text-lg font-semibold">{t}</h3>
                <p className="col-start-2 text-muted sm:col-start-3">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Pricing + guarantees */}
      <section id="pricing" className="border-t border-line bg-white">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[320px_1fr]">
          <div>
            <h2 className="text-3xl font-bold sm:text-4xl">Pricing</h2>
            <p className="mt-3 text-muted">Each kiosk sets its own rates and shows them before you pay.</p>
          </div>
          <div className="grid gap-6 md:grid-cols-2">
            <dl className="card divide-y divide-line px-6">
              {[
                ['Black and white', 'Per page'],
                ['Colour', 'Per page, where offered'],
                ['Both sides', 'Discount set by the kiosk'],
              ].map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between py-5">
                  <dt>{k}</dt>
                  <dd className="font-semibold tabular">{v}</dd>
                </div>
              ))}
            </dl>
            <ul className="card space-y-5 p-6 text-[15px] text-muted">
              <li>
                <strong className="block font-semibold text-ink">Pay only for what prints</strong>
                If the printer stops partway, the pages that didn’t come out are refunded to your UPI account.
              </li>
              <li>
                <strong className="block font-semibold text-ink">Private by default</strong>
                Your file is deleted as soon as it prints. If it never prints, it is deleted within two days.
              </li>
              <li>
                <strong className="block font-semibold text-ink">Payments by Razorpay</strong>
                We never see your UPI PIN or bank details.
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Venues */}
      <section id="venues" className="bg-ink text-white">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[320px_1fr]">
          <div>
            <h2 className="text-3xl font-bold sm:text-4xl">Host a kiosk</h2>
            <p className="mt-3 text-white/65">For colleges, hostels, libraries and offices.</p>
            {contact ? (
              <a
                href={`mailto:${contact}?subject=Hosting a PrintQ kiosk`}
                className="btn mt-8 bg-accent text-white hover:bg-accent-ink"
              >
                Talk to us
              </a>
            ) : null}
          </div>
          <dl className="grid gap-px overflow-hidden rounded-[14px] bg-white/10 sm:grid-cols-2">
            {[
              ['Runs unattended', 'A printer, a small screen and a Raspberry Pi. No staff at the counter.'],
              ['Paid up front', 'Every job is paid by UPI before it prints. No cash, no credit.'],
              ['Fair queue', 'Jobs print one at a time in the order they were paid, with token numbers.'],
              ['Live dashboard', 'Revenue, profit per sheet, paper level and printer health per kiosk.'],
            ].map(([t, d]) => (
              <div key={t} className="bg-ink p-6">
                <dt className="font-semibold">{t}</dt>
                <dd className="mt-1.5 text-[15px] text-white/60">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-5 py-10 text-sm text-faint sm:flex-row sm:items-center sm:px-8">
        <Logo size={22} />
        <nav className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Link href="/privacy" className="hover:text-ink">Privacy</Link>
          <Link href="/terms" className="hover:text-ink">Terms</Link>
          <span>© {new Date().getFullYear()} PrintQ. Payments by Razorpay.</span>
        </nav>
      </footer>
    </div>
  );
}

/** A slice of the real kiosk screen, sitting on the bottom edge of the hero. */
function KioskPreview() {
  return (
    <div className="relative mx-auto w-full max-w-[440px]" aria-hidden="true">
      <div className="rounded-t-[18px] border border-b-0 border-white/15 bg-[#121a48] p-6">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-sm font-semibold">
            <LogoMark size={20} color="#fff" cutout="#121a48" /> Library, Ground floor
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs text-white/60">
            <span className="size-1.5 rounded-full bg-[#3ddc97]" /> Online
          </span>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <div className="rounded-[12px] bg-accent p-5">
            <p className="text-xs font-medium text-white/75">Now printing</p>
            <p className="mt-1 font-display text-[64px] font-bold leading-none tracking-tight tabular">27</p>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/25">
              <div className="h-full w-[38%] rounded-full bg-white" />
            </div>
            <p className="mt-2 text-xs text-white/75 tabular">3 of 8 sheets</p>
          </div>
          <div className="rounded-[12px] bg-white/[0.06] p-5">
            <p className="text-xs font-medium text-white/60">Ready to collect</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {[24, 25, 26].map((n) => (
                <span key={n} className="rounded-md bg-white/10 px-2.5 py-1 font-display text-xl font-bold tabular">
                  {n}
                </span>
              ))}
            </div>
            <p className="mt-5 text-xs font-medium text-white/60">Up next</p>
            <p className="mt-1 font-display text-lg font-semibold text-white/80 tabular">28 · 29</p>
          </div>
        </div>
      </div>
    </div>
  );
}
