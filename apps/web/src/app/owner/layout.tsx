import type { Metadata } from 'next';
import Link from 'next/link';
import { Logo } from '@/components/Logo';
import { isOwner } from '@/lib/owner-auth';
import { setupProblems } from '@/lib/env';
import { LoginForm } from './forms';
import { logout } from './actions';
import { OwnerNav } from './OwnerNav';

export const metadata: Metadata = { title: 'Owner', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function OwnerLayout({ children }: { children: React.ReactNode }) {
  const problems = setupProblems();
  if (!(await isOwner())) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
        <Link href="/">
          <Logo />
        </Link>
        <h1 className="mt-10 text-3xl font-bold">Owner sign in</h1>
        <p className="mt-2 text-muted">Manage kiosks, prices, paper and refunds.</p>
        <div className="mt-8">
          {problems.some((p) => p.startsWith('OWNER_PASSWORD') || p.startsWith('APP_SECRET')) ? (
            <div className="rounded-[12px] bg-warn-soft p-4 text-sm text-warn">
              Sign in is not set up yet. Set <code>OWNER_PASSWORD</code> and <code>APP_SECRET</code> in the server’s
              environment variables, then redeploy.
            </div>
          ) : (
            <LoginForm />
          )}
        </div>
      </main>
    );
  }
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-10 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5">
          <Link href="/owner">
            <Logo size={26} />
          </Link>
          <OwnerNav />
          <form action={logout} className="ml-auto">
            <button className="text-sm font-medium text-muted hover:text-ink">Sign out</button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8">
        {problems.length ? (
          <div className="mb-6 rounded-[12px] border border-warn/30 bg-warn-soft p-5 text-sm text-warn">
            <p className="font-semibold">Setup needed</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {children}
      </main>
    </div>
  );
}
