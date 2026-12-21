import Link from 'next/link';
import { appOrigin } from '@/lib/origin';
import { db } from '@/lib/db';
import { rupees } from '@/lib/pricing';
import type { KioskRow } from '@/lib/types';
import { KioskHealth, PaperBar, Panel, ago } from '../ui';
import { CreateKioskForm } from '../forms';

export default async function KiosksPage() {
  const kiosks = await db()<KioskRow[]>`select * from kiosks order by name`;
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Kiosks</h1>
      <div className="grid gap-4 md:grid-cols-2">
        {kiosks.map((k) => (
          <Link key={k.id} href={`/owner/kiosks/${k.code}`} className="card block space-y-4 p-5 transition hover:border-ink">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-lg font-semibold">{k.name}</p>
                <p className="text-sm text-faint">
                  {k.code} · {k.location || 'No location'} · seen {ago(k.last_seen_at)}
                </p>
              </div>
              <KioskHealth k={k} />
            </div>
            <PaperBar k={k} />
            <p className="text-sm text-muted">
              B&W {rupees(k.rate_bw_paise)} · {k.supports_colour ? `Colour ${rupees(k.rate_colour_paise)}` : 'No colour'} ·{' '}
              {k.supports_duplex ? 'Both sides' : 'One side only'}
            </p>
          </Link>
        ))}
      </div>
      <Panel title="Add a kiosk">
        <CreateKioskForm appUrl={await appOrigin()} />
      </Panel>
    </div>
  );
}
