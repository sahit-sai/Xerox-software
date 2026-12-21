import Link from 'next/link';
import { Logo } from '@/components/Logo';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">
      <Logo />
      <h1 className="mt-8 text-3xl font-bold">We couldn’t find that</h1>
      <p className="mt-3 text-lg text-muted">Check the kiosk code under the QR on the screen and try again.</p>
      <Link href="/" className="btn-primary mt-8 self-start">Enter a kiosk code</Link>
    </main>
  );
}
