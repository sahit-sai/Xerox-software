import type { Metadata } from 'next';
import { KioskScreen } from './KioskScreen';

export const metadata: Metadata = { title: 'Kiosk screen', robots: { index: false } };

export default async function ScreenPage({ params }: { params: Promise<{ code: string }> }) {
  return <KioskScreen code={(await params).code.toUpperCase()} />;
}
