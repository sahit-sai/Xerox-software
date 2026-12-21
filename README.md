# PrintQ

Self-service print kiosks. A customer scans the QR on the kiosk screen, uploads a PDF or photo on their phone, pays
with UPI through Razorpay, and collects the pages when their token shows as ready. A Raspberry Pi next to the printer
prints paid jobs one at a time, in order. Anything that fails to print is refunded automatically.

## How it fits together

```
 Customer phone ──► /k/<CODE>  upload, options, pay ─┐
                    /o/<order> live status            │
 Kiosk monitor ───► /screen/<CODE>  QR + live queue   ├──► Next.js app (apps/web) ──► Postgres (Supabase)
 Owner ───────────► /owner  revenue, kiosks, refunds  │                          └──► Supabase Storage (files)
 Raspberry Pi ────► /api/agent/*  claim, report ──────┘                          └──► Razorpay (orders, refunds, webhook)
```

| Path | What it is |
| --- | --- |
| `apps/web` | Next.js 15 app: customer pages, kiosk screen, owner dashboard and all APIs |
| `apps/kiosk-agent` | Python agent for the Raspberry Pi, prints through CUPS ([setup](apps/kiosk-agent/README.md)) |
| `supabase/migrations` | Database schema and the functions that keep payments and the queue consistent |

## The order lifecycle

`draft` → `awaiting_payment` → `queued` → `printing` → `printed`

- **Paid twice is impossible.** The Razorpay webhook and the phone's callback both call one database function that
  records the payment once and hands out the day's next token number.
- **One job at a time per kiosk, oldest first.** Jobs are claimed with a row lock (`FOR UPDATE SKIP LOCKED`) under a
  per-kiosk lock, so two agents or retries can never take the same job.
- **Crashes don't lose or double-print jobs.** A claimed job has a 90-second lease that the agent renews. If the agent
  goes quiet before the printer accepted the job, it goes back in the queue. If it may have printed, it is marked failed
  for the owner to decide.
- **Failures refund themselves.** If the printer stops, the customer is refunded for the sheets that did not print.
  If the printer runs out of paper before starting, the job waits in the queue and new orders pause until it is refilled.
- **Prints wait for their owner.** The screen's QR changes every minute. An order placed from an old or shared link is
  paid but `held` until the customer scans the screen at the kiosk.
- **Files are private.** Stored in a private bucket, fetched by the agent with a 15-minute link, deleted as soon as the job
  prints and never kept more than 24 hours after an order ends.

## Run it locally

Needs Node 22, pnpm and Postgres.

```bash
pnpm install
cp .env.example apps/web/.env.local     # set DATABASE_URL, APP_SECRET, OWNER_PASSWORD
DATABASE_URL=... pnpm db:migrate
DATABASE_URL=... pnpm db:seed            # creates kiosk DEMO01 and prints its device key
pnpm dev
```

Then start a pretend printer: see “Try it without a printer” in `apps/kiosk-agent/README.md`.
Open `/screen/DEMO01` and scan the QR, or go to `/k/DEMO01`. Without Razorpay keys, development shows a test payment button.

`pnpm test` runs the pricing and page-range tests.

## Deploy

1. Create a Supabase project (region Mumbai). Copy its Transaction pooler connection string, project URL and service role key.
2. Run the migration once: `DATABASE_URL=<session pooler URL> pnpm db:migrate`.
3. In Vercel (root directory `apps/web`), set the variables from `.env.example` and deploy.
4. In Razorpay, add the webhook `https://<site>/api/webhooks/razorpay` with events `payment.captured`, `refund.processed`, `refund.failed`.
5. Sign in at `/owner`, add a kiosk, and set up its Raspberry Pi with the key it shows.
