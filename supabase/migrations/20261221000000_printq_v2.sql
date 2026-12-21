-- PrintQ v2 schema.
-- All access goes through the Next.js server using a direct Postgres connection,
-- so RLS is enabled with no policies: the public anon key can read nothing.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Kiosks: one row per physical printer station.
-- ---------------------------------------------------------------------------
create table if not exists kiosks (
  id                   uuid primary key default gen_random_uuid(),
  code                 text not null unique check (code ~ '^[A-Z0-9]{4,12}$'),
  name                 text not null,
  location             text not null default '',
  enabled              boolean not null default true,
  supports_colour      boolean not null default false,
  supports_duplex      boolean not null default true,
  -- Customer prices, per printed page side, in paise.
  rate_bw_paise        integer not null default 200 check (rate_bw_paise > 0),
  rate_colour_paise    integer not null default 1000 check (rate_colour_paise > 0),
  duplex_discount_pct  integer not null default 0 check (duplex_discount_pct between 0 and 50),
  -- Owner's running cost per sheet, for profit reporting.
  cost_bw_paise        integer not null default 60 check (cost_bw_paise >= 0),
  cost_colour_paise    integer not null default 300 check (cost_colour_paise >= 0),
  paper_capacity       integer not null default 500 check (paper_capacity > 0),
  paper_level          integer not null default 0,
  -- Reported by the kiosk agent.
  printer_state        text not null default 'unknown'
                       check (printer_state in ('ready','printing','paper_out','jam','offline','error','unknown')),
  printer_message      text,
  agent_version        text,
  last_seen_at         timestamptz,
  device_key_hash      text not null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Orders: one customer print job, from upload to collection.
-- ---------------------------------------------------------------------------
do $$ begin
  create type order_status as enum (
    'draft',            -- created, file not processed yet
    'awaiting_payment', -- priced, payment started
    'held',             -- paid remotely; waits until customer scans the kiosk screen
    'queued',           -- paid, waiting for the printer
    'printing',         -- claimed by the kiosk agent
    'printed',          -- done, ready in the tray
    'failed',           -- printer could not finish; refund issued for unprinted sheets
    'cancelled',        -- cancelled by owner before printing (full refund if paid)
    'expired'           -- never paid
  );
exception when duplicate_object then null; end $$;

create table if not exists orders (
  id                uuid primary key default gen_random_uuid(),
  kiosk_id          uuid not null references kiosks(id) on delete restrict,
  access_key_hash   text not null,
  status            order_status not null default 'draft',
  present           boolean not null default false,
  token_no          integer,
  token_day         date,
  -- File
  file_key          text not null,
  file_name         text not null,
  file_mime         text not null,
  file_bytes        integer not null default 0,
  page_count        integer,
  file_deleted_at   timestamptz,
  -- Print options (fixed at checkout)
  page_range        text,
  pages             integer,
  copies            integer not null default 1 check (copies between 1 and 50),
  colour            boolean not null default false,
  duplex            boolean not null default false,
  sheets            integer,
  amount_paise      integer,
  -- Payment
  rp_order_id       text unique,
  rp_payment_id     text unique,
  customer_contact  text,
  paid_at           timestamptz,
  queued_at         timestamptz,
  -- Printing
  claimed_at        timestamptz,
  lease_expires_at  timestamptz,
  submitted_at      timestamptz,
  attempts          integer not null default 0,
  printed_sheets    integer not null default 0,
  printed_at        timestamptz,
  fail_reason       text,
  -- Refunds
  refund_paise      integer not null default 0,
  refund_id         text,
  refund_status     text check (refund_status in ('pending','processed','failed')),
  refunded_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (kiosk_id, token_day, token_no)
);

create index if not exists orders_kiosk_queue_idx on orders (kiosk_id, status, queued_at);
create index if not exists orders_created_idx on orders (created_at desc);

create table if not exists order_events (
  id         bigserial primary key,
  order_id   uuid references orders(id) on delete cascade,
  kiosk_id   uuid references kiosks(id) on delete cascade,
  type       text not null,
  detail     jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists order_events_order_idx on order_events (order_id, created_at);
create index if not exists order_events_kiosk_idx on order_events (kiosk_id, created_at desc);

create table if not exists token_counters (
  kiosk_id uuid not null references kiosks(id) on delete cascade,
  day      date not null,
  last_no  integer not null,
  primary key (kiosk_id, day)
);

alter table kiosks enable row level security;
alter table orders enable row level security;
alter table order_events enable row level security;
alter table token_counters enable row level security;

-- ---------------------------------------------------------------------------
-- Functions. Every state change that can race runs inside one of these.
-- ---------------------------------------------------------------------------

create or replace function printq_today() returns date
language sql stable as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

-- Next pickup token for a kiosk, restarting at 1 every day (IST).
create or replace function printq_next_token(p_kiosk uuid) returns integer
language sql as $$
  insert into token_counters (kiosk_id, day, last_no)
  values (p_kiosk, printq_today(), 1)
  on conflict (kiosk_id, day) do update set last_no = token_counters.last_no + 1
  returning last_no
$$;

-- Record a successful payment. Safe to call many times (webhook + client callback).
create or replace function printq_mark_paid(
  p_order uuid, p_rp_order text, p_rp_payment text, p_amount integer, p_contact text
) returns orders
language plpgsql as $$
declare
  o orders;
begin
  select * into o from orders where id = p_order for update;
  if not found then raise exception 'order_not_found'; end if;
  if o.rp_order_id is distinct from p_rp_order then raise exception 'order_mismatch'; end if;
  if o.amount_paise is distinct from p_amount then raise exception 'amount_mismatch'; end if;

  if o.paid_at is not null then
    return o; -- already recorded
  end if;
  if o.status not in ('awaiting_payment', 'expired') then
    raise exception 'bad_state:%', o.status;
  end if;

  update orders set
    rp_payment_id    = p_rp_payment,
    customer_contact = coalesce(p_contact, customer_contact),
    paid_at          = now(),
    token_day        = printq_today(),
    token_no         = printq_next_token(o.kiosk_id),
    status           = case when o.present then 'queued'::order_status else 'held'::order_status end,
    queued_at        = case when o.present then now() else null end,
    updated_at       = now()
  where id = p_order
  returning * into o;

  insert into order_events (order_id, kiosk_id, type, detail)
  values (o.id, o.kiosk_id, 'paid', jsonb_build_object('payment', p_rp_payment, 'amount', p_amount, 'status', o.status));
  return o;
end $$;

-- Give the next job to a kiosk agent. One job at a time per kiosk, oldest first.
-- A job whose agent stopped reporting is put back in the queue if it never
-- reached the printer, or failed for owner review if it may have printed.
create or replace function printq_claim_next(p_kiosk uuid, p_lease_seconds integer default 90)
returns setof orders
language plpgsql as $$
declare
  o orders;
begin
  perform pg_advisory_xact_lock(hashtext('printq_claim:' || p_kiosk::text));

  for o in
    select * from orders
    where kiosk_id = p_kiosk and status = 'printing' and lease_expires_at < now()
    for update
  loop
    if o.submitted_at is null and o.attempts < 3 then
      update orders set status = 'queued', claimed_at = null, lease_expires_at = null, updated_at = now()
      where id = o.id;
      insert into order_events (order_id, kiosk_id, type, detail)
      values (o.id, o.kiosk_id, 'requeued', jsonb_build_object('reason', 'lease_expired'));
    else
      update orders set status = 'failed', lease_expires_at = null, updated_at = now(),
        fail_reason = coalesce(fail_reason, 'Kiosk stopped responding while printing')
      where id = o.id;
      insert into order_events (order_id, kiosk_id, type, detail)
      values (o.id, o.kiosk_id, 'failed', jsonb_build_object('reason', 'lease_expired_after_submit'));
    end if;
  end loop;

  -- Still busy with a live job: hand nothing out.
  if exists (select 1 from orders where kiosk_id = p_kiosk and status = 'printing') then
    return;
  end if;

  select * into o from orders
  where kiosk_id = p_kiosk and status = 'queued'
  order by queued_at, created_at
  for update skip locked
  limit 1;
  if not found then return; end if;

  update orders set
    status = 'printing', claimed_at = now(), attempts = attempts + 1,
    lease_expires_at = now() + make_interval(secs => p_lease_seconds), updated_at = now()
  where id = o.id
  returning * into o;

  insert into order_events (order_id, kiosk_id, type, detail)
  values (o.id, o.kiosk_id, 'claimed', jsonb_build_object('attempt', o.attempts));
  return next o;
end $$;

-- Storage bucket for uploaded files (Supabase only; skipped on plain Postgres).
do $$ begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit)
    values ('print-files', 'print-files', false, 26214400)
    on conflict (id) do nothing;
  end if;
end $$;
