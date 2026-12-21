import 'server-only';
import { db } from './db';

export interface DayStat {
  day: string;
  orders: number;
  revenuePaise: number;
  refundsPaise: number;
  sheets: number;
  costPaise: number;
}

/** Daily totals in IST for the last `days` days, newest last. Revenue is counted on the day of payment. */
export async function dailyStats(days: number, kioskId?: string): Promise<DayStat[]> {
  const rows = await db()<DayStat[]>`
    with d as (
      select generate_series(printq_today() - ${days - 1}::int, printq_today(), '1 day')::date as day
    ),
    o as (
      select (o.paid_at at time zone 'Asia/Kolkata')::date as day, o.amount_paise, o.refund_paise, o.printed_sheets,
             case when o.colour then k.cost_colour_paise else k.cost_bw_paise end as cost
      from orders o join kiosks k on k.id = o.kiosk_id
      where o.paid_at is not null
        and o.paid_at >= (printq_today() - ${days - 1}::int)::timestamp at time zone 'Asia/Kolkata'
        and (${kioskId ?? null}::uuid is null or o.kiosk_id = ${kioskId ?? null}::uuid)
    )
    select to_char(d.day, 'YYYY-MM-DD') as day,
           count(o.day)::int as orders,
           coalesce(sum(o.amount_paise), 0)::int as "revenuePaise",
           coalesce(sum(o.refund_paise), 0)::int as "refundsPaise",
           coalesce(sum(o.printed_sheets), 0)::int as sheets,
           coalesce(sum(o.printed_sheets * o.cost), 0)::int as "costPaise"
    from d left join o on o.day = d.day
    group by d.day order by d.day`;
  return rows;
}
