import type { Metadata } from 'next';
import { OrderStatusView } from './OrderStatusView';

export const metadata: Metadata = { title: 'Your print', robots: { index: false } };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  return <OrderStatusView id={(await params).id} />;
}
