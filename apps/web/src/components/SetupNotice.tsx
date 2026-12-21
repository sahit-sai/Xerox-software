import { Logo } from './Logo';

export function SetupNotice() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">
      <Logo />
      <h1 className="mt-8 text-3xl font-bold">We’ll be right back</h1>
      <p className="mt-3 text-lg text-muted">This kiosk can’t take orders at the moment. Please try again in a little while.</p>
    </main>
  );
}
