import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getKioskByCode, publicKiosk } from '@/lib/kiosks';
import { OrderFlow } from './OrderFlow';
import { paymentMode } from '@/lib/env';
import { SetupNotice } from '@/components/SetupNotice';
import { NotConfiguredError } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  return { title: `Print at ${(await params).code.toUpperCase()}` };
}

export default async function KioskOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ p?: string }>;
}) {
  const { code } = await params;
  const { p } = await searchParams;
  let kiosk;
  try {
    kiosk = await getKioskByCode(code);
  } catch (e) {
    if (e instanceof NotConfiguredError) return <SetupNotice />;
    throw e;
  }
  if (!kiosk) notFound();
  return <OrderFlow initialKiosk={await publicKiosk(kiosk)} presence={p ?? null} paymentMode={paymentMode()} />;
}
